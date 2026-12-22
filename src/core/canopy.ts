// 폴대로 텐트 높이 계산(소유자 요청 2026-12-21).
// 스킨은 폴대와 팩 지점(외곽 윤곽, 높이 0)을 팽팽하게 감싼 모양 = 지지점들의 볼록 껍질 위쪽 면으로 봅니다.
// 천의 처짐·재질은 넣지 않습니다(소유자 결정). 감싼 면은 위로 볼록이라 "높이 c 이상인 바닥"이 늘 볼록 다각형입니다.
import { area, intersect, outerRing, pointInRing, region, type Region } from './geom'
import type { Pole, Pt, Tent } from './model'

/** 지지점(x, y, 높이) cm */
export type P3 = [number, number, number]

/** 높이 띠(소유자 결정 2026-12-21): 40cm 이상 = 누울 수 있는 바닥, 90cm 이상 = 앉을 수 있는 바닥 */
export const BAND_LIE = 40
export const BAND_SIT = 90

/** 새 폴대의 처음 높이(cm, 소유자 결정 2026-12-21) */
export const DEFAULT_POLE_H: Record<Pole['kind'], number> = { arch: 100, post: 120, ridge: 90 }

/** 가로지르는 폴대 한 개를 몇 조각으로 나눠 감쌀지 */
const ARCH_SEGMENTS = 24
/** 두 발이 이보다 가까우면(cm) 그 자리의 기둥으로 봅니다 */
const MIN_SPAN = 1

// ── 휜 폴대 ────────────────────────────────────────────────────────

type Elastica = { pts: Pt[]; xTop: number; yTop: number }

/**
 * 무게 없는 막대를 양 끝에서 수평으로만 밀 때의 모양(곡률 = −높이 × 상수)을 발 각도 alpha에서 꼭대기(기울기 0)까지.
 * 크기 없는 좌표(나중에 늘려 씁니다). 걸음은 호 길이로 같은 간격입니다.
 */
function elasticaHalf(alpha: number): Elastica {
  const h = 2e-3
  const pts: Pt[] = [[0, 0]]
  let x = 0
  let y = 0
  let t = alpha
  const f = (yy: number, tt: number): [number, number, number] => [Math.cos(tt), Math.sin(tt), -yy]
  for (let n = 0; n < 200000 && t > 0; n++) {
    const k1 = f(y, t)
    const k2 = f(y + (h / 2) * k1[1], t + (h / 2) * k1[2])
    const k3 = f(y + (h / 2) * k2[1], t + (h / 2) * k2[2])
    const k4 = f(y + h * k3[1], t + h * k3[2])
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    t += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    pts.push([x, y])
  }
  return { pts, xTop: x, yTop: y }
}

const ALPHA_MIN = 0.02
const ALPHA_MAX = 2.2
const profileCache = new Map<string, Pt[]>()

/**
 * 두 발 사이 거리 d·꼭대기 높이 h인 휜 폴대를 발에서 발까지 segments 조각으로 나눈 (가로 u, 높이 z) 점들.
 * 첫 점 (0, 0), 끝 점 (d, 0), 가운데가 (d/2, h). 원호보다 발 쪽이 덜 가파릅니다(실제 폴대에 가까움).
 * 발 각도 범위를 넘는 아주 낮거나 높은 폴대는 가장 가까운 모양을 세로로 늘려 꼭대기를 맞춥니다.
 */
