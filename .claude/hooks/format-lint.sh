#!/usr/bin/env bash
# ファイルを編集・作成したあと（PostToolUse）に、そのファイルを整形してから Linter で検査する。
# Java は Spotless と Checkstyle、frontend・e2e の TS/JS などは Prettier と ESLint。それ以外のファイルは何もしない。
# 違反があれば終了コード 2 で内容を返して直させる。同じ違反で2回続けて止めたあとは、作業を止めて人に報告する。
set -uo pipefail
input=$(cat)
ROOT="$CLAUDE_PROJECT_DIR"
SESSION_ID=$(jq -r .session_id <<<"$input")
source "$ROOT/.claude/hooks/lib.sh"
file=$(jq -r '.tool_input.file_path // empty' <<<"$input")
rel=${file#"$ROOT"/}
out="" failed=""

case "$rel" in
  backend/*.java)
    cd "$ROOT/backend" || exit 0
    path=${rel#backend/}
    ./mvnw -q spotless:apply -DspotlessFiles=".*/${path//./\\.}" >/dev/null 2>&1
    out=$(./mvnw checkstyle:check -Dcheckstyle.includes="**/${rel##*/}" 2>&1) || failed=1
    out=$(grep -E '^\[WARN\] .*\.java' <<<"$out" || echo "$out")
    ;;
  frontend/* | e2e/*)
    cd "$ROOT/${rel%%/*}" || exit 0
    npx prettier --write --ignore-unknown "$file" >/dev/null 2>&1
    case "$file" in
      *.ts | *.tsx | *.js | *.mjs) out=$(npx eslint --max-warnings 0 "$file" 2>&1) || failed=1 ;;
    esac
    ;;
esac

[ -z "$failed" ] && { clear_count "edit:$rel"; exit 0; }
if [ "$(repeat_count "edit:$rel" "$out")" -ge 3 ]; then
  clear_count "edit:$rel"
  echo "{\"continue\": false, \"stopReason\": $(jstr "同じ Linter の違反を2回直せなかったので、作業を止めました。人の確認が必要です（${rel}）。
$out")}"
  exit 0
fi
echo "Linter の違反があります（${rel}）。直してください。
$out" >&2
exit 2
