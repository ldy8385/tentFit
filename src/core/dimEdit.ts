// 도형 위 치수 편집 계산(소유자 요청 2026-10-14). 순수 함수이고 입력을 바꾸지 않습니다. 반올림은 쓰는 쪽(ops)이 합니다.
// - 치수 키: 변 i(꼭짓점 고리 기준, 사각형은 [가로, 세로, 가로, 세로]), 전체 가로·세로(보이는 윤곽 기준, 원은 지름), 모서리 반지름 i.
// - 비율 유지 켬: 변·가로·세로 어느 것을 바꿔도 전체를 같은 배율로(템플릿은 템플릿째, 모서리 반지름도 같은 배율). 모양이 그대로입니다.
// - 비율 유지 끔: 그 변·그 축만. 사각형·원·육각형 가로세로·사다리꼴 앞뒤변·육각형 윗아랫변은 템플릿 값으로,
//   그 밖의 변·축은 자유 다각형(템플릿 버림)으로 바꿉니다(꼭짓점 끌기와 같은 규칙, §4.4-6).
// - 육각형·오각형의 가로·세로·전실 깊이는 뾰족한 끝이 둥글면 템플릿 값(꼭짓점 끝)이 아니라 보이는 윤곽 기준입니다(소유자 2026-12-17).
// - 모서리 반지름: 비율 유지와 상관없이 그 꼭짓점만. 변 길이로 줄어드는 값은 실제로 쓰는 값(effectiveRadii)으로 저장합니다.
// - 구간(소유자 요청 2026-10-16): 꼭짓점 자리로 전체 가로·세로를 나눈 한 칸. 비율 유지와 상관없이 그 구간만 바꾸고 나머지 구간은 그대로
//   (전체가 그만큼 늘거나 줄어듦). 꼭짓점 상자 가운데 기준: 가운데를 지나는 구간은 양쪽이 반씩, 한쪽 구간은 가운데에서 먼 쪽 꼭짓점들이
//   통째로 밀립니다. 대칭 「자동 맞춤」이고 대칭이면 반대편 짝 구간도 같이. 자유 다각형이 됩니다.
import { cornerRing, effectiveRadii, outlineBBox, ringBBox } from './geom'
import { LIMITS, round1, type Pt, type Shape, type ShapeTemplate } from './model'
import { edgeLengths, MIN_EDGE_CM, setAnyEdgeLength } from './polygonEdit'
import { normalizeShape } from './ops/util'
import { radiiOf, withRadii } from './radii'
import { symmetryCenter, symmetryPartners, type SymAxis } from './symmetry'
import { exactPoints, shapeFromTemplate, shapesEqual } from './templates'
import { ringIssue } from './validate'

/** seg = 구간 치수 한 칸(axis 방향, 왼쪽·위부터 index번) */
export type DimKey =
  | { kind: 'edge'; index: number }
  | { kind: 'w' }
  | { kind: 'h' }
  | { kind: 'radius'; index: number }
  | { kind: 'seg'; axis: 'w' | 'h'; index: number }

/** 도형과(있으면) 그 도형을 만든 템플릿 */
export type ShapeSpec = { shape: Shape; template?: ShapeTemplate }

/**
 * range = 1~5000(반지름 0~5000)·좌표 범위 밖, hexagon-edge = 육각형 윗·아랫변 > 가로, pentagon-tip = 전실 깊이 ≥ 그 방향 길이,
 * round-tip = 둥근 끝이 반원에 가까워 더 길어지지 않음, zero-edge = 0.05cm 미만 변, invalid = 꼬임·그 키 없음
 */
export type DimReason = 'range' | 'hexagon-edge' | 'pentagon-tip' | 'round-tip' | 'zero-edge' | 'invalid'
export type DimResult = { ok: true; spec: ShapeSpec } | { ok: false; reason: DimReason }

const [LEN_MIN, LEN_MAX] = LIMITS.length
const [COORD_MIN, COORD_MAX] = LIMITS.coord

function inLen(v: number): boolean {
  return Number.isFinite(v) && v >= LEN_MIN && v <= LEN_MAX
}

/** 보이는 윤곽의 가로·세로(원은 지름). 둥근 모서리는 원의 식으로 정확히 잽니다. */
export function outlineSize(shape: Shape): { w: number; h: number } {
  if (shape.kind === 'circle') return { w: shape.d, h: shape.d }
  const b = outlineBBox(shape)
  return { w: b.maxX - b.minX, h: b.maxY - b.minY }
}

/** 이보다 가까운(cm) 꼭짓점 자리는 한 자리로 칩니다(구간 치수) */
export const SEG_MERGE_CM = 0.5

