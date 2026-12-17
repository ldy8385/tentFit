import { describe, expect, it } from 'vitest'
import { dimValue, outlineSize } from '../core/dimEdit'
import { cornerRing } from '../core/geom'
import { migrateLayout } from '../core/migrate'
import { createLayout, round1, type Inner, type Item, type Layout } from '../core/model'
import { withRadii } from '../core/radii'
import { shapeFromTemplate } from '../core/templates'
import { validateLayout } from '../core/validate'
import { applyAllRadii, applyDim, applyTip, DIM_INVALID_MESSAGE, DIM_ROUND_TIP_MESSAGE, subjectSpec, type DimSubject } from './dimActions'
import { createStores, type Stores } from './stores'
import { HEXAGON_EDGE_MESSAGE, PENTAGON_TIP_MESSAGE } from './tentActions'

const NOW = '2026-10-14T00:00:00.000Z'

const IN1: Inner = { id: 'in1', name: '이너 1', shape: { kind: 'rect', w: 200, h: 200 }, template: { kind: 'rect', w: 200, h: 200 }, x: -150, y: 0, rotation: 0 }
const IN2: Inner = { id: 'in2', name: '이너 2', shape: { kind: 'rect', w: 200, h: 200 }, template: { kind: 'rect', w: 200, h: 200 }, x: 150, y: 0, rotation: 0 }
const MAT: Item = { id: 'm', name: '매트', shape: { kind: 'rect', w: 200, h: 60 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'MAT', countsArea: true }

function setup(mode: 'tent' | 'place' = 'tent'): Stores {
  const layout: Layout = {
    ...createLayout(
      { name: 't', outer: { kind: 'rect', w: 600, h: 300 }, outerTemplate: { kind: 'rect', w: 600, h: 300 }, inners: [IN1, IN2] },
      { name: 'l', id: 'l1', now: NOW },
    ),
    items: [MAT],
  }
  return createStores(layout, { mode })
}

const outer: DimSubject = { kind: 'tent', target: 'outer' }
const in1: DimSubject = { kind: 'tent', target: { innerId: 'in1' } }
const mat: DimSubject = { kind: 'item', id: 'm' }

describe('applyDim(텐트 대상)', () => {
  it('외곽 가로를 비율 유지로 → 템플릿째 같은 배율, 실행 취소 1칸', () => {
    const s = setup()
    expect(applyDim(s, outer, { kind: 'w' }, 900, true)).toEqual({ ok: true })
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual({ kind: 'rect', w: 900, h: 450 })
    s.doc.getState().undo()
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual({ kind: 'rect', w: 600, h: 300 })
  })

  it('같은 값이면 기록 없음', () => {
    const s = setup()
    applyDim(s, outer, { kind: 'w' }, 600, true)
    expect(s.doc.getState().canUndo).toBe(false)
  })

  it('이너끼리 새로 겹치면 거부(문구), 문서 그대로', () => {
    const s = setup()
    const r = applyDim(s, in1, { kind: 'w' }, 420, false)
    expect(r.ok).toBe(false)
    expect(s.doc.getState().layout.tent.inners[0]?.shape).toEqual(IN1.shape)
  })

  it('범위 밖·육각형 문구', () => {
    const s = setup()
    expect(applyDim(s, outer, { kind: 'h' }, 0, false)).toEqual({ ok: false, error: '1~5,000 사이로 입력해 주세요' })
    s.doc.getState().commit((d) => {
      d.tent.outerTemplate = { kind: 'hexagon', w: 600, h: 300, edge: 300 }
      d.tent.outer = { kind: 'polygon', points: [[-150, -150], [150, -150], [300, 0], [150, 150], [-150, 150], [-300, 0]] }
    })
    expect(applyDim(s, outer, { kind: 'edge', index: 0 }, 700, false)).toEqual({ ok: false, error: HEXAGON_EDGE_MESSAGE })
  })

  it('측정 중이면 아무것도 하지 않음', () => {
    const s = setup()
    s.ui.getState().patch({ measuring: true })
    expect(applyDim(s, outer, { kind: 'w' }, 900, true)).toEqual({ ok: true })
    expect(s.doc.getState().canUndo).toBe(false)
  })

  it('모든 모서리 반지름', () => {
    const s = setup()
    expect(applyAllRadii(s, outer, 20)).toEqual({ ok: true })
    expect(s.doc.getState().layout.tent.outer).toEqual({ kind: 'rect', w: 600, h: 300, radii: [20, 20, 20, 20] })
    expect(applyAllRadii(s, { kind: 'tent', target: 'outer' }, -1)).toEqual({ ok: false, error: '0~5,000 사이로 입력해 주세요' })
  })
})

describe('applyDim(정N각형 텐트): 넣은 값이 저장 뒤에도 그대로(전체 점검 2026-11-30)', () => {
  const PENTA = { kind: 'ngon', n: 5, sizeBy: 'diameter', size: 400 } as const
  const width = (s: Stores) => dimValue(s.doc.getState().layout.tent.outer, { kind: 'w' }) as number

  function pentaStores(): Stores {
    const layout = createLayout({ name: 't', outer: shapeFromTemplate(PENTA), outerTemplate: PENTA, inners: [] }, { name: 'l', id: 'l1', now: NOW })
    return createStores(layout, { mode: 'tent' })
  }

  it('가로 200.7 → 200.7로 보이고 정5각형으로 남음, 다시 열어도(문서 검사) 그대로', () => {
    const s = pentaStores()
    expect(applyDim(s, outer, { kind: 'w' }, 200.7, true)).toEqual({ ok: true })
    expect(width(s)).toBeCloseTo(200.7, 6)
    const { layout } = s.doc.getState()
    expect(layout.tent.outerTemplate?.kind).toBe('ngon')
    const opened = validateLayout(migrateLayout(JSON.parse(JSON.stringify(layout))))
    expect(opened.issues).toEqual([])
    expect(opened.layout.tent.outer).toEqual(layout.tent.outer)
  })

  it('그 뒤 모서리를 둥글게 해도 꼭짓점 자리가 되돌아가지 않음', () => {
    const s = pentaStores()
    applyDim(s, outer, { kind: 'w' }, 200.7, true)
    const before = cornerRing(s.doc.getState().layout.tent.outer)
    expect(applyDim(s, outer, { kind: 'radius', index: 0 }, 5, true)).toEqual({ ok: true })
    expect(cornerRing(s.doc.getState().layout.tent.outer)).toEqual(before)
    expect(s.doc.getState().layout.tent.outerTemplate?.kind).toBe('ngon')
  })
})

describe('applyTip(오각형 텐트의 전실 깊이)', () => {
  const PENTA = { kind: 'pentagon', w: 500, h: 300, tip: 100, dir: 'right' } as const
  const withTip = (r: number): Stores => {
    const layout = createLayout({ name: 't', outer: withRadii(shapeFromTemplate(PENTA), [0, 0, r, 0, 0]), outerTemplate: PENTA, inners: [] }, { name: 'l', id: 'l1', now: NOW })
    return createStores(layout, { mode: 'tent' })
  }

  it('뾰족하면 템플릿 값 그대로 반영, 실행 취소 1칸. 같은 값·측정 중이면 기록 없음', () => {
    const s = withTip(0)
    expect(applyTip(s, 'outer', 100)).toEqual({ ok: true })
    expect(s.doc.getState().canUndo).toBe(false)
    expect(applyTip(s, 'outer', 130)).toEqual({ ok: true })
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual({ ...PENTA, tip: 130 })
    s.doc.getState().undo()
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual(PENTA)
    s.ui.getState().patch({ measuring: true })
    applyTip(s, 'outer', 130)
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual(PENTA)
  })

  it('반올림 자리를 옮겨 맞춘 오각형도 저장·재열기 뒤 넣은 값 그대로', () => {
    const tpl = { kind: 'pentagon', w: 213.3, h: 341.7, tip: 151.3, dir: 'front' } as const
    const base = shapeFromTemplate(tpl)
    const tip = cornerRing(base).findIndex((p) => Math.abs(p[0]) < 0.06)
    for (const value of [331.1, 375.5, 464.3, 730.9]) {
      const layout = createLayout({ name: 't', outer: withRadii(base, [0, 1, 2, 3, 4].map((i) => (i === tip ? 23.7 : 0))), outerTemplate: tpl, inners: [] }, { name: 'l', id: 'l1', now: NOW })
      const s = createStores(layout, { mode: 'tent' })
      expect(applyDim(s, { kind: 'tent', target: 'outer' }, { kind: 'h' }, value, false)).toEqual({ ok: true })
      const saved = s.doc.getState().layout
      expect(round1(outlineSize(saved.tent.outer).h), String(value)).toBe(value)
      expect(saved.tent.outerTemplate?.kind).toBe('pentagon')
      const opened = validateLayout(migrateLayout(JSON.parse(JSON.stringify(saved))))
      expect(opened.ok && opened.layout.tent).toEqual(saved.tent)
    }
  })

  it('만들 수 없는 깊이의 문구: 전체보다 깊음, 둥근 끝이 반원이라 더 길어지지 않음', () => {
    expect(applyTip(withTip(0), 'outer', 500)).toEqual({ ok: false, error: PENTAGON_TIP_MESSAGE })
    expect(applyTip(withTip(150), 'outer', 180)).toEqual({ ok: false, error: DIM_ROUND_TIP_MESSAGE })
  })
})

describe('applyDim(물건)', () => {
  it('매트 세로를 비율 유지로', () => {
    const s = setup('place')
    expect(applyDim(s, mat, { kind: 'h' }, 30, true)).toEqual({ ok: true })
    expect(s.doc.getState().layout.items[0]?.shape).toEqual({ kind: 'rect', w: 100, h: 30 })
  })

  it('모서리 하나만 둥글게, 원은 반지름 없음 문구', () => {
    const s = setup('place')
    applyDim(s, mat, { kind: 'radius', index: 2 }, 12, true)
    expect(s.doc.getState().layout.items[0]?.shape).toEqual({ kind: 'rect', w: 200, h: 60, radii: [0, 0, 12, 0] })
    s.doc.getState().commit((d) => {
      d.items[0]!.shape = { kind: 'circle', d: 50 }
    })
    expect(applyDim(s, mat, { kind: 'radius', index: 0 }, 5, true)).toEqual({ ok: false, error: DIM_INVALID_MESSAGE })
  })

  it('subjectSpec: 없는 물건·이너는 null', () => {
    const s = setup()
    const layout = s.doc.getState().layout
    expect(subjectSpec(layout, { kind: 'item', id: 'x' })).toBeNull()
    expect(subjectSpec(layout, { kind: 'tent', target: { innerId: 'x' } })).toBeNull()
    expect(subjectSpec(layout, in1)?.template).toEqual(IN1.template)
  })
})
