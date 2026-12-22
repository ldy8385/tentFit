// 이너 높이(소유자 요청 2026-12-21). 플라이 높이(core/canopy)를 바탕으로 이너 윗면을 계산합니다.
// - 연결점이 없으면 자동: 플라이 천을 사방으로 간격(기본 10cm)만큼 안쪽으로 민 면을 이너 바닥 위에서만 씁니다.
//   앞 칸 쪽처럼 이너 바닥 끝이 텐트 가운데에 있으면 그 끝에서 수직 벽이 됩니다.
// - 이너텐트 연결점이 있으면: 이너 바닥 둘레(높이 0)와 연결점(그 자리 플라이 높이 − 간격)을 팽팽하게 감싼 면(폴대 계산과 같은 방식).
//   플라이가 볼록한 모양이라 연결점이 플라이 안이면 이너도 늘 플라이 안입니다.
// - 이너 둘레는 높이 10cm까지 수직 벽으로 봅니다(소유자 요청 2026-12-22): 이너는 둘레 바닥 천이 10cm쯤 서 있어 끝까지 붙인 매트가 걸리지 않습니다.
//   감싼 면은 그대로 두고(누울·앉을 바닥이 커지지 않게) 10cm보다 낮은 자리만 10cm로 읽습니다. 플라이가 더 낮은 자리도 같습니다(나갔다고 보는 여유).
// 텐트 높이(tentHeightsOf)는 이너 바닥은 이너 높이, 나머지 바닥은 플라이 높이로 봅니다.
import { BAND_LIE, BAND_SIT, canopyOf, heightAt, levelRing, type Canopy, type P3 } from './canopy'
import { area, intersect, pointInRing, region, ringArea, ringBBox, unionAll, worldRing, type Region } from './geom'
import type { Inner, Pt, Tent } from './model'
import type { Zones } from './zones'

export const INNER_GAP_DEFAULT = 10
/** 이너 둘레 수직 벽의 높이(cm, 바닥 천이 서 있는 부분). 이너 바닥 안은 이보다 낮게 보지 않습니다. */
export const INNER_WALL = 10

export function innerGap(inner: Pick<Inner, 'gap'>): number {
  return inner.gap ?? INNER_GAP_DEFAULT
}

