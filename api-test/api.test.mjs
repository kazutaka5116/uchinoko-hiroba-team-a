// 実際のアプリにリクエストを送り、レスポンスが docs/openapi.yaml の型と具体例に合っているかを確かめる。
// サンプルデータだけが入った空の DB で動かす前提（run.sh が用意する）。テストは上から順に実行される。
import { before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, Client, assertMatchesExample, imageForm, loggedIn, observed } from './lib/client.mjs'
import { documentedResponses, examplesOf, spec } from './lib/spec.mjs'

/** 仕様書のレスポンス（status）またはリクエスト（'request'）の具体例を取り出す */
function example(method, path, status, name = 'example') {
  const op = spec.paths[path][method]
  const target = status === 'request' ? op.requestBody : op.responses[status]
  const media = Object.values(target.content)[0]
  const all = examplesOf(media)
  assert.ok(name in all, `${method} ${path} ${status} に具体例「${name}」がない（${Object.keys(all)}）`)
  return all[name]
}

const UPLOAD_URL = /^\/api\/images\/[0-9a-f-]{36}\.(jpg|png|gif|webp)$/

let hana, taro, yuki, anon

before(async () => {
  const res = await fetch(BASE + '/api/auth/me').catch((e) => e)
  assert.ok(!(res instanceof Error), `バックエンド（${BASE}）に接続できない`)
  // サンプルデータだけの DB で動いているかを確かめる（ほかの DB を壊さないため）
  const c = await new Client('check').login('hana@example.com')
  const timeline = await c.get('/api/timeline')
  assert.ok(
    timeline.body.length === 8 && timeline.body.every((p) => p.id <= 10),
    'サンプルデータだけの DB ではないので中止する。run.sh で起動してください',
  )
  hana = await loggedIn('hana@example.com')
  taro = await loggedIn('taro@example.com')
  yuki = await loggedIn('yuki@example.com')
  anon = new Client()
})

describe('サンプルデータを読むだけの API（具体例と比べる）', () => {
  test('GET /api/auth/me', async () => {
    const r = await hana.get('/api/auth/me', { expect: 200 })
    assertMatchesExample(r.body, example('get', '/api/auth/me', '200'))
  })

  test('GET /api/pets?q=ポ（飼い主以外）', async () => {
    const r = await taro.get(`/api/pets?q=${encodeURIComponent('ポ')}`, { expect: 200 })
    assertMatchesExample(r.body, example('get', '/api/pets', '200'))
  })

  test('GET /api/pets（q なしは全件、新しい順）', async () => {
    const r = await taro.get('/api/pets', { expect: 200 })
    assert.deepEqual(r.body.map((p) => p.id), [5, 4, 3, 2, 1])
  })

  test('GET /api/pets/{id}（飼い主以外）', async () => {
    const r = await taro.get('/api/pets/1', { expect: 200 })
    assertMatchesExample(r.body, example('get', '/api/pets/{id}', '200', '飼い主以外が見た場合'))
  })

  test('GET /api/me/pets', async () => {
    const r = await hana.get('/api/me/pets', { expect: 200 })
    assert.deepEqual(r.body.map((p) => p.name), ['ポチ', 'ミケ'], '登録が古い順')
    assertMatchesExample(r.body.slice(0, 1), example('get', '/api/me/pets', '200'))
  })

  test('GET /api/me/following', async () => {
    const r = await hana.get('/api/me/following', { expect: 200 })
    const [ex] = example('get', '/api/me/following', '200')
    assert.deepEqual(r.body.map((p) => p.id).sort(), [3, 4])
    assertMatchesExample(r.body.find((p) => p.id === ex.id), ex)
  })

  test('GET /api/timeline', async () => {
    const r = await hana.get('/api/timeline', { expect: 200 })
    const [ex] = example('get', '/api/timeline', '200')
    const times = r.body.map((p) => p.createdAt)
    assert.deepEqual(times, [...times].sort().reverse(), '新しい順')
    assertMatchesExample(r.body.find((p) => p.id === ex.id), ex, { ignore: ['createdAt'] })
  })

  test('GET /api/timeline?page=-1 は page=0 と同じ', async () => {
    const a = await hana.get('/api/timeline?page=0', { expect: 200 })
    const b = await hana.get('/api/timeline?page=-1', { expect: 200 })
    assert.deepEqual(b.body, a.body)
  })

  test('GET /api/pets/{petId}/posts', async () => {
    const r = await hana.get('/api/pets/1/posts', { expect: 200 })
    const [ex] = example('get', '/api/pets/{petId}/posts', '200')
    assert.deepEqual(r.body.map((p) => p.id), [2, 1])
    assertMatchesExample(r.body.find((p) => p.id === ex.id), ex, { ignore: ['createdAt'] })
  })

  test('GET /api/posts/{id}（自分のペット・ほかの人のペット）', async () => {
    const mine = await hana.get('/api/posts/1', { expect: 200 })
    assertMatchesExample(mine.body, example('get', '/api/posts/{id}', '200', '自分のペットの投稿'), {
      ignore: ['createdAt'],
    })
    const others = await hana.get('/api/posts/5', { expect: 200 })
    assertMatchesExample(others.body, example('get', '/api/posts/{id}', '200', 'ほかの人のペットの投稿'), {
      ignore: ['createdAt'],
    })
  })

  test('GET /api/posts/{id}/comments', async () => {
    const r = await hana.get('/api/posts/1/comments', { expect: 200 })
    assertMatchesExample(r.body, example('get', '/api/posts/{id}/comments', '200'), { ignore: ['createdAt'] })
  })

  test('GET /api/images/{key}（サンプル画像、ログイン不要）', async () => {
    const r = await anon.get('/api/images/seed-avatar-pochi.svg', { expect: 200 })
    assert.equal(r.headers.get('content-type'), 'image/svg+xml')
    assert.equal(
      r.headers.get('cache-control'),
      spec.paths['/api/images/{key}'].get.responses['200'].headers['Cache-Control'].example,
    )
    assert.match(r.text, /<svg/)
  })
})

