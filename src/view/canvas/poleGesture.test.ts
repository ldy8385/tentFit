// 폴대 누름·끌기 판정(소유자 요청 2026-12-21)
import { describe, expect, it } from 'vitest'
import { createLayout, type Tent } from '../../core/model'
import { classifyPolePress, poleDragFor, poleDragPoint } from './poleGesture'
import { worldToScreen, type View } from '../viewport'

const NOW = '2026-12-21T00:00:00.000Z'
const TENT: Tent = {
  name: '돔',
  outer: { kind: 'rect', w: 210, h: 130 },
  inners: [],
  poles: [
    { id: 'a1', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 },
    { id: 'q', kind: 'post', at: [50, -20], h: 120 },
  ],
}
const layout = createLayout(TENT, { name: 'l', id: 'L', now: NOW })
const view: View = { zoom: 2, panX: 300, panY: 200 }
const scr = (x: number, y: number) => worldToScreen(view, [x, y])

describe('classifyPolePress', () => {
  it('고른 폴대의 점 근처면 그 점(끌기), 손잡이 거리는 화면 px 기준', () => {
    expect(classifyPolePress(layout, 'a1', view, scr(103, 63), 'mouse')).toEqual({ kind: 'point', poleId: 'a1', end: 'b', world: [105, 65] })
    expect(classifyPolePress(layout, 'a1', view, scr(98, 58), 'mouse')).toEqual({ kind: 'pole', poleId: 'a1' }) // 점에서 멀지만 선 위
    expect(classifyPolePress(layout, 'a1', view, scr(98, 58), 'touch')).toMatchObject({ kind: 'point', end: 'b' })
  })

  it('고르지 않은 폴대는 선·기둥 근처면 그 폴대(고르기), 멀면 null', () => {
    expect(classifyPolePress(layout, null, view, scr(0, 1), 'mouse')).toEqual({ kind: 'pole', poleId: 'a1' })
    expect(classifyPolePress(layout, null, view, scr(51, -21), 'mouse')).toEqual({ kind: 'pole', poleId: 'q' })
    expect(classifyPolePress(layout, null, view, scr(0, 40), 'mouse')).toBeNull()
  })
})

describe('poleDragPoint — 끄는 점 = 처음 자리 + 이동량, 외곽 꼭짓점·선·격자에 붙음', () => {
  const hit = { kind: 'point' as const, poleId: 'a1', end: 'b' as const, world: [105, 65] as [number, number] }
  const drag = poleDragFor(hit, 1, 'mouse', scr(104, 64), view)

  it('이동량만큼 옮기고 격자에 맞춤', () => {
    expect(poleDragPoint(layout, drag, scr(104 - 30.2, 64 - 41), view, { snap: { tol: 4, grid: { origin: [-105, -65], step: 10 } }, axisLock: false })).toEqual([75, 25])
  })

  it('외곽선 근처면 선 위로, 상하좌우 잠금이면 큰 쪽 축만', () => {
    expect(poleDragPoint(layout, drag, scr(104 - 20, 64 - 1), view, { snap: { tol: 4, grid: null }, axisLock: false })).toEqual([85, 65])
    expect(poleDragPoint(layout, drag, scr(104 - 20, 64 - 5), view, { snap: { tol: 1, grid: null }, axisLock: true })).toEqual([85, 65])
  })

  it('제자리면 null', () => {
    expect(poleDragPoint(layout, drag, scr(104.01, 64), view, { snap: { tol: 4, grid: null }, axisLock: false })).toBeNull()
  })
})

describe('가운데 점 끌기 = 기울기(소유자 요청 2026-12-22)', () => {
  const side = createLayout(
    { name: '井', outer: { kind: 'rect', w: 300, h: 300 }, inners: [], poles: [{ id: 's', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150 }] },
    { name: 'l', id: 'L', now: NOW },
  )
  const leaned = createLayout({ ...side.tent, poles: [{ id: 's', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150, lean: -40 }] }, { name: 'l', id: 'L', now: NOW })
  const opts = { snap: { tol: 6, grid: { origin: [-150, -150] as [number, number], step: 10 } }, axisLock: false }

  it('고른 폴대의 가운데 점을 잡는다(기운 폴대는 휜 선의 꼭대기 자리)', () => {
    expect(classifyPolePress(side, 's', view, scr(-70, 2), 'mouse')).toEqual({ kind: 'point', poleId: 's', end: 'mid', world: [-71, 0] })
    expect(classifyPolePress(leaned, 's', view, scr(-31, 0), 'mouse')).toEqual({ kind: 'point', poleId: 's', end: 'mid', world: [-31, 0] })
  })

  it('고르지 않은 기운 폴대는 휜 선을 눌러야 고른다', () => {
    expect(classifyPolePress(leaned, null, view, scr(-31, 0), 'mouse')).toEqual({ kind: 'pole', poleId: 's' })
    expect(classifyPolePress(leaned, null, view, scr(-71, 0), 'mouse')).toBeNull()
  })

  it('옆으로 끈 만큼만(1cm 단위, 격자에는 안 붙음), 곧은 선 가까이면 똑바로 붙음', () => {
    const drag = poleDragFor({ kind: 'point', poleId: 's', end: 'mid', world: [-71, 0] }, 1, 'mouse', scr(-71, 0), view)
    expect(poleDragPoint(side, drag, scr(-71 + 24.8, 37), view, opts)).toEqual([-46, 0])
    expect(poleDragPoint(side, drag, scr(-71 + 2, 0), view, opts)).toBeNull()
    const back = poleDragFor({ kind: 'point', poleId: 's', end: 'mid', world: [-31, 0] }, 1, 'mouse', scr(-31, 0), view)
    expect(poleDragPoint(leaned, back, scr(-69, 0), view, opts)).toEqual([-71, 0])
  })
})
