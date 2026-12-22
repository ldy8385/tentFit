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

  it('예전 예시 20개(테스트 고정 데이터)도 같은 파서로 읽고 카테고리 6개가 모두 있다', () => {
    const items = itemPresetsFrom(legacyItems)
    expect(items).toHaveLength(20)
    expect(new Set(items.map((p) => p.category))).toEqual(new Set(SHAPE_CATEGORIES))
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
