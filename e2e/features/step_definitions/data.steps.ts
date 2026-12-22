// データの準備（画面を通さず API で行う）と、API で見たデータの状態の確認
import { Given, Then, type DataTable } from '@cucumber/cucumber'
import { expect } from '@playwright/test'
import type { HirobaWorld, PetJson } from '../support/world'

const SPECIES: Record<string, PetJson['species']> = { 犬: 'DOG', 猫: 'CAT', その他: 'OTHER' }
const toNumberOrNull = (v: string | undefined) => (v === undefined || v === '' ? null : Number(v))
const toBool = (v: string) => v === 'する' || v === 'はい'

/** 表（項目 | 値）を、ペットの登録・更新の内容にする。表にない項目は base の値を使う */
function petInput(table: DataTable, base?: PetJson) {
  const t = table.rowsHash()
  const has = (k: string) => k in t
  return {
    name: has('名前') ? t['名前'] : (base?.name ?? ''),
    species: has('種類') ? SPECIES[t['種類']] : (base?.species ?? 'DOG'),
    bio: has('自己紹介') ? t['自己紹介'] : (base?.bio ?? null),
    birthYear: has('誕生年') ? toNumberOrNull(t['誕生年']) : (base?.birthday?.year ?? null),
    birthMonth: has('誕生月') ? toNumberOrNull(t['誕生月']) : (base?.birthday?.month ?? null),
    birthDay: has('誕生日') ? toNumberOrNull(t['誕生日']) : (base?.birthday?.day ?? null),
    birthdayPublic: has('誕生日を公開') ? toBool(t['誕生日を公開']) : (base?.birthdayPublic ?? true),
    memorial: has('メモリアル') ? toBool(t['メモリアル']) : (base?.memorial ?? false),
  }
}

Given('新しい飼い主 {string} がいる', async function (this: HirobaWorld, name: string) {
  await this.registerUserByApi(name)
})

Given('{string} が次のペットを登録している:', async function (this: HirobaWorld, owner: string, table: DataTable) {
  const api = await this.apiAs(owner)
  const res = await api.post('/api/pets', { data: petInput(table) })
  expect(res.status(), await res.text()).toBe(201)
})

Given(
  '{string} が {string} のプロフィールを次の内容にしている:',
  async function (this: HirobaWorld, owner: string, petName: string, table: DataTable) {
    const api = await this.apiAs(owner)
    const pet = (await (await api.get(`/api/pets/${await this.petId(petName)}`)).json()) as PetJson
    const res = await api.put(`/api/pets/${pet.id}`, { data: petInput(table, pet) })
    expect(res.status(), await res.text()).toBe(200)
  },
)

Given(
  '{string} が {string} として {string} と投稿している',
  async function (this: HirobaWorld, owner: string, petName: string, caption: string) {
    await this.createPostByApi(owner, petName, caption)
  },
)

Given(
  '{string} が {string} として {int} 件投稿している',
  async function (this: HirobaWorld, owner: string, petName: string, count: number) {
    for (let i = 1; i <= count; i++) await this.createPostByApi(owner, petName, `${petName}の追加の投稿 ${i}`)
  },
)

Given('{string} が {string} をフォローしている', async function (this: HirobaWorld, user: string, petName: string) {
  const api = await this.apiAs(user)
  const res = await api.put(`/api/pets/${await this.petId(petName)}/follow`)
  expect(res.status()).toBe(204)
})

Given('{string} が {string} をフォローしていない', async function (this: HirobaWorld, user: string, petName: string) {
  const api = await this.apiAs(user)
  const res = await api.delete(`/api/pets/${await this.petId(petName)}/follow`)
  expect(res.status()).toBe(204)
})

Given('{string} が投稿 {string} にいいねしている', async function (this: HirobaWorld, user: string, caption: string) {
  const api = await this.apiAs(user)
  const res = await api.put(`/api/posts/${await this.postId(caption)}/like`)
  expect(res.status()).toBe(204)
})

Given(
  '{string} が投稿 {string} に {string} とコメントしている',
  async function (this: HirobaWorld, user: string, caption: string, body: string) {
    const api = await this.apiAs(user)
    const res = await api.post(`/api/posts/${await this.postId(caption)}/comments`, { data: { body } })
    expect(res.status()).toBe(201)
  },
)

Then('{string} というペットは登録されていない', async function (this: HirobaWorld, name: string) {
  const api = await this.apiAs('はな')
  const pets = (await (await api.get(`/api/pets?q=${encodeURIComponent(name)}`)).json()) as PetJson[]
  expect(pets.filter((p) => p.name === name)).toEqual([])
})

Then('{string} の名前は変わっていない', async function (this: HirobaWorld, name: string) {
  await this.pet(name)
})