/** 구간을 자르는 안쪽 자리(축 방향 좌표, 작은 것부터). 0.5cm 안은 한 자리(첫 값), 양 끝(lo·hi) 근처는 뺍니다. */
export function segmentCuts(corners: readonly Pt[], axis: 'w' | 'h', lo: number, hi: number): number[] {
  const along = axis === 'w' ? 0 : 1
  const ats = corners
    .map((p) => p[along])
    .filter((v) => v > lo + SEG_MERGE_CM && v < hi - SEG_MERGE_CM)
    .sort((a, b) => a - b)
  const cuts: number[] = []
  for (const v of ats) {
    const last = cuts[cuts.length - 1]
    if (last === undefined || v - last >= SEG_MERGE_CM) cuts.push(v)
  }
  return cuts
}

/** 구간 경계 [왼쪽(위) 끝, 자르는 자리…, 오른쪽(아래) 끝](끝은 보이는 윤곽 기준). 원이거나 자르는 자리가 없으면 null */
export function segmentStops(shape: Shape, axis: 'w' | 'h'): number[] | null {
  if (shape.kind === 'circle') return null
  const b = outlineBBox(shape)
  const [lo, hi] = axis === 'w' ? [b.minX, b.maxX] : [b.minY, b.maxY]
  const cuts = segmentCuts(cornerRing(shape), axis, lo, hi)
  return cuts.length === 0 ? null : [lo, ...cuts, hi]
}

/** 지금 치수 값. 그 키가 없는 도형(원의 변·반지름, 범위 밖 번호, 구간 없음)이면 null */
export function dimValue(shape: Shape, key: DimKey): number | null {
  if (key.kind === 'w' || key.kind === 'h') return outlineSize(shape)[key.kind]
  if (key.kind === 'seg') {
    const stops = segmentStops(shape, key.axis)
    if (stops === null || !Number.isInteger(key.index) || key.index < 0 || key.index >= stops.length - 1) return null
    return (stops[key.index + 1] as number) - (stops[key.index] as number)
  }
  if (shape.kind === 'circle') return null
  const corners = cornerRing(shape)
  if (!Number.isInteger(key.index) || key.index < 0 || key.index >= corners.length) return null
  if (key.kind === 'edge') return edgeLengths(corners)[key.index] ?? null
  return effectiveRadii(corners, shape.radii)[key.index] ?? null
}

// ── 템플릿 ──────────────────────────────────────────────────────

function scaleTemplate(t: ShapeTemplate, k: number): ShapeTemplate {
  switch (t.kind) {
    case 'rect':
      return { ...t, w: t.w * k, h: t.h * k }
    case 'trapezoid':
      return { ...t, front: t.front * k, back: t.back * k, depth: t.depth * k, offset: t.offset * k }
    case 'ngon':
      return { ...t, size: t.size * k }
    case 'circle':
      return { ...t, d: t.d * k }
    case 'hexagon':
      return { ...t, w: t.w * k, h: t.h * k, edge: t.edge * k }
    case 'pentagon':
      return { ...t, w: t.w * k, h: t.h * k, tip: t.tip * k }
  }
}

function templateReason(t: ShapeTemplate): DimReason | null {
  switch (t.kind) {
    case 'rect':
      return inLen(t.w) && inLen(t.h) ? null : 'range'
    case 'trapezoid': {
      const [omin, omax] = LIMITS.offset
      return inLen(t.front) && inLen(t.back) && inLen(t.depth) && t.offset >= omin && t.offset <= omax ? null : 'range'
    }
    case 'ngon':
      return inLen(t.size) ? null : 'range'
    case 'circle':
      return inLen(t.d) ? null : 'range'
    case 'hexagon':
      if (!inLen(t.w) || !inLen(t.h) || !inLen(t.edge)) return 'range'
      return t.edge > t.w + 1e-9 ? 'hexagon-edge' : null
    case 'pentagon': {
      if (!inLen(t.w) || !inLen(t.h) || !inLen(t.tip)) return 'range'
      const along = t.dir === 'left' || t.dir === 'right' ? t.w : t.h
      return t.tip >= along - 1e-9 ? 'pentagon-tip' : null
    }
  }
}

/** 템플릿으로 도형을 다시 만들고 반지름을 이어 붙인 결과(반지름 배율 k) */
function fromTemplate(t: ShapeTemplate, radii: readonly number[], k = 1): DimResult {
  const reason = templateReason(t)
  if (reason !== null) return { ok: false, reason }
  return { ok: true, spec: { shape: withRadii(shapeFromTemplate(t), radii.map((r) => r * k)), template: t } }
}

// ── 끝이 뾰족한 템플릿(육각형·오각형) ───────────────────────────
// 뾰족한 끝(육각형 좌우, 오각형 전실 끝)을 둥글리면 그 축의 보이는 길이가 템플릿 값보다 짧습니다. 패널·캔버스가 같은 값을 보이고
// 넣은 값이 그대로 나오게, 보이는 길이가 입력값이 되는 템플릿 값을 찾습니다(전체 점검 2026-11-30).

type TipTemplate = Extract<ShapeTemplate, { kind: 'hexagon' | 'pentagon' }>

function isTipTemplate(t: ShapeTemplate | undefined): t is TipTemplate {
  return t?.kind === 'hexagon' || t?.kind === 'pentagon'
}

