#!/usr/bin/env bash
# API テストを実行する。
# 1. 開発用とは別の DB（hiroba_apitest）を作り直す（サンプルデータだけが入った状態にするため）
# 2. バックエンドをポート 18082 で起動する（開発用の 8080 とは別。画像の保存先も一時フォルダ）
# 3. エンドポイントの突き合わせと API テストを実行する
# 4. バックエンドを止める
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/container.sh
require_engine

PORT=${API_TEST_PORT:-18082}
DB=hiroba_apitest
BASE="http://localhost:${PORT}"

if curl -s -o /dev/null "$BASE"; then
  echo "ポート ${PORT} はすでに使われています。止めてから、もう一度実行してください" >&2
  exit 1
fi

echo "==> DB を起動し、${DB} を作り直します"
"$ENGINE" compose up -d --wait db
"$ENGINE" compose exec -T db dropdb -U hiroba --if-exists --force "$DB"
"$ENGINE" compose exec -T db createdb -U hiroba "$DB"

if [ ! -d api-test/node_modules ]; then
  (cd api-test && npm install)
fi

UPLOAD_DIR=$(mktemp -d)
LOG=$(mktemp)

kill_descendants() {
  local child
  for child in $(pgrep -P "$1"); do
    kill_descendants "$child"
    kill -TERM "$child" 2>/dev/null || true
  done
}
cleanup() {
  trap - INT TERM EXIT
  echo "==> バックエンドを停止します"
  kill_descendants $$
  wait 2>/dev/null || true
  rm -rf "$UPLOAD_DIR"
}
trap cleanup INT TERM EXIT

echo "==> バックエンドをポート ${PORT} で起動します（ログ: ${LOG}）"
(cd backend && exec ./mvnw -q spring-boot:run \
  -Dspring-boot.run.arguments="--server.port=${PORT} --spring.datasource.url=jdbc:postgresql://localhost:5432/${DB} --app.upload-dir=${UPLOAD_DIR}") \
  >"$LOG" 2>&1 &
backend_pid=$!

for _ in $(seq 1 120); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/auth/me")" = 401 ]; then
    break
  fi
  if ! kill -0 "$backend_pid" 2>/dev/null; then
    echo "バックエンドの起動に失敗しました" >&2
    tail -50 "$LOG" >&2
    exit 1
  fi
  sleep 1
done
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/auth/me")" != 401 ]; then
  echo "バックエンドが120秒以内に起動しませんでした" >&2
  tail -50 "$LOG" >&2
  exit 1
fi

cd api-test
status=0
echo "==> コードのエンドポイントと仕様書を突き合わせます"
node check-endpoints.mjs || status=1
echo "==> API テストを実行します"
API_BASE="$BASE" node --test --test-concurrency=1 --test-reporter=spec examples.test.mjs api.test.mjs || status=1
exit $status
