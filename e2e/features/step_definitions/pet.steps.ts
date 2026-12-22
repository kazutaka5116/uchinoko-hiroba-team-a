// ペットの一覧（さがす・うちの子）と、ペットのページ
import { defineParameterType, Then, When, type DataTable } from '@cucumber/cucumber'
import { expect, type Locator } from '@playwright/test'
import type { HirobaWorld } from '../support/world'

/** ステップの中の一覧の名前。ほかのステップ（「ヘッダーの…」など）と取り違えないよう、決まった名前だけを受け付ける */
defineParameterType({ name: '一覧', regexp: /ペットの一覧|うちの子の一覧|フォロー中の子の一覧/ })

/** 一覧の場所。うちの子画面には「うちの子」と「フォロー中の子」の2つの一覧がある */
function list(world: HirobaWorld, where: string): Locator {
  const lists = world.page.locator('ul.pet-list')
  switch (where) {
    case 'ペットの一覧':
    case 'うちの子の一覧':
      return lists.first()
    case 'フォロー中の子の一覧':
      return lists.nth(1)
    default:
      throw new Error(`一覧の名前が違います：${where}`)
  }
}

const names = (l: Locator) => l.locator('li.pet-item .pet-item-main strong')

// ---- 一覧 ----

Then('{一覧}は次の順に並んでいる:', async function (this: HirobaWorld, where: string, table: DataTable) {
  await expect(names(list(this, where))).toHaveText(table.raw().map((r) => r[0]))
})

Then(
  '{一覧}には次のペットだけが表示されている（順不同）:',
  async function (this: HirobaWorld, where: string, table: DataTable) {
    const expected = table.raw().map((r) => r[0])
    await expect(names(list(this, where))).toHaveCount(expected.length)
    await expect
      .poll(async () => (await names(list(this, where)).allTextContents()).sort())
      .toEqual([...expected].sort())
  },
)

Then('{一覧}は空である', async function (this: HirobaWorld, where: string) {
  await expect(list(this, where).locator('li.pet-item')).toHaveCount(0)
})

Then('{一覧}に {string} は表示されていない', async function (this: HirobaWorld, where: string, name: string) {
  await expect(this.petItem(name, list(this, where))).toHaveCount(0)
})

When('{一覧}の {string} を押す', async function (this: HirobaWorld, where: string, name: string) {
  await this.petItem(name, list(this, where)).locator('.pet-item-main').click()
})

When(
  '{一覧}の {string} の {string} ボタンを押す',
  async function (this: HirobaWorld, where: string, name: string, button: string) {
    await this.petItem(name, list(this, where)).getByRole('button', { name: button, exact: true }).click()
  },
)

Then(
  '{一覧}の {string} に {string} ボタンが表示されている',
  async function (this: HirobaWorld, where: string, name: string, button: string) {
    await expect(this.petItem(name, list(this, where)).getByRole('button', { name: button, exact: true })).toBeVisible()
  },
)

Then(
  '{一覧}の {string} にフォローのボタンは表示されていない',
  async function (this: HirobaWorld, where: string, name: string) {
    const item = this.petItem(name, list(this, where))
    await expect(item).toBeVisible()
    await expect(item.getByRole('button')).toHaveCount(0)
  },
)

Then(
  '{一覧}の {string} は {string} と表示されている',
  async function (this: HirobaWorld, where: string, name: string, text: string) {
    await expect(this.petItem(name, list(this, where))).toContainText(text)
  },
)

Then(
  '{一覧}の {string} に虹の橋のバッジが表示されている',
  async function (this: HirobaWorld, where: string, name: string) {
    await expect(this.petItem(name, list(this, where)).locator('.badge-memorial')).toHaveText('虹の橋')
  },
)

Then(
  '{一覧}の {string} に虹の橋のバッジは表示されていない',
  async function (this: HirobaWorld, where: string, name: string) {
    const item = this.petItem(name, list(this, where))
    await expect(item).toBeVisible()
    await expect(item.locator('.badge-memorial')).toHaveCount(0)
  },
)

// ---- ペットのページ ----

const profile = (world: HirobaWorld) => world.page.locator('section.profile')

Then('プロフィールの見出しは {string} である', async function (this: HirobaWorld, text: string) {
  await expect(profile(this).locator('h1')).toHaveText(text)
})

Then('プロフィールに {string} と表示されている', async function (this: HirobaWorld, text: string) {
  await expect(profile(this)).toContainText(text)
})

Then('プロフィールに {string} とは表示されていない', async function (this: HirobaWorld, text: string) {
  await expect(profile(this)).toBeVisible()
  await expect(profile(this)).not.toContainText(text)
})

Then(
  '投稿数は {int}、フォロワーは {int} 人と表示されている',
  async function (this: HirobaWorld, posts: number, followers: number) {
    await expect(profile(this).locator('.profile-stats')).toHaveText(`${posts} 投稿${followers} フォロワー`)
  },
)

Then('誕生日の欄は {string} である', async function (this: HirobaWorld, text: string) {
  await expect(profile(this).locator('p', { hasText: '誕生日：' })).toHaveText(text)
})

Then('自己紹介は表示されていない', async function (this: HirobaWorld) {
  await expect(profile(this)).toBeVisible()
  await expect(profile(this).locator('.bio')).toHaveCount(0)
})

Then('自己紹介は {string} である', async function (this: HirobaWorld, text: string) {
  await expect(profile(this).locator('.bio')).toHaveText(text)
})

Then('プロフィールに虹の橋のバッジが表示されている', async function (this: HirobaWorld) {
  await expect(profile(this).locator('.badge-memorial')).toHaveText('虹の橋')
})

Then('プロフィールに虹の橋のバッジは表示されていない', async function (this: HirobaWorld) {
  await expect(profile(this)).toBeVisible()
  await expect(profile(this).locator('.badge-memorial')).toHaveCount(0)
})

Then('プロフィール画像はアップロードした画像になっている', async function (this: HirobaWorld) {
  await expect(this.page.locator('img.avatar').first()).toHaveAttribute('src', /^\/api\/images\/[0-9a-f-]{36}\.png$/)
})

Then('プロフィール画像はサンプルの画像になっている', async function (this: HirobaWorld) {
  await expect(this.page.locator('img.avatar').first()).toHaveAttribute('src', /^\/api\/images\/seed-avatar-.*\.svg$/)
})

Then('プロフィール画像は種類のアイコンになっている', async function (this: HirobaWorld) {
  await expect(this.page.locator('.avatar-placeholder').first()).toBeVisible()
})

Then('写真が {int} 枚表示されている', async function (this: HirobaWorld, count: number) {
  await expect(this.page.locator('.grid .grid-item')).toHaveCount(count)
})

When('写真 {string} を押す', async function (this: HirobaWorld, caption: string) {
  await this.page.locator('.grid').getByRole('img', { name: caption, exact: true }).click()
})

Then('写真 {string} が表示されている', async function (this: HirobaWorld, caption: string) {
  await expect(this.page.locator('.grid').getByRole('img', { name: caption, exact: true })).toBeVisible()
})

Then('写真 {string} は表示されていない', async function (this: HirobaWorld, caption: string) {
  await expect(this.page.locator('.grid').getByRole('img', { name: caption, exact: true })).toHaveCount(0)
})