/** 뾰족한 끝이 놓인 축 */
function tipAxis(t: TipTemplate): 'w' | 'h' {
  return t.kind === 'hexagon' || t.dir === 'left' || t.dir === 'right' ? 'w' : 'h'
}

/** 육각형·오각형 예시의 보이는 가로·세로와 전실 깊이(육각형은 null). 반지름이 없으면 템플릿 값과 같습니다. */
export function outlineDims(shape: Shape, t: TipTemplate): { w: number; h: number; tip: number | null } {
  const { w, h } = outlineSize(shape)
  if (t.kind === 'hexagon') return { w, h, tip: null }
  const a = tipAxis(t)
  return { w, h, tip: t.tip - (t[a] - (a === 'w' ? w : h)) }
}

/** 0.1cm로 보일 때 입력값 그대로인 차이(cm) */
const SHOWN_TOL = 0.05 - 1e-6

/** 저장 단위(0.1cm)로 반올림한 템플릿 */
function roundTip(t: TipTemplate): TipTemplate {
  return t.kind === 'hexagon' ? { ...t, w: round1(t.w), h: round1(t.h), edge: round1(t.edge) } : { ...t, w: round1(t.w), h: round1(t.h), tip: round1(t.tip) }
}

/**
 * x0(뾰족한 축 길이 또는 전실 깊이)에서 0.1cm씩 옮겨 가며, 저장될 도형의 measure가 target으로 보이는 것을 고릅니다.
 * 길이가 홀수 십분위면 어깨 꼭짓점이 어느 쪽으로 반올림되느냐에 따라 0.1cm 어긋날 수 있어, 반올림 자리를 옮긴 도형도 봅니다
 * (템플릿 도형과 0.1cm 안이라 문서 검사에서도 예시 모양으로 남습니다).
 * tol보다 어긋나는 것뿐이면 round-tip(그 반지름으로는 나올 수 없는 크기).
 */
function fitTip(make: (x: number) => TipTemplate, radii: readonly number[], x0: number, target: number, measure: (s: Shape) => number | null, tol: number): DimResult {
  const first = templateReason(roundTip(make(x0)))
  if (first !== null) return { ok: false, reason: first }
  let best: ShapeSpec | null = null
  let bestErr = tol
  for (const d of ROUND_SHIFTS) {
    for (const x of around(x0, 0.1, 5)) {
      const template = roundTip(make(x))
      if (templateReason(template) !== null) continue
      const made = shapeFromTemplate(template)
      const bare = d === 0 ? made : normalizeShape({ kind: 'polygon', points: exactPoints(template).map((p): Pt => [p[0] + d, p[1] + d]) })
      if (!shapesEqual(bare, made)) continue
      const shape = withRadii(bare, radii)
      const m = measure(shape)
      if (m === null) continue
      const err = Math.abs(m - target)
      if (err >= bestErr) continue
      best = { shape, template }
      bestErr = err
      if (err < SHOWN_TOL) return { ok: true, spec: best }
    }
  }
  return best === null ? { ok: false, reason: 'round-tip' } : { ok: true, spec: best }
}

/** 이보다 어긋나면 그 크기로 만들 수 없는 것으로 봅니다(cm, 저장할 때의 꼭짓점 반올림 0.1cm보다 조금 큼) */
const TIP_TOL = 0.15

/**
 * 뾰족한 축의 보이는 길이가 target이 되게. 보이는 길이는 늘 템플릿 값 이하이고, 끝을 빼도 뺀 만큼 넘게 늘지는 않으므로(기울기 ≤ 1)
 * x0 = 답보다 크지 않은 값에서 시작해 할선으로 다가가면 지나치지 않습니다. 반올림 전 꼭짓점으로 재야 기울기가 흔들리지 않습니다.
 */
function solveTip(make: (x: number) => TipTemplate, radii: readonly number[], axis: 'w' | 'h', x0: number, target: number): DimResult {
  const exact = (x: number) => outlineSize(withRadii({ kind: 'polygon', points: exactPoints(make(x)) }, radii))[axis]
  let x = x0
  let m = exact(x)
  let prev: { x: number; m: number } | null = null
  for (let i = 0; i < 40 && Number.isFinite(m) && Math.abs(m - target) > 0.001; i++) {
    const slope: number = prev !== null && x !== prev.x ? (m - prev.m) / (x - prev.x) : 1
    prev = { x, m }
    x += (target - m) / (slope > 0.05 && slope < 1 ? slope : 1)
    m = exact(x)
  }
  if (Math.abs(m - target) < SHOWN_TOL) return fitTip(make, radii, x, target, (s) => outlineSize(s)[axis], TIP_TOL)
  // 끝을 빼도 거의 길어지지 않음(반지름이 폭의 절반 이상이면 반원이 한계). 한계 가까이는 꼭짓점을 몇 배로 빼야 겨우 나오는 크기라
  // (둥글기를 풀면 텐트가 그만큼 길어짐) 일부러 만들지 않고 둥글기를 줄이라고 안내합니다
  return { ok: false, reason: 'round-tip' }
}

