// docs/openapi.yaml を読み込み、$ref を展開して、レスポンスを検証できる形にする
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

export const SPEC_PATH = process.env.OPENAPI_SPEC ?? fileURLToPath(new URL('../../docs/openapi.yaml', import.meta.url))

export const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options']

export const rawSpec = parse(readFileSync(SPEC_PATH, 'utf8'))

function resolvePointer(pointer) {
  if (!pointer.startsWith('#/')) throw new Error(`外部参照には対応していません: ${pointer}`)
  return pointer
    .slice(2)
    .split('/')
    .map((p) => p.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((node, key) => {
      if (node == null || !(key in node)) throw new Error(`参照先がありません: ${pointer}`)
      return node[key]
    }, rawSpec)
}

/** $ref をすべて展開したコピーを返す。example の値の中は展開しない（OpenAPI では example はただのデータ） */
function deref(node, inExample = false) {
  if (Array.isArray(node)) return node.map((n) => deref(n, inExample))
  if (node === null || typeof node !== 'object') return node
  if (!inExample && typeof node.$ref === 'string') {
    const keys = Object.keys(node).filter((k) => k !== '$ref' && k !== 'summary' && k !== 'description')
    if (keys.length > 0) throw new Error(`$ref と並べて書いたキーは扱えません: ${node.$ref} (${keys})`)
    return deref(resolvePointer(node.$ref), inExample)
  }
  const out = {}
  for (const [k, v] of Object.entries(node)) {
    out[k] = deref(v, inExample || k === 'example' || k === 'value')
  }
  return out
}

export const spec = deref(rawSpec)

/** properties を持つオブジェクトに additionalProperties: false を足す。仕様書にないフィールドを見つけるため */
function strict(schema) {
  if (Array.isArray(schema)) return schema.map(strict)
  if (schema === null || typeof schema !== 'object') return schema
  const out = {}
  for (const [k, v] of Object.entries(schema)) {
    out[k] = k === 'example' || k === 'examples' ? v : strict(v)
  }
  if (out.properties && out.additionalProperties === undefined) out.additionalProperties = false
  return out
}

const ajv = new Ajv2020({ allErrors: true, strict: true })
addFormats(ajv)
ajv.addFormat('int64', { type: 'number', validate: Number.isInteger })
ajv.addFormat('int32', { type: 'number', validate: Number.isInteger })
ajv.addKeyword('example')

const validators = new WeakMap()

/** schema に照らして value を検証し、エラーの一覧（なければ空）を返す */
export function validate(schema, value) {
  let v = validators.get(schema)
  if (!v) {
    v = ajv.compile(strict(schema))
    validators.set(schema, v)
  }
  return v(value) ? [] : v.errors.map((e) => `${e.instancePath || '(root)'} ${e.message} ${JSON.stringify(e.params)}`)
}

const templates = Object.keys(spec.paths).map((template) => ({
  template,
  regex: new RegExp('^' + template.replace(/\{[^}]+\}/g, '[^/]+') + '$'),
  literal: !template.includes('{'),
}))

/** 実際のパス（クエリなし）に当てはまる仕様書のパスを返す。固定のパスを優先する */
export function findTemplate(path) {
  const hits = templates.filter((t) => t.regex.test(path))
  hits.sort((a, b) => Number(b.literal) - Number(a.literal))
  return hits[0]?.template
}

/** 仕様書に書かれた (メソッド, パス, ステータス) をすべて列挙する */
export function documentedResponses() {
  const list = []
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of HTTP_METHODS) {
      const op = item[method]
      if (!op) continue
      for (const status of Object.keys(op.responses)) list.push(`${method.toUpperCase()} ${path} ${status}`)
    }
  }
  return list
}

/** media type に書かれた具体例を { 名前: 値 } で返す */
export function examplesOf(media) {
  const out = {}
  if (media.example !== undefined) out.example = media.example
  for (const [name, ex] of Object.entries(media.examples ?? {})) out[name] = ex.value
  return out
}
