// 폴대 조작(소유자 요청 2026-12-21): 넣기·점 옮기기·높이·지우기, 외곽 꼭짓점에 붙은 발은 그 꼭짓점을 따라감, 텐트 회전 때 같이 돎.
import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { createLayout, type Layout, type Pole, type Shape, type ShapeTemplate } from '../model'
import { addPole, deletePole, poleHandles, polePoints, setPoleHeight, setPolePoint } from './poles'
import { deleteVertex, insertVertex, rotateTent, setOuterTemplate, setTargetSpec, setVertex } from './tent'

const NOW = '2026-12-21T00:00:00.000Z'
const ARCH: Pole = { id: 'p1', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 }
const RIDGE: Pole = { id: 'r', kind: 'ridge', a: [-50, 0], b: [50, 0], h: 90 }

function layout(poles: Pole[] = [], outer: Shape = { kind: 'rect', w: 210, h: 130 }, outerTemplate?: ShapeTemplate): Layout {
  const tent = { name: '돔', outer, inners: [], ...(outerTemplate ? { outerTemplate } : {}), ...(poles.length > 0 ? { poles } : {}) }
  return createLayout(tent, { name: 'l', id: 'L', now: NOW })
}

describe('폴대 넣기·고치기·지우기', () => {
  it('넣으면 점은 0.1cm, 높이는 길이 범위로 다듬어 끝에 붙인다', () => {
    const next = produce(layout(), (d) => addPole(d, { id: 'x', kind: 'post', at: [10.04, -3.06], h: 120.04 }))
    expect(next.tent.poles).toEqual([{ id: 'x', kind: 'post', at: [10, -3.1], h: 120 }])
    const two = produce(next, (d) => addPole(d, { ...RIDGE, h: 99999 }))
    expect(two.tent.poles?.map((p) => p.id)).toEqual(['x', 'r'])
    expect(two.tent.poles?.[1]?.h).toBe(5000)
  })

  it('점 하나 옮기기(가로지르는 폴대 발 a·b, 기둥 at), 같은 자리면 그대로', () => {
    const l = layout([ARCH, { id: 'q', kind: 'post', at: [0, 0], h: 120 }])
    const moved = produce(l, (d) => {
      setPolePoint(d, 'p1', 'b', [100.04, 60])
      setPolePoint(d, 'q', 'at', [5, 5])
    })
    expect(moved.tent.poles?.[0]).toEqual({ ...ARCH, b: [100, 60] })
    expect(moved.tent.poles?.[1]).toMatchObject({ at: [5, 5] })
    expect(produce(l, (d) => setPolePoint(d, 'p1', 'a', [-105, -65]))).toBe(l)
    expect(produce(l, (d) => setPolePoint(d, 'q', 'a', [1, 1]))).toBe(l) // 기둥에는 a가 없음
    expect(produce(l, (d) => setPolePoint(d, 'nope', 'a', [1, 1]))).toBe(l)
  })

  it('가운데 점(mid): 두 발을 잇는 선에서 벗어난 거리가 기울기, 선을 따라 움직인 만큼은 버림, 0이면 칸을 없앰(소유자 요청 2026-12-22)', () => {
    const side: Pole = { id: 's', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150 }
    const l = layout([side, RIDGE])
    expect(poleHandles(side)).toEqual([...polePoints(side), { end: 'mid', at: [-71, 0] }])
    expect(poleHandles(RIDGE)).toEqual(polePoints(RIDGE))
    const leaned = produce(l, (d) => setPolePoint(d, 's', 'mid', [-46, 30]))
    expect(leaned.tent.poles?.[0]).toEqual({ ...side, lean: -25 })
    expect(poleHandles(leaned.tent.poles![0]!).at(-1)).toEqual({ end: 'mid', at: [-46, 0] })
    expect(produce(leaned, (d) => setPolePoint(d, 's', 'mid', [-46, 0]))).toBe(leaned)
    const back = produce(leaned, (d) => setPolePoint(d, 's', 'mid', [-71, 0]))
    expect('lean' in back.tent.poles![0]!).toBe(false)
    expect(produce(l, (d) => setPolePoint(d, 'r', 'mid', [0, 40]))).toBe(l) // 릿지폴은 기울이지 않음
  })

  it('발을 옮기거나 텐트를 돌려도 기울기 값은 그대로, 넣을 때도 옮김', () => {
    const side: Pole = { id: 's', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150, lean: -25.04 }
    const l = produce(layout(), (d) => addPole(d, side))
    expect(l.tent.poles?.[0]).toEqual({ ...side, lean: -25 })
    expect(produce(l, (d) => setPolePoint(d, 's', 'b', [-60, 150])).tent.poles?.[0]).toMatchObject({ b: [-60, 150], lean: -25 })
  })

  it('높이 바꾸기(같으면 그대로), 지우기(마지막이면 poles 칸도 없앰)', () => {
    const l = layout([ARCH])
    expect(produce(l, (d) => setPoleHeight(d, 'p1', 110.06)).tent.poles?.[0]?.h).toBe(110.1)
    expect(produce(l, (d) => setPoleHeight(d, 'p1', 105))).toBe(l)
    const gone = produce(l, (d) => deletePole(d, 'p1'))
    expect('poles' in gone.tent).toBe(false)
    expect(produce(l, (d) => deletePole(d, 'nope'))).toBe(l)
  })

  it('polePoints: 폴대가 가진 점(끝 이름과 자리)', () => {
    expect(polePoints(ARCH)).toEqual([
      { end: 'a', at: [-105, -65] },
      { end: 'b', at: [105, 65] },
    ])
    expect(polePoints({ id: 'q', kind: 'post', at: [1, 2], h: 3 })).toEqual([{ end: 'at', at: [1, 2] }])
  })
})