/** 템플릿 t의 뾰족한 축만 바꿔 보이는 길이가 target이 되게 */
function solveTipAxis(t: TipTemplate, radii: readonly number[], target: number): DimResult {
  const a = tipAxis(t)
  const make = (x: number): TipTemplate => ({ ...t, [a]: x })
  if (t.kind === 'hexagon') {
    // 윗·아랫변은 늘 보이는 가로 안에 있습니다
    const reason = templateReason(make(target))
    return reason !== null ? { ok: false, reason } : solveTip(make, radii, a, target, target)
  }
  // 몸통이 거의 없을 때(전실 깊이 + 0.1cm)도 이보다 길면 그 길이로는 만들 수 없습니다
  const least = t.tip + 0.1
  const shortest = outlineSize(withRadii({ kind: 'polygon', points: exactPoints({ ...t, [a]: least }) }, radii))[a]
  return shortest > target + SHOWN_TOL ? { ok: false, reason: 'pentagon-tip' } : solveTip(make, radii, a, Math.max(least, target), target)
}

/**
 * 템플릿의 다른 값(세로·윗변)을 바꾸면서 뾰족한 축의 보이는 길이는 지금(0.1cm 표시값) 그대로.
 * 그 반지름으로 그럴 수 없으면 템플릿 값을 그대로 둡니다(보이는 길이는 조금 달라짐).
 */
function keepTipAxis(spec: ShapeSpec, next: TipTemplate): DimResult {
  const a = tipAxis(next)
  const target = round1(outlineSize(spec.shape)[a])
  const radii = radiiOf(spec.shape)
  const r = solveTipAxis(next, radii, target)
  return !r.ok && r.reason === 'round-tip' ? fromTemplate(next, radii) : r
}

/** 비율 유지 끔: 육각형·오각형의 보이는 가로 또는 세로만 */
function tipAxisOnly(spec: ShapeSpec, t: TipTemplate, axis: 'w' | 'h', value: number): DimResult {
  const a = tipAxis(t)
  if (axis !== a) return keepTipAxis(spec, { ...t, [axis]: value })
  return solveTipAxis(t, radiiOf(spec.shape), value)
}

/** 비율 유지 켬: 템플릿째 같은 배율로, 반올림 뒤에도 바꾼 치수가 그대로 보이게 뾰족한 축만 0.1cm씩 맞춥니다 */
function scaleTip(t: TipTemplate, radii: readonly number[], k: number, fit: { key: DimKey; value: number }): DimResult {
  const a = tipAxis(t)
  const next = scaleTemplate(t, k) as TipTemplate
  return fitTip((x) => ({ ...next, [a]: x }), radii.map((r) => r * k), next[a], fit.value, (s) => dimValue(s, fit.key), Infinity)
}

/** 오각형(전실형) 예시의 보이는 전실 깊이를 value로(1~5000). 보이는 가로·세로는 그대로이고 그만큼 몸통이 줄거나 늘어납니다. */
export function editTip(spec: ShapeSpec, value: number): DimResult {
  const t = spec.template
  if (t?.kind !== 'pentagon') return { ok: false, reason: 'invalid' }
  if (!inLen(value)) return { ok: false, reason: 'range' }
  const a = tipAxis(t)
  const total = round1(outlineSize(spec.shape)[a])
  // 둥근 끝은 끝점만 깎으므로 몸통(어깨선까지) = 전체 − 깊이가 보이는 값으로도 같습니다
  const body = total - value
  if (body < SHOWN_TOL) return { ok: false, reason: 'pentagon-tip' }
  return solveTip((x) => ({ ...t, tip: x, [a]: x + body }), radiiOf(spec.shape), a, value, total)
}

// ── 도형 ────────────────────────────────────────────────────────

/** 다각형 점 검사: 좌표 범위, 0.05cm 미만 변, 꼬임·넓이(§5.3-3). 괜찮으면 null */
function polygonReason(points: readonly Pt[]): DimReason | null {
  if (points.some(([x, y]) => !(x >= COORD_MIN && x <= COORD_MAX && y >= COORD_MIN && y <= COORD_MAX))) return 'range'
  if (Math.min(...edgeLengths(points)) < MIN_EDGE_CM) return 'zero-edge'
  if (ringIssue([...points]) !== null) return 'invalid'
  return null
}

/** 저장 단위로 반올림한 결과를 고를 때 살펴보는 후보 수(한쪽) */
const SEARCH_STEPS = 40

type PolygonCandidate = { points: Pt[]; radii: readonly number[] }

/** 반올림 전 도형 전체를 옮겨 보는 거리(cm, 저장 단위보다 작음). 양 끝 점이 같은 순간에 반올림돼 0.2cm씩 뛰는 것을 피합니다. */
const ROUND_SHIFTS = [0, 0.05, 0.025, 0.075]
/** 이보다 가까우면 더 찾지 않음(cm) */
const EXACT_TOL = 0.005

