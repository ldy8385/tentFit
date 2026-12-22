// 장면 모델(스펙 §4.6): 문서·통계·보기를 Konva가 그릴 데이터로 바꾸는 순수 함수.
// 색은 theme.ts에서만 가져오고, 계산(구역·경고·면적)은 core가 이미 한 결과를 읽기만 합니다.
// 길이·좌표는 월드 cm, 선 굵기·대시·라벨 판정 기준은 화면 px입니다(Board가 strokeScaleEnabled=false로 그림).
import { outlineSize } from '../core/dimEdit'
import { levelRegionTent, type TentHeights } from '../core/innerHeight'
import { area, intersect, outerRing, region, regionRings, ringBBox, subtract, unionAll, worldRing, type Region } from '../core/geom'
import { EPS_AREA, itemHeight, round1, type Item, type Layout, type Pole, type Pt, type Shape } from '../core/model'
import { personDetail, worldParts, type PersonFace } from '../core/person'
import { drawGridOrigin } from '../core/polygonEdit'
import { GRID_STEP, validGridStep } from '../core/snap'
import { CLASH_TOLERANCE } from '../core/sideView'
import type { Stats } from '../core/stats'
import type { Zones } from '../core/zones'
import type { Mode } from '../store/ui'
import { innerColor, objColor, vestColor } from '../ui/theme'
import { fitBBoxFor, type BBox, type Size, type View } from './viewport'

/** 물건 라벨: 화면에서 도형의 짧은 쪽이 이 값(px)보다 작으면 숨깁니다(§4.6). */
export const LABEL_MIN_SCREEN_PX = 40
/** 격자 단계: 화면 선 간격이 이 값(px)보다 좁으면 10배 간격으로 그립니다(§4.6). */
export const GRID_MIN_SPACING_PX = 6

/** 격자 한 단계: step(cm) 간격, strong = 굵은 선 */
export type GridLevel = { step: number; strong: boolean }
/** 한 축의 격자선이 이보다 많으면(잘못된 입력) 그리지 않습니다. 보이는 영역 기준이면 화면 폭 / 6px을 넘지 않습니다. */
const MAX_LINES_PER_AXIS = 4000
/** 이너·전실 라벨 상자 추정(글자 11px 기준): 폭 = 글자 수 × 7px, 높이 16px */
const LABEL_CHAR_PX = 7
const LABEL_BOX_H_PX = 16
const ITEM_STROKE_PX = 1.5
/** 점유 면적 제외 물건(깔개 등)의 긴 대시(§4.6). 걸침 경고의 짧은 대시(3-3)와 모양으로 구분합니다. */
const EXCLUDED_DASH: readonly number[] = [6, 4]

/** -0을 0으로 바꿉니다. */
function nz(v: number): number {
  return v === 0 ? 0 : v
}

/**
 * 격자 단계(소유자 요청 2026-10-15): 가는 선 = 격자 간격(step), 굵은 선 = 그 10배. 간격은 확대·축소와 무관합니다.
 * 화면 간격이 GRID_MIN_SPACING_PX보다 좁으면 가는 선을 10배씩 올려 그립니다(점 맞춤은 늘 step). zoom이 유효하지 않으면 [].
 */
export function gridLevels(zoom: number, step: number = GRID_STEP): GridLevel[] {
  if (!(Number.isFinite(zoom) && zoom > 0)) return []
  let fine = validGridStep(step)
  while (fine * zoom < GRID_MIN_SPACING_PX) fine *= 10
  return [
    { step: fine, strong: false },
    { step: fine * 10, strong: true },
  ]
}

/**
 * bbox 안에 드는 step 간격 격자선. origin(외곽 bbox 왼쪽 위, snap.gridOriginOf)에서 step의 정수배인 자리에만 긋습니다.
 * 결과: 세로선 [x, minY, x, maxY]들(x 오름차순) 다음에 가로선 [minX, y, maxX, y]들(y 오름차순), 월드 cm.
 */
