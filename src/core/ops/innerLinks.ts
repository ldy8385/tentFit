// 이너텐트 연결점·간격 문서 조작(소유자 요청 2026-12-21). 연결점은 이너 기준 좌표(이너 자리·회전 기준) cm로 저장해
// 이너를 옮기거나 돌리면 같이 움직입니다. 함수는 월드 자리를 받아 바꿔 저장하고, 0.1cm로 다듬습니다.
import { linkToLocal, onInnerFloor } from '../innerHeight'
import { worldRing } from '../geom'
import { LIMITS, round1, type Inner, type Layout, type Pt } from '../model'
import { roundPt } from './util'

function findInner(d: Layout, id: string): Inner | undefined {
  return d.tent.inners.find((it) => it.id === id)
}

/** 월드 자리에 연결점을 끝에 붙이고 그 번호를 돌려줍니다(없는 이너면 −1). */
export function addInnerLink(d: Layout, innerId: string, world: Pt): number {
  const inner = findInner(d, innerId)
  if (inner === undefined) return -1
  const p = roundPt(linkToLocal(inner, world))
  if (inner.links === undefined) inner.links = [p]
  else inner.links.push(p)
  return inner.links.length - 1
}

/** 연결점 하나를 월드 자리로 옮깁니다. 없는 이너·번호·같은 자리면 아무것도 쓰지 않습니다. */
export function setInnerLink(d: Layout, innerId: string, index: number, world: Pt): void {
  const inner = findInner(d, innerId)
  const cur = inner?.links?.[index]
  if (inner === undefined || cur === undefined) return
  const p = roundPt(linkToLocal(inner, world))
  if (cur[0] === p[0] && cur[1] === p[1]) return
  inner.links![index] = p
}

/** 연결점을 지웁니다. 마지막이면 links 칸도 없앱니다(자동 모양으로 돌아감). */
export function deleteInnerLink(d: Layout, innerId: string, index: number): void {
  const inner = findInner(d, innerId)
  const links = inner?.links
  if (inner === undefined || links === undefined || index < 0 || index >= links.length) return
  if (links.length === 1) delete inner.links
  else links.splice(index, 1)
}

/** 천과 이너 사이 간격(cm). 범위로 자르고 0.1cm, 같으면 쓰지 않습니다. */
export function setInnerGap(d: Layout, innerId: string, gap: number): void {
  const inner = findInner(d, innerId)
  if (inner === undefined) return
  const [min, max] = LIMITS.innerGap
  const next = round1(Math.min(max, Math.max(min, gap)))
  if (inner.gap !== next) inner.gap = next
}

export type LinkSnap = { tol: number; grid: { origin: Pt; step: number } | null }

/**
 * 연결점 자리 맞춤(월드): 이너 바닥 꼭짓점 > 둘레 변(tol 안) > 격자(켰을 때, 바닥 밖이면 원래 자리) > 그 자리.
 * 결과가 이너 바닥 밖이면 null(연결점은 이너 위에만).
 */
export function snapLinkPoint(inner: Inner, raw: Pt, snap: LinkSnap): Pt | null {
  const ring = worldRing(inner)
  let best: Pt | null = null
  for (const v of ring) if (Math.hypot(v[0] - raw[0], v[1] - raw[1]) <= snap.tol && (best === null || Math.hypot(v[0] - raw[0], v[1] - raw[1]) < Math.hypot(best[0] - raw[0], best[1] - raw[1]))) best = v
  if (best === null) {
    let bestD = snap.tol
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const l2 = dx * dx + dy * dy
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((raw[0] - a[0]) * dx + (raw[1] - a[1]) * dy) / l2))
      const q: Pt = [a[0] + dx * t, a[1] + dy * t]
      const dist = Math.hypot(q[0] - raw[0], q[1] - raw[1])
      if (dist <= bestD) {
        bestD = dist
        best = q
      }
    }
  }
  if (best === null && snap.grid !== null && snap.grid.step > 0) {
    const { origin, step } = snap.grid
    const g: Pt = [origin[0] + Math.round((raw[0] - origin[0]) / step) * step, origin[1] + Math.round((raw[1] - origin[1]) / step) * step]
    if (onInnerFloor(ring, g)) best = g
  }
  const p = best ?? raw
  const out: Pt = [round1(p[0]), round1(p[1])]
  return onInnerFloor(ring, out) ? out : null
}
