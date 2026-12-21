// 이너텐트 연결점·간격 조작(소유자 요청 2026-12-21): 점은 이너 기준 좌표로 저장해 이너를 옮기거나 돌려도 같이 움직임.
import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { createLayout, type Inner, type Layout } from '../model'
import { addInnerLink, deleteInnerLink, setInnerGap, setInnerLink, snapLinkPoint } from './innerLinks'

const NOW = '2026-12-21T00:00:00.000Z'
/** 가운데 (20, -5), 90° 돌린 100×60 이너: 월드에서 x 20±30, y −5±50 */
const INNER: Inner = { id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 60 }, x: 20, y: -5, rotation: 90 }

function layout(inner: Inner = INNER): Layout {
  return createLayout({ name: '텐트', outer: { kind: 'rect', w: 300, h: 200 }, inners: [inner] }, { name: 'l', id: 'L', now: NOW })
}

describe('이너텐트 연결점 넣기·옮기기·지우기·간격', () => {
  it('월드 자리로 넣으면 이너 기준 좌표(0.1cm)로 저장하고 번호를 돌려줌', () => {
    let idx = -1
    const next = produce(layout(), (d) => {
      idx = addInnerLink(d, 'in', [30.04, -5])
    })
    expect(idx).toBe(0)
    // 90° 돌림: 월드 (+10, 0) = 이너 기준 (0, −10)
    expect(next.tent.inners[0]!.links).toEqual([[0, -10]])
    const two = produce(next, (d) => {
      idx = addInnerLink(d, 'in', [20, 5])
    })
    expect(idx).toBe(1)
    expect(two.tent.inners[0]!.links).toEqual([
      [0, -10],
      [10, 0],
    ])
  })

  it('옮기기(같은 자리면 그대로)·지우기(마지막이면 칸도 없앰)·없는 이너나 번호는 무시', () => {
    const l = layout({ ...INNER, links: [[0, -10], [10, 0]] })
    const moved = produce(l, (d) => setInnerLink(d, 'in', 1, [20, 15]))
    expect(moved.tent.inners[0]!.links![1]).toEqual([20, 0])
    expect(produce(moved, (d) => setInnerLink(d, 'in', 1, [20, 15]))).toBe(moved)
    expect(produce(moved, (d) => setInnerLink(d, 'in', 5, [0, 0]))).toBe(moved)
    expect(produce(moved, (d) => setInnerLink(d, 'nope', 0, [0, 0]))).toBe(moved)
    const one = produce(moved, (d) => deleteInnerLink(d, 'in', 0))
    expect(one.tent.inners[0]!.links).toEqual([[20, 0]])
    const none = produce(one, (d) => deleteInnerLink(d, 'in', 0))
    expect('links' in none.tent.inners[0]!).toBe(false)
  })

  it('간격: 0~200cm·0.1cm로 다듬고 같으면 쓰지 않음', () => {
    const g = produce(layout(), (d) => setInnerGap(d, 'in', 12.34))
    expect(g.tent.inners[0]!.gap).toBe(12.3)
    expect(produce(g, (d) => setInnerGap(d, 'in', 12.3))).toBe(g)
    expect(produce(g, (d) => setInnerGap(d, 'in', -5)).tent.inners[0]!.gap).toBe(0)
    expect(produce(g, (d) => setInnerGap(d, 'in', 900)).tent.inners[0]!.gap).toBe(200)
  })
})

describe('연결점 맞춤(snapLinkPoint)', () => {
  const snap = { tol: 4, grid: null }
  it('이너 바닥 꼭짓점·변 가까이면 거기에 붙고, 바닥 안이면 그 자리', () => {
    expect(snapLinkPoint(INNER, [48, 43], snap)).toEqual([50, 45]) // 꼭짓점 (50, 45)
    expect(snapLinkPoint(INNER, [48, 10], snap)).toEqual([50, 10]) // 변 x = 50
    expect(snapLinkPoint(INNER, [25, 0], snap)).toEqual([25, 0])
  })

  it('바닥 밖이면 null, 격자는 켰을 때만(격자 자리가 바닥 밖이면 원래 자리)', () => {
    expect(snapLinkPoint(INNER, [60, 0], snap)).toBeNull()
    const grid = { tol: 1, grid: { origin: [0, 0] as [number, number], step: 10 } }
    expect(snapLinkPoint(INNER, [23, 7], grid)).toEqual([20, 10])
    // 격자 자리 (−15, 0)은 바닥(x ≥ −10) 밖 → 원래 자리
    expect(snapLinkPoint(INNER, [-9, 0], { tol: 0.5, grid: { origin: [-15, 0], step: 30 } })).toEqual([-9, 0])
  })
})
