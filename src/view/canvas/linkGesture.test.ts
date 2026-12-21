// 이너텐트 연결점 누름·끌기 판정(소유자 요청 2026-12-21)
import { describe, expect, it } from 'vitest'
import { createLayout, type Tent } from '../../core/model'
import { classifyLinkPress, linkDragFor, linkDragPoint } from './linkGesture'
import { worldToScreen, type View } from '../viewport'

const NOW = '2026-12-21T00:00:00.000Z'
/** 왼쪽 이너 80×100(가운데 (−50, 0)), 연결점 이너 기준 (0, 0)·(20, 10) = 월드 (−50, 0)·(−30, 10) */
const TENT: Tent = {
  name: '뿔',
  outer: { kind: 'rect', w: 200, h: 200 },
  inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 80, h: 100 }, x: -50, y: 0, rotation: 0, links: [[0, 0], [20, 10]] }],
  poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
}
const layout = createLayout(TENT, { name: 'l', id: 'L', now: NOW })
const view: View = { zoom: 2, panX: 300, panY: 200 }
const scr = (x: number, y: number) => worldToScreen(view, [x, y])
const IN = { innerId: 'in' }
const snap = { tol: 2, grid: null }

describe('classifyLinkPress', () => {
  it('고른 이너의 연결점 근처면 그 점(가까운 것), 거리는 화면 손잡이 기준', () => {
    expect(classifyLinkPress(layout, IN, view, scr(-31, 9), 'mouse')).toEqual({ innerId: 'in', index: 1, world: [-30, 10] })
    expect(classifyLinkPress(layout, IN, view, scr(-50, 8), 'mouse')).toBeNull()
    expect(classifyLinkPress(layout, IN, view, scr(-50, 8), 'touch')).toMatchObject({ index: 0 })
  })

  it('이너를 고르지 않았거나 외곽이면 null', () => {
    expect(classifyLinkPress(layout, null, view, scr(-50, 0), 'mouse')).toBeNull()
    expect(classifyLinkPress(layout, 'outer', view, scr(-50, 0), 'mouse')).toBeNull()
  })
})

describe('linkDragPoint', () => {
  const hit = { innerId: 'in', index: 0, world: [-50, 0] as [number, number] }
  const drag = linkDragFor(hit, 1, 'mouse', scr(-50, 0), view)
  it('처음 자리 + 이동량(이너 바닥 꼭짓점·변·격자 맞춤), 제자리면 null', () => {
    expect(linkDragPoint(layout, drag, scr(-40, 5), view, { snap, axisLock: false })).toEqual([-40, 5])
    expect(linkDragPoint(layout, drag, scr(-11, 5), view, { snap, axisLock: false })).toEqual([-10, 5]) // 변 x = −10
    expect(linkDragPoint(layout, drag, scr(-40, 3), view, { snap, axisLock: true })).toEqual([-40, 0])
    expect(linkDragPoint(layout, drag, scr(-50, 0), view, { snap, axisLock: false })).toBeNull()
  })

  it('이너 바닥 밖이면 outside', () => {
    expect(linkDragPoint(layout, drag, scr(30, 0), view, { snap, axisLock: false })).toBe('outside')
  })
})
