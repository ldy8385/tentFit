import { describe, expect, it } from 'vitest'
import { pointInRing } from './geom'
import { tentHeightsOf } from './innerHeight'
import { itemFromPreset } from './ops/items'
import { PERSON_PRESETS, personHeight, personShape } from './person'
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

  it('이너 끝까지 붙인 매트는 닿지 않음: 이너 둘레 10cm는 수직 벽(소유자 요청 2026-12-22)', () => {
    // 이너 끝의 플라이 높이는 10cm. 10.2 = 프리셋 매트 중 가장 두꺼운 것
    const tent: Tent = {
      name: '뿔',
      outer: { kind: 'rect', w: 200, h: 200 },
      inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 180, h: 180 }, x: 0, y: 0, rotation: 0 }],
      poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
    }
    const l = layoutOf(tent, [thing('mat', 70, 70, { height: 10.2 }), thing('box', 70, 70, { height: 20 })])
    const v = sideView(l, hts(l), 'front')
    const clash = new Map(v.items.map((it) => [it.id, it.clash]))
    expect(clash.get('mat')).toBe(false)
    expect(clash.get('box')).toBe(true)
    // 옆면의 이너 윤곽도 끝에서 10cm까지 곧게 섬
    expect(v.inners[0]!.skin.slice(0, 2)).toEqual([
      [-90, 0],
      [-90, 10],
    ])
    expect(v.inners[0]!.skin.slice(-2)).toEqual([
      [90, 10],
      [90, 0],
    ])
  })

  describe('사람 모형(소유자 요청 2026-12-22)', () => {
    /** 400×400 바닥, 가운데 기둥 150cm. 높이 = 150 × (1 − max(|x|,|y|)/200) */
    const WIDE: Tent = { name: '넓은 뿔', outer: { kind: 'rect', w: 400, h: 400 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 150 }] }
    const person = (pose: 'lie' | 'sit' | 'stand', x: number, y = 0): Item => ({ ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === pose)!, [x, y]), id: pose })
    const viewOf = (it: Item, face: 'front' | 'left' = 'front', tent: Tent = WIDE) => {
      const l = layoutOf(tent, [it])
      return sideView(l, hts(l), face).items[0]!
    }

    it('앉은 사람: 부위별 높이로 재서, 낮은 무릎이 벽 가까이 가도 닿지 않음', () => {
      const it = viewOf(person('sit', 50)) // 무릎 끝 x=91(높이 81), 어깨 끝 73(95), 머리 끝 58(106)
      expect(it.h).toBeCloseTo(92.5, 1)
      expect(it.u1).toBeCloseTo(91, 0)
      expect(it.clash).toBe(false)
      expect(it.overs).toEqual([])
      // 같은 크기 상자였다면 닿음
      expect(viewOf({ ...thing('box', 50, 0, { height: 92.5 }), shape: { kind: 'rect', w: 82, h: 54 } }).clash).toBe(true)
    })

    it('매트·의자 위(소유자 요청 2026-12-22): 올라간 만큼 머리가 닿고, 윤곽도 그 높이에서 시작', () => {
      const on = (over: object, x: number) => {
        const p = { pose: 'sit' as const, stature: 170, ...over }
        return viewOf({ ...person('sit', x), person: p, shape: personShape(p), height: personHeight(p) })
      }
      // 머리 끝 x=68 위 천 99cm
      expect(on({}, 60).clash).toBe(false)
      expect(on({ lift: 9 }, 60).clash).toBe(true) // 101.5
      expect(on({ seat: 22.5 }, 0).h).toBeCloseTo(115, 1)
      const low = (it: ReturnType<typeof viewOf>) => Math.min(...it.body!.flat().map(([, z]) => z))
      expect(low(on({ lift: 9 }, 0))).toBeCloseTo(9, 1)
      expect(low(on({ seat: 22.5 }, 0))).toBeCloseTo(0, 0)
    })

    it('의자에 앉은 다리는 옆에서 보면 비스듬한 마디(상자가 아님)', () => {
      const p = { pose: 'sit' as const, stature: 170, seat: 22.5 }
      const it = viewOf({ ...person('sit', 0), person: p, shape: personShape(p), height: personHeight(p) }, 'left')
      const inBody = (q: [number, number]) => it.body!.some((ring) => pointInRing(q, ring))
      expect(it.body).toHaveLength(1)
      expect(inBody([20, 36])).toBe(true) // 허벅지
      expect(inBody([20, 12])).toBe(false) // 허벅지 밑은 빔
      expect(inBody([52, 6])).toBe(true) // 발목
    })

    it('머리가 벽에 닿으면 머리 폭만', () => {
      const it = viewOf(person('sit', 80)) // 머리 끝 x=88(높이 84 < 92.5), 어깨 끝 103(73 > 60)
      expect(it.clash).toBe(true)
      expect(it.overs).toHaveLength(1)
      const us = it.overs[0]!.line.map(([u]) => u)
      expect(Math.min(...us)).toBeGreaterThan(71) // 머리 폭 72..88 안
      expect(Math.round(Math.max(...us))).toBe(88)
      for (const [u, z] of it.overs[0]!.line) expect(z).toBeCloseTo(150 * (1 - u / 200), 0)
    })

    it('머리와 무릎이 같은 자리에서 닿으면 머리 쪽을 보임(부위가 바뀌면 선을 나눔)', () => {
      // 높이 90 기둥: 앉은키 92.5는 어디서나 닿고, 무릎(20cm)은 max ≥ 156에서만
      const low: Tent = { ...WIDE, poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 90 }] }
      const it = viewOf(person('sit', 0, 140), 'front', low) // 무릎 앞 y=167(높이 15)
      const zAt = (u: number) => it.overs.flatMap((o) => o.line).reduce((a, b) => (Math.abs(b[0] - u) < Math.abs(a[0] - u) ? b : a))[1]
      expect(it.overs.length).toBeGreaterThanOrEqual(3) // 왼쪽 몸 · 머리 · 오른쪽 몸
      expect(zAt(0)).toBeGreaterThan(25) // 머리 자리 천(y 120 안팎이면 30대), 무릎 쪽 15가 아님
      expect(zAt(35)).toBeLessThan(20)
    })

    it('몸이 텐트 밖으로 걸치면 텐트 안에 든 부분만 재고, 선이 들쭉날쭉하지 않음', () => {
      const lie = viewOf(person('lie', 0, 150)) // y 65..235, 텐트 끝 200
      expect(lie.clash).toBe(true)
      // 종아리 폭(두 다리 사이 틈 빼고)은 텐트 끝을 지나므로 모두 바닥 높이. 허벅지 바깥은 텐트 안에서 끝나 더 높음
      const zs = lie.overs.flatMap((o) => o.line.filter(([u]) => Math.abs(u) > 2 && Math.abs(u) < 10).map(([, z]) => z))
      expect(zs.length).toBeGreaterThan(8)
      expect(Math.max(...zs)).toBeLessThan(1)
      expect(Math.max(...lie.ceiling.map(([, z]) => z))).toBeLessThan(70) // 어깨 끝(팔)까지 이어짐
      const stand = viewOf(person('stand', 0, 260)) // 통째로 밖
      expect(stand).toMatchObject({ clash: false, overs: [], ceiling: [] })
    })

    it('몸 윤곽: 고리로 그리고 폭·높이가 모형과 같음, 물건은 null', () => {
      const it = viewOf(person('sit', 0))
      const us = it.body!.flat().map(([u]) => u)
      const zs = it.body!.flat().map(([, z]) => z)
      expect([Math.min(...us), Math.max(...us)].map(Math.round)).toEqual([-41, 41])
      expect(Math.min(...zs)).toBeCloseTo(0, 1)
      expect(Math.max(...zs)).toBeCloseTo(92.5, 1)
      expect(it.stature).toBe(170)
      const box = viewOf(thing('box', 0, 0))
      expect(box.body).toBeNull()
      expect(box.stature).toBeNull()
    })

    it('누운 사람을 옆에서 보면 키만큼 길고 낮음, 폴대가 없어도 몸은 그림', () => {
      const it = viewOf(person('lie', 0), 'left', { ...WIDE, poles: [] })
      expect(it.u1 - it.u0).toBeCloseTo(170, 0)
      expect(it.h).toBeLessThan(25)
      expect(it.body!.length).toBeGreaterThan(0)
      expect(it.ceiling).toEqual([])
    })

    it('천장선: 앉거나 서면 머리 위만, 누우면 몸 전체 위', () => {
      const sit = viewOf(person('sit', 0)).ceiling
      expect([sit[0]![0], sit.at(-1)![0]].map(Math.round)).toEqual([-8, 8]) // 머리 폭
      expect(Math.min(...sit.map(([, z]) => z))).toBeGreaterThan(131) // 머리(y −21..−2) 위 가장 낮은 곳 134
      const lie = viewOf(person('lie', 0), 'left').ceiling
      expect([lie[0]![0], lie.at(-1)![0]].map(Math.round)).toEqual([-85, 85])
    })
  })
})
