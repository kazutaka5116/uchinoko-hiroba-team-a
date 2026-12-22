// 投稿カード（タイムライン・投稿画面）、投稿フォーム、コメント
import { Then, When, type DataTable } from '@cucumber/cucumber'
import { expect } from '@playwright/test'
import { fixture } from '../support/step'
import type { HirobaWorld } from '../support/world'

// ---- 投稿カード ----

Then('投稿 {string} が表示されている', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption)).toBeVisible()
})

Then('投稿 {string} は表示されていない', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption)).toHaveCount(0)
})

Then('投稿が {int} 件表示されている', async function (this: HirobaWorld, count: number) {
  await expect(this.page.locator('article.post-card')).toHaveCount(count)
})

Then('投稿は次の順に並んでいる:', async function (this: HirobaWorld, table: DataTable) {
  const expected = table.raw().map((row) => row[0])
  await expect(this.page.locator('article.post-card .caption')).toHaveText(expected)
})

Then('先頭の投稿は {string} である', async function (this: HirobaWorld, caption: string) {
  await expect(this.page.locator('article.post-card').first().locator('.caption')).toHaveText(caption)
})

Then(
  '投稿 {string} のいいねは {int} 件になっている',
  async function (this: HirobaWorld, caption: string, count: number) {
    await expect(this.postCard(caption).getByRole('button', { name: 'いいね' })).toHaveText(String(count))
  },
)

Then('投稿 {string} はいいね済みになっている', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('button', { name: 'いいね' })).toHaveAttribute('aria-pressed', 'true')
})

Then('投稿 {string} はいいねしていない状態になっている', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('button', { name: 'いいね' })).toHaveAttribute('aria-pressed', 'false')
})

When('投稿 {string} のいいねを押す', async function (this: HirobaWorld, caption: string) {
  const button = this.postCard(caption).getByRole('button', { name: 'いいね' })
  const before = await button.getAttribute('aria-pressed')
  await button.click()
  await expect(button).not.toHaveAttribute('aria-pressed', before ?? '')
})

Then(
  '投稿 {string} のコメントは {int} 件になっている',
  async function (this: HirobaWorld, caption: string, count: number) {
    await expect(this.postCard(caption).getByRole('link', { name: 'コメント' })).toHaveText(String(count))
  },
)

When('投稿 {string} のコメント数を押す', async function (this: HirobaWorld, caption: string) {
  await this.postCard(caption).getByRole('link', { name: 'コメント' }).click()
})

When('投稿 {string} の写真を押す', async function (this: HirobaWorld, caption: string) {
  await this.postCard(caption).locator('img.post-image').click()
})

When('投稿 {string} のペット名を押す', async function (this: HirobaWorld, caption: string) {
  await this.postCard(caption).locator('a.post-pet').click()
})

Then(
  '投稿 {string} のペット名は {string} になっている',
  async function (this: HirobaWorld, caption: string, name: string) {
    await expect(this.postCard(caption).locator('a.post-pet strong')).toHaveText(name)
  },
)

Then('投稿 {string} に削除ボタンが表示されている', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('button', { name: '削除', exact: true })).toBeVisible()
})

Then('投稿 {string} に削除ボタンは表示されていない', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('button', { name: '削除', exact: true })).toHaveCount(0)
})

When('投稿 {string} を削除する', async function (this: HirobaWorld, caption: string) {
  await this.postCard(caption).getByRole('button', { name: '削除', exact: true }).click()
})

Then('投稿 {string} に虹の橋の印が表示されている', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('img', { name: 'メモリアルアカウント' })).toBeVisible()
})

Then('投稿 {string} に虹の橋の印は表示されていない', async function (this: HirobaWorld, caption: string) {
  await expect(this.postCard(caption).getByRole('img', { name: 'メモリアルアカウント' })).toHaveCount(0)
})

// ---- 投稿フォーム（タイムライン） ----

When(
  '{string} として写真 {string} とひとこと {string} を投稿する',
  async function (this: HirobaWorld, petName: string, file: string, caption: string) {
    await this.field('だれとして投稿？').selectOption({ label: petName })
    await this.page
      .locator('label.file-label', { hasText: '写真を選ぶ' })
      .locator('input[type=file]')
      .setInputFiles(fixture(file))
    await this.field('ひとこと（任意）').fill(caption)
    await this.page.getByRole('button', { name: '投稿する', exact: true }).click()
  },
)

When('写真を選ばずにひとこと {string} を投稿する', async function (this: HirobaWorld, caption: string) {
  await this.field('ひとこと（任意）').fill(caption)
  await this.page.getByRole('button', { name: '投稿する', exact: true }).click()
})

Then('投稿フォームが表示されている', async function (this: HirobaWorld) {
  await expect(this.page.locator('form.composer')).toBeVisible()
})

Then('投稿フォームは表示されていない', async function (this: HirobaWorld) {
  await expect(this.page.locator('form.composer')).toHaveCount(0)
})

Then('選んだ写真のプレビューが表示されている', async function (this: HirobaWorld) {
  await expect(this.page.getByRole('img', { name: '選んだ写真' })).toBeVisible()
})

Then('選んだ写真のプレビューは表示されていない', async function (this: HirobaWorld) {
  await expect(this.page.getByRole('img', { name: '選んだ写真' })).toHaveCount(0)
})

// ---- コメント（投稿画面） ----

Then('コメントは次の順に並んでいる:', async function (this: HirobaWorld, table: DataTable) {
  const rows = table.hashes()
  const items = this.page.locator('li.comment')
  await expect(items).toHaveCount(rows.length)
  for (const [i, row] of rows.entries()) {
    await expect(items.nth(i).locator('strong')).toHaveText(row['名前'])
    await expect(items.nth(i).locator('p')).toHaveText(row['コメント'])
  }
})

When('コメント欄に {string} と入力して送信する', async function (this: HirobaWorld, body: string) {
  await this.field('コメントを書く').fill(body)
  await this.page.getByRole('button', { name: '送信', exact: true }).click()
})

function comment(world: HirobaWorld, body: string) {
  return world.page.locator('li.comment').filter({ has: world.page.locator('p').getByText(body, { exact: true }) })
}

Then('コメント {string} に削除ボタンが表示されている', async function (this: HirobaWorld, body: string) {
  await expect(comment(this, body).getByRole('button', { name: '削除', exact: true })).toBeVisible()
})

Then('コメント {string} に削除ボタンは表示されていない', async function (this: HirobaWorld, body: string) {
  await expect(comment(this, body)).toBeVisible()
  await expect(comment(this, body).getByRole('button', { name: '削除', exact: true })).toHaveCount(0)
})

When('コメント {string} を削除する', async function (this: HirobaWorld, body: string) {
  await comment(this, body).getByRole('button', { name: '削除', exact: true }).click()
})

Then('コメント {string} は表示されていない', async function (this: HirobaWorld, body: string) {
  await expect(comment(this, body)).toHaveCount(0)
})
