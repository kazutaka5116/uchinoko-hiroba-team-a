// バックエンドのコードにあるエンドポイントと、docs/openapi.yaml に載っているエンドポイントを突き合わせる
// 使い方: node check-endpoints.mjs   （食い違いがあれば終了コード 1）
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const SRC = join(REPO, 'backend/src/main/java')
// OPENAPI_SPEC で別の仕様書を指定できる（スクリプト自体の動作確認用）
const SPEC_PATH = process.env.OPENAPI_SPEC ?? join(REPO, 'docs/openapi.yaml')
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options']
const rawSpec = parse(readFileSync(SPEC_PATH, 'utf8'))

function javaFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? javaFiles(join(dir, e.name)) : e.name.endsWith('.java') ? [join(dir, e.name)] : [],
  )
}

/** アノテーションの引数からパスを取り出す。@X / @X("p") / @X(path = "p", ...) / @X(value = "p") に対応する */
function pathOf(args) {
  if (args === undefined || args.trim() === '') return ''
  const named = args.match(/\b(?:path|value)\s*=\s*"([^"]*)"/)
  if (named) return named[1]
  const positional = args.match(/^\s*"([^"]*)"/)
  if (positional) return positional[1]
  throw new Error(`パスを読み取れません: (${args})`)
}

const found = []
const problems = []

for (const file of javaFiles(SRC)) {
  const src = readFileSync(file, 'utf8')
  const rel = relative(REPO, file)
  if (!/@(RestController|Controller)\b/.test(src) && !src.includes('logoutUrl(')) continue

  // クラスに付いた @RequestMapping（class 宣言より前にあるもの）を共通の接頭辞とする
  const classPos = src.search(/\bclass\s+\w+/)
  const classPart = src.slice(0, classPos)
  const classMapping = classPart.match(/@RequestMapping(?:\(([^)]*)\))?/)
  const prefix = classMapping ? pathOf(classMapping[1]) : ''

  // メソッドに付いた @RequestMapping は method 指定の読み取りに対応していないので、見つけたら止める
  if (/@RequestMapping\b/.test(src.slice(classPos))) {
    problems.push(`${rel}: メソッドの @RequestMapping には対応していません。スクリプトを直してください`)
  }

  const annotation = /@(Get|Post|Put|Delete|Patch)Mapping\b(?:\(([^)]*)\))?/g
  const total = (src.slice(classPos).match(/@(Get|Post|Put|Delete|Patch)Mapping\b/g) ?? []).length
  let parsed = 0
  for (const m of src.slice(classPos).matchAll(annotation)) {
    const line = src.slice(0, classPos + m.index).split('\n').length
    found.push({ method: m[1].toUpperCase(), path: prefix + pathOf(m[2]), where: `${rel}:${line}` })
    parsed++
  }
  if (parsed !== total) problems.push(`${rel}: マッピング ${total} 件のうち ${parsed} 件しか読み取れませんでした`)

  // Spring Security のログアウト（コントローラーではなくフィルターが受ける）
  for (const m of src.matchAll(/logoutUrl\("([^"]+)"\)/g)) {
    const line = src.slice(0, m.index).split('\n').length
    found.push({ method: 'POST', path: m[1], where: `${rel}:${line}（Spring Security のログアウト）` })
  }
}

const inCode = new Map(found.map((e) => [`${e.method} ${e.path}`, e.where]))
const inSpec = new Set()
for (const [path, item] of Object.entries(rawSpec.paths)) {
  for (const method of HTTP_METHODS) if (item[method]) inSpec.add(`${method.toUpperCase()} ${path}`)
}

const missingInSpec = [...inCode.keys()].filter((k) => !inSpec.has(k)).sort()
const missingInCode = [...inSpec].filter((k) => !inCode.has(k)).sort()

console.log(`コードのエンドポイント: ${inCode.size} 件`)
console.log(`仕様書のエンドポイント: ${inSpec.size} 件`)
for (const [k, where] of [...inCode.entries()].sort()) {
  console.log(`  ${inSpec.has(k) ? 'OK ' : 'NG '} ${k.padEnd(48)} ${where}`)
}
for (const p of problems) console.log(`読み取りの問題: ${p}`)
for (const k of missingInSpec) console.log(`仕様書に載っていない: ${k}（${inCode.get(k)}）`)
for (const k of missingInCode) console.log(`コードにない（仕様書だけにある）: ${k}`)

if (problems.length || missingInSpec.length || missingInCode.length) {
  console.log('結果: 食い違いあり')
  process.exit(1)
}
console.log('結果: すべて一致')
