// 텐트 이름 찾기(소유자 요청 2026-12-28): 한글·영어, 띄어쓰기·기호·대소문자 무시, 브랜드 이름 포함.
// 검색어는 빈칸으로 나눠 모두 들어 있는 텐트만 고릅니다. 한글 이름은 app/tentNamesKo에 있습니다.
import { BRAND_NAMES_KO, TENT_NAMES_KO } from '../../app/tentNamesKo'
import type { TentPreset } from '../../core/model'

/** 비교용 글자: 소문자, 빈칸·기호 없이(3025+의 +는 남김), 셸 = 쉘, 「텐트」는 뺌 */
function plain(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]/gu, '')
    .replaceAll('셸', '쉘')
    .replaceAll('텐트', '')
}

/** 이름에 영어와 한글을 섞어 쓰는 낱말(도크돔 Pro.6 = 도크돔 프로 6) */
function hangulWords(text: string): string {
  return text.replaceAll('pro', '프로').replaceAll('air', '에어').replaceAll('+', '플러스')
}

type Fields = {
  /** 낱말을 찾는 글 */
  text: string
  /** 이 텐트의 이름들(브랜드 없이, 브랜드를 붙여서) — 검색어와 통째로 견줌 */
  names: ReadonlySet<string>
}

const fieldsCache = new WeakMap<TentPreset, Fields>()

function fieldsOf(preset: TentPreset): Fields {
  const cached = fieldsCache.get(preset)
  if (cached !== undefined) return cached
  const brand = preset.brand ?? ''
  const brandKo: readonly string[] = BRAND_NAMES_KO[brand] ?? []
  const ko: readonly string[] = TENT_NAMES_KO[preset.id] ?? []
  const names = [`${brand}${preset.model}`, `${brand}${preset.tent.name}`, ...brandKo, ...ko.map((name) => `${brandKo[0] ?? ''}${name}`)].map(plain)
  const own = [preset.model, preset.tent.name, ...ko]
  const out: Fields = {
    text: [...names, ...names.map(hangulWords)].join('|'),
    names: new Set(['', brand, ...brandKo].flatMap((b) => own.map((name) => hangulWords(plain(`${b}${name}`))))),
  }
  fieldsCache.set(preset, out)
  return out
}

const HANGUL_FIRST = 0xac00
const HANGUL_LAST = 0xd7a3
const FINALS = 28

/** 글자를 치는 중에도 맞게: 끝의 낱자(ㅈ)는 버리고, 받침 없는 끝 글자는 받침이 붙은 글자와도 맞음(로 = 록) */
function tokenSource(token: string): string {
  const body = token.replace(/[ㄱ-ㅎㅏ-ㅣ]+$/u, '')
  if (body === '') return ''
  const last = body.charCodeAt(body.length - 1)
  const escaped = body.replace(/[+]/g, '\\+')
  if (last < HANGUL_FIRST || last > HANGUL_LAST || (last - HANGUL_FIRST) % FINALS !== 0) return escaped
  return `${escaped.slice(0, -1)}[${String.fromCharCode(last)}-${String.fromCharCode(last + FINALS - 1)}]`
}

/** 검색어의 낱말들. 「텐트」만 있는 낱말(치는 중인 「텐」 포함)은 뺍니다 */
function tokensOf(query: string): string[] {
  return query
    .split(/\s+/u)
    .filter((word) => word !== '텐')
    .map((word) => tokenSource(plain(word)))
    .filter((source) => source !== '')
}

/** 검색어에 맞는 텐트. 이름이 검색어 그대로인 텐트가 맨 앞, 나머지는 원래 차례. 검색어가 비면 모두 */
export function searchTents(presets: readonly TentPreset[], query: string): TentPreset[] {
  const tests = tokensOf(query).map((source) => new RegExp(source, 'u'))
  const found = presets.filter((preset) => {
    const { text } = fieldsOf(preset)
    return tests.every((re) => re.test(text))
  })
  const whole = hangulWords(plain(query))
  const same = (preset: TentPreset) => fieldsOf(preset).names.has(whole)
  return [...found.filter(same), ...found.filter((preset) => !same(preset))]
}

export type HighlightPart = { text: string; hit: boolean }

/** 이름에서 검색어와 맞은 자리를 나눕니다(낱말마다 처음 맞은 자리 하나) */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const chars = Array.from(text)
  const hit = chars.map(() => false)
  for (const source of tokensOf(query)) {
    const whole = new RegExp(`^(?:${source})$`, 'u')
    search: for (let i = 0; i < chars.length; i++) {
      if (plain(chars[i]!) === '') continue
      for (let j = i + 1; j <= chars.length; j++) {
        const slice = plain(chars.slice(i, j).join(''))
        if (!whole.test(slice) && !whole.test(hangulWords(slice))) continue
        hit.fill(true, i, j)
        break search
      }
    }
  }
  const parts: HighlightPart[] = []
  chars.forEach((c, i) => {
    const prev = parts.at(-1)
    if (prev !== undefined && prev.hit === hit[i]) prev.text += c
    else parts.push({ text: c, hit: hit[i]! })
  })
  return parts
}