/** t0에서 step씩 양쪽으로(0, +1, −1, +2, …) n칸 */
function* around(t0: number, step: number, n: number): Generator<number> {
  yield t0
  for (let k = 1; k <= n; k++) {
    yield t0 + k * step
    yield t0 - k * step
  }
}

/**
 * 다각형 결과를 저장 단위(0.1cm)로 반올림한 뒤에도 입력한 치수가 그대로 보이게 고릅니다(소유자 피드백 2026-10-14 「183이 183.1로」).
 * 꼭짓점을 하나씩 반올림하면 양 끝 점이 따로 움직여 가로·변 길이가 0.1~0.2cm 어긋나므로, 후보(배율·길이를 조금씩 바꾼 것)마다
 * 도형 전체를 0.1cm 미만으로 옮겨 반올림해 보고 error(cm)가 가장 작은 것을 씁니다(0.005cm 안이면 바로).
 * 결과 도형은 이미 반올림돼 있습니다. 옮김은 0.1cm 미만이라 보이는 자리는 그대로입니다.
 */
function fitPolygon(candidates: Iterable<PolygonCandidate>, error: (s: Shape) => number | null): DimResult {
  let best: Shape | null = null
  let bestErr = Infinity
  let first = true
  search: for (const c of candidates) {
    if (first) {
      first = false
      const reason = polygonReason(c.points)
      if (reason !== null) return { ok: false, reason }
    }
    for (const d of ROUND_SHIFTS) {
      const pts = c.points.map((p): Pt => [p[0] + d, p[1] + d])
      const rounded = normalizeShape(withRadii({ kind: 'polygon', points: pts }, c.radii))
      if (rounded.kind !== 'polygon' || polygonReason(rounded.points) !== null) continue
      const err = error(rounded)
      if (err === null) continue
      if (err < bestErr) {
        best = rounded
        bestErr = err
      }
      if (err < EXACT_TOL) break search
    }
  }
  return best === null ? { ok: false, reason: 'zero-edge' } : { ok: true, spec: { shape: best } }
}

/** 1차원 후보: make(t), t = t0 둘레로 step씩 */
function* candidates1(make: (t: number) => PolygonCandidate, t0: number, step: number): Generator<PolygonCandidate> {
  for (const t of around(t0, step, SEARCH_STEPS)) yield make(t)
}

/** 꼭짓점 고리 bbox 가운데를 기준으로 축별 배율 */
function scalePoints(points: readonly Pt[], sx: number, sy: number): Pt[] {
  const b = ringBBox([...points])
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  return points.map(([x, y]): Pt => [cx + (x - cx) * sx, cy + (y - cy) * sy])
}

/**
 * 정N각형 템플릿을 배율 k로: 저장할 때 크기(size)가 0.1cm로 반올림되므로, 반올림한 크기 후보(±0.3cm) 중 바꾼 치수가 입력값에
 * 가장 가까운 것을 씁니다(다각형의 fitPolygon과 같은 목적, 전체 점검 2026-11-30). 꼭짓점이 대칭으로 반올림되면 가로·세로가 0.2cm씩
 * 뛰어 홀수 십분위 값이 0.1cm 어긋나므로, 그때는 꼭짓점을 비대칭으로 반올림한 도형을 씁니다(nudgeNgon, 정N각형은 유지).
 */
function fitNgon(t: Extract<ShapeTemplate, { kind: 'ngon' }>, radii: readonly number[], k: number, fit: { key: DimKey; value: number }): DimResult {
  const ideal = exactNgonSize(t, radii, k, fit)
  const base = round1(ideal)
  let best: ShapeSpec | null = null
  let bestErr = Infinity
  for (const j of [0, 1, -1, 2, -2, 3, -3]) {
    const template = { ...t, size: round1(base + j * 0.1) }
    if (templateReason(template) !== null) continue
    const shape = withRadii(shapeFromTemplate(template), scaledRadii(radii, template.size / t.size))
    const m = dimValue(shape, fit.key)
    if (m === null) continue
    const err = Math.abs(m - fit.value)
    if (err >= bestErr - 1e-9) continue
    best = { shape, template }
    bestErr = err
  }
  if (best === null) return fromTemplate(scaleTemplate(t, k), radii, k)
  return { ok: true, spec: (bestErr < SHOWN_TOL ? null : nudgeNgon(t, radii, ideal, fit, bestErr)) ?? best }
}

function scaledRadii(radii: readonly number[], k: number): number[] {
  return radii.map((r) => r * k)
}

/** 바꾼 치수가 입력값이 되는 크기(반올림 전). 배율 k는 반올림된 도형으로 잰 것이라, 크게 키우면 그 오차도 커져 반올림 전 꼭짓점으로 다시 잽니다. */
function exactNgonSize(t: Extract<ShapeTemplate, { kind: 'ngon' }>, radii: readonly number[], k: number, fit: { key: DimKey; value: number }): number {
  let size = t.size * k
  for (let i = 0; i < 3; i++) {
    const m = dimValue(withRadii({ kind: 'polygon', points: exactPoints({ ...t, size }) }, scaledRadii(radii, size / t.size)), fit.key)
    if (m === null || !(m > 0)) break
    size *= fit.value / m
  }
  return size
}

