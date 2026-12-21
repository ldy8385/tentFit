// 이너텐트 연결점 누름·끌기 판정(소유자 요청 2026-12-21). 순수 함수만 둡니다. Board가 누를 때 classifyLinkPress로 정하고,
// 끄는 동안 linkDragPoint로 미리보기 자리를, 손을 떼면 같은 값으로 한 번 커밋합니다(innerLinkActions).
import { linkToWorld } from '../../core/innerHeight'
import type { Layout, Pt } from '../../core/model'
import { snapLinkPoint, type LinkSnap } from '../../core/ops/innerLinks'
import type { TentTarget } from '../../core/ops/tent'
import type { PointerKind } from '../../store/ui'
import { lockToAxis } from '../axisLock'
import { VERTEX_GRAB_PX } from '../tentEdit'
import { screenToWorld, type View } from '../viewport'

export type LinkPress = { innerId: string; index: number; world: Pt }

export type LinkDrag = { innerId: string; index: number; from: Pt; pointerId: number; pointer: PointerKind; start: Pt; startWorld: Pt }

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** 고른 이너의 연결점 중 누른 자리에서 손잡이 거리(화면 px) 안의 가장 가까운 것. 없으면 null */
export function classifyLinkPress(layout: Layout, target: TentTarget | null, view: View, screen: Pt, pointer: PointerKind): LinkPress | null {
  if (target === null || target === 'outer' || view.zoom <= 0) return null
  const inner = layout.tent.inners.find((it) => it.id === target.innerId)
  if (inner === undefined || (layout.tent.poles?.length ?? 0) === 0) return null
  const world = screenToWorld(view, screen)
  const grab = VERTEX_GRAB_PX[pointer] / view.zoom
  let best: LinkPress | null = null
  ;(inner.links ?? []).forEach((local, index) => {
    const w = linkToWorld(inner, local)
    if (dist(w, world) <= grab && (best === null || dist(w, world) < dist(best.world, world))) best = { innerId: inner.id, index, world: w }
  })
  return best
}

export function linkDragFor(hit: LinkPress, pointerId: number, pointer: PointerKind, screen: Pt, view: View): LinkDrag {
  return { innerId: hit.innerId, index: hit.index, from: [hit.world[0], hit.world[1]], pointerId, pointer, start: [screen[0], screen[1]], startWorld: screenToWorld(view, screen) }
}

/** 끄는 점의 새 자리(처음 자리 + 이동량 → 이너 바닥 꼭짓점·변·격자 맞춤). 제자리면 null, 이너 바닥 밖이면 'outside' */
export function linkDragPoint(layout: Layout, drag: LinkDrag, screen: Pt, view: View, opts: { snap: LinkSnap; axisLock: boolean }): Pt | 'outside' | null {
  const inner = layout.tent.inners.find((it) => it.id === drag.innerId)
  if (inner === undefined) return null
  const w = screenToWorld(view, screen)
  let dx = w[0] - drag.startWorld[0]
  let dy = w[1] - drag.startWorld[1]
  if (opts.axisLock) [dx, dy] = lockToAxis(dx, dy)
  const p = snapLinkPoint(inner, [drag.from[0] + dx, drag.from[1] + dy], opts.snap)
  if (p === null) return 'outside'
  return Math.abs(p[0] - drag.from[0]) < 0.05 && Math.abs(p[1] - drag.from[1]) < 0.05 ? null : p
}
