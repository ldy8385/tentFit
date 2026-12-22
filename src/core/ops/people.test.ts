import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { pointInRing, worldRing } from '../geom'
import { createLayout, DEFAULT_SEAT, seatHeightOf, type Item, type Layout } from '../model'
import { PERSON_PRESETS, personHeight, personHip, personShape } from '../person'
import { itemFromPreset } from './items'
import { settlePeople } from './people'

const person = (pose: 'lie' | 'sit' | 'stand', x = 0, y = 0, over: Partial<Item> = {}): Item => ({
  ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === pose)!, [x, y]),
  id: pose,
  ...over,
})
const thing = (id: string, category: Item['category'], w: number, h: number, x = 0, y = 0, over: Partial<Item> = {}): Item => ({
  id,
  name: id,
  category,
  shape: { kind: 'rect', w, h },
  x,
  y,
  rotation: 0,
  color: 'green',
  countsArea: true,
  ...over,
})
const mat = (id: string, height: number, x = 0, w = 60) => thing(id, 'MAT', w, 190, x, 0, { height })
const chair = (over: Partial<Item> = {}, x = 0, y = 0) => thing('chair', 'CHAIR', 52, 50, x, y, over)
const layoutOf = (...items: Item[]): Layout => ({ ...createLayout({ name: '시험', outer: { kind: 'rect', w: 600, h: 600 }, inners: [] }, { name: '시험' }), items })
const settled = (l: Layout) =>
  produce(l, (d) => {
    settlePeople(d)
  })
const get = (l: Layout, id: string) => l.items.find((it) => it.id === id)!

describe('사람을 매트 위에(소유자 요청 2026-12-22)', () => {
  it('누운·앉은·일어선 사람 모두 매트 두께만큼 올라가고, 자리와 모양은 그대로', () => {
    for (const pose of ['lie', 'sit', 'stand'] as const) {
      const before = person(pose, 3, 4, { rotation: 10 })
      const it_ = get(settled(layoutOf(mat('m', 9), before)), pose)
      expect(it_.person).toEqual({ pose, stature: 170, lift: 9 })
      expect(it_.height).toBeCloseTo(personHeight({ pose, stature: 170 }) + 9, 5)
      expect(it_).toMatchObject({ x: 3, y: 4, rotation: 10, shape: before.shape })
    }
  })

  it('매트를 나중에 놓아도(위에 그려져도) 사람이 매트 위', () => {
    expect(get(settled(layoutOf(person('lie'), mat('m', 9))), 'lie').person?.lift).toBe(9)
  })

  it('두께를 적지 않은 매트는 매트 기본 높이(9cm)', () => {
    expect(get(settled(layoutOf(thing('m', 'MAT', 60, 190), person('lie'))), 'lie').person?.lift).toBe(9)
  })

  it('몸통의 절반 넘게 올라와야 매트 위: 살짝 걸치면 바닥', () => {
    // 몸통 폭 약 36cm(누움). 매트 가장자리 x=30
    expect(get(settled(layoutOf(mat('m', 9), person('lie', 25))), 'lie').person?.lift).toBe(9)
    expect(get(settled(layoutOf(mat('m', 9), person('lie', 36))), 'lie').person?.lift).toBeUndefined()
  })

  it('나란히 붙인 매트 둘에 걸치면 그 매트 위, 두께가 다르면 몸통 절반을 받치는 쪽', () => {
    const two = (hl: number, hr: number, x: number) => get(settled(layoutOf(mat('l', hl, -30), mat('r', hr, 30), person('lie', x))), 'lie').person?.lift
    expect(two(9, 9, 0)).toBe(9)
    expect(two(5, 10, 10)).toBe(10)
    expect(two(5, 10, -10)).toBe(5)
  })

  it('겹쳐 놓은 매트는 두꺼운 쪽 하나만(더하지 않음)', () => {
    expect(get(settled(layoutOf(mat('a', 5), mat('b', 9), person('sit'))), 'sit').person?.lift).toBe(9)
  })

  it('매트에서 내리거나 매트를 지우면 바닥으로', () => {
    const up = settled(layoutOf(mat('m', 9), person('lie')))
    const off = get(settled({ ...up, items: [up.items[0]!, { ...up.items[1]!, x: 200 }] }), 'lie')
    expect(off.person).toEqual({ pose: 'lie', stature: 170 })
    expect(off.height).toBe(personHeight({ pose: 'lie', stature: 170 }))
    expect(get(settled({ ...up, items: [up.items[1]!] }), 'lie').person).toEqual({ pose: 'lie', stature: 170 })
  })

  it('야전침대도 매트처럼 침대 높이만큼(소유자 요청 2026-12-22), 매트를 겹치면 높은 쪽 하나만', () => {
    const cot = thing('cot', 'COT', 66.5, 191, 0, 0, { height: 38 })
    for (const pose of ['lie', 'sit', 'stand'] as const) expect(get(settled(layoutOf(cot, person(pose))), pose).person?.lift).toBe(38)
    // 무엇 위인지도 적어 속성 칸에 「야전침대 위」로 보임. 더 높은 매트가 받치면 매트 위, 내려오면 지움
    const on = (...items: Item[]) => get(settled(layoutOf(...items)), 'lie').person
    expect(on(cot, person('lie'))).toEqual({ pose: 'lie', stature: 170, lift: 38, cot: true })
    expect(on(cot, mat('m', 9), person('lie'))).toEqual({ pose: 'lie', stature: 170, lift: 38, cot: true })
    expect(on(cot, mat('m', 40), person('lie'))).toEqual({ pose: 'lie', stature: 170, lift: 40 })
    const up = settled(layoutOf(cot, person('lie')))
    expect(get(settled({ ...up, items: up.items.filter((it) => it.id !== 'cot') }), 'lie').person).toEqual({ pose: 'lie', stature: 170 })
    // 같은 높이의 매트로 바뀌어도 「야전침대」가 남지 않음
    expect(get(settled({ ...up, items: up.items.map((it) => (it.id === 'cot' ? { ...it, category: 'MAT' as const } : it)) }), 'lie').person).toEqual({ pose: 'lie', stature: 170, lift: 38 })
    expect(settled(up)).toBe(up)
    expect(get(settled(layoutOf(thing('cot', 'COT', 66.5, 191), person('lie'))), 'lie').person?.lift).toBe(16.5)
  })

  it('테이블·깔개·난로·기타 위는 바닥으로 봄', () => {
    for (const c of ['TABLE', 'RUG', 'ETC', 'FURNITURE'] as const) expect(get(settled(layoutOf(thing('t', c, 200, 200), person('sit'))), 'sit').person).toEqual({ pose: 'sit', stature: 170 })
  })
})