/**
 * 정N각형의 반올림 전 꼭짓점을 0.1cm 미만으로 옮겨 반올림해 보고, 바꾼 치수가 입력값 그대로 보이는 도형을 고릅니다
 * (없으면 limit보다 가까운 것, 그것도 없으면 null).
 * 템플릿으로 만든 도형과 0.1cm 안이라 문서 검사(validate)에서도 정N각형으로 남습니다.
 */
function nudgeNgon(t: Extract<ShapeTemplate, { kind: 'ngon' }>, radii: readonly number[], ideal: number, fit: { key: DimKey; value: number }, limit: number): ShapeSpec | null {
  let best: ShapeSpec | null = null
  let bestErr = limit
  for (const size of around(ideal, 0.01, SEARCH_STEPS)) {
    const template = { ...t, size: round1(size) }
    if (templateReason(template) !== null) continue
    const made = shapeFromTemplate(template)
    const exact = exactPoints({ ...t, size })
    for (const dx of ROUND_SHIFTS) {
      for (const dy of ROUND_SHIFTS) {
        const bare = normalizeShape({ kind: 'polygon', points: exact.map(([x, y]): Pt => [x + dx, y + dy]) })
        if (!shapesEqual(bare, made)) continue
        const shape = withRadii(bare, scaledRadii(radii, size / t.size))
        const m = dimValue(shape, fit.key)
        if (m === null) continue
        const err = Math.abs(m - fit.value)
        if (err >= bestErr - 1e-9) continue
        best = { shape, template }
        bestErr = err
        if (err < SHOWN_TOL) return best
      }
    }
  }
  return best
}

/** 전체를 같은 배율 k로(가운데 그대로). 다각형·정N각형은 fit(바꾼 치수·입력값)이 반올림 뒤에도 그대로 보이게 고릅니다. */
function scaleUniform(spec: ShapeSpec, k: number, fit: { key: DimKey; value: number }): DimResult {
  if (!(k > 0) || !Number.isFinite(k)) return { ok: false, reason: 'invalid' }
  const { shape, template } = spec
  const radii = radiiOf(shape)
  if (template?.kind === 'ngon') return fitNgon(template, radii, k, fit)
  if (isTipTemplate(template)) return scaleTip(template, radii, k, fit)
  if (template !== undefined) return fromTemplate(scaleTemplate(template, k), radii, k)
  switch (shape.kind) {
    case 'rect': {
      const w = shape.w * k
      const h = shape.h * k
      if (!inLen(w) || !inLen(h)) return { ok: false, reason: 'range' }
      return { ok: true, spec: { shape: withRadii({ kind: 'rect', w, h }, radii.map((r) => r * k)) } }
    }
    case 'circle': {
      const d = shape.d * k
      return inLen(d) ? { ok: true, spec: { shape: { kind: 'circle', d } } } : { ok: false, reason: 'range' }
    }
    case 'polygon': {
      const points = shape.points
      return fitPolygon(
        candidates1((t) => ({ points: scalePoints(points, t, t), radii: radii.map((r) => r * t) }), k, (0.01 * k) / fit.value),
        (sh) => {
          const m = dimValue(sh, fit.key)
          return m === null ? null : Math.abs(m - fit.value)
        },
      )
    }
  }
}

/**
 * 한 축만: 보이는 윤곽의 그 축 길이가 value가 되게, 다른 축은 지금 보이는 값(0.1cm) 그대로.
 * 둥근 모서리는 한 축으로 늘리면 꼭짓점 각이 바뀌어 다른 축 윤곽도 움직이므로 두 축 배율을 함께 맞춥니다.
 */
function scaleAxis(spec: ShapeSpec, axis: 'w' | 'h', value: number): DimResult {
  const { shape } = spec
  const radii = radiiOf(shape)
  const corners = cornerRing(shape)
  const other = axis === 'w' ? 'h' : 'w'
  const keep = Math.round(outlineSize(shape)[other] * 10) / 10
  const scaled = (sm: number, so: number): PolygonCandidate => ({
    points: scalePoints(corners, axis === 'w' ? sm : so, axis === 'h' ? sm : so),
    radii,
  })
  const size = (c: PolygonCandidate) => outlineSize(withRadii({ kind: 'polygon', points: c.points }, c.radii))
  let sm = value / size(scaled(1, 1))[axis]
  let so = 1
  for (let i = 0; i < 8 && Number.isFinite(sm) && sm > 0 && Number.isFinite(so) && so > 0; i++) {
    const got = size(scaled(sm, so))
    if (Math.abs(got[axis] - value) < 0.001 && Math.abs(got[other] - keep) < 0.001) break
    if (got[axis] > 0) sm *= value / got[axis]
    if (got[other] > 0) so *= keep / got[other]
  }
  if (!(Number.isFinite(sm) && sm > 0 && Number.isFinite(so) && so > 0)) return { ok: false, reason: 'invalid' }
  const stepM = (0.01 * sm) / value
  const stepO = keep > 0 ? (0.01 * so) / keep : 0
  function* cands(): Generator<PolygonCandidate> {
    for (const a of around(sm, stepM, SEARCH_STEPS)) for (const b of around(so, stepO, 3)) yield scaled(a, b)
  }
  return fitPolygon(cands(), (sh) => {
    const got = outlineSize(sh)
    return Math.max(Math.abs(got[axis] - value), Math.abs(got[other] - keep))
  })
}

