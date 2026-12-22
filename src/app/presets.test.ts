import { describe, expect, it } from 'vitest'
import { SHAPE_CATEGORIES } from '../core/model'
import { PERSON_PRESETS } from '../core/person'
import legacyItems from '../test/fixtures/legacy-items.json'
import itemsJson from '../../presets/items.json'
import { DEFAULT_TENT_PRESET_ID, defaultTentPreset, loadGenericTents } from '../test/genericTents'
import { genericTentsFrom, itemPresetsFrom, loadItemPresets } from './presets'

describe('loadItemPresets', () => {
  it('저장소 presets/items.json 뒤에 사람 모형 셋을 더해 읽는다(소유자 요청 2026-12-22)', () => {
    const items = loadItemPresets()
    expect(items).toHaveLength(itemsJson.items.length + 3)
    expect(items.slice(-3)).toEqual(PERSON_PRESETS)
    expect(new Set(items.map((p) => p.id)).size).toBe(items.length)
  })

  it('예전 예시 20개(테스트 고정 데이터)도 같은 파서로 읽고 그때 있던 카테고리 6개(야전침대·난로는 나중에 생김)가 모두 있다', () => {
    const items = itemPresetsFrom(legacyItems)
    expect(items).toHaveLength(20)
    expect(new Set(items.map((p) => p.category))).toEqual(new Set(SHAPE_CATEGORIES.filter((c) => c !== 'COT' && c !== 'STOVE')))
    expect(new Set(items.map((p) => p.id)).size).toBe(20)
  })

  it('원·다각형 물건도 그대로 읽는다', () => {
    const items = itemPresetsFrom(legacyItems)
    expect(items.find((p) => p.id === 'items/stool-round-d35')?.shape).toEqual({ kind: 'circle', d: 35 })
    expect(items.find((p) => p.id === 'items/table-hex-80')?.shape.kind).toBe('polygon')
  })

  it('두 번 불러도 같은 배열을 돌려준다(한 번만 파싱)', () => {
    expect(loadItemPresets()).toBe(loadItemPresets())
  })
})

describe('loadGenericTents·defaultTentPreset', () => {
  it('일반 예시 텐트 5개를 읽는다', () => {
    const tents = loadGenericTents()
    expect(tents.map((t) => t.id)).toEqual([
      'generic/dome-2p',
      'generic/tunnel-4p',
      'generic/living-shell',
      'generic/bell-4m',
      'generic/tipi-hex',
    ])
    expect(loadGenericTents()).toBe(tents)
  })

  it('시작 텐트는 터널 4인 예시다', () => {
    const t = defaultTentPreset()
    expect(t.id).toBe(DEFAULT_TENT_PRESET_ID)
    expect(t.model).toBe('터널 4인')
    expect(t.tent.name).toBe('터널 4인 예시')
    expect(t.tent.outer).toEqual({ kind: 'rect', w: 620, h: 320 })
    expect(t.tent.inners).toHaveLength(1)
  })
})

describe('파싱 실패', () => {
  it('물건 파일에 문제가 있으면 이유를 담아 throw한다', () => {
    const bad = { items: [{ id: 'items/x', name: '', category: 'MAT', shape: { kind: 'rect', w: 0, h: 60 }, color: 'green', countsArea: true }] }
    expect(() => itemPresetsFrom(bad)).toThrow(/items\.json items\[0\]/)
  })

  it('텐트 파일에 문제가 있으면 이유를 담아 throw한다', () => {
    const bad = { presets: [{ id: 'x/x', model: '잘못', tent: { name: 'x', outer: { kind: 'circle', d: 0 }, inners: [] } }] }
    expect(() => genericTentsFrom(bad)).toThrow(/generic\.json presets\[0\]\.tent\.outer/)
  })
})

