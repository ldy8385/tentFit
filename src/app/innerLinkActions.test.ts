// 이너텐트 연결점 찍기·고치기 동작(소유자 요청 2026-12-21)
import { describe, expect, it } from 'vitest'
import { createLayout, type Tent } from '../core/model'
import {
  appendLinkPoint,
  deleteLinkAction,
  LINK_OUTSIDE_MESSAGE,
  moveLinkAction,
  setInnerGapAction,
  startLinkPlacingAction,
} from './innerLinkActions'
import { createStores, type Stores } from './stores'

const NOW = '2026-12-21T00:00:00.000Z'
const TENT: Tent = {
  name: '돔',
  outer: { kind: 'rect', w: 300, h: 200 },
  inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 60 }, x: -50, y: 0, rotation: 0 }],
  poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 150 }],
}
const SNAP = { tol: 2, grid: null }

function stores(): Stores {
  const s = createStores(createLayout(TENT, { name: '시험', id: 'L', now: NOW }), { mode: 'tent' })
  s.ui.getState().selectTentTarget({ innerId: 'in' })
  return s
}

const links = (s: Stores) => s.doc.getState().layout.tent.inners[0]!.links

describe('이너텐트 연결점 찍기', () => {
  it('찍을 때마다 하나씩 들어가고(실행 취소 1번 = 1개) 찍는 중은 이어짐', () => {
    const s = stores()
    startLinkPlacingAction(s)
    expect(appendLinkPoint(s, [-50, 0], SNAP)).toBe(true)
    expect(appendLinkPoint(s, [-30, 10], SNAP)).toBe(true)
    expect(links(s)).toEqual([
      [0, 0],
      [20, 10],
    ])
    expect(s.ui.getState().linkPlacing).toBe(true)
    s.doc.getState().undo()
    expect(links(s)).toEqual([[0, 0]])
  })

  it('이너 바닥 밖이면 알리고 넣지 않음, 찍는 중이 아니면 아무것도 안 함', () => {
    const s = stores()
    expect(appendLinkPoint(s, [-50, 0], SNAP)).toBe(false)
    startLinkPlacingAction(s)
    expect(appendLinkPoint(s, [50, 0], SNAP)).toBe(false)
    expect(links(s)).toBeUndefined()
    expect(s.ui.getState().toast?.text).toBe(LINK_OUTSIDE_MESSAGE)
  })
})

describe('이너텐트 연결점 고치기', () => {
  it('옮기기(바닥 밖이면 알리고 그대로)·지우기(고른 것도 풂)·간격', () => {
    const s = stores()
    startLinkPlacingAction(s)
    appendLinkPoint(s, [-50, 0], SNAP)
    s.ui.getState().selectLink(0)
    expect(moveLinkAction(s, 'in', 0, [-40, 5]).ok).toBe(true)
    expect(links(s)).toEqual([[10, 5]])
    expect(moveLinkAction(s, 'in', 0, [90, 0]).ok).toBe(false)
    expect(links(s)).toEqual([[10, 5]])
    expect(s.ui.getState().toast?.text).toBe(LINK_OUTSIDE_MESSAGE)
    deleteLinkAction(s, 'in', 0)
    expect(links(s)).toBeUndefined()
    expect(s.ui.getState().linkIndex).toBeNull()
    expect(setInnerGapAction(s, 'in', 25).ok).toBe(true)
    expect(s.doc.getState().layout.tent.inners[0]!.gap).toBe(25)
  })
})