export function gridLines(bbox: BBox, origin: Pt, level: number): number[][] {
  const { minX, minY, maxX, maxY } = bbox
  const finite = [minX, minY, maxX, maxY, origin[0], origin[1]].every(Number.isFinite)
  if (!finite || maxX < minX || maxY < minY) return []
  const [ox, oy] = origin
  const out: number[][] = []
  const i0 = Math.ceil((minX - ox) / level)
  const i1 = Math.floor((maxX - ox) / level)
  const j0 = Math.ceil((minY - oy) / level)
  const j1 = Math.floor((maxY - oy) / level)
  if (i1 - i0 + 1 > MAX_LINES_PER_AXIS || j1 - j0 + 1 > MAX_LINES_PER_AXIS) return []
  for (let i = i0; i <= i1; i++) {
    const x = nz(ox + i * level)
    out.push([x, nz(minY), x, nz(maxY)])
  }
  for (let j = j0; j <= j1; j++) {
    const y = nz(oy + j * level)
    out.push([nz(minX), y, nz(maxX), y])
  }
  return out
}

function fmt(v: number): string {
  return String(round1(v))
}

/** '매트 200×60', 원은 '스툴 ⌀35', 다각형은 보이는 윤곽(둥근 모서리 포함, 속성·라이브러리와 같은 기준) 가로×세로. 치수는 0.1cm 반올림, '.0' 없음. */
export function itemLabel(item: Item): string {
  if (item.person !== undefined) return `${item.name} ${fmt(item.person.stature)}cm`
  if (item.shape.kind === 'circle') return `${item.name} ⌀${fmt(item.shape.d)}`
  const { w, h } = outlineSize(item.shape)
  return `${item.name} ${fmt(w)}×${fmt(h)}`
}

/** '전실 1 · 13.2m²' — 넓이는 m² 소수 첫째 자리(§4.6). 음수·NaN은 0.0으로 씁니다. */
export function pieceLabel(name: string, areaCm2: number): string {
  const tenths = Number.isFinite(areaCm2) && areaCm2 > 0 ? Math.round(areaCm2 / 1000) : 0
  return `${name} · ${(tenths / 10).toFixed(1)}m²`
}

/** outside(밖으로 나감)가 straddle(이너 벽 걸침)보다 우선합니다. */
export type ItemWarnKind = 'none' | 'outside' | 'straddle'

export type ItemNode = {
  id: string
  shape: Shape
  x: number
  y: number
  rotation: number
  stroke: string
  fill: string
  /** 화면 px. null이면 실선(점유 면적에 넣는 물건, 그리고 사람 모형은 늘) */
  dash: number[] | null
  /** 화면 px */
  strokeWidth: number
  label: string
  labelVisible: boolean
  warn: ItemWarnKind
  /**
   * 나간 부분(월드 좌표 고리, 소유자 요청 2026-12-21): 텐트 밖으로 나간 물건은 외곽 밖 부분,
   * 폴대 텐트에서는 그 자리 텐트가 물건 높이보다 낮은 바닥 부분(벽을 뚫음). 이 부분만 빨간 빗금으로 칠합니다.
   */
  outParts: Pt[][]
  /** 사람 모형에서 위에서 보이는 면들(물건 좌표, 2026-12-22). 물건은 null */
  detail: readonly PersonFace[] | null
  dimmed: boolean
}

export type InnerNode = {
  id: string
  name: string
  shape: Shape
  x: number
  y: number
  rotation: number
  /** 이너 이탈(§6.5) */
  escape: boolean
  /** 면·선 색(이너 색, 없으면 기본) */
  fill: string
  stroke: string
  label: { text: string; x: number; y: number; visible: boolean }
}

export type PieceNode = { key: string; rings: Pt[][]; label: { text: string; x: number; y: number; visible: boolean } }

export type Scene = {
  grid: (GridLevel & { lines: number[][] })[]
  /** false면 텐트(외곽·이너·전실·라벨)를 그리지 않습니다(만들기 화면의 외곽 없음) */
  tentVisible: boolean
  outer: Shape
  inners: InnerNode[]
  pieces: PieceNode[]
  /** 전실(바닥) 색(외곽 색, 없으면 기본) */
  vest: { fill: string; stroke: string }
  items: ItemNode[]
}

