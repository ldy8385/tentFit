import { describe, expect, it } from 'vitest'
import { canopyOf } from './canopy'
import { createLayout, type Item, type Layout, type Tent } from './model'
import { faceAxes, sideView, SIDE_FACE_LABELS, SIDE_FACES } from './sideView'

/** 200×100 바닥(x ±100, y ±50) 가운데 기둥 100cm = 사각뿔. 높이 = 100 × min(1 − |x|/100, 1 − |y|/50) */
const PYRAMID: Tent = { name: '뿔', outer: { kind: 'rect', w: 200, h: 100 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }] }

function thing(id: string, x: number, y: number, over: Partial<Item> = {}): Item {
  return { id, name: id, shape: { kind: 'rect', w: 40, h: 40 }, x, y, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true, ...over }
}

function layoutOf(tent: Tent, items: Item[]): Layout {
  const l = createLayout(tent, { name: '옆면', id: 'L', now: '2026-12-21T00:00:00.000Z' })
  l.items = items
  return l
}

describe('옆면 보기 계산(소유자 요청 2026-12-21)', () => {
  it('네 면과 이름: 앞 = 화면 아래(y+) 쪽, 보는 사람 오른쪽이 u+', () => {
    expect(SIDE_FACES).toEqual(['front', 'back', 'left', 'right'])
    expect(SIDE_FACE_LABELS).toEqual({ front: '앞', back: '뒤', left: '왼쪽', right: '오른쪽' })
    expect(faceAxes('front')).toEqual({ u: [1, 0], n: [0, 1] })
    expect(faceAxes('back')).toEqual({ u: [-1, 0], n: [0, -1] })
    expect(faceAxes('left')).toEqual({ u: [0, 1], n: [-1, 0] })
    expect(faceAxes('right')).toEqual({ u: [0, -1], n: [1, 0] })
  })

  it('앞: 바닥 폭·윤곽·가장 높은 곳, 물건은 먼 것부터(가까울수록 near가 큼)', () => {
    const l = layoutOf(PYRAMID, [thing('table', 60, 20, { category: 'TABLE' }), thing('chair', 0, 0)])
    const v = sideView(l, canopyOf(l.tent), 'front')
    expect(v.floor).toEqual([-100, 100])
    expect(v.peak).toBeCloseTo(100, 5)
    expect(v.skin![0]).toEqual([-100, 0])
    expect(v.skin!.at(-1)).toEqual([100, 0])
    expect(v.items.map((it) => it.id)).toEqual(['chair', 'table'])
    const [chair, table] = v.items
    expect(chair).toMatchObject({ u0: -20, u1: 20, h: 50, clash: false })
    expect(chair!.near).toBeCloseTo(0.5, 5)
    expect(table).toMatchObject({ u0: 40, u1: 80, h: 30 })
    expect(table!.near).toBeCloseTo(0.7, 5)
  })

  it('빨간 테두리: 바닥 어느 점에서든 텐트 높이가 물건보다 낮으면(테이블 모서리 높이 20 < 30)', () => {
    const l = layoutOf(PYRAMID, [thing('table', 60, 20, { category: 'TABLE' }), thing('chair', 0, 0), thing('tall', 0, 0, { height: 70 })])
    const byId = new Map(sideView(l, canopyOf(l.tent), 'front').items.map((it) => [it.id, it]))
    expect(byId.get('table')!.clash).toBe(true)
    expect(byId.get('chair')!.clash).toBe(false) // 모서리(20,20) 높이 60 ≥ 50
    expect(byId.get('tall')!.clash).toBe(true) // 70 > 60
  })

  it('텐트 밖 물건은 겨루지 않음, 오른쪽 면은 u = −y·먼 쪽이 x 작은 쪽', () => {
    const l = layoutOf(PYRAMID, [thing('out', 300, 0), thing('a', -50, 0), thing('b', 50, 0)])
    const v = sideView(l, canopyOf(l.tent), 'right')
    expect(v.floor).toEqual([-50, 50])
    expect(v.items.map((it) => it.id)).toEqual(['a', 'b', 'out'])
    expect(v.items.find((it) => it.id === 'out')!.clash).toBe(false)
    const b = v.items.find((it) => it.id === 'b')!
    expect([b.u0, b.u1]).toEqual([-20, 20])
  })

  it('폴대가 없으면 윤곽·높이 없이 바닥 폭과 물건만(분류 기본 높이)', () => {
    const tent: Tent = { name: '평', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] }
    const l = layoutOf(tent, [thing('mat', 0, 0, { category: 'MAT' })])
    const v = sideView(l, canopyOf(l.tent), 'left')
    expect(v.skin).toBeNull()
    expect(v.peak).toBeNull()
    expect(v.floor).toEqual([-50, 50])
    expect(v.items[0]).toMatchObject({ id: 'mat', h: 9, clash: false })
  })
})
