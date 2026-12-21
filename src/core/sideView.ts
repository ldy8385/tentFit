// 옆면 보기 계산(소유자 요청 2026-12-21): 텐트 네 면 중 한 면에 서서 본 모습.
// 텐트 윤곽은 폴대로 계산한 덮개(canopy)를 그 방향으로 납작하게 눌러 얻고, 물건은 바닥에서 높이만큼 솟은 상자로 봅니다.
// 앞 = 화면 아래(y+) 쪽(사다리꼴 「아랫변(앞)」과 같은 약속). u = 보는 사람 오른쪽으로 +, n = 보는 사람 쪽으로 +.
import { heightAt, silhouette, type Canopy, type P3 } from './canopy'
import { outerRing, worldRing } from './geom'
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
  /** 바닥 어느 점에서든 텐트 높이가 물건보다 낮음 = 벽에 닿음 */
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
  /** 먼 것부터(뒤에 그린 것이 앞에 보임) */
  items: SideItem[]
}

/** 높이 계산 오차(heightAt은 0.5cm 단위)만큼 봐줍니다 */
const CLASH_TOLERANCE = 0.5

const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]

function range(values: readonly number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)]
}

/**
 * 물건이 텐트 벽에 닿는지. 덮개 윗면은 위로 볼록(오목 함수)이라 볼록한 바닥 위 가장 낮은 곳은 꼭짓점에 있으므로
 * 물건 윤곽의 꼭짓점(텐트 안에 있는 것)만 봅니다. 텐트 밖 꼭짓점은 겨루지 않습니다.
 */
function clashes(canopy: Canopy, ring: readonly Pt[], h: number): boolean {
  return ring.some((p) => {
    const z = heightAt(canopy, p)
    return z !== null && z + CLASH_TOLERANCE < h
  })
}

export function sideView(layout: Layout, canopy: Canopy | null, face: SideFace): SideViewModel {
  const { u, n } = faceAxes(face)
  const outline = outerRing(layout.tent)
  const floor = range(outline.map((p) => dot(p, u)))
  const [nFar, nNear] = range(outline.map((p) => dot(p, n)))
  const depth = nNear - nFar

  const skin =
    canopy === null ? null : silhouette(canopy.points.map(([x, y, z]): P3 => [dot([x, y], u), 0, z]), 'x')

  const items = layout.items
    .map((it) => {
      const ring = worldRing(it)
      const [u0, u1] = range(ring.map((p) => dot(p, u)))
      const h = itemHeight(it)
      const nc = dot([it.x, it.y], n)
      const near = depth > 0 ? Math.min(1, Math.max(0, (nc - nFar) / depth)) : 1
      const item: SideItem = { id: it.id, name: it.name, color: it.color, u0, u1, h, near, clash: canopy !== null && clashes(canopy, ring, h), countsArea: it.countsArea }
      return { item, nc }
    })
    .sort((a, b) => a.nc - b.nc)
    .map((x) => x.item)

  return { face, floor, skin, peak: canopy?.peak ?? null, items }
}