describe('認証', () => {
  test('POST /api/auth/register（具体例どおりに登録すると、具体例どおりのレスポンス）', async () => {
    const c = new Client()
    const r = await c.post('/api/auth/register', { json: example('post', '/api/auth/register', 'request'), expect: 201 })
    assertMatchesExample(r.body, example('post', '/api/auth/register', '201'))
    assert.match(r.headers.get('set-cookie'), /JSESSIONID=[^;]+; Path=\/; HttpOnly; SameSite=Lax/)
    const me = await c.get('/api/auth/me', { expect: 200 })
    assert.deepEqual(me.body, r.body, '登録後はそのままログイン状態')
  })

  test('POST /api/auth/register 400（入力の誤り）', async () => {
    const r = await anon.post('/api/auth/register', {
      json: { email: 'bad', password: 'short', displayName: 'さくら' },
      expect: 400,
    })
    assertMatchesExample(r.body, example('post', '/api/auth/register', '400'))
  })

  test('POST /api/auth/register 409（大文字・小文字だけ違うメールアドレスも重複）', async () => {
    const r = await anon.post('/api/auth/register', {
      json: { email: 'HANA@example.com', password: 'password123', displayName: 'x' },
      expect: 409,
    })
    assertMatchesExample(r.body, example('post', '/api/auth/register', '409'))
  })

  test('POST /api/auth/login（具体例どおり）', async () => {
    const c = new Client()
    const r = await c.post('/api/auth/login', { json: example('post', '/api/auth/login', 'request'), expect: 200 })
    assertMatchesExample(r.body, example('post', '/api/auth/login', '200'))
    assert.match(r.headers.get('set-cookie'), /JSESSIONID=[^;]+; Path=\/; HttpOnly; SameSite=Lax/)
  })

  test('POST /api/auth/login（メールアドレスの大文字・小文字は区別しない）', async () => {
    await new Client().post('/api/auth/login', { json: { email: 'Hana@Example.com', password: 'password123' }, expect: 200 })
  })

  test('POST /api/auth/login 400', async () => {
    const r = await anon.post('/api/auth/login', { json: { email: 'hana@example.com', password: '' }, expect: 400 })
    assertMatchesExample(r.body, example('post', '/api/auth/login', '400'))
  })

  test('POST /api/auth/login 401（パスワード違い・未登録）', async () => {
    for (const json of [
      { email: 'hana@example.com', password: 'wrong-password' },
      { email: 'nobody@example.com', password: 'password123' },
    ]) {
      const r = await anon.post('/api/auth/login', { json, expect: 401 })
      assertMatchesExample(r.body, example('post', '/api/auth/login', '401'))
    }
  })

  test('POST /api/auth/logout（ログインしていなくても 204）', async () => {
    await new Client().post('/api/auth/logout', { expect: 204 })
  })

  test('POST /api/auth/logout の後は 401', async () => {
    const c = await loggedIn('yuki@example.com')
    await c.post('/api/auth/logout', { expect: 204 })
    await c.get('/api/auth/me', { expect: 401 })
  })

  test('ログインが必要な API は、ログインしていないと 401（本文なし）', async () => {
    const calls = [
      ['GET', '/api/auth/me'],
      ['GET', '/api/pets'],
      ['POST', '/api/pets'],
      ['GET', '/api/pets/1'],
      ['PUT', '/api/pets/1'],
      ['POST', '/api/pets/1/avatar'],
      ['GET', '/api/me/pets'],
      ['GET', '/api/me/following'],
      ['PUT', '/api/pets/3/follow'],
      ['DELETE', '/api/pets/3/follow'],
      ['GET', '/api/timeline'],
      ['GET', '/api/pets/1/posts'],
      ['POST', '/api/posts'],
      ['GET', '/api/posts/1'],
      ['DELETE', '/api/posts/1'],
      ['PUT', '/api/posts/1/like'],
      ['DELETE', '/api/posts/1/like'],
      ['GET', '/api/posts/1/comments'],
      ['POST', '/api/posts/1/comments'],
      ['DELETE', '/api/posts/1/comments/1'],
    ]
    for (const [method, url] of calls) await anon.call(method, url, { expect: 401 })
  })

  test('仕様書の security と、実際にログインが要るかが一致する', () => {
    const publicOps = []
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(item)) {
        if (op.security?.length === 0) publicOps.push(`${method.toUpperCase()} ${path}`)
      }
    }
    assert.deepEqual(publicOps.sort(), [
      'GET /api/images/{key}',
      'POST /api/auth/login',
      'POST /api/auth/logout',
      'POST /api/auth/register',
    ])
  })
})

