import { describe, expect, it } from 'vitest'
import type { Tent } from '../src/core/model'
import { parseTentPresetFile } from '../src/core/presets'
import { entryFromTent, formatTentFile, upsertTentEntry } from './tentPresetFile'

const TENT: Tent = {
  name: '랜드락',
  outer: { kind: 'rect', w: 620, h: 320, radii: [20, 20, 20, 20] },
  outerTemplate: { kind: 'rect', w: 620, h: 320 },
  inners: [
    { id: 'i1', name: '이너 1', shape: { kind: 'rect', w: 220, h: 300 }, template: { kind: 'rect', w: 220, h: 300 }, x: -200, y: 0, rotation: 0 },
    { id: 'i2', name: '이너 2', shape: { kind: 'polygon', points: [[0, 0], [100, 0], [50, 80]] }, x: 150, y: 0, rotation: 90 },
  ],
}

describe('presets/tents.json 쓰기', () => {
  it('템플릿 + 반지름 텐트를 써서 다시 읽으면 같은 텐트(반지름 유지), id = 제조사/모델(영문 조각)', () => {
    const entry = entryFromTent(TENT, { brand: 'Snow Peak', model: 'Land Lock' })
    expect(entry.id).toBe('snow-peak/land-lock')
    const text = formatTentFile([entry])
    expect(text.startsWith('{\n  "$schema": "./tents.schema.json",\n')).toBe(true)
    const { presets, issues } = parseTentPresetFile(JSON.parse(text), { file: 'tents.json', requireBrand: true })
    expect(issues).toEqual([])
    expect(presets[0]!.tent).toEqual({ ...TENT, name: 'Land Lock' })
    expect(text).toContain('      "tent": {\n        "name": "Land Lock",')
  })

  it('텐트 이름은 새로 적은 모델명 — 다른 프리셋을 고쳐 만들어도 옛 이름이 남지 않음(목록은 텐트 이름을 보임, 2026-12-22)', () => {
    const entry = entryFromTent({ ...TENT, name: 'Aricxi R3' }, { brand: 'Aricxi', model: 'R5' })
    expect(entry.tent.name).toBe('R5')
  })

  it('id를 주면 그 id 그대로 — 프리셋 고치기는 제조사·모델을 바꿔도 같은 항목(2026-10-16)', () => {
    const entry = entryFromTent(TENT, { brand: 'Awesome Holiday', model: 'Lito D', id: 'awesome-holiday/rito' })
    expect(entry.id).toBe('awesome-holiday/rito')
    expect(entry.brand).toBe('Awesome Holiday')
    expect(entry.model).toBe('Lito D')
  })

  it('한글 제조사·모델도 그대로 id에(서로 다른 한글 제조사가 겹치지 않게), 기호는 -로', () => {
    expect(entryFromTent(TENT, { brand: '코베아', model: '고스트 3' }).id).toBe('코베아/고스트-3')
    expect(entryFromTent(TENT, { brand: 'Snow Peak', model: 'Land Lock Pro.3' }).id).toBe('snow-peak/land-lock-pro-3')
  })

  it('텐트 색(외곽·이너, 2026-10-15)도 적고 다시 읽으면 같음', () => {
    const colored: Tent = { ...TENT, color: '#d0c090', inners: TENT.inners.map((i, k) => (k === 0 ? { ...i, color: 'teal' } : i)) }
    const entry = entryFromTent(colored, { brand: 'Snow Peak', model: 'Land Lock' })
    const { presets, issues } = parseTentPresetFile(JSON.parse(formatTentFile([entry])), { file: 'tents.json', requireBrand: true })
    expect(issues).toEqual([])
    expect(presets[0]!.tent).toEqual({ ...colored, name: 'Land Lock' })
  })

  it('폴대(2026-12-21)도 적고 다시 읽으면 같음', () => {
    const poled: Tent = {
      ...TENT,
      poles: [
        { id: 'p1', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 },
        { id: 'p2', kind: 'post', at: [0, 0], h: 120 },
        { id: 'p3', kind: 'ridge', a: [-70, 0], b: [70, 0], h: 90 },
      ],
    }
    const entry = entryFromTent(poled, { brand: 'Snow Peak', model: 'Land Lock' })
    const { presets, issues } = parseTentPresetFile(JSON.parse(formatTentFile([entry])), { file: 'tents.json', requireBrand: true })
    expect(issues).toEqual([])
    expect(presets[0]!.tent).toEqual({ ...poled, name: 'Land Lock' })
    expect(formatTentFile([entry])).toContain('"poles": [\n          { "id": "p1", "kind": "arch", "a": [-105, -65], "b": [105, 65], "h": 105 },\n')
  })

  it('이너텐트 연결점·간격(2026-12-21)도 적고 다시 읽으면 같음', () => {
    const linked: Tent = { ...TENT, inners: TENT.inners.map((i, k) => (k === 0 ? { ...i, links: [[0, -40], [10, 40]], gap: 12 } : i)) }
    const entry = entryFromTent(linked, { brand: 'Snow Peak', model: 'Land Lock' })
    const { presets, issues } = parseTentPresetFile(JSON.parse(formatTentFile([entry])), { file: 'tents.json', requireBrand: true })
    expect(issues).toEqual([])
    expect(presets[0]!.tent).toEqual({ ...linked, name: 'Land Lock' })
  })

  it('같은 id는 바꾸고 새 id는 끝에', () => {
    const a = entryFromTent(TENT, { brand: 'S', model: 'A' })
    expect(upsertTentEntry([a], { ...a, model: 'B' })).toEqual([{ ...a, model: 'B' }])
    expect(upsertTentEntry([a], { ...a, id: 's/x' })).toHaveLength(2)
  })

  it('[프리셋 고치기]는 손으로 적은 source·checkedAt·note를 남기고 텐트·제조사·모델만 바꾼다(전체 점검 2026-11-30)', () => {
    const a = { ...entryFromTent(TENT, { brand: 'S', model: 'A' }), source: 'https://example.com/a', checkedAt: '2026-11-01', note: '전실 깊이는 실측' }
    const fixed = entryFromTent({ ...TENT, name: '고친 랜드락' }, { brand: 'S', model: 'A2', id: a.id })
    const [out] = upsertTentEntry([a], fixed)
    expect(out).toEqual({ ...fixed, source: a.source, checkedAt: a.checkedAt, note: a.note })
    expect(Object.keys(out!)).toEqual(Object.keys(a)) // 파일의 필드 순서도 그대로(변경 줄이 늘지 않게)
    const text = formatTentFile([out!])
    expect(text).toContain('"source": "https://example.com/a"')
    expect(text).toContain('"note": "전실 깊이는 실측"')
  })
})