export type SceneInput = {
  layout: Layout
  zones: Zones
  stats: Stats
  view: View
  mode: Mode
  scopeGroupId: string | null
  gridVisible: boolean
  /** 격자 간격(cm, 없으면 10) */
  gridStep?: number
  /** 캔버스 크기(px). 있으면 격자를 보이는 영역 전체에 깔고, 없거나 0이면 외곽 bbox 안에만 깝니다(계약에 더한 선택 필드). */
  size?: Size
  /** 만들기 화면에서 외곽이 아직 없음(Plan 4.1 판단 Q1): 텐트를 그리지 않고 격자 원점 = 월드 원점 */
  outerPending?: boolean
  /** 폴대로 계산한 텐트 높이(이너 바닥은 이너 높이). 없거나 null이면 벽 뚫음 부분 없음 */
  heights?: TentHeights | null
}

function validZoom(view: View): number {
  return Number.isFinite(view.zoom) && view.zoom > 0 ? view.zoom : 0
}

/** 라벨 상자(글자 수 × 7px, 16px, 라벨 점 중심)가 box 안에 다 들어가는지. zoom이 0이면 false. */
function labelFits(text: string, at: Pt, box: BBox, zoom: number): boolean {
  if (zoom <= 0 || text === '') return false
  const halfW = ([...text].length * LABEL_CHAR_PX) / zoom / 2
  const halfH = LABEL_BOX_H_PX / zoom / 2
  return at[0] - halfW >= box.minX && at[0] + halfW <= box.maxX && at[1] - halfH >= box.minY && at[1] + halfH <= box.maxY
}

/** 꽂는 폴대 점(PoleLayer, 반지름 6px + 테두리)이 차지하는 반지름(화면 px) */
const POST_DOT_PX = 8

/** 바닥·이너 이름표 자리: 꽂는 폴대 점과 겹치면 그 점 바로 아래로 비켜납니다(소유자 요청 2026-12-22) */
function clearOfPosts(text: string, at: Pt, poles: readonly Pole[], zoom: number): Pt {
  if (zoom <= 0) return at
  const halfW = ([...text].length * LABEL_CHAR_PX) / 2 + POST_DOT_PX
  const halfH = LABEL_BOX_H_PX / 2 + POST_DOT_PX
  const hit = poles.find((p) => p.kind === 'post' && Math.abs(p.at[0] - at[0]) * zoom < halfW && Math.abs(p.at[1] - at[1]) * zoom < halfH)
  return hit?.kind === 'post' ? [at[0], hit.at[1] + (halfH + 2) / zoom] : at
}

function ringsBBox(rings: Pt[][]): BBox {
  return ringBBox(rings.flat())
}

function itemWarn(stats: Stats, id: string): ItemWarnKind {
  const w = stats.warnings[id]
  if (!w) return 'none'
  if (w.outside) return 'outside'
  return w.straddles.length > 0 ? 'straddle' : 'none'
}

// 물건(참조)·구역·높이 결과·경고가 같으면 같은 고리. 보기(이동·확대)만 바뀔 때 다시 계산하지 않습니다.
type OutPartsMemo = { zones: Zones; heights: TentHeights | null; outside: boolean; parts: Pt[][] }
const outPartsByItem = new WeakMap<Item, OutPartsMemo>()

function outParts(item: Item, outside: boolean, zones: Zones, heights: TentHeights | null): Pt[][] {
  const memo = outPartsByItem.get(item)
  if (memo !== undefined && memo.zones === zones && memo.heights === heights && memo.outside === outside) return memo.parts
  const p = region(worldRing(item))
  const found: Region[] = []
  if (outside) found.push(subtract(p, zones.outer))
  if (heights !== null) {
    // 높이 h 이상인 바닥(이너 바닥은 이너 높이)은 텐트 결과·높이마다 한 번 계산합니다(core/innerHeight 메모)
    // 사람은 부위마다(낮은 무릎은 낮게, 2026-12-22)
    const solids = item.person === undefined ? [{ floor: p, top: itemHeight(item) }] : worldParts(item, item.person).map((q) => ({ floor: region(q.ring), top: q.z1 }))
    for (const s of solids) {
      const low = subtract(intersect(s.floor, zones.outer), levelRegionTent(heights, s.top - CLASH_TOLERANCE))
      if (area(low) > EPS_AREA) found.push(low)
    }
  }
  const parts = found.length === 0 ? [] : regionRings(unionAll(found))
  outPartsByItem.set(item, { zones, heights, outside, parts })
  return parts
}

