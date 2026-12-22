#!/usr/bin/env bash
# 整形・検査・API のテストをまとめて実行する。E2E は遅いので含めない（cd e2e && npm test で別に実行する）。
# どれかが失敗しても最後まで続け、最後に失敗したものを一覧にして、ひとつでも失敗があれば終了コード 1 を返す。
# 整形の違反は、backend なら ./mvnw spotless:apply、frontend・e2e なら npm run format で直せる。
set -uo pipefail
cd "$(dirname "$0")"

failed=()
run() {
  local name="$1"; shift
  echo "==> ${name}"
  if "$@"; then echo "    OK：${name}"; else echo "    失敗：${name}"; failed+=("$name"); fi
}

for dir in frontend e2e api-test; do
  [ -d "$dir/node_modules" ] || (cd "$dir" && npm install --silent)
done

run "backend：整形（Spotless）"        bash -c 'cd backend && ./mvnw -q spotless:check'
run "backend：検査（Checkstyle）"      bash -c 'cd backend && ./mvnw -q checkstyle:check'
run "frontend：整形（Prettier）"       bash -c 'cd frontend && npm run -s format:check'
run "frontend：検査（ESLint）"         bash -c 'cd frontend && npm run -s lint'
run "frontend：型チェック"             bash -c 'cd frontend && npm run -s typecheck'
run "e2e：整形（Prettier）"            bash -c 'cd e2e && npm run -s format:check'
run "e2e：検査（ESLint）"              bash -c 'cd e2e && npm run -s lint'
run "e2e：型チェック"                  bash -c 'cd e2e && npm run -s typecheck'
run "OpenAPI：エンドポイントの抜け"    bash -c 'cd api-test && npm run -s check-endpoints'
run "OpenAPI：lint（Redocly）"         npx -y @redocly/cli lint docs/openapi.yaml
run "backend：API テスト（Karate）"    bash -c 'cd backend && ./mvnw -q test'

echo
if [ ${#failed[@]} -eq 0 ]; then
  echo "すべて成功しました"
else
  echo "失敗したもの（${#failed[@]} 件）："
  printf '  - %s\n' "${failed[@]}"
  exit 1
fi
