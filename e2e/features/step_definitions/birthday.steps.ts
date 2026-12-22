// 誕生日のお知らせ（e2e/features/birthday-notification.feature）
//
// 「今日」は、バックエンドのテスト用 API（PUT /api/test/clock）でサーバーの時計をずらして決める。シナリオの終わりに戻す（hooks.ts）。
// お知らせは毎日0時（日本時間）に通知テーブルへ書き込む（docs/adr/0001-birthday-notification-storage.md）。
// テストでは0時を待たず、データを準備したあとに、テスト用 API（POST /api/test/birthday-notifications）で「お知らせの作成」を実行する。
//
// お知らせを画面のどこに出すかは未定なので、場所に頼らず、名前が「誕生日のお知らせ」の領域（region）で探す。
// 画面の側では <section aria-label="誕生日のお知らせ"> のように名前を付ける。場所が決まったら、開く画面だけを直す。
//
// お知らせの1件は、領域の中のリスト項目（listitem）で、子の名前を含むもの。
// 最新の投稿へは、その項目の中の、名前に「最新の投稿」を含むリンクで進む（投稿が1件もない子をどうするかは未定なので、ここでは決めない）。
import { Given, Then, When } from '@cucumber/cucumber'
import { expect } from '@playwright/test'
import type { HirobaWorld } from '../support/world'

/** お知らせの領域 */
const notifications = (world: HirobaWorld) => world.page.getByRole('region', { name: '誕生日のお知らせ', exact: true })

Given('今日は {string} である', async function (this: HirobaWorld, date: string) {
  // 時刻は、日本時間でも UTC でも同じ日付になる正午にする（日本時間と UTC のずれは「今は日本時間の…」で確かめる）
  await this.setNow(`${date}T12:00:00+09:00`)
})

Given('今は日本時間の {string} である', async function (this: HirobaWorld, dateTime: string) {
  // "2027-05-11 00:00" → "2027-05-11T00:00:00+09:00"
  await this.setNow(`${dateTime.replace(' ', 'T')}:00+09:00`)
})

When('誕生日のお知らせを見る', async function (this: HirobaWorld) {
  // 0時に行う「お知らせの作成」を、今の「今日」で実行する
  const api = await this.apiAs('はな')
  const res = await api.post('/api/test/birthday-notifications')
  expect(res.ok(), `お知らせの作成を実行できませんでした（${res.status()}）${await res.text()}`).toBe(true)

  // お知らせの読み込みが終わる前に「出ていない」を確かめてしまわないよう、お知らせの API の応答を待つ
  const loaded = this.page.waitForResponse((r) => /\/api\/.*birthday/.test(r.url()) && r.ok())
  await this.open('/')
  await loaded
  await expect(this.page.getByText('読み込み中…')).toHaveCount(0)
})

/** お知らせの1件（子の名前で探す） */
const notification = (world: HirobaWorld, name: string) =>
  notifications(world).getByRole('listitem').filter({ hasText: name })

When('誕生日のお知らせの {string} から最新の投稿に進む', async function (this: HirobaWorld, name: string) {
  await notification(this, name)
    .getByRole('link', { name: /最新の投稿/ })
    .click()
})

Then('誕生日のお知らせに {string} が出ている', async function (this: HirobaWorld, name: string) {
  await expect(notifications(this).getByText(name)).toBeVisible()
})

Then('誕生日のお知らせに {string} は出ていない', async function (this: HirobaWorld, name: string) {
  // 対象の子がいないときは、お知らせの領域そのものが出ないこともある（提案）。どちらでも通るよう、名前が無いことだけを確かめる
  await expect(notifications(this).getByText(name)).toHaveCount(0)
})
