# API の挙動で確認したいこと

`docs/openapi.yaml` を検証する中で見つかった、コードの意図と違うかもしれない挙動です。
コードは直さず、仕様書には今の挙動をそのまま書いています。直すかどうかを決めてください。

「確かめ方」に Karate のシナリオ（`backend/src/test/resources/karate/` の feature ファイルとシナリオ名）を挙げたものは、実際のアプリで動かして確かめています。どのシナリオも、今の挙動をそのまま記録しています。直したら、シナリオも合わせて直してください。
コード位置だけのものは、コードを読んで判断したもので、テストでは確かめていません。

## 1. ペットの登録・更新で `birthdayPublic` を省略すると「非公開」になる

- **挙動**：`POST /api/pets`・`PUT /api/pets/{id}` で `birthdayPublic` を送らないと false（非公開）になる。`memorial` も同じく false になる
- **意図と違うと思う理由**：DB の初期値（`V1__create_tables.sql:23` の `DEFAULT TRUE`）、エンティティの初期値（`Pet.java:47` の `= true`）、画面の初期値（`PetEditPage.tsx:16`）はどれも「公開」。API だけが逆になっている。原因は `PetDtos.PetRequest` の `boolean birthdayPublic` がプリミティブ型で、省略すると false になるため
- **影響**：今の画面は必ず値を送るので問題は出ない。API を直接使う場合や、項目を省略する新しい画面を作った場合に、意図せず非公開になる
- **確かめ方**：`pets.feature`「birthdayPublic と memorial を省略すると、どちらも false になる」

## 2. 画像は GET ならログイン不要だが、HEAD だとログインが必要

- **挙動**：`GET /api/images/{key}` は誰でも取得できるが、同じ URL に `HEAD` を送ると、ログインしていない場合は 401 になる
- **意図と違うと思う理由**：`SecurityConfig.java:40` の許可が `HttpMethod.GET` だけになっている。画像を公開する意図なら、HEAD（ファイルの存在やサイズの確認に使われる）も許可するのが自然
- **確かめ方**：`images.feature`「画像に HEAD で問い合わせると、ログインしていない場合は 401、ログインしていれば 200 になる」

## 3. エラーの形が2種類あり、一部は日本語のメッセージが付かない

- **挙動**：次の場合は、`{"message", "errors"}` ではなく Spring Boot 標準の `{"timestamp", "status", "error", "path"}` で返る。`message` がないので、画面には「エラーが発生しました（400）」のような汎用の文言しか出せない
  - JSON が壊れている、`species` に定義外の値を入れた
  - パスの ID や `page` が数値でない
  - 必須のフォーム項目（`POST /api/posts` の `petId`、`POST /api/pets/{id}/avatar` の `image`）がない
  - Content-Type が違う（415）
- **意図と違うと思う理由**：`ApiExceptionHandler.java:16` のコメントは「API のエラーを `{"message": "...", "errors": {...}}` の形で返す」としていて、すべてのエラーをこの形にする意図に読める。`HttpMessageNotReadableException`・`MethodArgumentTypeMismatchException`・`MissingServletRequestParameterException`・`MissingServletRequestPartException`・`HttpMediaTypeNotSupportedException` を扱うハンドラーがない
- **確かめ方**：各 feature の「…Spring Boot 標準の形で 400 になる」「…Spring Boot 標準の形で 415 になる」のシナリオ（例：`pets.feature`「登録で種類が定義外の値だと、Spring Boot 標準の形で 400 になる」、`posts.feature`「petId を付けずに投稿すると、Spring Boot 標準の形で 400 になる」）

## 4. ログインしていないときの 401 は本文が空

- **挙動**：ログインが必要な API をログインせずに呼ぶと、401 が本文なしで返る。ログイン失敗の 401 には `{"message": "メールアドレスまたはパスワードが違います", ...}` が付くので、同じ 401 でも形が違う。また、本文なしの 401 にも新しい `JSESSIONID` の Cookie が付く
- **意図と違うと思う理由**：3 と同じく、エラーの形をそろえる意図に反する。セッションが切れたときに画面が出せるのは汎用の文言だけになる（`api.ts:22-23`）
- **確かめ方**：`auth.feature`「ログインしていないと、自分の情報は本文なしの 401 になり、新しいセッション Cookie が付く」と、各 feature の「ログインしていないと…本文なしの 401 になる」のシナリオ

## 5. 取り消し系の API だけ、対象が存在しなくても成功する

- **挙動**：
  - `DELETE /api/posts/{id}/like` と `DELETE /api/pets/{petId}/follow` は、投稿やペットが存在しなくても 204
  - 反対の `PUT /api/posts/{id}/like` と `PUT /api/pets/{petId}/follow` は 404