describe('ペット', () => {
  test('POST /api/pets（具体例「全部入り」）', async () => {
    const r = await hana.post('/api/pets', { json: example('post', '/api/pets', 'request', '全部入り'), expect: 201 })
    assertMatchesExample(r.body, example('post', '/api/pets', '201', '登録した直後'), { ignore: ['id'] })
  })

  test('POST /api/pets（具体例「年が不明」）', async () => {
    const r = await hana.post('/api/pets', { json: example('post', '/api/pets', 'request', '年が不明'), expect: 201 })
    assert.deepEqual(r.body.birthday, { year: null, month: 10, day: 3 })
    assert.equal(r.body.bio, null)
    assert.equal(r.body.birthdayPublic, false)
  })

  test('POST /api/pets（birthdayPublic・memorial を省略すると false）', async () => {
    const r = await hana.post('/api/pets', { json: { name: 'テスト', species: 'OTHER' }, expect: 201 })
    assert.equal(r.body.birthdayPublic, false)
    assert.equal(r.body.memorial, false)
    assert.equal(r.body.birthday, null)
  })

  test('POST /api/pets（年なしの2月29日は登録できる）', async () => {
    const r = await hana.post('/api/pets', {
      json: { name: 'うるう', species: 'CAT', birthMonth: 2, birthDay: 29, birthdayPublic: true },
      expect: 201,
    })
    assert.deepEqual(r.body.birthday, { year: null, month: 2, day: 29 })
  })

  test('POST /api/pets 400（項目ごとのチェック）', async () => {
    const r = await hana.post('/api/pets', { json: { name: '' }, expect: 400 })
    assertMatchesExample(r.body, example('post', '/api/pets', '400', '項目ごとのチェック'))
  })

  test('POST /api/pets 400（誕生日の組み合わせ）', async () => {
    const monthOnly = await hana.post('/api/pets', { json: { name: 'a', species: 'DOG', birthMonth: 5 }, expect: 400 })
    assertMatchesExample(monthOnly.body, example('post', '/api/pets', '400', '月と日がそろっていない'))
    const yearOnly = await hana.post('/api/pets', { json: { name: 'a', species: 'DOG', birthYear: 2020 }, expect: 400 })
    assertMatchesExample(yearOnly.body, example('post', '/api/pets', '400', '月と日がそろっていない'))
    for (const [birthYear, birthMonth, birthDay] of [[null, 4, 31], [2019, 2, 29]]) {
      const r = await hana.post('/api/pets', {
        json: { name: 'a', species: 'DOG', birthYear, birthMonth, birthDay },
        expect: 400,
      })
      assertMatchesExample(r.body, example('post', '/api/pets', '400', '存在しない日付'))
    }
  })

  test('POST /api/pets 400（species が定義外・JSON が壊れている → Spring Boot 標準の形）', async () => {
    for (const json of [{ name: 'a', species: 'BIRD' }, '{"name":']) {
      const r = await hana.post('/api/pets', { json, expect: 400 })
      assert.deepEqual(Object.keys(r.body).sort(), ['error', 'path', 'status', 'timestamp'])
      assertMatchesExample(r.body, spec.components.schemas.SpringDefaultError.example, { ignore: ['timestamp'] })
    }
  })

  test('GET /api/pets/{id} 404', async () => {
    const r = await hana.get('/api/pets/9999', { expect: 404 })
    assertMatchesExample(r.body, example('get', '/api/pets/{id}', '404'))
  })


  test('PUT /api/pets/{id}（具体例どおりに更新すると、具体例どおりのレスポンス）', async () => {
    const r = await hana.put('/api/pets/1', { json: example('put', '/api/pets/{id}', 'request'), expect: 200 })
    assertMatchesExample(r.body, example('put', '/api/pets/{id}', '200', '更新した後'))
  })

  test('PUT /api/pets/{id}（誕生日を非公開にすると、飼い主以外には null）', async () => {
    await hana.put('/api/pets/2', {
      json: {
        name: 'ミケ', species: 'CAT', bio: '三毛猫の女の子。箱があると必ず入る。',
        birthYear: 2020, birthMonth: 10, birthDay: 3, birthdayPublic: false, memorial: false,
      },
      expect: 200,
    })
    const other = await taro.get('/api/pets/2', { expect: 200 })
    assertMatchesExample(other.body, example('get', '/api/pets/{id}', '200', '誕生日が非公開で飼い主以外が見た場合'))
    const owner = await hana.get('/api/pets/2', { expect: 200 })
    assert.deepEqual(owner.body.birthday, { year: 2020, month: 10, day: 3 })
  })

  test('PUT /api/pets/{id} 403・404', async () => {
    const body = { name: 'x', species: 'DOG' }
    const forbidden = await taro.put('/api/pets/1', { json: body, expect: 403 })
    assertMatchesExample(forbidden.body, example('put', '/api/pets/{id}', '403'))
    const missing = await taro.put('/api/pets/9999', { json: body, expect: 404 })
    assertMatchesExample(missing.body, example('put', '/api/pets/{id}', '404'))
  })

  test('PUT /api/pets/{id}（入力チェックは 404・403 より先、誕生日の組み合わせは 403 より後）', async () => {
    await taro.put('/api/pets/9999', { json: { name: '' }, expect: 400 })
    await taro.put('/api/pets/1', { json: { name: '' }, expect: 400 })
    await taro.put('/api/pets/1', { json: { name: 'x', species: 'DOG', birthMonth: 5 }, expect: 403 })
  })

  test('GET /api/pets/{petId}/posts 404', async () => {
    const r = await hana.get('/api/pets/9999/posts', { expect: 404 })
    assertMatchesExample(r.body, example('get', '/api/pets/{petId}/posts', '404'))
  })

  test('GET /api/timeline 400（page が数値でない）', async () => {
    const r = await hana.get('/api/timeline?page=abc', { expect: 400 })
    assert.equal(r.body.path, '/api/timeline')
  })

  test('GET /api/pets/{petId}/posts 400（page が数値でない）', async () => {
    await hana.get('/api/pets/1/posts?page=abc', { expect: 400 })
  })
})