describe('조사한 높이(소유자 요청 2026-12-22)', () => {
  const real = () => loadItemPresets().filter((p) => p.person === undefined)
  /** 사각형은 [가로, 세로], 원은 [지름] */
  const size = ({ shape }: ReturnType<typeof real>[number]) => (shape.kind === 'rect' ? [shape.w, shape.h] : shape.kind === 'circle' ? [shape.d] : [])

  it('의자는 모두 앉는 면 높이가 있고 전체 높이보다 낮음(제조사 표기, 체어투만 같은 크기 변형의 값)', () => {
    const chairs = real().filter((p) => p.category === 'CHAIR')
    expect(Object.fromEntries(chairs.map((p) => [p.name, p.seatHeight]))).toEqual({
      'Chair Zero': 16.5,
      'Chair Zero LT': 17.5,
      'Chair Zero Large': 22.5,
      'Chair One': 22.5,
      'Chair One (re)': 23,
      'Chair One High-Back (re)': 25,
      'Chair Two': 24,
      'Sunset Chair': 30,
      'Sunset Chair (re)': 28,
      'Savanna Chair': 30,
    })
    for (const p of chairs) expect(p.seatHeight!).toBeLessThan(p.height!)
  })

  it('매트 높이 = 제조사 표기 두께(인치만 적힌 것은 cm로 바꿈)', () => {
    const cm = (name: string) => (name.startsWith('Eclipse') ? 10.2 : name.startsWith('Tensor Elite') ? 7.6 : name.startsWith('Tensor') ? 8.9 : 9)
    const mats = real().filter((p) => p.category === 'MAT')
    expect(mats).toHaveLength(20)
    for (const p of mats) expect([p.name, p.height]).toEqual([p.name, cm(p.name)])
  })

  it('야전침대는 분류 「야전침대」, 크기·높이 = 제조사 조립 치수(소유자 요청 2026-12-22)', () => {
    const cots = real().filter((p) => p.category === 'COT')
    expect(cots.every((p) => p.brand === 'Helinox')).toBe(true)
    expect(Object.fromEntries(cots.map((p) => [p.name, [...size(p), p.height]]))).toEqual({
      'Cot One Convertible': [66.5, 191, 16.5],
      'Cot One Convertible LT': [66.5, 191, 16.5],
      'Cot One Convertible Long': [66.5, 211, 16.5],
      'Cot One Convertible Insulated': [67, 191, 15.5],
      'Cot Max Convertible': [75, 211, 16.5],
      'Lite Cot': [58, 187, 12.5],
      'Tactical Cot Convertible': [66.5, 191, 16.5],
      'High Cot One': [66.5, 191, 38],
      'High Cot One Long': [66.5, 211, 38],
      'High Cot One Home': [68, 190, 38],
    })
  })

  it('난로·팬히터는 분류 「난로」, 크기·높이 = 제조사 표기(둥근 것은 받침 지름, 소유자 요청 2026-12-22)', () => {
    const heaters = real().filter((p) => p.category === 'STOVE')
    expect(new Set(heaters.map((p) => p.brand))).toEqual(new Set(['Toyotomi', 'Paseco', 'Shinil']))
    expect(Object.fromEntries(heaters.map((p) => [p.name, [...size(p), p.height]]))).toEqual({
      'Rainbow RL-25': [38.8, 48.6],
      'Rainbow RB-25': [38.8, 47.5],
      'Moon Lighter ML-N25': [38.8, 47.5],
      'Classic CL-N25': [38.8, 48],
      'Gear Mission RR-GER25': [38.8, 48],
      'Gear Mission KS-GE67': [48.2, 58.3],
      'KS-67H': [48.2, 58.3],
      'KSR-57': [48.2, 58.2],
      'KR-47A': [47.4, 56.1],
      'Gear Mission RS-GE23': [42.2, 33, 44.6],
      'RS-H29': [31.2, 35.6, 46],
      'RS-S2924': [42.8, 31.5, 45.3],
      'RS-NW30': [56.2, 27.9, 45.5],
      'CAMP-10 PRO': [32.5, 48],
      'CAMP-10 SUNSET': [32.5, 48],
      'CAMP-25S': [44.5, 62.2],
      'CAMP-27': [44.5, 62.2],
      'CAMP-28': [44.5, 62.2],
      'CAMP-29G': [44.5, 62.2],
      'CAMP-30': [44.5, 62.2],
      'CAMP-8000': [44.5, 53],
      'PKH-2900': [44.5, 29.5, 49.5],
      'Fan Heater CAMP-5000N': [47.4, 32.2, 44],
      'Fan Heater 300 SFH-C304DMA': [37.1, 29.9, 42.9],
      'Fan Heater 900 SFH-C904DMA': [46.6, 34.9, 44.5],
      'Fan Heater 1200 SFH-1200IR': [52.7, 35.7, 45.5],
    })
  })
})
