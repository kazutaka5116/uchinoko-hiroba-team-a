import { Given, Then, When } from '@cucumber/cucumber'
import { expect } from '@playwright/test'
import { step } from '../support/step'
import { BASE_URL, type HirobaWorld } from '../support/world'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 「読み込み中…」が消えるまで待つ */
async function loaded(world: HirobaWorld) {
  await expect(world.page.getByText('読み込み中…')).toHaveCount(0)
}

// ---- ログイン ----

Given('{string} としてログインしている', async function (this: HirobaWorld, name: string) {
  await this.loginByApi(this.email(name))
})

When('{string} としてログインし直す', async function (this: HirobaWorld, name: string) {
  await this.context.clearCookies()
  await this.loginByApi(this.email(name))
})

Given('新しい飼い主 {string} としてログインしている', async function (this: HirobaWorld, name: string) {
  await this.registerByApi(name, `new-owner-${Date.now()}@example.com`)
})

Given('ログインしていない', async function (this: HirobaWorld) {
  await this.context.clearCookies()
})

// ---- 画面を開く ----

When('{string} を開く', async function (this: HirobaWorld, path: string) {
  await this.open(path)
})

step(['タイムラインを開く', 'タイムラインを開いている'], async function () {
  await this.open('/')
  await loaded(this)
})

step(['さがす画面を開く', 'さがす画面を開いている'], async function () {
  await this.open('/explore')
  await loaded(this)
})

step(['うちの子画面を開く', 'うちの子画面を開いている'], async function () {
  await this.open('/me/pets')
  await expect(this.page.getByRole('heading', { name: 'うちの子', exact: true })).toBeVisible()
})

step(['{string} のページを開く', '{string} のページを開いている'], async function (name: string) {
  await this.open(`/pets/${await this.petId(name)}`)
  await loaded(this)
})

step(['{string} の編集画面を開く', '{string} の編集画面を開いている'], async function (name: string) {
  await this.open(`/pets/${await this.petId(name)}/edit`)
  await loaded(this)
})

step(['うちの子の登録画面を開く', 'うちの子の登録画面を開いている'], async function () {
  await this.open('/pets/new')
})

step(['投稿 {string} の画面を開く', '投稿 {string} の画面を開いている'], async function (caption: string) {
  await this.open(`/posts/${await this.postId(caption)}`)
  await loaded(this)
})

When('画面を再読み込みする', async function (this: HirobaWorld) {
  await this.page.reload()
  await loaded(this)
})

When('ブラウザの「戻る」を押す', async function (this: HirobaWorld) {
  await this.page.goBack()
})

// ---- ヘッダー ----

When('ヘッダーの {string} を押す', async function (this: HirobaWorld, name: string) {
  await this.page.locator('header').getByRole('link', { name, exact: true }).click()
})

Then('ヘッダーの {string} が選ばれている', async function (this: HirobaWorld, name: string) {
  await expect(this.page.locator('header nav').getByRole('link', { name, exact: true })).toHaveClass(/active/)
})

Then('ヘッダーで選ばれているのは {string} だけである', async function (this: HirobaWorld, name: string) {
  await expect(this.page.locator('header nav a.active')).toHaveText([name])
})

Then('ヘッダーではどれも選ばれていない', async function (this: HirobaWorld) {
  await expect(this.page.locator('header nav a')).toHaveCount(3)
  await expect(this.page.locator('header nav a.active')).toHaveCount(0)
})

Then('ヘッダーに {string} と表示されている', async function (this: HirobaWorld, text: string) {
  await expect(this.page.locator('header')).toContainText(text)
})

Then('ヘッダーは表示されていない', async function (this: HirobaWorld) {
  await expect(this.page.locator('header')).toHaveCount(0)
})

// ---- 表示されている画面 ----

Then('タイムラインが表示されている', async function (this: HirobaWorld) {
  await expect(this.page).toHaveURL(`${BASE_URL}/`)
  await expect(this.page.getByRole('link', { name: 'タイムライン', exact: true })).toHaveClass(/active/)
})