describe('フォロー', () => {
  test('PUT /api/pets/{petId}/follow（2回目も 204）と DELETE', async () => {
    await yuki.put('/api/pets/2/follow', { expect: 204 })
    await yuki.put('/api/pets/2/follow', { expect: 204 })
    let pet = await yuki.get('/api/pets/2', { expect: 200 })
    assert.equal(pet.body.followedByMe, true)
    await yuki.delete('/api/pets/2/follow', { expect: 204 })
    await yuki.delete('/api/pets/2/follow', { expect: 204 })
    pet = await yuki.get('/api/pets/2', { expect: 200 })
    assert.equal(pet.body.followedByMe, false)
  })

  test('PUT /api/pets/{petId}/follow 400（自分のペット）・404', async () => {
    const own = await hana.put('/api/pets/1/follow', { expect: 400 })
    assertMatchesExample(own.body, example('put', '/api/pets/{petId}/follow', '400', '自分のペット'))
    const missing = await hana.put('/api/pets/9999/follow', { expect: 404 })
    assertMatchesExample(missing.body, example('put', '/api/pets/{petId}/follow', '404'))
  })

  test('DELETE /api/pets/{petId}/follow（存在しないペットでも 204）', async () => {
    await hana.delete('/api/pets/9999/follow', { expect: 204 })
  })

  test('GET /api/timeline（ペットもフォローもない人は空）', async () => {
    const c = new Client()
    await c.post('/api/auth/register', {
      json: { email: 'empty@example.com', password: 'password123', displayName: 'から' },
      expect: 201,
    })
    const r = await c.get('/api/timeline', { expect: 200 })
    assert.deepEqual(r.body, [])
    const pets = await c.get('/api/me/pets', { expect: 200 })
    assert.deepEqual(pets.body, [])
    const following = await c.get('/api/me/following', { expect: 200 })
    assert.deepEqual(following.body, [])
  })
})

