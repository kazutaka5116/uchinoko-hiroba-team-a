# 2つのフックが共有する関数。セッションごとの状態ファイルで、同じ失敗で何回続けて止めたかを数える。
# repeat_count キー 失敗の内容：前回と同じ内容なら回数を1増やし、違えば1から数え直して、その回数を出す。
# clear_count キー：成功したとき（または人に報告したとき）に数え直す。jstr 文字列：JSON の文字列にする。
STATE_DIR="${TMPDIR:-/tmp}/claude-hooks-${SESSION_ID:-default}"
mkdir -p "$STATE_DIR"
key_file() { echo "$STATE_DIR/$(printf '%s' "$1" | shasum | cut -c1-16)"; }
repeat_count() {
  local f h n=1
  f=$(key_file "$1"); h=$(printf '%s' "$2" | shasum | cut -c1-40)
  [ -f "$f" ] && [ "$(head -1 "$f")" = "$h" ] && n=$(($(tail -1 "$f") + 1))
  printf '%s\n%s\n' "$h" "$n" >"$f"
  echo "$n"
}
clear_count() { rm -f "$(key_file "$1")"; }
jstr() { jq -Rs . <<<"$1"; }