/** 비율 유지 끔: 그 변만 */
function edgeOnly(spec: ShapeSpec, index: number, value: number): DimResult {
  const { shape, template } = spec
  const radii = radiiOf(shape)
  if (shape.kind === 'circle') return { ok: false, reason: 'invalid' }
  if (template?.kind === 'rect' || (template === undefined && shape.kind === 'rect')) {
    const t = template?.kind === 'rect' ? template : { kind: 'rect' as const, w: (shape as { w: number }).w, h: (shape as { h: number }).h }
    const axisW = index % 2 === 0
    const next = t.square === true ? { ...t, w: value, h: value } : axisW ? { ...t, w: value } : { ...t, h: value }
    return template !== undefined ? fromTemplate(next, radii) : fromRect(next.w, next.h, radii)
  }
  if (template?.kind === 'trapezoid' && (index === 0 || index === 2)) {
    return fromTemplate(index === 0 ? { ...template, back: value } : { ...template, front: value }, radii)
  }
  if (template?.kind === 'hexagon' && (index === 0 || index === 3)) return keepTipAxis(spec, { ...template, edge: value })
  const corners = cornerRing(shape)
  if (!Number.isInteger(index) || index < 0 || index >= corners.length) return { ok: false, reason: 'invalid' }
  return fitPolygon(candidates1((len) => ({ points: setAnyEdgeLength(corners, index, len), radii }), value, 0.01), (sh) => {
    const m = dimValue(sh, { kind: 'edge', index })
    return m === null ? null : Math.abs(m - value)
  })
}

function fromRect(w: number, h: number, radii: readonly number[]): DimResult {
  if (!inLen(w) || !inLen(h)) return { ok: false, reason: 'range' }
  return { ok: true, spec: { shape: withRadii({ kind: 'rect', w, h }, radii) } }
}

/** 비율 유지 끔: 그 축만 */
function axisOnly(spec: ShapeSpec, axis: 'w' | 'h', value: number): DimResult {
  const { shape, template } = spec
  const radii = radiiOf(shape)
  if (shape.kind === 'circle') {
    if (!inLen(value)) return { ok: false, reason: 'range' }
    return template?.kind === 'circle' ? fromTemplate({ ...template, d: value }, radii) : { ok: true, spec: { shape: { kind: 'circle', d: value } } }
  }
  if (template?.kind === 'rect') {
    return fromTemplate(template.square === true ? { ...template, w: value, h: value } : { ...template, [axis]: value }, radii)
  }
  if (isTipTemplate(template)) return tipAxisOnly(spec, template, axis, value)
  if (template === undefined && shape.kind === 'rect') return fromRect(axis === 'w' ? value : shape.w, axis === 'h' ? value : shape.h, radii)
  return scaleAxis(spec, axis, value)
}

/** 구간 쪽을 가르는 가운데 여유(cm): 구간 끝이 가운데에서 이 안이면 가운데에 닿은 것으로 봅니다 */
const SEG_CENTER_TOL = 0.05

/** 축 방향 좌표 u인 꼭짓점이 속한 경계 번호(그 자리 묶음의 첫 경계). 양 끝 근처(0.5cm 안)는 끝 경계 */
function stopGroup(u: number, stops: readonly number[]): number {
  const last = stops.length - 1
  if (u >= (stops[last] as number) - SEG_MERGE_CM) return last
  let g = 0
  for (let k = 1; k < last; k++) if (u >= (stops[k] as number) - 1e-9) g = k
  return g
}

/**
 * 구간 index를 value로: 그 구간 너머 꼭짓점들을 축 방향으로 통째로 밉니다(나머지 구간 그대로). 가운데(꼭짓점 상자) 기준으로
 * 가운데를 지나는 구간은 양쪽이 반씩, 한쪽 구간은 가운데에서 먼 쪽이. mirror가 이 축의 대칭이고 도형이 대칭이면 짝 구간도 같이.
 * 한 축으로만 미는 것이라 꼬이거나 뒤집히지 않습니다.
 */