describe('投稿・いいね・コメント', () => {
  let created

  test('POST /api/posts（具体例どおり）', async () => {
    const req = example('post', '/api/posts', 'request')
    const r = await hana.post('/api/posts', {
      form: imageForm({ petId: req.petId, caption: req.caption }, { type: 'image/jpeg', filename: 'a.jpg' }),
      expect: 201,
    })
    created = r.body
    assertMatchesExample(r.body, example('post', '/api/posts', '201'), { ignore: ['id', 'createdAt', 'imageUrl'] })
    assert.match(r.body.imageUrl, UPLOAD_URL)
    const img = await anon.get(r.body.imageUrl, { expect: 200 })
    assert.equal(img.headers.get('content-type'), 'image/jpeg')
  })

  test('POST /api/posts（空白だけのひとことは null、前後の空白は取り除く）', async () => {
    const blank = await hana.post('/api/posts', { form: imageForm({ petId: 2, caption: '   ' }), expect: 201 })
    assert.equal(blank.body.caption, null)
    const trimmed = await hana.post('/api/posts', { form: imageForm({ petId: 2, caption: '  やあ  ' }), expect: 201 })
    assert.equal(trimmed.body.caption, 'やあ')
    const none = await hana.post('/api/posts', { form: imageForm({ petId: 2 }), expect: 201 })
    assert.equal(none.body.caption, null)
  })

  test('POST /api/posts 400', async () => {
    const long = await hana.post('/api/posts', { form: imageForm({ petId: 1, caption: 'あ'.repeat(1001) }), expect: 400 })
    assertMatchesExample(long.body, example('post', '/api/posts', '400', 'ひとことが長すぎる'))
    const noImage = await hana.post('/api/posts', { form: imageForm({ petId: 1 }, { type: null }), expect: 400 })
    assertMatchesExample(noImage.body, example('post', '/api/posts', '400', '画像がない'))
    const empty = await hana.post('/api/posts', { form: imageForm({ petId: 1 }, { size: 0 }), expect: 400 })
    assertMatchesExample(empty.body, example('post', '/api/posts', '400', '画像がない'))
    const text = await hana.post('/api/posts', {
      form: imageForm({ petId: 1 }, { type: 'text/plain', filename: 'a.txt' }),
      expect: 400,
    })
    assertMatchesExample(text.body, example('post', '/api/posts', '400', '対応していない形式'))
    const noPet = await hana.post('/api/posts', { form: imageForm({ caption: 'x' }), expect: 400 })
    assert.equal(noPet.body.status, 400, 'petId がないと Spring Boot 標準の形')
  })

  test('POST /api/posts 403・404（チェックの順番：404 → 403 → ひとこと → 画像）', async () => {
    const forbidden = await taro.post('/api/posts', { form: imageForm({ petId: 1 }), expect: 403 })
    assertMatchesExample(forbidden.body, example('post', '/api/posts', '403'))
    const missing = await taro.post('/api/posts', { form: imageForm({ petId: 9999 }, { type: null }), expect: 404 })
    assertMatchesExample(missing.body, example('post', '/api/posts', '404'))
    await taro.post('/api/posts', { form: imageForm({ petId: 1, caption: 'あ'.repeat(1001) }, { type: null }), expect: 403 })
    const order = await hana.post('/api/posts', {
      form: imageForm({ petId: 1, caption: 'あ'.repeat(1001) }, { type: null }),
      expect: 400,
    })
    assertMatchesExample(order.body, example('post', '/api/posts', '400', 'ひとことが長すぎる'))
  })

  test('POST /api/posts 413（5MB を超える画像）', async () => {
    const r = await hana.post('/api/posts', { form: imageForm({ petId: 1 }, { size: 5 * 1024 * 1024 + 1 }), expect: 413 })
    assertMatchesExample(r.body, example('post', '/api/posts', '413'))
  })

  test('PUT・DELETE /api/posts/{id}/like（2回目も 204）', async () => {
    await taro.put(`/api/posts/${created.id}/like`, { expect: 204 })
    await taro.put(`/api/posts/${created.id}/like`, { expect: 204 })
    let post = await taro.get(`/api/posts/${created.id}`, { expect: 200 })
    assert.equal(post.body.likeCount, 1)
    assert.equal(post.body.likedByMe, true)
    await taro.delete(`/api/posts/${created.id}/like`, { expect: 204 })
    await taro.delete(`/api/posts/${created.id}/like`, { expect: 204 })
    post = await taro.get(`/api/posts/${created.id}`, { expect: 200 })
    assert.equal(post.body.likeCount, 0)
  })

  test('PUT /api/posts/{id}/like（自分のペットの投稿にもいいねできる）', async () => {
    await hana.put(`/api/posts/${created.id}/like`, { expect: 204 })
    const post = await hana.get(`/api/posts/${created.id}`, { expect: 200 })
    assert.equal(post.body.likedByMe, true)
  })

  test('PUT /api/posts/{id}/like 404、DELETE は存在しない投稿でも 204', async () => {
    const r = await hana.put('/api/posts/9999/like', { expect: 404 })
    assertMatchesExample(r.body, example('put', '/api/posts/{id}/like', '404'))
    await hana.delete('/api/posts/9999/like', { expect: 204 })
  })

  let comment

  test('POST /api/posts/{id}/comments（具体例どおり）', async () => {
    const r = await hana.post('/api/posts/1/comments', {
      json: example('post', '/api/posts/{id}/comments', 'request'),
      expect: 201,
    })
    comment = r.body
    assertMatchesExample(r.body, example('post', '/api/posts/{id}/comments', '201'), { ignore: ['createdAt'] })
  })

  test('POST /api/posts/{id}/comments（前後の空白は取り除く）', async () => {
    const r = await taro.post('/api/posts/1/comments', { json: { body: '  かわいい  ' }, expect: 201 })
    assert.equal(r.body.body, 'かわいい')
    assert.equal(r.body.mine, true)
  })

  test('POST /api/posts/{id}/comments 400・404', async () => {
    const blank = await hana.post('/api/posts/1/comments', { json: { body: '' }, expect: 400 })
    assertMatchesExample(blank.body, example('post', '/api/posts/{id}/comments', '400', '本文が空'))
    await hana.post('/api/posts/1/comments', { json: { body: 'あ'.repeat(501) }, expect: 400 })
    await hana.post('/api/posts/1/comments', { json: { body: 'あ'.repeat(500) }, expect: 201 })
    const missing = await hana.post('/api/posts/9999/comments', { json: { body: 'x' }, expect: 404 })
    assertMatchesExample(missing.body, example('post', '/api/posts/{id}/comments', '404'))
  })

  test('GET /api/posts/{id}/comments 404', async () => {
    const r = await hana.get('/api/posts/9999/comments', { expect: 404 })
    assertMatchesExample(r.body, example('get', '/api/posts/{id}/comments', '404'))
  })

  test('DELETE /api/posts/{id}/comments/{commentId} 404・403・204', async () => {
    const wrongPost = await hana.delete(`/api/posts/2/comments/${comment.id}`, { expect: 404 })
    assertMatchesExample(wrongPost.body, example('delete', '/api/posts/{id}/comments/{commentId}', '404'))
    await hana.delete('/api/posts/1/comments/9999', { expect: 404 })
    // 投稿したペットの飼い主（はな）でも、ほかの人（たろう）のコメントは消せない
    const forbidden = await hana.delete('/api/posts/1/comments/1', { expect: 403 })
    assertMatchesExample(forbidden.body, example('delete', '/api/posts/{id}/comments/{commentId}', '403'))
    await hana.delete(`/api/posts/1/comments/${comment.id}`, { expect: 204 })
    await hana.delete(`/api/posts/1/comments/${comment.id}`, { expect: 404 })
  })

  test('GET /api/posts/{id} 404', async () => {
    const r = await hana.get('/api/posts/9999', { expect: 404 })
    assertMatchesExample(r.body, example('get', '/api/posts/{id}', '404'))
  })

  test('DELETE /api/posts/{id} 403・204・404（いいね・コメントも消える）', async () => {
    await taro.post(`/api/posts/${created.id}/comments`, { json: { body: 'x' }, expect: 201 })
    const forbidden = await taro.delete(`/api/posts/${created.id}`, { expect: 403 })
    assertMatchesExample(forbidden.body, example('delete', '/api/posts/{id}', '403'))
    await hana.delete(`/api/posts/${created.id}`, { expect: 204 })
    const missing = await hana.delete(`/api/posts/${created.id}`, { expect: 404 })
    assertMatchesExample(missing.body, example('delete', '/api/posts/{id}', '404'))
    await hana.get(`/api/posts/${created.id}/comments`, { expect: 404 })
  })
})

