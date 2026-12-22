#!/usr/bin/env bash
# 受け入れテスト（e2e/features/ の feature とステップ定義など）が、最後のコミットから変わっていないことを確かめる。
# 変更（未コミットの変更・ステージした変更・新しいファイル）があれば、その一覧を出して終了コード 1 で失敗する。
# どのディレクトリから実行しても、リポジトリのルートを基準に調べる。
set -euo pipefail

ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
TARGET=e2e/features

changed=$(git -C "$ROOT" diff HEAD --name-status -- "$TARGET")
untracked=$(git -C "$ROOT" ls-files --others --exclude-standard -- "$TARGET")

if [ -n "$changed" ] || [ -n "$untracked" ]; then
  echo "NG：受け入れテスト（$TARGET/）が、コミットした状態から変わっています" >&2
  [ -n "$changed" ] && echo "$changed" >&2
  [ -n "$untracked" ] && sed 's/^/??\t/' <<<"$untracked" >&2
  echo "テストを変えずに実装してください。テストを変える必要があると判断したなら、作業を止めて人に報告してください" >&2
  exit 1
fi
echo "OK：受け入れテスト（$TARGET/）は、コミットした状態から変わっていません"