export function archProfile(d: number, h: number, segments = ARCH_SEGMENTS): Pt[] {
  const key = `${d.toFixed(2)}|${h.toFixed(2)}|${segments}`
  const hit = profileCache.get(key)
  if (hit) return hit
  const want = h / d
  const ratio = (e: Elastica) => (e.xTop > 0 ? e.yTop / (2 * e.xTop) : Infinity)
  let lo = ALPHA_MIN
  let hi = ALPHA_MAX
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (ratio(elasticaHalf(mid)) < want) lo = mid
    else hi = mid
  }
  const e = elasticaHalf((lo + hi) / 2)
  const sx = d / 2 / e.xTop
  const sy = h / e.yTop
  const half = segments / 2
  const out: Pt[] = []
  for (let s = 0; s <= half; s++) {
    const p = e.pts[Math.round(((e.pts.length - 1) * s) / half)]!
    out.push([p[0] * sx, p[1] * sy])
  }
  out[0] = [0, 0]
  out[half] = [d / 2, h]
  for (let s = half - 1; s >= 0; s--) {
    const [u, z] = out[s]!
    out.push([d - u, z])
  }
  out[out.length - 1] = [d, 0]
  if (profileCache.size > 200) profileCache.clear()
  profileCache.set(key, out)
  return out
}

// ── 지지점 ─────────────────────────────────────────────────────────

/** 기울기(lean)의 + 쪽: a→b 방향을 90° 돌린 길이 1 벡터(두 점이 같으면 0) */
export function sideOf(a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const d = Math.hypot(dx, dy)
  return d === 0 ? [0, 0] : [-dy / d, dx / d]
}

/** 폴대 끝이 기둥과 같은 자리라고 볼 거리(cm) */
const ON_POST_CM = 1

/** 가로지르는 폴대의 끝이 시작하는 높이: 같은 자리에 꽂는 폴대가 있으면 그 꼭대기(그 폴대보다 높은 기둥은 뺌), 없으면 바닥 0 */
function footHeight(foot: Pt, top: number, poles: readonly Pole[]): number {
  let z = 0
  for (const p of poles) {
    if (p.kind === 'post' && p.h <= top && p.h > z && Math.hypot(p.at[0] - foot[0], p.at[1] - foot[1]) <= ON_POST_CM) z = p.h
  }
  return z
}

/**
 * 폴대 하나의 점들. 가로지르는 폴대는 휜 곡선(가장 높은 곳 = h), 릿지폴은 두 끝(공중), 꽂는 폴대는 꼭대기.
 * 가로지르는 폴대의 끝이 꽂는 폴대와 같은 자리면 그 기둥 꼭대기에서 시작합니다(벽이 선 셸터, 소유자 요청 2026-12-22). poles는 같은 텐트의 폴대 전부.
 * 기운 폴대(lean, 소유자 요청 2026-12-22)는 두 발을 지나는 기운 평면 위에서 휩니다: 꼭대기는 옆으로 lean·높이 h, 그 사이는 높이에 비례.
 */
export function poleCurve(pole: Pole, poles: readonly Pole[]): P3[] {
  if (pole.kind === 'post') return [[pole.at[0], pole.at[1], pole.h]]
  const [ax, ay] = pole.a
  const [bx, by] = pole.b
  if (pole.kind === 'ridge') return [[ax, ay, pole.h], [bx, by, pole.h]]
  const d = Math.hypot(bx - ax, by - ay)
  if (d < MIN_SPAN) return [[(ax + bx) / 2, (ay + by) / 2, pole.h]]
  const za = footHeight(pole.a, pole.h, poles)
  const zb = footHeight(pole.b, pole.h, poles)
  const base = (u: number) => za + ((zb - za) * u) / d
  const rise = pole.h - (za + zb) / 2
  const lean = pole.lean ?? 0
  /** 기운 평면에서 잰 폴대의 솟은 길이(똑바로 서면 rise 그대로) */
  const tall = lean === 0 ? rise : Math.hypot(rise, lean)
  const up = lean === 0 ? 1 : rise / tall
  const side = lean === 0 ? 0 : lean / tall
  const [nx, ny] = sideOf(pole.a, pole.b)
  const arc = archProfile(d, tall)
  // 두 끝 높이가 다르면 가장 높은 곳이 가운데에서 비켜나므로, 그곳이 딱 h가 되게 세로로 맞춥니다(같으면 1배).
  let k = 1
  if (za !== zb) {
    k = Infinity
    for (const [u, z] of arc) if (z * up > 0) k = Math.min(k, (pole.h - base(u)) / (z * up))
  }
  return arc.map(([u, z]): P3 => [ax + ((bx - ax) * u) / d + nx * z * side, ay + ((by - ay) * u) / d + ny * z * side, base(u) + z * up * k])
}