Then('さがす画面が表示されている', async function (this: HirobaWorld) {
  await expect(this.page).toHaveURL(`${BASE_URL}/explore`)
  await expect(this.page.getByRole('heading', { name: 'ペットをさがす', exact: true })).toBeVisible()
})

Then('うちの子画面が表示されている', async function (this: HirobaWorld) {
  await expect(this.page).toHaveURL(`${BASE_URL}/me/pets`)
  await expect(this.page.getByRole('heading', { name: 'うちの子', exact: true })).toBeVisible()
})

Then('{string} のページが表示されている', async function (this: HirobaWorld, name: string) {
  // 保存や登録の直後は、画面が移るまで新しい名前で検索できないので、先に画面の移動を待つ
  await expect(this.page).toHaveURL(new RegExp(`^${escape(BASE_URL)}/pets/\\d+$`))
  await expect(this.page.locator('section.profile h1')).toContainText(name)
  await expect(this.page).toHaveURL(`${BASE_URL}/pets/${await this.petId(name)}`)
})

Then('うちの子の登録画面が表示されている', async function (this: HirobaWorld) {
  await expect(this.page).toHaveURL(`${BASE_URL}/pets/new`)
  await expect(this.page.getByRole('heading', { name: 'うちの子を登録', exact: true })).toBeVisible()
})

Then('{string} の編集画面が表示されている', async function (this: HirobaWorld, name: string) {
  await expect(this.page).toHaveURL(`${BASE_URL}/pets/${await this.petId(name)}/edit`)
  await expect(this.page.getByRole('heading', { name: `${name}のプロフィールを編集`, exact: true })).toBeVisible()
})

Then('投稿 {string} の画面が表示されている', async function (this: HirobaWorld, caption: string) {
  await expect(this.page).toHaveURL(`${BASE_URL}/posts/${await this.postId(caption)}`)
  await expect(this.page.getByRole('heading', { name: 'コメント', exact: true })).toBeVisible()
  await expect(this.postCard(caption)).toBeVisible()
})

Then('URL は {string} のままである', async function (this: HirobaWorld, path: string) {
  await expect(this.page).toHaveURL(new RegExp(`^${escape(BASE_URL + path)}$`))
})

// ---- ボタン・リンク・文言 ----

When('{string} ボタンを押す', async function (this: HirobaWorld, name: string) {
  await this.page.getByRole('button', { name, exact: true }).click()
})

When('{string} リンクを押す', async function (this: HirobaWorld, name: string) {
  await this.page.locator('main, .auth-page').getByRole('link', { name, exact: true }).first().click()
})

Then('{string} と表示されている', async function (this: HirobaWorld, text: string) {
  await expect(this.page.getByText(text).first()).toBeVisible()
})

Then('{string} とは表示されていない', async function (this: HirobaWorld, text: string) {
  await expect(this.page.getByText(text)).toHaveCount(0)
})

Then('見出し {string} が表示されている', async function (this: HirobaWorld, name: string) {
  await expect(this.page.getByRole('heading', { name, exact: true })).toBeVisible()
})

Then('{string} ボタンが表示されている', async function (this: HirobaWorld, name: string) {
  await expect(this.page.getByRole('button', { name, exact: true })).toBeVisible()
})

Then('{string} ボタンは表示されていない', async function (this: HirobaWorld, name: string) {
  await expect(this.page.getByRole('button', { name, exact: true })).toHaveCount(0)
})

Then('{string} ボタンは押せない', async function (this: HirobaWorld, name: string) {
  await expect(this.page.getByRole('button', { name, exact: true })).toBeDisabled()
})

Then('{string} ボタンは押せる', async function (this: HirobaWorld, name: string) {
  await expect(this.page.getByRole('button', { name, exact: true })).toBeEnabled()
})

Then('{string} リンクが表示されている', async function (this: HirobaWorld, name: string) {
  await expect(this.page.locator('main, .auth-page').getByRole('link', { name, exact: true }).first()).toBeVisible()
})

Then('{string} リンクは表示されていない', async function (this: HirobaWorld, name: string) {
  await expect(this.page.locator('main, .auth-page').getByRole('link', { name, exact: true })).toHaveCount(0)
})
