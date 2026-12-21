// 폴대 찍기·고치기 동작(소유자 요청 2026-12-21)
import { describe, expect, it } from 'vitest'
import { createLayout, type Pole, type Tent } from '../core/model'
import { appendPolePoint, cancelPolePlacing, deletePoleAction, POLE_SAME_POINT_MESSAGE, setPoleHeightAction, setPolePointAction, snapPolePoint, startPolePlacingAction } from './poleActions'
import { createStores, type Stores } from './stores'

const NOW = '2026-12-21T00:00:00.000Z'
const DOME: Tent = { name: '돔', outer: { kind: 'rect', w: 210, h: 130 }, inners: [] }

function stores(tent: Tent = DOME): Stores {
  const s = createStores(createLayout(tent, { name: '시험', id: 'L', now: NOW }), { mode: 'tent' })
  return s
}

describe('snapPolePoint — 찍은 자리를 외곽 꼭짓점 > 외곽선 > 격자 순으로 붙임', () => {
  const layout = createLayout(DOME, { name: 'l', id: 'L', now: NOW })
  it('꼭짓점 근처면 그 꼭짓점', () => {
    expect(snapPolePoint(layout, [-101, -62], { tol: 6, grid: null })).toEqual([-105, -65])
  })
  it('외곽선 근처면 선 위 가장 가까운 자리', () => {
    expect(snapPolePoint(layout, [10.3, -61], { tol: 6, grid: null })).toEqual([10.3, -65])
  })
  it('그 밖에는 격자(있을 때), 없으면 그대로', () => {
    expect(snapPolePoint(layout, [12, 13], { tol: 6, grid: { origin: [-105, -65], step: 10 } })).toEqual([15, 15])
    expect(snapPolePoint(layout, [12.04, 13], { tol: 6, grid: null })).toEqual([12, 13])
  })
})

describe('폴대 찍기', () => {
  it('가로지르는 폴대: 두 점을 찍으면 처음 높이 100cm로 들어가고 그 폴대를 고름(실행 취소 1번에 사라짐)', () => {
    const s = stores()
    startPolePlacingAction(s, 'arch')
    expect(appendPolePoint(s, [-104, -64], { tol: 6, grid: null })).toBe(true)
    expect(s.ui.getState().polePlacing?.points).toEqual([[-105, -65]])
    expect(s.doc.getState().layout.tent.poles).toBeUndefined()
    appendPolePoint(s, [104, 64], { tol: 6, grid: null })
    const poles = s.doc.getState().layout.tent.poles as Pole[]
    expect(poles).toHaveLength(1)
    expect(poles[0]).toMatchObject({ kind: 'arch', a: [-105, -65], b: [105, 65], h: 100 })
    expect(s.ui.getState()).toMatchObject({ polePlacing: null, poleId: poles[0]!.id })
    s.doc.getState().undo()
    expect(s.doc.getState().layout.tent.poles).toBeUndefined()
    expect(s.ui.getState().poleId).toBeNull()
  })

  it('꽂는 폴대는 한 점(120cm), 릿지폴은 두 점(90cm)', () => {
    const s = stores()
    startPolePlacingAction(s, 'post')
    appendPolePoint(s, [0, 0], { tol: 6, grid: null })
    startPolePlacingAction(s, 'ridge')
    appendPolePoint(s, [-50, 0], { tol: 6, grid: null })
    appendPolePoint(s, [50, 0], { tol: 6, grid: null })
    expect(s.doc.getState().layout.tent.poles?.map((p) => [p.kind, p.h])).toEqual([
      ['post', 120],
      ['ridge', 90],
    ])
  })

  it('두 번째 점이 첫 점과 같으면 넣지 않고 알림, 취소하면 문서 그대로', () => {
    const s = stores()
    startPolePlacingAction(s, 'arch')
    appendPolePoint(s, [-105, -65], { tol: 6, grid: null })
    expect(appendPolePoint(s, [-104, -64], { tol: 6, grid: null })).toBe(false)
    expect(s.ui.getState().toast?.text).toBe(POLE_SAME_POINT_MESSAGE)
    expect(s.ui.getState().polePlacing?.points).toHaveLength(1)
    cancelPolePlacing(s)
    expect(s.ui.getState().polePlacing).toBeNull()
    expect(s.doc.getState().layout.tent.poles).toBeUndefined()
  })

  it('찍는 중이 아니거나 측정 중이면 아무것도 하지 않음', () => {
    const s = stores()
    expect(appendPolePoint(s, [0, 0], { tol: 6, grid: null })).toBe(false)
    s.ui.getState().patch({ measuring: true })
    startPolePlacingAction(s, 'post')
    expect(s.ui.getState().polePlacing).toBeNull()
  })
})

describe('폴대 고치기', () => {
  const POLED: Tent = { ...DOME, poles: [{ id: 'p', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 }] }

  it('점 옮기기·높이 바꾸기는 한 번씩 기록, 지우면 고르기도 풀림', () => {
    const s = stores(POLED)
    s.ui.getState().selectPole('p')
    setPolePointAction(s, 'p', 'b', [100, 60])
    setPoleHeightAction(s, 'p', 120)
    expect(s.doc.getState().layout.tent.poles?.[0]).toMatchObject({ b: [100, 60], h: 120 })
    s.doc.getState().undo()
    expect(s.doc.getState().layout.tent.poles?.[0]?.h).toBe(105)
    deletePoleAction(s, 'p')
    expect(s.doc.getState().layout.tent.poles).toBeUndefined()
    expect(s.ui.getState().poleId).toBeNull()
  })
})