describe('画像', () => {
  test('POST /api/pets/{id}/avatar（サンプルデータのポチに設定する）', async () => {
    // それまでのテストで変えたプロフィールを、サンプルデータの状態に戻してから比べる
    await hana.put('/api/pets/1', {
      json: {
        name: 'ポチ', species: 'DOG', bio: '柴犬の男の子。ボールを追いかけるのが大好き。',
        birthYear: 2019, birthMonth: 5, birthDay: 10, birthdayPublic: true, memorial: false,
      },
      expect: 200,
    })
    const r = await hana.post('/api/pets/1/avatar', { form: imageForm(), expect: 200 })
    assert.match(r.body.avatarUrl, UPLOAD_URL)
    assertMatchesExample(r.body, example('post', '/api/pets/{id}/avatar', '200', 'アップロードした後'), {
      ignore: ['avatarUrl'],
    })
    const img = await anon.get(r.body.avatarUrl, { expect: 200 })
    assert.equal(img.headers.get('content-type'), 'image/png')
  })

  test('POST /api/pets/{id}/avatar 400', async () => {
    const text = await yuki.post('/api/pets/4/avatar', {
      form: imageForm({}, { type: 'text/plain', filename: 'a.txt' }),
      expect: 400,
    })
    assertMatchesExample(text.body, example('post', '/api/pets/{id}/avatar', '400', '対応していない形式'))
    const empty = await yuki.post('/api/pets/4/avatar', { form: imageForm({}, { size: 0 }), expect: 400 })
    assertMatchesExample(empty.body, example('post', '/api/pets/{id}/avatar', '400', '空のファイル'))
    const noField = await yuki.post('/api/pets/4/avatar', { form: imageForm({ x: 1 }, { type: null }), expect: 400 })
    assert.equal(noField.body.status, 400, 'image 項目がないと Spring Boot 標準の形')
  })

  test('POST /api/pets/{id}/avatar 403・404・413', async () => {
    const forbidden = await hana.post('/api/pets/4/avatar', { form: imageForm(), expect: 403 })
    assertMatchesExample(forbidden.body, example('post', '/api/pets/{id}/avatar', '403'))
    const missing = await hana.post('/api/pets/9999/avatar', { form: imageForm(), expect: 404 })
    assertMatchesExample(missing.body, example('post', '/api/pets/{id}/avatar', '404'))
    const big = await yuki.post('/api/pets/4/avatar', { form: imageForm({}, { size: 5 * 1024 * 1024 + 1 }), expect: 413 })
    assertMatchesExample(big.body, example('post', '/api/pets/{id}/avatar', '413'))
  })

  test('GET /api/images/{key} 404（存在しない・使えない文字）', async () => {
    for (const key of ['nope.jpg', '.hidden', 'bad~key.png']) {
      const r = await anon.get(`/api/images/${key}`, { expect: 404 })
      assertMatchesExample(r.body, example('get', '/api/images/{key}', '404'))
    }
  })

  test('HEAD /api/images/{key} はログインしていないと 401（仕様書の説明どおり）', async () => {
    const res = await fetch(`${BASE}/api/images/seed-avatar-pochi.svg`, { method: 'HEAD' })
    assert.equal(res.status, 401)
  })
})

