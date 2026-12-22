#!/usr/bin/env bash
# 作業を終える前（Stop）に、作業ツリーに変更があれば ./check.sh を実行する。変更がなければ何もしない。
# 失敗したら、失敗した項目とエラーの行を返して作業を続けさせる（decision: block）。
# 同じ項目の失敗で2回続けて止めたあとは、それ以上止めずに終わらせ、人に報告する。
set -uo pipefail
input=$(cat)
ROOT="$CLAUDE_PROJECT_DIR"
SESSION_ID=$(jq -r .session_id <<<"$input")
source "$ROOT/.claude/hooks/lib.sh"
cd "$ROOT" || exit 0

[ -z "$(git status --porcelain)" ] && exit 0
out=$(./check.sh 2>&1) && { clear_count stop; exit 0; }
failures=$(sed -n '/^失敗したもの/,$p' <<<"$out")

if [ "$(repeat_count stop "$failures")" -ge 3 ]; then
  clear_count stop
  echo "{\"systemMessage\": $(jstr "./check.sh が同じ理由で続けて失敗したので、止めずに終えました。人の確認が必要です。
$failures")}"
  exit 0
fi
# アプリのログ（日時で始まる行）は除き、ツールが出したエラーの行だけを返す
details=$(grep -vE '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' <<<"$out" | grep -E 'ERROR|\[warn\]|error|✖|FAIL' | tail -30)
echo "{\"decision\": \"block\", \"reason\": $(jstr "./check.sh が失敗しました。直してから終えてください。
$details
$failures")}"