function segmentOnly(spec: ShapeSpec, key: { kind: 'seg'; axis: 'w' | 'h'; index: number }, value: number, mirror: SymAxis | null): DimResult {
  const { shape } = spec
  const stops = segmentStops(shape, key.axis)
  const current = dimValue(shape, key)
  if (shape.kind === 'circle' || stops === null || current === null) return { ok: false, reason: 'invalid' }
  const corners = cornerRing(shape)
  const radii = radiiOf(shape)
  const along = key.axis === 'w' ? 0 : 1
  const sym: SymAxis = key.axis === 'w' ? 'x' : 'y'
  const c = symmetryCenter(corners, sym)
  const groups = corners.map((p) => stopGroup(p[along], stops))
  const last = stops.length - 2
  const mate = last - key.index
  const moved = mirror === sym && mate !== key.index && symmetryPartners(corners, sym, c) !== null ? [key.index, mate] : [key.index]
  /** 구간 i가 d만큼 늘 때 경계 묶음 g가 움직이는 거리 */
  const shift = (i: number, g: number, d: number): number => {
    if ((stops[i + 1] as number) <= c + SEG_CENTER_TOL) return g <= i ? -d : 0
    if ((stops[i] as number) >= c - SEG_CENTER_TOL) return g > i ? d : 0
    return g <= i ? -d / 2 : d / 2
  }
  const make = (d: number): PolygonCandidate => ({
    points: corners.map((p, k): Pt => {
      const off = moved.reduce((s, i) => s + shift(i, groups[k] as number, d), 0)
      return along === 0 ? [p[0] + off, p[1]] : [p[0], p[1] + off]
    }),
    radii,
  })
  const measure = (d: number): number | null => {
    const cand = make(d)
    return dimValue(withRadii({ kind: 'polygon', points: cand.points }, cand.radii), key)
  }
  // 꼭짓점을 d만큼 밀면 구간도 d만큼 는다고 보고 시작합니다. 둥근 뾰족 끝(전실 끝 등)은 밀면 각이 바뀌어 원호 끝이 덜 움직이므로
  // 기울기를 재며 몇 번 고쳐 풉니다(scaleAxis처럼). 이 앞풀이 없이 ±0.4cm만 찾아 0.4~4.4cm 모자랐음(전체 점검 2026-11-30).
  let d = value - current
  let prev: { d: number; m: number } = { d: 0, m: current }
  for (let i = 0; i < 12; i++) {
    const m = measure(d)
    if (m === null || !Number.isFinite(m)) break
    if (Math.abs(m - value) < 0.001) break
    const slope = d !== prev.d ? (m - prev.m) / (d - prev.d) : 1
    prev = { d, m }
    d += (value - m) / (slope > 0.05 ? slope : 1)
  }
  return fitPolygon(candidates1(make, d, 0.01), (sh) => {
    const m = dimValue(sh, key)
    return m === null ? null : Math.abs(m - value)
  })
}

/** 모서리 반지름들을 실제로 되는 값으로 바꿔 씁니다(템플릿 유지) */
function withEffectiveRadii(spec: ShapeSpec, radii: readonly number[]): DimResult {
  const { shape } = spec
  if (shape.kind === 'circle') return { ok: false, reason: 'invalid' }
  const eff = effectiveRadii(cornerRing(shape), radii)
  const out: ShapeSpec = { shape: withRadii(shape, eff) }
  if (spec.template !== undefined) out.template = spec.template
  return { ok: true, spec: out }
}

/**
 * 치수 하나를 value로. 변·가로·세로·구간은 1~5000, 반지름은 0~5000(0 = 뾰족). keepRatio는 변·가로·세로에만 씁니다.
 * mirror = 대칭 「자동 맞춤」 축(구간에만 씀, 없으면 null). 결과 도형은 반올림 전이고, 템플릿이 남으면 그 템플릿으로 다시 만든 도형입니다.
 */
export function editDim(spec: ShapeSpec, key: DimKey, value: number, keepRatio: boolean, mirror: SymAxis | null = null): DimResult {
  if (key.kind === 'radius') {
    if (!Number.isFinite(value) || value < 0 || value > LEN_MAX) return { ok: false, reason: 'range' }
    if (spec.shape.kind === 'circle' || dimValue(spec.shape, key) === null) return { ok: false, reason: 'invalid' }
    const radii = radiiOf(spec.shape)
    radii[key.index] = value
    return withEffectiveRadii(spec, radii)
  }
  if (!inLen(value)) return { ok: false, reason: 'range' }
  const current = dimValue(spec.shape, key)
  if (current === null || !(current > 0)) return { ok: false, reason: 'invalid' }
  if (key.kind === 'seg') return segmentOnly(spec, key, value, mirror)
  if (keepRatio) return scaleUniform(spec, value / current, { key, value })
  return key.kind === 'edge' ? edgeOnly(spec, key.index, value) : axisOnly(spec, key.kind, value)
}

/** 모든 모서리를 같은 반지름 r로(0 = 모두 뾰족). 변 길이로 줄어드는 값은 실제로 되는 값으로. */
export function setAllRadii(spec: ShapeSpec, r: number): DimResult {
  if (!Number.isFinite(r) || r < 0 || r > LEN_MAX) return { ok: false, reason: 'range' }
  if (spec.shape.kind === 'circle') return { ok: false, reason: 'invalid' }
  return withEffectiveRadii(spec, radiiOf(spec.shape).map(() => r))
}