function itemNode(item: Item, input: SceneInput, zoom: number): ItemNode {
  const color = objColor(item.color)
  const { w, h } = outlineSize(item.shape)
  const outOfScope = input.scopeGroupId !== null && item.groupId !== input.scopeGroupId
  return {
    id: item.id,
    shape: item.shape,
    x: item.x,
    y: item.y,
    rotation: item.rotation,
    stroke: color.stroke,
    fill: color.fill,
    dash: item.countsArea || item.person !== undefined ? null : [...EXCLUDED_DASH],
    strokeWidth: ITEM_STROKE_PX,
    label: itemLabel(item),
    labelVisible: Math.min(w, h) * zoom >= LABEL_MIN_SCREEN_PX,
    warn: itemWarn(input.stats, item.id),
    outParts: input.outerPending === true ? [] : outParts(item, input.stats.warnings[item.id]?.outside === true, input.zones, input.heights ?? null),
    detail: item.person === undefined ? null : personDetail(item.person),
    dimmed: input.mode === 'tent' || outOfScope,
  }
}

/** 보이는 월드 영역. screen = world × zoom + pan 이므로 world = (screen − pan) / zoom. */
function visibleBBox(view: View, size: Size, zoom: number): BBox {
  return {
    minX: (0 - view.panX) / zoom,
    minY: (0 - view.panY) / zoom,
    maxX: (size.width - view.panX) / zoom,
    maxY: (size.height - view.panY) / zoom,
  }
}

export function buildScene(input: SceneInput): Scene {
  const { layout, zones, stats, view } = input
  const zoom = validZoom(view)
  const pending = input.outerPending === true

  let grid: Scene['grid'] = []
  if (input.gridVisible) {
    const size = input.size
    const bbox =
      size !== undefined && size.width > 0 && size.height > 0 && zoom > 0
        ? visibleBBox(view, size, zoom)
        : pending
          ? fitBBoxFor(layout, true)
          : ringBBox(outerRing(layout.tent))
    const origin = drawGridOrigin(layout.tent, pending)
    grid = gridLevels(zoom, input.gridStep).map((level) => ({ ...level, lines: gridLines(bbox, origin, level.step) }))
  }

  if (pending) {
    return {
      grid,
      tentVisible: false,
      outer: layout.tent.outer,
      inners: [],
      pieces: [],
      vest: vestColor(layout.tent.color),
      items: layout.items.map((item) => itemNode(item, input, zoom)),
    }
  }

  const escapes = new Set(stats.innerEscapes)
  const poles = layout.tent.poles ?? []
  const inners: InnerNode[] = layout.tent.inners.map((inner) => {
    const zone = zones.inners.find((z) => z.innerId === inner.id)
    let at: Pt
    let box: BBox
    if (zone && zone.area > 0) {
      at = zone.label
      box = ringsBBox(regionRings(zone.region))
    } else {
      // 외곽과 안 겹쳐 구역이 없는 이너: 자기 도형의 bbox 가운데에 붙입니다.
      box = ringBBox(worldRing(inner))
      at = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]
    }
    at = clearOfPosts(inner.name, at, poles, zoom)
    return {
      id: inner.id,
      name: inner.name,
      shape: inner.shape,
      x: inner.x,
      y: inner.y,
      rotation: inner.rotation,
      escape: escapes.has(inner.id),
      ...innerColor(inner.color),
      label: { text: inner.name, x: at[0], y: at[1], visible: labelFits(inner.name, at, box, zoom) },
    }
  })

  const pieces: PieceNode[] = zones.pieces.map((p) => {
    const rings = regionRings(p.region)
    const text = pieceLabel(p.name, p.area)
    const at = clearOfPosts(text, p.label, poles, zoom)
    return {
      key: p.key,
      rings,
      label: { text, x: at[0], y: at[1], visible: labelFits(text, at, ringsBBox(rings), zoom) },
    }
  })

  return {
    grid,
    tentVisible: true,
    outer: layout.tent.outer,
    inners,
    pieces,
    vest: vestColor(layout.tent.color),
    items: layout.items.map((item) => itemNode(item, input, zoom)),
  }
}
