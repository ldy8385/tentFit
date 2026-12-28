// 옆면 보기 계산(소유자 요청 2026-12-21): 텐트 네 면 중 한 면에 서서 본 모습.
// 텐트 윤곽은 폴대로 계산한 덮개(canopy)를 그 방향으로 납작하게 눌러 얻고, 물건은 바닥에서 높이만큼 솟은 상자로 봅니다.
// 이너 바닥 위 물건은 이너 높이로 재고(core/innerHeight), 이너 윤곽도 같은 방법으로 따로 냅니다(2026-12-21).
// 사람 모형(2026-12-22)은 상자 대신 부위마다 재고 윤곽을 그립니다(core/person).
// 앞 = 화면 아래(y+) 쪽(사다리꼴 「아랫변(앞)」과 같은 약속). u = 보는 사람 오른쪽으로 +, n = 보는 사람 쪽으로 +.
import { silhouette, type P3 } from './canopy'
import { intersect, outerRing, pointInRing, region, regionOf, regionRings, shapeRing, subtract, transformRing, unionAll, worldRing, type Region } from './geom'
import { heightAtTent, INNER_WALL, type TentHeights } from './innerHeight'
import { itemHeight, type Color, type Item, type Layout, type Pt } from './model'
import { limb, worldParts, type PersonPart } from './person'
import { outsideTent } from './stats'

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
  /** 벽에 닿은 곳: 그 선과 선을 보일 상자. 물건은 천장선 하나, 사람은 닿은 자리마다 한 줄. clash가 아니면 빈 배열 */
  overs: { line: Pt[]; u0: number; u1: number; h: number }[]
  /** 사람 모형의 옆모습 윤곽(부위를 합친 고리, 구멍은 반대 방향, 2026-12-22). 물건은 null(상자) */
  body: Pt[][] | null
  /** 사람 모형의 키. 물건은 null */
  stature: number | null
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

/** 물건이 벽에 닿는다고 볼 높이 여유(cm, 높이 계산이 0.5cm 단위). 배치 화면의 나간 부분(view/scene)도 같은 값 */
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

/** 부위를 옆에서 본 모양: 머리는 타원, 의자에 앉은 다리는 비스듬한 마디, 나머지는 모서리를 둥글린 상자 */
function partProfile(p: PersonPart, u: Pt, u0: number, u1: number): Pt[] {
  if (p.bone !== undefined) {
    const [a, b] = p.bone.ends
    return limb([dot(a, u), p.bone.z[0]], p.bone.r[0], [dot(b, u), p.bone.z[1]], p.bone.r[1])
  }
  const [w, h] = [u1 - u0, p.z1 - p.z0]
  const [cu, cz] = [(u0 + u1) / 2, (p.z0 + p.z1) / 2]
  if (p.kind === 'head') return Array.from({ length: 32 }, (_, i): Pt => [cu + (w / 2) * Math.cos((i * Math.PI) / 16), cz + (h / 2) * Math.sin((i * Math.PI) / 16)])
  const r = 0.35 * Math.min(w, h)
  return transformRing(shapeRing({ kind: 'rect', w, h, radii: [r, r, r, r] }), cu, cz, 0)
}

type SideShape = Pick<SideItem, 'ceiling' | 'clash' | 'overs' | 'body' | 'stature'>

function boxSide(ring: readonly Pt[], h: number, heights: TentHeights | null, u: Pt, u0: number, u1: number): SideShape {
  const ceiling = heights === null ? [] : ceilingOf(heights, ring, u, u0, u1)
  const clash = ceiling.some(([, z]) => z + CLASH_TOLERANCE < h)
  return { ceiling, clash, overs: clash ? [{ line: ceiling, u0, u1, h }] : [], body: null, stature: null }
}

/** 사람 위 텐트 높이를 재는 u 자리 수 */
const PERSON_SAMPLES = 32
/** 벽·이너 벽 바로 위는 어느 쪽 높이인지 갈리므로 이만큼(cm) 안쪽에서 잽니다 */
const EDGE_IN = 0.2

/** 텐트 바닥을 높이가 이어지는 구역으로: 이너마다 하나, 나머지(전실) 하나 */
function floorZones(layout: Layout): Region[] {
  const outer = region(outerRing(layout.tent))
  const inners = layout.tent.inners.map((it) => intersect(region(worldRing(it)), outer))
  return [...inners, inners.length === 0 ? outer : subtract(outer, unionAll(inners))]
}

/**
 * 자리(u)마다 바닥 모양 위 가장 낮은 텐트 높이. 텐트 안에 든 부분만 보고, 구역 안에서 높이는 위로 볼록이라
 * 그 줄이 구역별 조각과 만나는 끝점이 가장 낮습니다. 텐트 밖이면 null
 */
function lowestOver(heights: TentHeights, zones: readonly Region[], ring: Pt[], u: Pt, n: Pt): (c: number) => number | null {
  const r = region(ring)
  const pieces = zones.flatMap((z) => regionRings(intersect(r, z)))
  return (c) => {
    const zs = pieces.flatMap((piece) =>
      sliceHits(piece, u, c).flatMap((p) =>
        [EDGE_IN, -EDGE_IN].flatMap((d) => {
          const q: Pt = [p[0] + n[0] * d, p[1] + n[1] * d]
          return pointInRing(q, piece) ? (heightAtTent(heights, q) ?? []) : []
        }),
      ),
    )
    return zs.length === 0 ? null : Math.min(...zs)
  }
}

/**
 * 사람 모형: 부위마다 재서(낮은 무릎은 낮게) 닿은 자리만 알립니다. 부위가 겹쳐 보이는 자리는 닿은 것 중 가장 높은 부위(머리 먼저)로 한 줄만 보입니다.
 * 천장선은 앉거나 서면 머리 위, 누우면 몸 전체 위.
 */
