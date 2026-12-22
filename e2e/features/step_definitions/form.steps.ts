// 入力欄の操作と確認（ラベルかプレースホルダーで入力欄を探す）
import { Then, When } from '@cucumber/cucumber'
import { expect } from '@playwright/test'
import { fixture } from '../support/step'
import type { HirobaWorld } from '../support/world'

When('{string} に {string} と入力する', async function (this: HirobaWorld, label: string, value: string) {
  await this.field(label).fill(value)
})

When('{string} を空にする', async function (this: HirobaWorld, label: string) {
  await this.field(label).fill('')
})

/** 境界値の確認用。全角の「あ」を指定した文字数だけ、1文字ずつキーボードで入力する */
When('{string} に {int} 文字入力する', async function (this: HirobaWorld, label: string, count: number) {
  const field = this.field(label)
  await field.fill('あ'.repeat(Math.max(count - 1, 0)))
  if (count > 0) await field.press('End')
  if (count > 0) await field.pressSequentially('あ')
})

Then('{string} の入力内容は {int} 文字になっている', async function (this: HirobaWorld, label: string, count: number) {
  await expect(this.field(label)).toHaveValue('あ'.repeat(count))
})

Then('{string} の入力内容は {string} になっている', async function (this: HirobaWorld, label: string, value: string) {
  await expect(this.field(label)).toHaveValue(value)
})

Then('{string} は空になっている', async function (this: HirobaWorld, label: string) {
  await expect(this.field(label)).toHaveValue('')
})

Then('{string} はブラウザの入力チェックで正しくないと判定される', async function (this: HirobaWorld, label: string) {
  await expect.poll(() => this.field(label).evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false)
})

Then('{string} はブラウザの入力チェックで正しいと判定される', async function (this: HirobaWorld, label: string) {
  await expect.poll(() => this.field(label).evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(true)
})

When('{string} で {string} を選ぶ', async function (this: HirobaWorld, label: string, option: string) {
  await this.field(label).selectOption({ label: option })
})

Then('{string} で {string} が選ばれている', async function (this: HirobaWorld, label: string, option: string) {
  await expect(this.field(label).locator('option:checked')).toHaveText(option)
})

Then('{string} の選択肢は {string} である', async function (this: HirobaWorld, label: string, options: string) {
  await expect(this.field(label).locator('option')).toHaveText(options.split('・'))
})

When('{string} にチェックを入れる', async function (this: HirobaWorld, label: string) {
  await this.field(label).check()
})

When('{string} のチェックを外す', async function (this: HirobaWorld, label: string) {
  await this.field(label).uncheck()
})

Then('{string} にチェックが入っている', async function (this: HirobaWorld, label: string) {
  await expect(this.field(label)).toBeChecked()
})

Then('{string} にチェックが入っていない', async function (this: HirobaWorld, label: string) {
  await expect(this.field(label)).not.toBeChecked()
})

/** 写真の選択欄は見えないので、ラベルの中のファイル入力に直接ファイルを渡す */
When('{string} でファイル {string} を選ぶ', async function (this: HirobaWorld, label: string, file: string) {
  await this.page
    .locator('label.file-label', { hasText: label })
    .locator('input[type=file]')
    .setInputFiles(fixture(file))
})