describe('외곽을 고치면 꼭짓점에 붙은 발이 따라감(소유자 결정 2026-12-21)', () => {
  it('사각형 크기를 바꾸면 꼭짓점에 있던 발은 새 꼭짓점으로, 나머지 점은 제자리', () => {
    const l = layout([ARCH, RIDGE], { kind: 'rect', w: 210, h: 130 }, { kind: 'rect', w: 210, h: 130 })
    const next = produce(l, (d) => setOuterTemplate(d, { kind: 'rect', w: 250, h: 150 }))
    expect(next.tent.poles?.[0]).toMatchObject({ a: [-125, -75], b: [125, 75] })
    expect(next.tent.poles?.[1]).toEqual(RIDGE)
  })

  it('꼭짓점 하나를 옮기면 그 꼭짓점의 발만 따라감', () => {
    const l = layout([ARCH])
    const next = produce(l, (d) => setVertex(d, 'outer', 2, [120, 80]))
    expect(next.tent.poles?.[0]).toMatchObject({ a: [-105, -65], b: [120, 80] })
  })

  it('도형 통째로 바꾸기(치수 입력)도 따라감', () => {
    const l = layout([ARCH])
    const next = produce(l, (d) => setTargetSpec(d, 'outer', { shape: { kind: 'rect', w: 300, h: 130 } }))
    expect(next.tent.poles?.[0]).toMatchObject({ a: [-150, -65], b: [150, 65] })
  })

  it('꼭짓점 수가 바뀌면(넣기·지우기) 발은 제자리', () => {
    const poly: Shape = { kind: 'polygon', points: [[-105, -65], [105, -65], [105, 65], [-105, 65], [-120, 0]] }
    const l = layout([ARCH], poly)
    expect(produce(l, (d) => insertVertex(d, 'outer', 0)).tent.poles?.[0]).toEqual(ARCH)
    expect(produce(l, (d) => {
        deleteVertex(d, 'outer', 4)
      }).tent.poles?.[0]).toEqual(ARCH)
  })

  it('텐트 전체 회전은 모든 폴대 점을 같이 돌린다', () => {
    const l = layout([ARCH, RIDGE, { id: 'q', kind: 'post', at: [10, 0], h: 120 }])
    const next = produce(l, (d) => rotateTent(d, 90))
    expect(next.tent.poles?.[0]).toMatchObject({ a: [65, -105], b: [-65, 105], h: 105 })
    expect(next.tent.poles?.[1]).toMatchObject({ a: [0, -50], b: [0, 50] })
    expect(next.tent.poles?.[2]).toMatchObject({ at: [0, 10] })
  })
})