/** 이너 기준 좌표 → 월드(이너 자리·회전) */
export function linkToWorld(inner: Pick<Inner, 'x' | 'y' | 'rotation'>, p: Pt): Pt {
  const r = (inner.rotation * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [inner.x + p[0] * c - p[1] * s, inner.y + p[0] * s + p[1] * c]
}

/** 월드 → 이너 기준 좌표 */
export function linkToLocal(inner: Pick<Inner, 'x' | 'y' | 'rotation'>, w: Pt): Pt {
  const r = (inner.rotation * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  const dx = w[0] - inner.x
  const dy = w[1] - inner.y
  return [dx * c + dy * s, -dx * s + dy * c]
}

// ── 플라이를 안쪽으로 민 면 ──────────────────────────────────────────
// 볼록한 플라이 P를 거리 g만큼 안으로 줄인 몸 = 모든 방향 u에 대해 u·x ≤ h_P(u) − g (h_P = 지지 함수).
// 위쪽(u_z > 0) 방향만 쓰면(바닥은 올리지 않음) 높이 = min_u (h_P(u) − g − u_xy·p) / u_z.
// 방향은 위쪽 반구에 고르게 400개(피보나치)로 어림을 잡고, 가장 좋은 방향 둘레를 다듬습니다(평평한 면도 0.5cm 안).

const DIR_COUNT = 400
const DIRS: Float64Array = (() => {
  const out = new Float64Array(DIR_COUNT * 3)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < DIR_COUNT; i++) {
    const z = 1 - (i + 0.5) / DIR_COUNT
    const r = Math.sqrt(1 - z * z)
    out[i * 3] = r * Math.cos(golden * i)
    out[i * 3 + 1] = r * Math.sin(golden * i)
    out[i * 3 + 2] = z
  }
  return out
})()

/** 방향마다 플라이 지지점 중 가장 먼 값(플라이 결과마다 한 번) */
const supportByFly = new WeakMap<Canopy, Float64Array>()
function supportOf(fly: Canopy): Float64Array {
  let h = supportByFly.get(fly)
  if (h !== undefined) return h
  h = new Float64Array(DIR_COUNT)
  for (let i = 0; i < DIR_COUNT; i++) {
    const ux = DIRS[i * 3]!
    const uy = DIRS[i * 3 + 1]!
    const uz = DIRS[i * 3 + 2]!
    let best = -Infinity
    for (const [x, y, z] of fly.points) best = Math.max(best, ux * x + uy * y + uz * z)
    h[i] = best
  }
  supportByFly.set(fly, h)
  return h
}

/**
 * 기울기 (a, b)인 지지면으로 본 높이 한계: max_s(a·(s_x−p_x) + b·(s_y−p_y) + s_z) − g·√(1+a²+b²).
 * 어떤 (a, b)든 참값 이상이므로 가장 작은 값을 찾습니다.
 */
function bound(points: readonly P3[], p: Pt, g: number, a: number, b: number): number {
  let best = -Infinity
  for (const [x, y, z] of points) {
    const v = a * (x - p[0]) + b * (y - p[1]) + z
    if (v > best) best = v
  }
  return best - g * Math.sqrt(1 + a * a + b * b)
}

/** 다듬기: 가장 좋은 방향에서 기울기를 8방향으로 조금씩 옮겨 더 낮은 한계를 찾습니다(평평한 면은 방향 표본만으로는 몇 cm 높게 나옴). */
const REFINE_STEP0 = 0.08
const REFINE_STEP_MIN = 2e-3
/** 다듬기 한 점의 최대 계산 수(끝없이 내려가는 것을 막음) */
const REFINE_MAX_EVALS = 400
const REFINE_DIRS: readonly Pt[] = [...Array(16)].map((_, k): Pt => [Math.cos((Math.PI / 8) * k), Math.sin((Math.PI / 8) * k)])

/** 플라이 천을 사방으로 g만큼 안쪽으로 민 면의 높이(0 아래는 0) */
export function insetHeight(fly: Canopy, p: Pt, g: number): number {
  const h = supportOf(fly)
  let best = Infinity
  let bi = 0
  for (let i = 0; i < DIR_COUNT; i++) {
    const v = (h[i]! - g - DIRS[i * 3]! * p[0] - DIRS[i * 3 + 1]! * p[1]) / DIRS[i * 3 + 2]!
    if (v < best) {
      best = v
      bi = i
    }
  }
  // 벽에서 간격 안쪽이 아니면(높이 0) 다듬을 것 없음. 0 아래로는 끝없이 내려갈 수 있습니다.
  if (best <= 0) return 0
  // u = (a, b, 1)/√(1+a²+b²) ↔ a = u_x/u_z, b = u_y/u_z
  let a = DIRS[bi * 3]! / DIRS[bi * 3 + 2]!
  let b = DIRS[bi * 3 + 1]! / DIRS[bi * 3 + 2]!
  let evals = 0
  for (let step = REFINE_STEP0 * Math.max(1, Math.hypot(a, b)); step > REFINE_STEP_MIN && best > 0 && evals < REFINE_MAX_EVALS; ) {
    let moved = false
    for (const [da, db] of REFINE_DIRS) {
      evals++
      const v = bound(fly.points, p, g, a + da * step, b + db * step)
      if (v < best - 1e-9) {
        best = v
        a += da * step
        b += db * step
        moved = true
        break
      }
    }
    if (!moved) step /= 2
  }
  return Math.max(0, best)
}

/** 자동 모양의 표본 수(이너 바닥 안 격자). 둘레에도 같은 간격으로 표본을 둡니다. */
const AUTO_SAMPLES = 80
const AUTO_STEP_MIN = 4
const AUTO_STEP_MAX = 30
/** 연결점이 이너 바닥 둘레 위에 있다고 볼 거리(cm) */
const ON_FLOOR_CM = 0.5

function nearRing(p: Pt, ring: readonly Pt[], tol: number): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
    if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) <= tol) return true
  }
  return false
}

/** 이너 바닥(월드 고리) 안이거나 둘레 위(0.5cm 안)인지. 연결점은 여기 있어야 계산에 씀 */
export function onInnerFloor(floor: readonly Pt[], p: Pt): boolean {
  return pointInRing(p, [...floor]) || nearRing(p, floor, ON_FLOOR_CM)
}

