// 격자 간격(소유자 요청 2026-10-15: "1cm~1000cm 까지, 확대축소와는 무관하게")·정렬 안내선 켜기·끄기.
// 화면 상태(ui)만 바꾸고 문서·기록은 그대로입니다. 이 브라우저에 기억합니다(localStorage, 막혀 있거나 값이 잘못되면 기본값).
import { GRID_STEP, GRID_STEP_RANGE } from '../core/snap'
import type { SymAxis } from '../core/symmetry'
import type { SymmetryMode } from '../store/ui'
import type { Stores } from './stores'

/** 기억하는 화면 설정 중 바뀐 값 */
export type RememberedPatch = Partial<{ gridStep: number; guidesVisible: boolean; segmentDims: boolean; heightLie: boolean; heightSit: boolean; symmetryMode: SymmetryMode }>

const rememberedListeners = new Set<(patch: RememberedPatch) => void>()

/**
 * 기억값이 바뀌면 같은 탭의 다른 화면에도 그 값만 알립니다(만들기 화면은 임시 스토어라, 거기서 바꾼 격자 간격·구간 치수·대칭 방식이
 * 편집기에는 새로 고칠 때까지 안 보였음 — 전체 점검 2026-11-30). 편집기가 열려 있는 동안 구독합니다. 반환 = 구독 풀기
 */
export function onRememberedChange(cb: (patch: RememberedPatch) => void): () => void {
  rememberedListeners.add(cb)
  return () => {
    rememberedListeners.delete(cb)
  }
}

function announce(patch: RememberedPatch): void {
  for (const cb of rememberedListeners) cb(patch)
}

const KEY = 'tentfit.gridStep'
const [MIN, MAX] = GRID_STEP_RANGE

/** 빠른 선택(cm) */
export const GRID_STEP_PRESETS: readonly number[] = [1, 5, 10, 50, 100]

/** 기억해 둔 간격(없거나 잘못되면 10cm) */
export function loadGridStep(): number {
  try {
    const v = Number(localStorage.getItem(KEY) ?? '')
    return Number.isInteger(v) && v >= MIN && v <= MAX ? v : GRID_STEP
  } catch {
    return GRID_STEP
  }
}

/** 간격을 정수 1~1000으로 맞춰 바꾸고 기억합니다. 숫자가 아니면 그대로. */
export function setGridStep(stores: Stores, cm: number): void {
  if (!Number.isFinite(cm)) return
  const step = Math.min(MAX, Math.max(MIN, Math.round(cm)))
  stores.ui.getState().patch({ gridStep: step })
  try {
    localStorage.setItem(KEY, String(step))
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 씁니다.
  }
  announce({ gridStep: step })
}

const GUIDES_KEY = 'tentfit.guidesVisible'

/** 기억해 둔 정렬 안내선 켜기·끄기(없으면 켬) */
export function loadGuidesVisible(): boolean {
  try {
    return localStorage.getItem(GUIDES_KEY) !== 'false'
  } catch {
    return true
  }
}

/** 정렬 안내선 켜기·끄기(기억함) */
export function setGuidesVisible(stores: Stores, on: boolean): void {
  stores.ui.getState().patch({ guidesVisible: on })
  try {
    localStorage.setItem(GUIDES_KEY, String(on))
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 씁니다.
  }
  announce({ guidesVisible: on })
}

const SEGMENT_DIMS_KEY = 'tentfit.segmentDims'

/** 기억해 둔 구간 치수 켜기·끄기(없으면 끔) */
export function loadSegmentDims(): boolean {
  try {
    return localStorage.getItem(SEGMENT_DIMS_KEY) === 'true'
  } catch {
    return false
  }
}

/** 구간 치수 켜기·끄기(기억함) */
export function setSegmentDims(stores: Stores, on: boolean): void {
  stores.ui.getState().patch({ segmentDims: on })
  try {
    localStorage.setItem(SEGMENT_DIMS_KEY, String(on))
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 씁니다.
  }
  announce({ segmentDims: on })
}

/** 예전(띠 하나) 「높이 보기」 키: 켜 둔 브라우저는 두 띠를 켠 채로 이어받습니다 */
const OLD_HEIGHT_VIEW_KEY = 'tentfit.heightView'
const HEIGHT_BAND_KEYS = { lie: 'tentfit.heightLie', sit: 'tentfit.heightSit' } as const
export type HeightBand = keyof typeof HEIGHT_BAND_KEYS

/** 기억해 둔 높이 띠(없으면 끔, 소유자 요청 2026-12-21). 띠마다 따로, 새 키가 없으면 예전 「높이 보기」 값 */
export function loadHeightBands(): { heightLie: boolean; heightSit: boolean } {
  try {
    const old = localStorage.getItem(OLD_HEIGHT_VIEW_KEY) === 'true'
    const read = (band: HeightBand) => {
      const v = localStorage.getItem(HEIGHT_BAND_KEYS[band])
      return v === null ? old : v === 'true'
    }
    return { heightLie: read('lie'), heightSit: read('sit') }
  } catch {
    return { heightLie: false, heightSit: false }
  }
}

/** 높이 띠 하나 켜기·끄기(기억함): 'lie' = 누울 수 있는 곳(40cm 이상), 'sit' = 앉을 수 있는 곳(90cm 이상) */
export function setHeightBand(stores: Stores, band: HeightBand, on: boolean): void {
  const patch: RememberedPatch = band === 'lie' ? { heightLie: on } : { heightSit: on }
  stores.ui.getState().patch(patch)
  try {
    localStorage.setItem(HEIGHT_BAND_KEYS[band], String(on))
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 씁니다.
  }
  announce(patch)
}

/**
 * 대칭 맞춤 축 바꾸기. **기억하지 않습니다**(소유자 요청 2026-10-16: 기본값은 끄기) — 배치를 열거나 바꿀 때마다
 * 끄기로 시작해, 켜기 전에는 꼭짓점이 혼자 움직입니다(「자동 맞춤」이 기본이라 켜진 채 열리면 짝이 같이 움직임).
 * 예전에 기억해 둔 `tentfit.symmetryAxis` 값은 읽지 않습니다.
 */
export function setSymmetryAxis(stores: Stores, axis: 'off' | SymAxis): void {
  stores.ui.getState().patch({ symmetryAxis: axis })
}

const SYMMETRY_MODE_KEY = 'tentfit.symmetryMode'

/** 기억해 둔 대칭 맞춤 방식(없거나 잘못되면 자동 맞춤) */
export function loadSymmetryMode(): SymmetryMode {
  try {
    return localStorage.getItem(SYMMETRY_MODE_KEY) === 'guide' ? 'guide' : 'mirror'
  } catch {
    return 'mirror'
  }
}

/** 대칭 맞춤 방식 바꾸기(기억함) */
export function setSymmetryMode(stores: Stores, mode: SymmetryMode): void {
  stores.ui.getState().patch({ symmetryMode: mode })
  try {
    localStorage.setItem(SYMMETRY_MODE_KEY, mode)
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 씁니다.
  }
  announce({ symmetryMode: mode })
}

/** 캔버스 오른쪽 위에 여는 창(격자·높이·배경 이미지)은 같은 자리라 하나만. null = 모두 닫기 */
export function openCornerPanel(stores: Stores, which: 'grid' | 'height' | 'backdrop' | null): void {
  stores.ui.getState().patch({ gridPanelOpen: which === 'grid', heightPanelOpen: which === 'height', backdropPanelOpen: which === 'backdrop' })
}
