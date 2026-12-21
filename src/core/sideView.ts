// 옆면 보기 계산(소유자 요청 2026-12-21): 텐트 네 면 중 한 면에 서서 본 모습.
// 텐트 윤곽은 폴대로 계산한 덮개(canopy)를 그 방향으로 납작하게 눌러 얻고, 물건은 바닥에서 높이만큼 솟은 상자로 봅니다.
// 이너 바닥 위 물건은 이너 높이로 재고(core/innerHeight), 이너 윤곽도 같은 방법으로 따로 냅니다(2026-12-21).
// 앞 = 화면 아래(y+) 쪽(사다리꼴 「아랫변(앞)」과 같은 약속). u = 보는 사람 오른쪽으로 +, n = 보는 사람 쪽으로 +.
import { silhouette, type P3 } from './canopy'
import { outerRing, worldRing } from './geom'
import { heightAtTent, type TentHeights } from './innerHeight'
import { itemHeight, type Color, type Layout, type Pt } from './model'

export type SideFace = 'front' | 'back' | 'left' | 'right'
export const SIDE_FACES: readonly SideFace[] = ['front', 'back', 'left', 'right']
export const SIDE_FACE_LABELS: Readonly<Record<SideFace, string>> = { front: '앞', back: '뒤', left: '왼쪽', right: '오른쪽' }

/** u·n 방향(위에서 본 단위 벡터) */
export function faceAxes(face: SideFace): { u: Pt; n: Pt } {
  switch (face) {
    case 'front':
      return { u: [1, 0], n: [0, 1] }
    case 'back':
      return { u: [-1, 0], n: [0, -1] }
    case 'left':
      return { u: [0, 1], n: [-1, 0] }
    case 'right':
      return { u: [0, -1], n: [1, 0] }
  }
}

export type SideItem = {
  id: string
  name: string
  color: Color
  /** 보이는 폭(u 범위, cm) */
  u0: number
  u1: number
  /** 높이(cm) */
  h: number
  /** 0 = 텐트에서 가장 먼 쪽, 1 = 가장 가까운 쪽(0~1로 자름) */
  near: number
  /**
   * 천장선(2026-12-21): 물건 폭을 따라 (u, 그 물건 바로 위 가장 낮은 텐트 높이), u 오름차순.
   * 윤곽은 깊이 전체의 최댓값이라 대각 벽 옆 물건은 안 닿아 보이므로 물건마다 따로 그립니다. 폴대가 없거나 텐트 밖이면 빈 배열
   */
  ceiling: Pt[]
  /** 천장선이 물건 높이보다 낮은 곳이 있음 = 벽에 닿음 */
  clash: boolean
  countsArea: boolean
}

export type SideViewModel = {
  face: SideFace
  /** 텐트 바닥 폭(u 범위) */
  floor: [number, number]
  /** 텐트 윤곽(왼쪽 땅 → 오른쪽 땅). 폴대가 없으면 null */
  skin: Pt[] | null
  peak: number | null
  /** 이너 윤곽(왼쪽 땅 → 오른쪽 땅). 폴대가 없으면 빈 배열 */
  inners: { id: string; skin: Pt[] }[]
  /** 먼 것부터(뒤에 그린 것이 앞에 보임) */
  items: SideItem[]
}

/** 높이 계산 오차(heightAt은 0.5cm 단위)만큼 봐줍니다 */
/** 물건이 벽에 닿는다고 볼 높이 여유(cm). 배치 화면의 나간 부분(view/scene)도 같은 값 */
export const CLASH_TOLERANCE = 0.5

const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]

function range(values: readonly number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)]
}

/** 천장선을 재는 u 자리 수(물건 폭을 고르게). 윤곽 꼭짓점 자리도 더합니다. */
const CEILING_SAMPLES = 16

/** 물건 윤곽과 직선 {p : p·u = c}가 만나는 점들 */
function sliceHits(ring: readonly Pt[], u: Pt, c: number): Pt[] {
  const hits: Pt[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const ua = dot(a, u)
    const ub = dot(b, u)
    if ((ua - c) * (ub - c) > 0) continue
    if (ua === ub) {
      hits.push(a, b)
      continue
    }
    const t = (c - ua) / (ub - ua)
    hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return hits
}

/**
 * 천장선. 덮개 윗면은 위로 볼록(오목 함수)이라 한 줄(같은 u) 위 가장 낮은 곳은 그 줄이 물건 윤곽과 만나는 점에 있으므로
 * 그 점들(텐트 안에 있는 것)의 높이 중 가장 낮은 값을 씁니다. 꼭짓점 자리도 재므로 꼭짓점이 벽에 닿으면 선도 내려옵니다.
 */
function ceilingOf(heights: TentHeights, ring: readonly Pt[], u: Pt, u0: number, u1: number): Pt[] {
  const cs = new Set<number>(ring.map((p) => dot(p, u)))
  for (let k = 0; k <= CEILING_SAMPLES; k++) cs.add(u0 + ((u1 - u0) * k) / CEILING_SAMPLES)
  const out: Pt[] = []
  for (const c of [...cs].sort((a, b) => a - b)) {
    let low = Infinity
    for (const p of sliceHits(ring, u, c)) {
      const z = heightAtTent(heights, p)
      if (z !== null) low = Math.min(low, z)
    }
    if (low < Infinity) out.push([c, low])
  }
  return out
}

export function sideView(layout: Layout, heights: TentHeights | null, face: SideFace): SideViewModel {
  const { u, n } = faceAxes(face)
  const outline = outerRing(layout.tent)
  const floor = range(outline.map((p) => dot(p, u)))
  const [nFar, nNear] = range(outline.map((p) => dot(p, n)))
  const depth = nNear - nFar

  const flat = (points: readonly P3[]) => silhouette(points.map(([x, y, z]): P3 => [dot([x, y], u), 0, z]), 'x')
  const skin = heights === null ? null : flat(heights.fly.points)
  const inners = heights === null ? [] : heights.inners.map((it) => ({ id: it.innerId, skin: flat(it.points) }))

  const items = layout.items
    .map((it) => {
      const ring = worldRing(it)
      const [u0, u1] = range(ring.map((p) => dot(p, u)))
      const h = itemHeight(it)
      const nc = dot([it.x, it.y], n)
      const near = depth > 0 ? Math.min(1, Math.max(0, (nc - nFar) / depth)) : 1
      const ceiling = heights === null ? [] : ceilingOf(heights, ring, u, u0, u1)
      const clash = ceiling.some(([, z]) => z + CLASH_TOLERANCE < h)
      const item: SideItem = { id: it.id, name: it.name, color: it.color, u0, u1, h, near, ceiling, clash, countsArea: it.countsArea }
      return { item, nc }
    })
    .sort((a, b) => a.nc - b.nc)
    .map((x) => x.item)

  return { face, floor, skin, peak: heights?.fly.peak ?? null, inners, items }
}
