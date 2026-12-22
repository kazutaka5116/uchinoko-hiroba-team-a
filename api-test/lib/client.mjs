// API を呼び出し、レスポンスが docs/openapi.yaml に合っているかを確かめるクライアント
import assert from 'node:assert/strict'
import { findTemplate, spec, validate } from './spec.mjs'

export const BASE = process.env.API_BASE ?? 'http://localhost:18082'

/** テスト中に実際に返ってきた (メソッド, パス, ステータス)。網羅の確認に使う */
export const observed = new Set()

/** セッション Cookie を覚えておく利用者 */
export class Client {
  constructor(name = 'anonymous') {
    this.name = name
    this.cookie = null
  }

  /**
   * リクエストを送り、レスポンスを仕様書と照らし合わせる。
   * - ステータスが、その操作の responses に書かれているか
   * - 本文なしと書かれていれば、本文が空か
   * - Content-Type が書かれた media type のどれかか
   * - JSON なら、スキーマに合っているか（仕様書にないフィールドもエラーにする）
   */
  async call(method, url, { json, form, headers = {}, expect } = {}) {
    const init = { method, headers: { 'Accept-Language': 'ja', ...headers }, redirect: 'manual' }
    if (this.cookie) init.headers.Cookie = this.cookie
    if (json !== undefined) {
      init.headers['Content-Type'] = 'application/json'
      init.body = typeof json === 'string' ? json : JSON.stringify(json)
    }
    if (form) init.body = form
    const res = await fetch(BASE + url, init)
    const setCookie = res.headers.get('set-cookie')
    const session = setCookie?.match(/JSESSIONID=[^;]+/)
    if (session && res.ok) this.cookie = session[0]

    const path = url.split('?')[0]
    const template = findTemplate(path)
    assert.ok(template, `${method} ${path} は仕様書に載っていない`)
    const op = spec.paths[template][method.toLowerCase()]
    assert.ok(op, `${method} ${template} は仕様書に載っていない`)

    const status = String(res.status)
    const text = method === 'HEAD' ? '' : await res.text()
    const where = `${method} ${url} → ${status} ${text.slice(0, 300)}`
    if (expect !== undefined) assert.equal(res.status, expect, `ステータスが想定と違う: ${where}`)

    const documented = op.responses[status]
    assert.ok(documented, `ステータス ${status} が仕様書の ${method} ${template} に書かれていない: ${where}`)
    observed.add(`${method} ${template} ${status}`)

    const result = { status: res.status, headers: res.headers, text, body: undefined, documented, template }
    if (!documented.content) {
      assert.equal(text, '', `仕様書では本文なしだが本文がある: ${where}`)
      return result
    }
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    const media = documented.content[type]
    assert.ok(media, `Content-Type ${type} が仕様書に書かれていない（${Object.keys(documented.content)}）: ${where}`)
    if (type === 'application/json') {
      result.body = JSON.parse(text)
      const errors = validate(media.schema, result.body)
      assert.deepEqual(errors, [], `スキーマに合わない: ${where}`)
    }
    result.media = media
    return result
  }

  get(url, opts) { return this.call('GET', url, opts) }
  post(url, opts) { return this.call('POST', url, opts) }
  put(url, opts) { return this.call('PUT', url, opts) }
  delete(url, opts) { return this.call('DELETE', url, opts) }

  async login(email, password = 'password123') {
    await this.post('/api/auth/login', { json: { email, password }, expect: 200 })
    return this
  }
}

/** 名前を付けて、ログイン済みの利用者を作る */
export async function loggedIn(email) {
  return new Client(email).login(email)
}

/**
 * actual が example と一致するかを確かめる。ignore に挙げたキーは、どの深さでも比べない。
 * 配列は順番も含めて比べる。
 */
export function assertMatchesExample(actual, example, { ignore = [], message = '' } = {}) {
  const strip = (v) => {
    if (Array.isArray(v)) return v.map(strip)
    if (v === null || typeof v !== 'object') return v
    return Object.fromEntries(Object.entries(v).filter(([k]) => !ignore.includes(k)).map(([k, x]) => [k, strip(x)]))
  }
  assert.deepEqual(strip(actual), strip(example), `具体例と一致しない ${message}`)
}

/** 最小の画像ファイル（中身は確認されないので、形式は Content-Type で決まる） */
export function imageForm(fields = {}, { type = 'image/png', size, filename = 'a.png', field = 'image' } = {}) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v))
  if (type !== null) {
    const bytes = size === undefined ? PNG_1PX : new Uint8Array(size)
    form.append(field, new Blob([bytes], { type }), filename)
  }
  return form
}

const PNG_1PX = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
)