/** 위에서 본 폴대 선: 똑바로 선 폴대·릿지폴은 두 끝, 기운 폴대는 휜 선, 꽂는 폴대는 한 점 */
export function poleTrace(pole: Pole, poles: readonly Pole[]): Pt[] {
  if (pole.kind === 'post') return [pole.at]
  if (pole.kind === 'ridge' || (pole.lean ?? 0) === 0) return [pole.a, pole.b]
  return poleCurve(pole, poles).map(([x, y]): Pt => [x, y])
}

/** 팩 지점(외곽 윤곽 점, 높이 0) + 폴대 점들(poleCurve) */
export function supportPoints(outline: readonly Pt[], poles: readonly Pole[]): P3[] {
  return [...outline.map(([x, y]): P3 => [x, y, 0]), ...poles.flatMap((pole) => poleCurve(pole, poles))]
}

// ── 볼록 껍질 ──────────────────────────────────────────────────────

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** 2D 볼록 껍질(반시계, 같은 선 위 점 뺌). 점이 2개 이하이거나 넓이가 없으면 그대로/빈 배열에 가까운 결과 */
function hull2(points: readonly Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const lower: Pt[] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 1e-9) lower.pop()
    lower.push(q)
  }
  const upper: Pt[] = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 1e-9) upper.pop()
    upper.push(q)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

/**
 * 높이 z 이상인 바닥(볼록 다각형, 반시계). 감싼 모양을 높이 z에서 자른 단면 = 지지점 두 개를 잇는 선분이 그 높이를 지나는 점들의 볼록 껍질.
 * z가 가장 높은 곳보다 높으면 빈 배열.
 */
export function levelRing(points: readonly P3[], z: number): Pt[] {
  const below: P3[] = []
  const above: P3[] = []
  const cut: Pt[] = []
  for (const p of points) {
    if (p[2] === z) cut.push([p[0], p[1]])
    else if (p[2] < z) below.push(p)
    else above.push(p)
  }
  for (const a of above) {
    for (const b of below) {
      const t = (z - b[2]) / (a[2] - b[2])
      cut.push([b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t])
    }
  }
  const ring = hull2(cut)
  return ring.length >= 3 ? ring : []
}

/**
 * 한 방향에서 본 윤곽: axis 'x'면 앞(세로 방향으로 바라봄, 가로 x가 보임), 'y'면 옆(가로 방향으로 바라봄, 세로 y가 보임).
 * (가로 자리, 높이) 꺾은선을 왼쪽 땅에서 오른쪽 땅까지.
 */
export function silhouette(points: readonly P3[], axis: 'x' | 'y'): Pt[] {
  const flat = points.map(([x, y, z]): Pt => [axis === 'x' ? x : y, z])
  const h = hull2(flat)
  if (h.length < 3) return h
  // 반시계 껍질에서 가장 오른쪽(같으면 높은 쪽) → 가장 왼쪽까지가 위쪽 선입니다. 왼쪽부터 오도록 뒤집습니다.
  let r = 0
  let l = 0
  for (let i = 1; i < h.length; i++) {
    const [u, z] = h[i]!
    if (u > h[r]![0] || (u === h[r]![0] && z > h[r]![1])) r = i
    if (u < h[l]![0] || (u === h[l]![0] && z < h[l]![1])) l = i
  }
  const top: Pt[] = []
  for (let i = r; ; i = (i + 1) % h.length) {
    top.push(h[i]!)
    if (i === l) break
  }
  top.reverse()
  // 양 끝을 땅까지 내립니다(옆면이 수직인 경우 위쪽 선은 땅 위에서 시작할 수 있음)
  const first = top[0]!
  const last = top[top.length - 1]!
  if (first[1] > 0) top.unshift([first[0], 0])
  if (last[1] > 0) top.push([last[0], 0])
  return top
}