function autoPoints(fly: Canopy, floor: readonly Pt[], g: number): P3[] {
  const step = Math.min(AUTO_STEP_MAX, Math.max(AUTO_STEP_MIN, Math.sqrt(Math.abs(ringArea([...floor])) / AUTO_SAMPLES)))
  const out: P3[] = []
  const add = (p: Pt) => {
    const z = insetHeight(fly, p, g)
    if (z > 0) out.push([p[0], p[1], z])
  }
  // 둘레: 바닥 끝 바로 위 높이(텐트 가운데 쪽 끝은 수직 벽이 됨)
  for (let i = 0; i < floor.length; i++) {
    const a = floor[i]!
    const b = floor[(i + 1) % floor.length]!
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 0; k < n; k++) add([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  const bb = ringBBox([...floor])
  for (let x = bb.minX + step / 2; x < bb.maxX; x += step) {
    for (let y = bb.minY + step / 2; y < bb.maxY; y += step) {
      if (pointInRing([x, y], [...floor])) add([x, y])
    }
  }
  return out
}

// ── 이너 하나 ──────────────────────────────────────────────────────

export type InnerCanopy = Canopy & {
  innerId: string
  /** auto = 연결점 없이 자동, links = 연결점으로 */
  mode: 'auto' | 'links'
  /** 계산에 쓴 연결점(월드 좌표 + 높이). 이너 바닥 밖 연결점은 빠짐 */
  links: P3[]
}

function bands(points: readonly P3[], floor: Region): Pick<Canopy, 'lie' | 'sit' | 'lieArea' | 'sitArea'> {
  const band = (z: number) => {
    const ring = levelRing(points, z)
    return ring.length === 0 ? region([]) : intersect(region(ring), floor)
  }
  const lie = band(BAND_LIE)
  const sit = band(BAND_SIT)
  return { lie, sit, lieArea: area(lie), sitArea: area(sit) }
}

// 이너(참조)·플라이 결과가 같으면 같은 결과(다른 이너·물건만 바뀌면 다시 계산하지 않음)
const innerByFly = new WeakMap<Inner, WeakMap<Canopy, InnerCanopy>>()

export function innerCanopyOf(inner: Inner, fly: Canopy): InnerCanopy {
  let byFly = innerByFly.get(inner)
  if (byFly === undefined) {
    byFly = new WeakMap()
    innerByFly.set(inner, byFly)
  }
  const hit = byFly.get(fly)
  if (hit !== undefined) return hit
  const made = computeInnerCanopy(inner, fly)
  byFly.set(fly, made)
  return made
}

function computeInnerCanopy(inner: Inner, fly: Canopy): InnerCanopy {
  const floor = worldRing(inner)
  const g = innerGap(inner)
  const links: P3[] = []
  for (const local of inner.links ?? []) {
    const w = linkToWorld(inner, local)
    if (!onInnerFloor(floor, w)) continue
    const f = heightAt(fly, w)
    if (f === null) continue
    links.push([w[0], w[1], Math.max(0, f - g)])
  }
  const mode = links.length > 0 ? 'links' : 'auto'
  const top = mode === 'links' ? links : autoPoints(fly, floor, g)
  const points: P3[] = [...floor.map(([x, y]): P3 => [x, y, 0]), ...top]
  return {
    innerId: inner.id,
    mode,
    links,
    points,
    outline: floor,
    peak: Math.max(0, ...top.map((p) => p[2])),
    ...bands(points, region(floor)),
  }
}

// ── 텐트 전체 ──────────────────────────────────────────────────────

export type TentHeights = {
  fly: Canopy
  /** 외곽과 겹치는 이너만, 구역 순서(앞 이너가 겹친 바닥을 가짐) */
  inners: InnerCanopy[]
  /** 이너마다 높이를 쓰는 바닥(구역) */
  innerRegions: Region[]
  /** 이너가 아닌 바닥(플라이 높이) */
  flyFloor: Region
  lie: Region
  sit: Region
  lieArea: number
  sitArea: number
}

const levelByHeights = new WeakMap<TentHeights, Map<number, Region>>()

/** 높이 z 이상인 바닥: 이너 바닥은 이너 높이, 나머지는 플라이 높이로 */
export function levelRegionTent(t: TentHeights, z: number): Region {
  let byZ = levelByHeights.get(t)
  if (byZ === undefined) {
    byZ = new Map()
    levelByHeights.set(t, byZ)
  }
  const hit = byZ.get(z)
  if (hit !== undefined) return hit
  const level = (points: readonly P3[], floor: Region): Region => {
    const ring = levelRing(points, z)
    return ring.length === 0 ? region([]) : intersect(region(ring), floor)
  }
  const parts = [level(t.fly.points, t.flyFloor), ...t.inners.map((it, k) => (z <= INNER_WALL ? t.innerRegions[k]! : level(it.points, t.innerRegions[k]!)))]
  const out = t.inners.length === 0 ? parts[0]! : unionAll(parts)
  byZ.set(z, out)
  return out
}

/** 폴대가 없으면 null. 이너는 구역(zones.inners)이 있는 것만. fly를 주면 그 플라이 결과를 씁니다(메모 재사용) */
export function tentHeightsOf(tent: Tent, zones: Zones, fly: Canopy | null = canopyOf(tent)): TentHeights | null {
  if (fly === null) return null
  const inners: InnerCanopy[] = []
  const innerRegions: Region[] = []
  for (const z of zones.inners) {
    const inner = tent.inners.find((it) => it.id === z.innerId)
    if (inner === undefined) continue
    inners.push(innerCanopyOf(inner, fly))
    innerRegions.push(z.region)
  }
  const t: TentHeights = {
    fly,
    inners,
    innerRegions,
    flyFloor: inners.length === 0 ? region(fly.outline) : zones.floor,
    lie: region([]),
    sit: region([]),
    lieArea: 0,
    sitArea: 0,
  }
  if (inners.length === 0) {
    Object.assign(t, { lie: fly.lie, sit: fly.sit, lieArea: fly.lieArea, sitArea: fly.sitArea })
    return t
  }
  t.lie = levelRegionTent(t, BAND_LIE)
  t.sit = levelRegionTent(t, BAND_SIT)
  t.lieArea = area(t.lie)
  t.sitArea = area(t.sit)
  return t
}

/** 바닥 한 점의 높이: 이너 바닥이면 그 이너(앞 이너 먼저, 둘레 벽 10cm보다 낮지 않음), 아니면 플라이. 텐트 밖이면 null */
export function heightAtTent(t: TentHeights, p: Pt): number | null {
  if (!pointInRing(p, t.fly.outline)) return null
  for (const it of t.inners) if (pointInRing(p, it.outline)) return Math.max(INNER_WALL, heightAt(it, p) ?? 0)
  return heightAt(t.fly, p)
}
