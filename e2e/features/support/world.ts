import { readFileSync } from 'node:fs'
import { setWorldConstructor, World, type IWorldOptions } from '@cucumber/cucumber'
import { request, type APIRequestContext, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { fixture } from './step'

export const BASE_URL = process.env.BASE_URL ?? 'http://localhost:15173'

/** サンプルデータのアカウント（パスワードはすべて password123） */
export const ACCOUNTS: Record<string, string> = {
  はな: 'hana@example.com',
  たろう: 'taro@example.com',
  ゆき: 'yuki@example.com',
}
export const PASSWORD = 'password123'

export interface PetJson {
  id: number
  name: string
  species: 'DOG' | 'CAT' | 'OTHER'
  bio: string | null
  birthday: { year: number | null; month: number; day: number } | null
  birthdayPublic: boolean
  memorial: boolean
}

interface PostJson {
  id: number
  caption: string | null
}

/** シナリオごとに作られる。ブラウザのコンテキスト（Cookie など）もシナリオごとに分かれる */
export class HirobaWorld extends World {
  context!: BrowserContext
  page!: Page
  /** 名前 → メールアドレス。サンプルの飼い主と、シナリオの中で登録した飼い主 */
  users: Record<string, string> = { ...ACCOUNTS }
  /** 画面とは別に、データの準備に使う API の接続（飼い主ごと） */
  private apis = new Map<string, APIRequestContext>()

  constructor(options: IWorldOptions) {
    super(options)
  }

  async open(path: string) {
    await this.page.goto(BASE_URL + path)
  }

  email(name: string): string {
    const email = this.users[name]
    if (!email) throw new Error(`飼い主が見つかりません：${name}`)
    return email
  }

  /** 画面を通さず API でログインする（Cookie はブラウザと共有される） */
  async loginByApi(email: string, password = PASSWORD) {
    const res = await this.context.request.post(`${BASE_URL}/api/auth/login`, { data: { email, password } })
    if (!res.ok()) throw new Error(`ログインできませんでした：${email}（${res.status()}）${await res.text()}`)
  }

  async registerByApi(displayName: string, email: string, password = PASSWORD) {
    const res = await this.context.request.post(`${BASE_URL}/api/auth/register`, {
      data: { displayName, email, password },
    })
    if (!res.ok()) throw new Error(`登録できませんでした：${email}（${res.status()}）`)
    this.users[displayName] = email
  }

  /** 新しい飼い主を、画面とは別の接続で登録する */
  async registerUserByApi(displayName: string) {
    const email = `owner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
    const api = await request.newContext({ baseURL: BASE_URL })
    const res = await api.post('/api/auth/register', { data: { displayName, email, password: PASSWORD } })
    if (!res.ok()) throw new Error(`登録できませんでした：${displayName}（${res.status()}）`)
    this.users[displayName] = email
    this.apis.set(displayName, api)
  }

  /** 飼い主としてログインした、画面とは別の API の接続を返す（データの準備用） */
  async apiAs(name: string): Promise<APIRequestContext> {
    const existing = this.apis.get(name)
    if (existing) return existing
    const api = await request.newContext({ baseURL: BASE_URL })
    const res = await api.post('/api/auth/login', { data: { email: this.email(name), password: PASSWORD } })
    if (!res.ok()) throw new Error(`ログインできませんでした：${name}（${res.status()}）`)
    this.apis.set(name, api)
    return api
  }

  /** アプリの「今」をずらしたか。ずらしたら、シナリオの終わりに戻す */
  private clockChanged = false

  /** アプリの「今」を指定する（バックエンドのテスト用 API。サーバー全体の時計が変わる） */
  async setNow(now: string) {
    this.clockChanged = true
    const api = await this.apiAs('はな')
    const res = await api.put('/api/test/clock', { data: { now } })
    if (!res.ok()) throw new Error(`「今」を指定できませんでした：${now}（${res.status()}）${await res.text()}`)
  }

  /** ずらした「今」をシステムの時刻に戻す。ほかのシナリオに持ち越さないよう、シナリオの終わりに呼ぶ */
  async resetClock() {
    if (!this.clockChanged) return
    const api = await this.apiAs('はな')
    const res = await api.delete('/api/test/clock')
    if (!res.ok()) throw new Error(`「今」を戻せませんでした（${res.status()}）`)
    this.clockChanged = false
  }

  async disposeApis() {
    for (const api of this.apis.values()) await api.dispose()
    this.apis.clear()
  }

  /** ペットの名前からペットを調べる */
  async pet(name: string): Promise<PetJson> {
    const api = await this.apiAs('はな')
    const res = await api.get(`/api/pets?q=${encodeURIComponent(name)}`)
    const pets = (await res.json()) as PetJson[]
    const pet = pets.find((p) => p.name === name)
    if (!pet) throw new Error(`ペットが見つかりません：${name}`)
    return pet
  }

  async petId(name: string): Promise<number> {
    return (await this.pet(name)).id
  }

  /** ひとことから投稿の id を調べる（すべてのペットの投稿から探す）。完全に一致するものがなければ前方一致で探す */
  async postId(caption: string): Promise<number> {
    const api = await this.apiAs('はな')
    const pets = (await (await api.get('/api/pets?q=')).json()) as PetJson[]
    for (const pet of pets) {
      for (let page = 0; ; page++) {
        const res = await api.get(`/api/pets/${pet.id}/posts?page=${page}`)
        const posts = (await res.json()) as PostJson[]
        const post = posts.find((p) => p.caption === caption) ?? posts.find((p) => p.caption?.startsWith(caption))
        if (post) return post.id
        if (posts.length === 0) break
      }
    }
    throw new Error(`投稿が見つかりません：${caption}`)
  }

  /** 飼い主として、ペットの写真を API で投稿する */
  async createPostByApi(owner: string, petName: string, caption: string) {
    const api = await this.apiAs(owner)
    const res = await api.post('/api/posts', {
      multipart: {
        petId: String(await this.petId(petName)),
        caption,
        image: { name: 'pet.png', mimeType: 'image/png', buffer: readFileSync(fixture('pet.png')) },
      },
    })
    if (!res.ok()) throw new Error(`投稿できませんでした：${caption}（${res.status()}）${await res.text()}`)
  }

  /** ひとことで投稿カードを探す */
  postCard(caption: string): Locator {
    return this.page.locator('article.post-card').filter({
      has: this.page.locator('.caption', { hasText: caption }),
    })
  }

  /** 一覧（さがす・うちの子）のペットを、名前で探す */
  petItem(name: string, list?: Locator): Locator {
    return (list ?? this.page).locator('li.pet-item').filter({
      has: this.page.locator('strong').getByText(name, { exact: true }),
    })
  }

  /**
   * ラベルの文字で入力欄を探す。ラベルがなければプレースホルダーで探す。
   * セレクトボックスは選択肢の文字が、テキストエリアは入力内容が名前に含まれる（例「種類犬猫その他」）ので、ラベルの前方一致でも探す
   */
  field(label: string): Locator {
    const startsWith = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    return this.page
      .getByLabel(label, { exact: true })
      .or(this.page.getByPlaceholder(label, { exact: true }))
      .or(this.page.getByRole('combobox', { name: startsWith }))
      .or(this.page.getByRole('textbox', { name: startsWith }))
  }
}

setWorldConstructor(HirobaWorld)