describe('앉은 사람을 의자에(소유자 요청 2026-12-22)', () => {
  it('의자에 앉은 모습으로 바뀌고 앉는 면 높이에 맞춤. 엉덩이 자리·회전은 그대로', () => {
    for (const rotation of [0, 40, 180]) {
      const before = person('sit', 2, 5, { rotation })
      const after = get(settled(layoutOf(chair({ seatHeight: 22.5, height: 65 }), before)), 'sit')
      expect(after.person).toEqual({ pose: 'sit', stature: 170, seat: 22.5 })
      expect(after.shape).toEqual(personShape({ pose: 'sit', stature: 170, seat: 22.5 }))
      expect(after.height).toBeCloseTo(115, 1)
      expect(after.rotation).toBe(rotation)
      const [a, b] = [personHip(before), personHip(after)]
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.1)
    }
  })

  it('의자에서 빼거나 의자를 옮기면 다시 가부좌, 엉덩이 자리 그대로', () => {
    const on = settled(layoutOf(chair({ seatHeight: 22.5 }), person('sit', 2, 5, { rotation: 40 })))
    const off = get(settled({ ...on, items: [{ ...on.items[0]!, x: 200 }, on.items[1]!] }), 'sit')
    expect(off.person).toEqual({ pose: 'sit', stature: 170 })
    expect(off.shape).toEqual(personShape({ pose: 'sit', stature: 170 }))
    expect(off.x).toBeCloseTo(2, 0)
    expect(off.y).toBeCloseTo(5, 0)
  })

  it('다시 계산해도 그대로(같은 참조): 앉은 채로 왔다 갔다 하지 않음', () => {
    for (const x of [-25, -10, 0, 20, 25.9]) {
      const once = settled(layoutOf(chair({ seatHeight: 22.5 }), person('sit', x, -8)))
      expect(settled(once)).toBe(once)
    }
  })

  it('의자 가장자리 밖에 엉덩이가 있으면 앉지 않음', () => {
    const l = settled(layoutOf(chair(), person('sit', 40)))
    expect(pointInRing(personHip(get(l, 'sit')), worldRing(get(l, 'chair')))).toBe(false)
    expect(get(l, 'sit').person?.seat).toBeUndefined()
  })

  it('누운·일어선 사람은 의자 위에 놓아도 그대로', () => {
    for (const pose of ['lie', 'stand'] as const) expect(get(settled(layoutOf(chair(), person(pose))), pose).person).toEqual({ pose, stature: 170 })
  })

  it('매트와 의자가 겹친 자리면 의자에 앉음', () => {
    expect(get(settled(layoutOf(mat('m', 9), chair({ seatHeight: 20 }), person('sit'))), 'sit').person).toEqual({ pose: 'sit', stature: 170, seat: 20 })
  })

  it('앉는 면 높이를 모르면 22.5cm, 의자가 그보다 낮으면 의자 높이', () => {
    expect(DEFAULT_SEAT).toBe(22.5)
    expect(seatHeightOf({ category: 'CHAIR' })).toBe(22.5)
    expect(seatHeightOf({ category: 'CHAIR', height: 15 })).toBe(15)
    expect(seatHeightOf({ category: 'CHAIR', height: 15, seatHeight: 30 })).toBe(30)
  })

  it('사람이 없으면 아무것도 바꾸지 않음(같은 참조)', () => {
    const l = layoutOf(mat('m', 9), chair())
    expect(settled(l)).toBe(l)
  })
})
