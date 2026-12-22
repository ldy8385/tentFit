// 폴대 누름·끌기 판정(소유자 요청 2026-12-21). 순수 함수만 둡니다. Board가 누를 때 classifyPolePress로 정하고,
// 끄는 동안 poleDragPoint로 미리보기 자리를, 손을 떼면 같은 값으로 한 번 커밋합니다(poleActions).
import { poleTrace } from '../../core/canopy'
import type { Layout, Pt } from '../../core/model'
import { leanAt, poleHandles, poleTop, type PoleEnd } from '../../core/ops/poles'
import { snapPolePoint, type PoleSnap } from '../../core/polygonEdit'
import type { PointerKind } from '../../store/ui'
import { lockToAxis } from '../axisLock'
import { VERTEX_GRAB_PX } from '../tentEdit'
import { screenToWorld, type View } from '../viewport'

/** point = 고른 폴대의 점(끌기), pole = 폴대 선·기둥(탭하면 고르기) */
export type PolePress = { kind: 'point'; poleId: string; end: PoleEnd; world: Pt } | { kind: 'pole'; poleId: string }

export type PoleDrag = { poleId: string; end: PoleEnd; from: Pt; pointerId: number; pointer: PointerKind; start: Pt; startWorld: Pt }

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** 꺾은선까지의 거리(점이 하나면 그 점) */
function lineDist(p: Pt, line: readonly Pt[]): number {
  if (line.length === 1) return dist(p, line[0]!)
  let best = Infinity
  for (let i = 0; i + 1 < line.length; i++) best = Math.min(best, segDist(p, line[i]!, line[i + 1]!))
  return best
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  return dist(p, [a[0] + dx * t, a[1] + dy * t])
}

/** 누른 자리의 폴대: 고른 폴대의 점 > 폴대 선·기둥(나중에 넣은 것이 위) > 없음(null). 거리는 화면 손잡이 크기 기준 */
export function classifyPolePress(layout: Layout, selectedId: string | null, view: View, screen: Pt, pointer: PointerKind): PolePress | null {
  const poles = layout.tent.poles ?? []
  if (poles.length === 0 || view.zoom <= 0) return null
  const world = screenToWorld(view, screen)
  const grab = VERTEX_GRAB_PX[pointer] / view.zoom
  const selected = selectedId === null ? undefined : poles.find((p) => p.id === selectedId)
  if (selected !== undefined) {
    let best: { end: PoleEnd; at: Pt } | null = null
    for (const q of poleHandles(selected)) if (dist(q.at, world) <= grab && (best === null || dist(q.at, world) < dist(best.at, world))) best = q
    if (best !== null) return { kind: 'point', poleId: selected.id, end: best.end, world: [best.at[0], best.at[1]] }
  }
  for (let i = poles.length - 1; i >= 0; i--) {
    const pole = poles[i]!
    if (lineDist(world, poleTrace(pole, poles)) <= grab) return { kind: 'pole', poleId: pole.id }
  }
  return null
}

export function poleDragFor(hit: Extract<PolePress, { kind: 'point' }>, pointerId: number, pointer: PointerKind, screen: Pt, view: View): PoleDrag {
  return { poleId: hit.poleId, end: hit.end, from: [hit.world[0], hit.world[1]], pointerId, pointer, start: [screen[0], screen[1]], startWorld: screenToWorld(view, screen) }
}

/** 기울기를 끌 때의 단위(cm) */
const LEAN_STEP = 1

/**
 * 끄는 점의 새 자리(처음 자리 + 이동량 → 외곽 꼭짓점·선·격자 맞춤). 처음 자리와 같으면 null.
 * 가운데 점(기울기)은 두 발을 잇는 선의 옆으로만 1cm씩 움직이고, 그 선 가까이(붙는 거리의 절반)면 똑바로 섭니다.
 */
export function poleDragPoint(layout: Layout, drag: PoleDrag, screen: Pt, view: View, opts: { snap: PoleSnap; axisLock: boolean }): Pt | null {
  const w = screenToWorld(view, screen)
  let dx = w[0] - drag.startWorld[0]
  let dy = w[1] - drag.startWorld[1]
  if (drag.end === 'mid') {
    const pole = layout.tent.poles?.find((q) => q.id === drag.poleId)
    if (pole?.kind !== 'arch') return null
    const raw = leanAt(pole, [drag.from[0] + dx, drag.from[1] + dy])
    const lean = Math.abs(raw) <= opts.snap.tol / 2 ? 0 : Math.round(raw / LEAN_STEP) * LEAN_STEP
    return Math.abs(lean - (pole.lean ?? 0)) < 0.05 ? null : poleTop(pole, lean)
  }
  if (opts.axisLock) [dx, dy] = lockToAxis(dx, dy)
  const p = snapPolePoint(layout, [drag.from[0] + dx, drag.from[1] + dy], opts.snap)
  return Math.abs(p[0] - drag.from[0]) < 0.05 && Math.abs(p[1] - drag.from[1]) < 0.05 ? null : p
}
