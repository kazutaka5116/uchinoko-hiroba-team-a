// 仕様書の具体例が、それぞれのスキーマに合っているかを確かめる（アプリは使わない）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HTTP_METHODS, examplesOf, spec, validate } from './lib/spec.mjs'

function* mediaEntries() {
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of HTTP_METHODS) {
      const op = item[method]
      if (!op) continue
      const where = `${method.toUpperCase()} ${path}`
      for (const [type, media] of Object.entries(op.requestBody?.content ?? {})) {
        yield { where: `${where} リクエスト ${type}`, media }
      }
      for (const [status, res] of Object.entries(op.responses)) {
        for (const [type, media] of Object.entries(res.content ?? {})) {
          yield { where: `${where} ${status} ${type}`, media }
        }
      }
      for (const p of [...(item.parameters ?? []), ...(op.parameters ?? [])]) {
        yield { where: `${where} パラメーター ${p.name}`, media: p }
      }
    }
  }
}

test('リクエスト・レスポンス・パラメーターの具体例がスキーマに合っている', () => {
  let count = 0
  const failures = []
  for (const { where, media } of mediaEntries()) {
    for (const [name, value] of Object.entries(examplesOf(media))) {
      const errors = validate(media.schema, value)
      if (errors.length) failures.push(`${where} [${name}]: ${errors.join('; ')}`)
      count++
    }
  }
  assert.deepEqual(failures, [])
  assert.ok(count > 50, `具体例が少なすぎる（${count} 件）。読み取りに失敗している可能性がある`)
})

test('スキーマに付けた具体例がスキーマに合っている', () => {
  const failures = []
  for (const [name, schema] of Object.entries(spec.components.schemas)) {
    if (schema.example === undefined) continue
    const errors = validate(schema, schema.example)
    if (errors.length) failures.push(`${name}: ${errors.join('; ')}`)
  }
  assert.deepEqual(failures, [])
})