- **意図と違うと思う理由**：何度呼んでも同じ結果になる（冪等）ように作った可能性もある。ただ、ほかの API は存在しない対象に 404 を返すので、そろっていない。`PostService.unlike`・`FollowService.unfollow` は対象の存在を確かめていない
- **確かめ方**：`likes.feature`「存在しない投稿のいいねを取り消しても 204 になる」、`follow.feature`「存在しないペットのフォローをやめても 204 になる」

## 6. 画像の形式を、送られてきた Content-Type だけで判断している

- **挙動**：ファイルの中身は確かめない。PNG のデータを `image/jpeg` として送ると、`.jpg` として保存し、`image/jpeg` として配信する。画像でないデータでも、Content-Type さえ画像なら受け付ける
- **意図と違うと思う理由**：「JPEG・PNG・GIF・WebP の画像を選んでください」というメッセージは、中身が画像であることを確かめる意図に読める（`ImageStorage.java:52-55`）
- **確かめ方**：`posts.feature`「PNG のデータを image/jpeg として送ると、.jpg として保存され image/jpeg で配信される」「画像でないデータでも、Content-Type が画像なら投稿できる」

## 7. 画像ファイルが削除されない

- **挙動**：投稿を削除しても、プロフィール画像を差し替えても、元の画像ファイルは `backend/uploads/` に残る。画像を保存した後で DB の保存に失敗した場合も、ファイルが残る。削除された投稿の画像も、URL を知っていれば誰でも取得できる
- **意図と違うと思う理由**：`PostService.delete`・`PetService.updateAvatar` にファイルを消す処理がない。消した投稿の画像がログインなしで見え続けるのは、利用者の想定と違う可能性が高い
- **確かめ方**：`posts.feature`「投稿を削除しても、その画像はログインなしで取得できる」、`images.feature`「プロフィール画像を差し替えても、前の画像は取得できる」。DB の保存に失敗したときにファイルが残ることは、コードを読んで判断した（`PostService.java:74-83`、`PetService.java:81-86`、`ImageStorage.java:47-63`）

## 8. 同じいいね・フォローを同時に送ると 500 になりうる

- **挙動**：いいね・フォローは「まだなければ保存する」という2段階の処理で、DB の一意制約（`uq_likes`・`uq_follows`）に頼っている。同じリクエストがほぼ同時に2つ届くと、片方が一意制約違反になり、想定外のエラー（500）になる可能性がある
- **意図と違うと思う理由**：仕様では「すでにいいね・フォロー済みなら何もせず 204」としている（`FollowService.java:24` のコメント）
- **確かめ方**：コードを読んで判断（`PostService.java:94-100`、`FollowService.java:25-33`）。同時実行のテストはしていない

## 9. `GET /api/me/following` だけ並び順が決まっていない

- **挙動**：ほかの一覧（ペットの検索、自分のペット、投稿、コメント）は並び順が決まっているが、フォローしているペットの一覧だけは DB 任せで順番が決まっていない
- **意図と違うと思う理由**：`PetService.listFollowing` が `findAllById` を使っていて、順番を指定していない。ほかの一覧と同じく、フォローした順などにそろえる意図があったかもしれない
- **確かめ方**：コードを読んで判断（`PetService.java:59-62`）。`follow.feature`「フォローしているペット一覧には、フォローしたペットがすべて含まれる（並び順は決まっていない）」は、順番に頼らずに確かめている

## 10. 仕様として決めておきたいこと（不具合ではないかもしれないもの）

- **投稿者は、自分の投稿についたコメントを消せない**：コメントを消せるのは書いた本人だけ（`PostService.java:126`）。荒らしのコメントを投稿者が消したい場面がありそう。`comments.feature`「投稿したペットの飼い主でも、ほかの人のコメントは削除できず 403 になる」で確かめている
- **メモリアルアカウントでも投稿・フォロー・いいねができる**：バックエンドは `memorial` を保存して返すだけで、ふるまいは変えない。画面がバッジを出すだけでよいのか、決めておきたい。`follow.feature`「メモリアルアカウントのペットもフォローできる」、`posts.feature`「メモリアルアカウントのペットとしても投稿できる」で確かめている
- **入力チェックの順番がそろっていない**：`PUT /api/pets/{id}` では、項目ごとのチェック（400）が飼い主の確認（403・404）より先で、誕生日の組み合わせのチェック（400）は後。他人のペットに不正な値を送ると、内容によって 400 と 403 のどちらが返るかが変わる。`pets.feature`「更新では、項目ごとのチェックが飼い主の確認より先、誕生日の組み合わせのチェックは後に行われる」で確かめている
