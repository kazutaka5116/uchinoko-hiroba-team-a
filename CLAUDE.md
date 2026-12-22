# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

うちの子ひろば — 飼い主が自分のペットのアカウントを作り、ペットとして写真を投稿し合うペットSNS。Spring Boot の REST API（`backend/`、ポート 8080）、React/Vite の SPA（`frontend/`、ポート 5173）、Podman/Docker compose で動かす PostgreSQL 16 で構成される。コードのコメント、画面の文言、API のエラーメッセージは日本語で書かれている。新しく書くものも日本語にすること。

## 言語

ターミナルでのユーザーとの会話（返答、作業の報告、質問）は、すべて日本語で書くこと。ツールの出力やエラーが英語でも、説明は日本語にする。画面に表示される思考（thinking）も日本語で書くこと。

## コマンド

```bash
./dev.sh                          # DB の起動（準備完了まで待つ）、必要なら npm install、バックエンドとフロントエンドをまとめて起動
podman compose up -d              # DB だけ起動（Docker でも動く。エンジンは scripts/container.sh が選び、CONTAINER_ENGINE で指定もできる）
cd backend && ./mvnw spring-boot:run
cd backend && ./mvnw package      # バックエンドをビルドする
cd frontend && npm run dev
cd frontend && npm run typecheck  # tsc --noEmit
cd frontend && npm run build      # 型チェック + vite build
cd backend && ./mvnw test         # API テスト（Karate）。Testcontainers で PostgreSQL を起動するので、コンテナエンジンが必要
cd e2e && npm test                # 画面テストとシナリオテスト（Cucumber + Playwright）。専用の DB・バックエンド・フロントエンドを起動し、終わったら止める
cd e2e && npm run test:screens    # 画面テストだけ（test:scenarios でシナリオテストだけ）
cd e2e && ./run.sh features/screens/pet.feature   # ファイルやタグ（--tags @要確認）で絞って実行する
cd api-test && npm run check-endpoints            # コードのエンドポイントが docs/openapi.yaml に載っているかを確かめる
```

```bash
./check.sh                        # 整形・検査・型チェック・OpenAPI の確認・API テストをまとめて実行する（E2E は含めない）。作業を終える前に通すこと
cd backend && ./mvnw spotless:apply   # Java を整形する（palantir-java-format）。検査は ./mvnw checkstyle:check（ルールは backend/checkstyle.xml）
cd frontend && npm run format     # Prettier で整形する（e2e も同じ）。検査は npm run lint（ESLint）
```

Formatter と Linter のルールは最小限にしている。ルールを足すときは、今のコードで違反がどれだけ出るかを先に確かめること。

Claude Code の Hooks（`.claude/settings.json`、スクリプトは `.claude/hooks/`）が、ファイルを編集するたびにそのファイルを整形して Linter で検査する。作業を終える前には、変更があれば `./check.sh` を実行する。違反や失敗が返ってきたら直すこと。同じ失敗で2回続けて止められると、フックはそれ以上止めず、人への報告に切り替える。

## CI

CI は `.github/workflows/ci.yml`。手元と同じ `./check.sh` と E2E を回し、main に入ると AWS にデプロイする（`deploy/deploy.sh`）。

## 新しい機能の進め方と資料

新しい機能は、要望 → ストーリー → 受け入れテスト → 実装 の順に進める。機能に手を付ける前に、関係する資料を読むこと。

- `docs/stories/`：機能ごとのストーリー（`<機能>.md`）と、企画担当への確認（`<機能>-qa.md`）。ストーリーには、ユーザーストーリー、受け入れ条件（AC1, AC2…）、スライス（作る順）、決まっていないこと、提案を書く。企画担当の答えにないルールは受け入れ条件に足さず、「提案」か「決まっていないこと」に書く。
- `docs/adr/`：後から理由が分からなくなりそうな設計の判断の記録（`NNNN-<短い名前>.md`。状況・検討した選択肢・決定・結果・ステータス）。判断を変えるときは、元の ADR を書き換えずに新しい ADR を足し、元のステータスを「置き換え（NNNN）」にする。
- `e2e/features/<機能>.feature`（`screens/`・`scenarios/` の外）：ストーリーの受け入れ条件を、具体的な例で書いた受け入れテスト。各シナリオにスライスのタグ（`@slice1` など）を付ける。まだ実装していないシナリオには `@未実装` を付け、`e2e/cucumber.js` の `tags: 'not @未実装'` で実行から外している。実装したらタグを外す（CLI の `--tags` は設定と AND で組み合わさるので、`--tags @未実装` では動かせない）。

## テスト

テストの方針、層の分け方、書き方の決まりは [docs/test-strategy.md](docs/test-strategy.md) にある。テストを書いたり直したりする前に読むこと。要点：