// ── 텐트 하나의 결과 ───────────────────────────────────────────────

export type Canopy = {
  points: P3[]
  /** 외곽 윤곽(팩 지점, 높이 0) */
  outline: Pt[]
  /** 가장 높은 곳(cm) */
  peak: number
  /** 높이 40cm 이상인 바닥(외곽 안) */
  lie: Region
  /** 높이 90cm 이상인 바닥(외곽 안) */
  sit: Region
  lieArea: number
  sitArea: number
}

/** 폴대가 없으면 null. 넓이는 외곽 안만 셉니다(외곽이 오목한 곳은 감싼 면이 건너질러 실제보다 높게 나올 수 있음). */
export function canopyOf(tent: Tent): Canopy | null {
  const poles = tent.poles ?? []
  if (poles.length === 0) return null
  const outline = outerRing(tent)
  const points = supportPoints(outline, poles)
  const floor = region(outline)
  const band = (z: number) => {
    const ring = levelRing(points, z)
    return ring.length === 0 ? region([]) : intersect(region(ring), floor)
  }
  const lie = band(BAND_LIE)
  const sit = band(BAND_SIT)
  return { points, outline, peak: Math.max(...points.map((p) => p[2])), lie, sit, lieArea: area(lie), sitArea: area(sit) }
}

/** 반시계 볼록 다각형 안(경계 포함) */
function inConvex(ring: readonly Pt[], p: Pt): boolean {
  for (let i = 0; i < ring.length; i++) {
    if (cross(ring[i]!, ring[(i + 1) % ring.length]!, p) < -1e-9) return false
  }
  return true
}

/** 한 점 높이의 계단(cm): 0.5cm 간격 등고선을 한 번씩만 만들어 두고 이분 탐색합니다(오차 0.25cm 안, 화면엔 cm 단위) */
const LEVEL_STEP = 0.5
/** 텐트 결과마다 만들어 둔 등고선(높이 계단 번호 → 반시계 볼록 다각형). 결과가 바뀌면(폴대·외곽) 새로 만듭니다 */
const levelCache = new WeakMap<Canopy, Map<number, Pt[]>>()

function cachedLevel(canopy: Canopy, k: number): Pt[] {
  let byStep = levelCache.get(canopy)
  if (byStep === undefined) {
    byStep = new Map()
    levelCache.set(canopy, byStep)
  }
  let ring = byStep.get(k)
  if (ring === undefined) {
    ring = levelRing(canopy.points, k * LEVEL_STEP)
    byStep.set(k, ring)
  }
  return ring
}

/**
 * 바닥 한 점 p의 높이(실시간 높이 보기, 소유자 요청 2026-12-21). 외곽 밖이면(오목한 외곽의 파인 곳 포함) null.
 * 감싼 면은 위로 볼록이라 "높이 c 이상인 바닥"(levelRing)에 p가 드는지가 c에 대해 한 번만 바뀝니다 → 계단 번호로 이분 탐색.
 * 등고선은 텐트 결과마다 기억해, 포인터를 움직이는 동안 같은 등고선을 다시 만들지 않습니다(둥근 텐트 지지점 200여 개에서 한 번 1ms 안팎).
 */
export function heightAt(canopy: Canopy, p: Pt): number | null {
  if (!pointInRing(p, canopy.outline)) return null
  const inside = (k: number) => {
    const ring = cachedLevel(canopy, k)
    return ring.length > 0 && inConvex(ring, p)
  }
  // 늘 inside(lo), !inside(hi). 0 높이 등고선은 외곽을 감싸므로 외곽 안의 점은 들어 있습니다.
  let lo = 0
  let hi = Math.floor(canopy.peak / LEVEL_STEP) + 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (inside(mid)) lo = mid
    else hi = mid
  }
  return Math.min(canopy.peak, (lo + 0.5) * LEVEL_STEP)
}
