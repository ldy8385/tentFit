import { describe, expect, it } from 'vitest'
import { tentHeightsOf } from './innerHeight'
import { createLayout, type Item, type Layout, type Tent } from './model'
import { faceAxes, sideView, SIDE_FACE_LABELS, SIDE_FACES } from './sideView'
import { buildZones } from './zones'

/** 200×100 바닥(x ±100, y ±50) 가운데 기둥 100cm = 사각뿔. 높이 = 100 × min(1 − |x|/100, 1 − |y|/50) */
const PYRAMID: Tent = { name: '뿔', outer: { kind: 'rect', w: 200, h: 100 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }] }

function thing(id: string, x: number, y: number, over: Partial<Item> = {}): Item {
  return { id, name: id, shape: { kind: 'rect', w: 40, h: 40 }, x, y, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true, ...over }
}

/** 텐트 높이(플라이 + 이너). 폴대가 없으면 null */
const hts = (l: Layout) => tentHeightsOf(l.tent, buildZones(l.tent))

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
    const v = sideView(l, hts(l), 'front')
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

  it('벽 밖으로 나감(clash): 바닥 어느 점에서든 텐트 높이가 물건보다 낮으면(테이블 모서리 높이 20 < 30)', () => {
    const l = layoutOf(PYRAMID, [thing('table', 60, 20, { category: 'TABLE' }), thing('chair', 0, 0), thing('tall', 0, 0, { height: 70 })])
    const byId = new Map(sideView(l, hts(l), 'front').items.map((it) => [it.id, it]))
    expect(byId.get('table')!.clash).toBe(true)
    expect(byId.get('chair')!.clash).toBe(false) // 모서리(20,20) 높이 60 ≥ 50
    expect(byId.get('tall')!.clash).toBe(true) // 70 > 60
  })

  it('천장선(소유자 요청 2026-12-21, 대각 벽): 물건 폭을 따라 그 물건 바로 위 가장 낮은 텐트 높이', () => {
    const l = layoutOf(PYRAMID, [thing('table', 60, 20, { category: 'TABLE' }), thing('chair', 0, 0)])
    const byId = new Map(sideView(l, hts(l), 'front').items.map((it) => [it.id, it]))
    const table = byId.get('table')!
    // 윤곽(깊이 전체 최댓값)은 u=60에서 40cm라 테이블(30)이 안 닿아 보이지만, 테이블 앞쪽 가장자리(y=40) 위 천은 20cm
    expect(table.ceiling[0]![0]).toBeCloseTo(40, 5)
    expect(table.ceiling.at(-1)![0]).toBeCloseTo(80, 5)
    for (const [, z] of table.ceiling) expect(z).toBeCloseTo(20, 0)
    expect(table.clash).toBe(true)
    const chair = byId.get('chair')!
    expect(Math.min(...chair.ceiling.map(([, z]) => z))).toBeCloseTo(60, 0)
    expect(chair.clash).toBe(false)
    // u는 늘어나는 순서
    for (let i = 1; i < table.ceiling.length; i++) expect(table.ceiling[i]![0]).toBeGreaterThanOrEqual(table.ceiling[i - 1]![0])
  })

  it('천장선: 텐트 밖 물건·폴대 없는 텐트는 비어 있음', () => {
    const l = layoutOf(PYRAMID, [thing('out', 300, 0)])
    expect(sideView(l, hts(l), 'front').items[0]!.ceiling).toEqual([])
    const flat: Tent = { name: '평', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] }
    const f = layoutOf(flat, [thing('mat', 0, 0, { category: 'MAT' })])
    expect(sideView(f, hts(f), 'front').items[0]!.ceiling).toEqual([])
  })

  it('텐트 밖 물건은 겨루지 않음, 오른쪽 면은 u = −y·먼 쪽이 x 작은 쪽', () => {
    const l = layoutOf(PYRAMID, [thing('out', 300, 0), thing('a', -50, 0), thing('b', 50, 0)])
    const v = sideView(l, hts(l), 'right')
    expect(v.floor).toEqual([-50, 50])
    expect(v.items.map((it) => it.id)).toEqual(['a', 'b', 'out'])
    expect(v.items.find((it) => it.id === 'out')!.clash).toBe(false)
    const b = v.items.find((it) => it.id === 'b')!
    expect([b.u0, b.u1]).toEqual([-20, 20])
  })

  it('폴대가 없으면 윤곽·높이 없이 바닥 폭과 물건만(분류 기본 높이)', () => {
    const tent: Tent = { name: '평', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] }
    const l = layoutOf(tent, [thing('mat', 0, 0, { category: 'MAT' })])
    const v = sideView(l, hts(l), 'left')
    expect(v.skin).toBeNull()
    expect(v.peak).toBeNull()
    expect(v.floor).toEqual([-50, 50])
    expect(v.items[0]).toMatchObject({ id: 'mat', h: 9, clash: false })
    expect(v.inners).toEqual([])
  })

  it('이너 안 물건은 이너 높이로 재고, 이너 윤곽은 따로(소유자 요청 2026-12-21)', () => {
    // 200×200 사각뿔(가운데 100cm) + 가운데 100×100 이너(연결점 없음 = 자동, 간격 10): 이너 높이 = 플라이 − 10√2
    const tent: Tent = {
      name: '뿔',
      outer: { kind: 'rect', w: 200, h: 200 },
      inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 100 }, x: 0, y: 0, rotation: 0 }],
      poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
    }
    const l = layoutOf(tent, [thing('chair', 0, 0), thing('tall', 0, 0, { height: 70 }), thing('vest', 75, 0, { height: 15 })])
    const v = sideView(l, hts(l), 'front')
    const byId = new Map(v.items.map((it) => [it.id, it]))
    const low = (id: string) => Math.min(...byId.get(id)!.ceiling.map(([, z]) => z))
    // 의자 모서리(±20, ±20) 플라이 80 → 이너 65.9
    expect(low('chair')).toBeCloseTo(80 - 10 * Math.SQRT2, 0)
    expect(byId.get('chair')!.clash).toBe(false)
    expect(byId.get('tall')!.clash).toBe(true) // 70 > 65.9(플라이만 보면 80이라 안 닿음)
    // 이너 밖(전실) 물건은 플라이 높이: x 55..95, 가장 낮은 곳 5cm
    expect(low('vest')).toBeCloseTo(5, 0)
    expect(v.peak).toBeCloseTo(100, 5) // 가장 높은 곳은 플라이
    expect(v.inners.map((it) => it.id)).toEqual(['in'])
    const skin = v.inners[0]!.skin
    expect(skin[0]).toEqual([-50, 0])
    expect(skin.at(-1)).toEqual([50, 0])
    expect(Math.max(...skin.map(([, z]) => z))).toBeCloseTo(100 - 10 * Math.SQRT2, 0)
  })
})