- API の約束ごとは `backend/src/test/resources/karate/`（機能ごとの feature）で確かめる。画面は `e2e/features/screens/`（画面ごと）、画面や飼い主をまたぐ流れは `e2e/features/scenarios/` で確かめる。
- テストは今の振る舞いをそのまま記録する。意図と違いそうな挙動は直さずに `@要確認` を付ける。API の側のものは `docs/open-questions.md` に書く。
- シナリオ名は日本語で書き、必要なデータはシナリオごとに自分で作る。E2E では、シナリオの前に毎回 DB をサンプルデータの状態に戻すので、サンプルの飼い主には頼ってよい。
- API の仕様書は `docs/openapi.yaml`。API を変えたら仕様書も直し、`npx @redocly/cli lint docs/openapi.yaml` と `check-endpoints` を通す。

データを初期状態に戻すには `podman compose down -v && rm -rf backend/uploads` を実行してからバックエンドを起動し直す。DB が空なら `DataSeeder` がサンプルデータを入れ直す（サンプルのログイン：`hana@example.com` / `taro@example.com` / `yuki@example.com`、パスワードはすべて `password123`）。

## アーキテクチャ

### バックエンド（`backend/src/main/java/jp/uchinoko/hiroba/`）

機能ごとにパッケージを分けている（`auth`、`user`、`pet`、`follow`、`post`、`image`、`seed`、`common`）。それぞれに Entity / Repository / Service / Controller がある。守るべき決まり：

- **DTO** は `XxxDtos` という final クラスの中に、ネストした record として置く（例：`PostDtos.PostResponse`、`PetDtos.PetSummary`）。生成には static の `from(...)` を使う。レスポンスには閲覧者によって変わる値（`mine`、`likedByMe`）が入るので、サービスのメソッドは `viewerId` / `userId` を引数に取る。
- **ログイン中のユーザー**：コントローラーは `@AuthenticationPrincipal AuthUser me` で受け取り、`me.getId()` をサービスに渡す。所有者かどうかのチェックはサービスで行う（`PetService.findOwned`、`pet.isOwnedBy(userId)`）。
- **エラー**：`Errors.notFound("投稿")` / `Errors.forbidden()` / `Errors.badRequest(msg)`（いずれも `ResponseStatusException`）を throw する。`ApiExceptionHandler` がすべて `{"message": "...", "errors": {フィールド: メッセージ}}` の形に変換する。フロントエンドは `message` をそのまま画面に出すので、ユーザー向けの日本語で書くこと。
- **件数の取得で N+1 を避ける**：一覧系の API では、いいね数やコメント数を repository の `countByPostIds` クエリ（`select id, count(...) group by id`）でまとめて取得し、`Counts.toMap` で Map にする。`PostService.toResponses` を参照。
- **ページング**：`page` パラメーターは 0 始まりで、件数は `PAGE_SIZE = 20` で固定。フロントエンドは `api.ts` に同じ定数を持ち、`list.length === PAGE_SIZE` で続きがあるかを判断している。変えるときは両方を合わせて変えること。
- **スキーマ**：Flyway のマイグレーションは `src/main/resources/db/migration/` にある。Hibernate は `ddl-auto: validate` で動くので、エンティティを変えたら必ず新しい `V{n}__*.sql` を追加する。適用済みのマイグレーションは編集しない。`open-in-view` は無効なので、遅延ロードの関連には `@Transactional` のサービスメソッドの中で触ること。
- **セキュリティ**（`auth/SecurityConfig`）：セッション Cookie による認証（SameSite=Lax、HttpOnly）。CSRF は意図的に無効にしている。ログインなしで使えるのは `POST /api/auth/register|login` と `GET /api/images/**` だけ。それ以外の `/api/**` はログインが必要で、未ログインなら 401 を返す。
- **画像**（`image/ImageStorage`）：アップロードされた画像（JPEG/PNG/GIF/WebP、5MB まで）は `app.upload-dir`（`backend/uploads/`）に UUID のキーで保存する。DB にはキーだけを持ち、`ImageStorage.url(key)` で `/api/images/{key}` を組み立てる。キーが `seed-` で始まる画像は、クラスパスの `seed-images/` から配信する。

### フロントエンド（`frontend/src/`）

- API クライアントは `api.ts` の1つだけ（`request<T>` が `status`、`message`、フィールドごとの `errors` を持つ `ApiError` を投げる）。対応するレスポンスの型は `types.ts` にある。どちらもバックエンドの DTO と合わせておくこと。
- `auth.tsx` が `AuthProvider` とコンテキストを提供し、起動時に `GET /api/auth/me` でセッションを確認する。
- Vite の開発サーバーが `/api` をバックエンドへ転送する（転送先は環境変数 `API_URL` で変えられる）。ブラウザからは同一オリジンに見え、セッション Cookie が動くにはこれが必要。
- ルーティングは `App.tsx` で `react-router` を使う。画面は `pages/`、共通の部品は `components/` にある。アイコンは `@mdi/js` を使う。
