#!/usr/bin/env bash
# タグに当てはまる、実行対象のシナリオの数を数える（cucumber の dry-run。アプリは起動しない）。
# e2e/cucumber.js の 'not @未実装' と組み合わせて数えるので、@未実装 が残っているシナリオは数えない。
# 0 件なら終了コード 1 で失敗する（0 scenarios で「成功」したように見えるのを防ぐ）。
# 使い方：count-scenarios.sh @slice2
set -euo pipefail

tag=${1:?スライスのタグを指定してください（例：@slice2）}
ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$ROOT/e2e"

out=$(NODE_OPTIONS="--import tsx" npx cucumber-js --dry-run --tags "$tag" --format summary 2>&1) || true
count=$(grep -Eo '^[0-9]+ scenarios?' <<<"$out" | grep -Eo '^[0-9]+' || echo 0)
undefined=$(grep -Eo '[0-9]+ undefined' <<<"$out" | head -1 || true)

echo "$tag の実行対象のシナリオ：$count 件"
if [ "$count" = "0" ]; then
  echo "NG：0 件です。@未実装 を外したか、タグの名前が合っているかを確かめてください" >&2
  exit 1
fi
if [ -n "$undefined" ]; then
  echo "NG：定義されていないステップがあります（${undefined}）" >&2
  grep -E 'Undefined|undefined' <<<"$out" | head -20 >&2
  exit 1
fi
echo "OK：ステップはすべて定義されています"