describe('パスの ID が数値でない', () => {
  test('ID を数値で受け取る API はすべて 400（Spring Boot 標準の形）', async () => {
    const failures = []
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(item)) {
        if (method === 'parameters' || op.security?.length === 0) continue
        const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].filter((p) => p.in === 'path')
        if (!params.some((p) => p.schema.type === 'integer')) continue
        const url = params.reduce((u, p) => u.replace(`{${p.name}}`, p.schema.type === 'integer' ? 'abc' : 'x'), path)
        // multipart を受け取る API には multipart で送る（そうしないと 415 になる）
        const multipart = op.requestBody?.content['multipart/form-data']
        try {
          const r = await hana.call(method.toUpperCase(), url, { expect: 400, form: multipart ? imageForm() : undefined })
          assert.deepEqual(Object.keys(r.body).sort(), ['error', 'path', 'status', 'timestamp'])
        } catch (e) {
          failures.push(`${method.toUpperCase()} ${url}: ${e.message.split('\n')[0]}`)
        }
      }
    }
    assert.deepEqual(failures, [])
  })
})

describe('Content-Type が違う', () => {
  test('本文を受け取る API はすべて 415（Spring Boot 標準の形）', async () => {
    const failures = []
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(item)) {
        if (method === 'parameters' || !op.requestBody) continue
        const url = path.replace(/\{[^}]+\}/g, '1')
        const multipart = 'multipart/form-data' in op.requestBody.content
        const opts = multipart ? { json: {}, expect: 415 } : { form: imageForm(), expect: 415 }
        try {
          const r = await hana.call(method.toUpperCase(), url, opts)
          assert.deepEqual(Object.keys(r.body).sort(), ['error', 'path', 'status', 'timestamp'])
        } catch (e) {
          failures.push(`${method.toUpperCase()} ${url}: ${e.message.split('\n')[0]}`)
        }
      }
    }
    assert.deepEqual(failures, [])
  })
})

test('仕様書に書いたレスポンスを、すべてテストで実際に確かめた', () => {
  const all = documentedResponses()
  const missing = all.filter((r) => !observed.has(r))
  console.log(`仕様書のレスポンス ${all.length} 件のうち、テストで実際に返ってきたもの ${all.length - missing.length} 件`)
  assert.deepEqual(missing, [])
})