function personSide(it: Item, person: NonNullable<Item['person']>, heights: TentHeights | null, zones: readonly Region[], face: SideFace): SideShape {
  const { u, n } = faceAxes(face)
  const parts = worldParts(it, person).map((p) => {
    const [u0, u1] = range(p.ring.map((q) => dot(q, u)))
    return { p, u0, u1 }
  })
  const whole = worldRing(it)
  const [w0, w1] = range(whole.map((q) => dot(q, u)))
  const overs: SideItem['overs'] = []
  const ceiling: Pt[] = []
  if (heights !== null) {
    const head = person.pose === 'lie' ? undefined : parts.find(({ p }) => p.kind === 'head')
    const above = head ?? { p: { ring: whole }, u0: w0, u1: w1 }
    const samples = (u0: number, u1: number, count: number) => Array.from({ length: count + 1 }, (_, k) => u0 + EDGE_IN + ((u1 - u0 - 2 * EDGE_IN) * k) / count)
    const low = lowestOver(heights, zones, above.p.ring, u, n)
    for (const c of samples(above.u0, above.u1, CEILING_SAMPLES)) {
      const z = low(c)
      if (z !== null) ceiling.push([c, z])
    }

    // 높은 부위부터 보고, 닿은 것이 나오면 같은 높이의 부위(두 발 등)까지만 잽니다
    const measured = parts.map((q) => ({ ...q, z1: q.p.z1, low: lowestOver(heights, zones, q.p.ring, u, n) })).sort((x, y) => y.z1 - x.z1)
    const cs = [...samples(w0, w1, PERSON_SAMPLES), ...parts.flatMap((q) => samples(q.u0, q.u1, 1))].sort((x, y) => x - y)
    let line: Pt[] = []
    let top: number | null = null
    const flush = () => {
      if (line.length > 0) overs.push({ line, u0: w0, u1: w1, h: itemHeight(it) })
      line = []
    }
    const touching = (c: number): { z: number; z1: number } | null => {
      let z1 = 0
      let z = Infinity
      for (const q of measured) {
        if (z < Infinity && q.z1 < z1) break
        const at = c >= q.u0 && c <= q.u1 ? q.low(c) : null
        if (at === null || at + CLASH_TOLERANCE >= q.z1) continue
        z1 = q.z1
        z = Math.min(z, at)
      }
      return z < Infinity ? { z, z1 } : null
    }
    for (const c of cs) {
      const hit = touching(c)
      if ((hit?.z1 ?? null) !== top) flush()
      top = hit?.z1 ?? null
      if (hit !== null) line.push([c, hit.z])
    }
    flush()
  }
  return {
    ceiling,
    clash: overs.length > 0,
    overs,
    body: regionRings(regionOf(parts.map((q) => partProfile(q.p, u, q.u0, q.u1)))),
    stature: person.stature,
  }
}

/** 이너 윤곽(왼쪽 땅 → 오른쪽 땅)의 양 끝을 높이 10cm까지 수직 벽으로. heightAtTent와 같은 규칙: 10cm보다 낮은 자리만 10cm */
function withInnerWall(skin: readonly Pt[]): Pt[] {
  const first = skin[0]
  const last = skin.at(-1)
  if (first === undefined || last === undefined) return []
  const out: Pt[] = [first, [first[0], INNER_WALL]]
  skin.forEach((b, i) => {
    const a = skin[i - 1]
    if (a !== undefined && (a[1] - INNER_WALL) * (b[1] - INNER_WALL) < 0) {
      out.push([a[0] + ((b[0] - a[0]) * (INNER_WALL - a[1])) / (b[1] - a[1]), INNER_WALL])
    }
    if (b[1] >= INNER_WALL) out.push(b)
  })
  out.push([last[0], INNER_WALL], last)
  return out.filter((p, i) => i === 0 || p[0] !== out[i - 1]![0] || p[1] !== out[i - 1]![1])
}

export function sideView(layout: Layout, heights: TentHeights | null, face: SideFace): SideViewModel {
  const { u, n } = faceAxes(face)
  const outline = outerRing(layout.tent)
  const floor = range(outline.map((p) => dot(p, u)))
  const [nFar, nNear] = range(outline.map((p) => dot(p, n)))
  const depth = nNear - nFar

  const flat = (points: readonly P3[]) => silhouette(points.map(([x, y, z]): P3 => [dot([x, y], u), 0, z]), 'x')
  const skin = heights === null ? null : flat(heights.fly.points)
  const inners = heights === null ? [] : heights.inners.map((it) => ({ id: it.innerId, skin: withInnerWall(flat(it.points)) }))

  const zones = heights !== null && layout.items.some((it) => it.person !== undefined) ? floorZones(layout) : []
  const base = region(outline)
  const items = layout.items
    .filter((it) => !outsideTent(worldRing(it), base)) // 아직 안 넣은 짐은 안 그림(2026-12-28)
    .map((it) => {
      const ring = worldRing(it)
      const [u0, u1] = range(ring.map((p) => dot(p, u)))
      const h = itemHeight(it)
      const nc = dot([it.x, it.y], n)
      const near = depth > 0 ? Math.min(1, Math.max(0, (nc - nFar) / depth)) : 1
      const side = it.person === undefined ? boxSide(ring, h, heights, u, u0, u1) : personSide(it, it.person, heights, zones, face)
      const item: SideItem = { id: it.id, name: it.name, color: it.color, u0, u1, h, near, countsArea: it.countsArea, ...side }
      return { item, nc }
    })
    .sort((a, b) => a.nc - b.nc)
    .map((x) => x.item)

  return { face, floor, skin, peak: heights?.fly.peak ?? null, inners, items }
}
