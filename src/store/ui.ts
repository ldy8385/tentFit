// 화면 스토어(스펙 §7·§8). 실행 취소 대상이 아닌 화면 상태: 모드, 선택, 텐트 편집 대상, 보기, 패널·시트, 토스트.
// 같은 값으로 바꾸는 호출은 상태를 바꾸지 않습니다(구독자에게 알리지 않음).
import { createStore, type StoreApi } from 'zustand/vanilla'
import { targetAlive, type MeasureTarget } from '../core/measure'
import type { Layout, Pole, Pt } from '../core/model'
import { targetWorldRing, type TentTarget } from '../core/ops/tent'
import { validGridStep } from '../core/snap'
import type { SideFace } from '../core/sideView'
import type { SymAxis } from '../core/symmetry'
import { clampZoom, fitView, zoomAt as zoomViewAt, type BBox, type Insets, type Size, type View } from '../view/viewport'

/** 대칭 맞춤 방식: 'mirror' = 자동 맞춤, 'guide' = 안내 표기 */
export type SymmetryMode = 'mirror' | 'guide'

export type PointerKind = 'mouse' | 'pen' | 'touch'

/** PointerEvent.pointerType → PointerKind(알 수 없는 값은 마우스로) */
export function toPointerKind(t: string): PointerKind {
  return t === 'touch' || t === 'pen' ? t : 'mouse'
}
export type Mode = 'place' | 'tent'
export type MobileSheet = 'none' | 'selection' | 'library' | 'newShape' | 'area' | 'warnings' | 'tent' | 'side'
export type DesktopPanel = 'auto' | 'newShape' | 'warnings' // auto = 선택 있으면 속성, 없으면 빈 안내
/** 편집기 위 대화상자(텐트 바꾸기). 고르기 화면의 내 배치 대화상자는 PickRoute 컴포넌트 상태입니다. */
export type EditorDialog = 'swapTent' | 'png' | 'help' | null
/** 처음 쓰는 사람용 따라 하기 단계(소유자 요청 2026-12-22, app/guide): 놓기 → 옮기기·돌리기 → 빨간 빗금 → 옆면 보기 → 끝 인사 */
export type GuideStep = 'add' | 'move' | 'person' | 'check' | 'side' | 'end'
export type Toast = { id: number; text: string }
/** 자유 그리기 목표(설계 2026-10-12 §2.2): 외곽 새로·다시, 새 이너, 그 이너 다시 그리기 */
export type DrawGoal = 'outer' | 'newInner' | { innerId: string }
/** 그리는 중 상태. 점은 문서·실행 취소 기록 밖(월드 cm, 맞춤 적용 뒤) */
export type Drawing = { goal: DrawGoal; points: Pt[] }
/** 폴대 찍는 중(소유자 요청 2026-12-21): 종류와 지금까지 찍은 점(월드 cm, 맞춤 적용 뒤). 가로지르는 폴대·릿지폴은 2점, 꽂는 폴대는 1점 */
export type PolePlacing = { kind: Pole['kind']; points: Pt[] }
/** 만들기 화면 단계 잠금(설계 §1.1): 단계 ① = 'inners', 단계 ② = 'outer', 편집기 = 'none' */
export type TentLock = 'none' | 'outer' | 'inners'
/**
 * 배경 이미지(소유자 요청 2026-10-14): 캔버스 맨 아래에 깔고 그 위에 그립니다. 편집하는 동안만(저장·내보내기 안 함).
 * url = 이미지 주소(object URL), x·y = 가운데(월드 cm), w = 가로(cm), aspect = 세로/가로, opacity = 0~1, rotation = 가운데 기준 회전(°, 시계 방향),
 * adjusting = 맞추기 중(끌기 = 이미지 이동, 휠·두 손가락 = 이미지 크기, 탭 = 아무것도 안 함)
 */
export type Backdrop = { url: string; x: number; y: number; w: number; aspect: number; opacity: number; adjusting: boolean; rotation: number }
/** 잰 것 하나: 두 대상(문서 밖 화면 상태). 거리는 그릴 때마다 지금 배치로 다시 계산합니다 */
export type Measurement = { id: number; a: MeasureTarget; b: MeasureTarget }
/** 패널에서 포커스한 자유 다각형 칸(변 길이 = edge, 꼭짓점 각도 = vertex, 번호는 0부터). 캔버스가 그 변·꼭짓점을 강조합니다. */
export type PolygonFocus = { kind: 'edge' | 'vertex'; index: number }
export type UiState = {
  mode: Mode
  measuring: boolean
  selection: string[] // 물건 id 전용. 텐트 편집 대상은 tentTarget
  scopeGroupId: string | null
  selectToggle: boolean // 모바일 [선택]
  tentTarget: TentTarget | null // 텐트 편집 대상(외곽 또는 이너)
  vertexIndex: number | null // 선택한 꼭짓점 번호(0부터). 대상이 없으면 늘 null
  view: View
  size: Size // 캔버스 크기
  insets: Insets // 시트·배너 높이(맞춤 보기에서 뺌)
  snapEnabled: boolean
  gridVisible: boolean
  /** 격자 간격(cm, 1~1000, 확대·축소와 무관). 그리기·꼭짓점·물건 맞춤과 격자 표시가 함께 씁니다(소유자 요청 2026-10-15). */
  gridStep: number
  /** 대칭 맞춤 축(소유자 요청 2026-10-15): 좌우('x') / 상하('y') / 끄기. 이 브라우저에 기억 */
  symmetryAxis: 'off' | SymAxis
  /** 대칭 맞춤 방식: 「자동 맞춤」(대칭인 도형이면 반대편 짝이 같이 움직임) / 「안내 표기」(반대편 자리만 보이고 가까우면 붙음). 이 브라우저에 기억 */
  symmetryMode: SymmetryMode
  /** 꼭짓점 정렬 안내선(반투명 점선)을 보일지(소유자 요청 2026-10-15, 끄면 이 브라우저에 기억) */
  guidesVisible: boolean
  /** 구간 치수(소유자 요청 2026-10-16): 전체 가로·세로를 꼭짓점 자리로 나눈 숫자를 치수선 안쪽에 한 줄 더. 기본 끔, 이 브라우저에 기억 */
  segmentDims: boolean
  /** 격자 간격 설정 창이 열렸는지(캔버스 칩 또는 휴대폰 ☰ 메뉴「격자 간격」) */
  gridPanelOpen: boolean
  pointer: PointerKind // 마지막 pointerdown의 pointerType
  canvasPressed: boolean // 캔버스를 누르고 있는 동안 true(이때는 시트를 따라 화면을 옮기지 않음)
  revealRequest: number // 새로 만든 물건을 보이게 해 달라는 요청 번호(셸이 바뀔 때마다 선택을 시트 위로 옮김)
  /** 방금 놓은 물건 id. 시트가 자리를 잡으면 셸이 화면 안에 보이게 하고 비웁니다(2026-12-28) */
  showItems: readonly string[]
  mobileSheet: MobileSheet
  desktopPanel: DesktopPanel
  areaExpanded: boolean
  toast: Toast | null
  editorDialog: EditorDialog
  /** 따라 하기 안내의 지금 단계(null = 꺼짐). 이 브라우저에 기억 */
  guide: GuideStep | null
  /** 자유 그리기 중이면 그 상태(설계 §2.2). 정리 규칙은 아래 구현 주석 */
  drawing: Drawing | null
  tentLock: TentLock
  /** 만들기 화면에서 외곽이 아직 없음(문서의 외곽은 자리표시라 그리지도 고르지도 않음, Plan 4.1 판단 Q1) */
  outerPending: boolean
  /** 패널에서 포커스한 변·꼭짓점 칸(대상이 바뀌거나 모드가 바뀌면 지움) */
  polygonFocus: PolygonFocus | null
  /** 고른 폴대(텐트 모드, 편집 대상과 함께 고르지 않음) */
  poleId: string | null
  /** 폴대 찍는 중이면 그 상태 */
  polePlacing: PolePlacing | null
  /** 이너텐트 연결점(소유자 요청 2026-12-21): 고른 이너(tentTarget)의 고른 연결점 번호. 대상이 바뀌면 풂 */
  linkIndex: number | null
  /** 고른 이너에 연결점을 찍는 중(누를 때마다 하나씩, [완료]·Esc로 끝) */
  linkPlacing: boolean
  /** 높이 띠(소유자 요청 2026-12-21): 폴대가 있는 텐트의 바닥에 누울 수 있는 곳(40cm 이상)을 깔기. 이 브라우저에 기억 */
  heightLie: boolean
  /** 높이 띠: 앉을 수 있는 곳(90cm 이상). 이 브라우저에 기억 */
  heightSit: boolean
  /** 「높이」 창([위에서][옆에서][높이]·만들기 화면 칩이 엶) */
  heightPanelOpen: boolean
  /** 「배경 이미지」 설정 창(PC·만들기 화면 칩, 휴대폰 ☰ 메뉴가 엶) */
  backdropPanelOpen: boolean
  /** 실시간 높이 보기: 가리키는(휴대폰은 끄는) 자리의 높이를 캔버스에 띄움. 다른 곳을 누르면 꺼짐(기억 안 함) */
  heightProbe: boolean
  /** 옆면 보기(소유자 요청 2026-12-21, 배치 모드): null = 끔, face = 그 면에서 본 모습과 텐트 둘레 화살표(PC 오른쪽 패널·휴대폰 「옆면」 시트) */
  sideView: { face: SideFace } | null
  /** 휴대폰 [상하좌우] 토글: 끌기·그리기를 가로·세로로만(PC는 끄는 동안 Shift) */
  axisLock: boolean
  /** 「비율 유지」(소유자 요청 2026-10-14, 기본 켬): 변·가로·세로 숫자를 바꾸면 전체를 같은 배율로. 끄면 그 변·축만 */
  keepRatio: boolean
  /** 거리 재기(Plan 5, 2026-10-15): 잰 것들(대상 두 개)과 첫 대상(고른 뒤 둘째를 기다림, at = 누른 자리) */
  measurements: Measurement[]
  measureFirst: { target: MeasureTarget; at: Pt } | null
  /** 물건 그리기·모양 편집 화면(소유자 요청 2026-10-14). editId가 있으면 그 물건의 모양 편집, 없으면 새 물건 */
  itemMaker: { editId: string | null } | null
  /** 배경 이미지(없으면 null) */
  backdrop: Backdrop | null
  setBackdrop(b: Backdrop | null): void
  setSelection(ids: string[]): void
  toggleSelected(id: string): void
  clearSelection(): void
  pruneSelection(layout: Layout): void // 없는 id 제거
  /** 모드 전환과 정리(같은 모드·측정 중이면 아무것도 안 함). 정리 규칙은 아래 구현 주석 */
  setMode(mode: Mode): void
  /** 편집 대상과 꼭짓점 선택. 같으면 알리지 않음. target이 null이면 vertexIndex도 null */
  selectTentTarget(target: TentTarget | null, vertexIndex?: number | null): void
  /** 없는 이너면 대상·꼭짓점 해제, 꼭짓점 번호가 고리 길이 이상이거나 원이면 vertexIndex null */
  pruneTentTarget(layout: Layout): void
  /** 대상이 사라진 잰 것·첫 대상을 지웁니다(측정 중 실행 취소·불러오기). 그대로면 알리지 않음 */
  pruneMeasurements(layout: Layout): void
  /** 그리기 시작: 점 0개, 꼭짓점 선택 해제, 대상 = 새 이너면 없음·외곽/이너 다시 그리기면 그 대상(외곽 없음이면 없음). 한 번에 바꿉니다 */
  startDrawing(goal: DrawGoal): void
  /** 그리는 중일 때만 점 목록을 바꿉니다 */
  setDrawPoints(points: Pt[]): void
  endDrawing(): void
  /** 잠금을 바꾸면 잠긴 쪽 대상을 풀고 그리던 것을 버립니다(단계 전환 = 그리기 끝, 설계 §2.2) */
  setTentLock(lock: TentLock): void
  setOuterPending(pending: boolean): void
  setPolygonFocus(focus: PolygonFocus | null): void
  /** 폴대 고르기(null = 풀기). 고르면 편집 대상·꼭짓점·그리기·찍기를 풉니다. 이너 단계·외곽 없음이면 고르지 않습니다 */
  selectPole(id: string | null): void
  /** 폴대 찍기 시작(점 0개): 고른 폴대·대상·그리기를 풉니다. 이너 단계·외곽 없음이면 시작하지 않습니다 */
  startPolePlacing(kind: Pole['kind']): void
  /** 찍는 중일 때만 점 목록을 바꿉니다 */
  setPolePlacePoints(points: Pt[]): void
  endPolePlacing(): void
  /** 고른 폴대가 문서에 없으면 풉니다(실행 취소·불러오기). 폴대가 하나도 없으면 높이 창·실시간 높이 보기도 닫습니다 */
  prunePole(layout: Layout): void
  /** 연결점 고르기(null = 풀기). 이너를 골랐을 때만, 고르면 꼭짓점·찍기를 풉니다 */
  selectLink(index: number | null): void
  /** 고른 이너에 연결점 찍기 시작(꼭짓점·연결점·그리기·폴대를 풂). 이너를 고르지 않았으면 시작하지 않습니다 */
  startLinkPlacing(): void
  endLinkPlacing(): void
  /** 토스트를 띄웁니다. id는 부를 때마다 1씩 올라갑니다(같은 문구도 새 토스트) */
  showToast(text: string): void
  /** 지금 토스트의 id가 같을 때만 지웁니다(늦게 도착한 타이머가 새 토스트를 지우지 않게) */
  dismissToast(id: number): void
  setView(v: View): void
  setSize(s: Size): void
  setInsets(i: Insets): void
  zoomAt(factor: number, screenPt: Pt): void
  panBy(dx: number, dy: number): void
  fitTo(bbox: BBox): void
  setPointer(p: PointerKind): void
  setCanvasPressed(pressed: boolean): void
  requestReveal(): void
  /** 'mode'는 Plan 3 호환으로 남긴 키입니다. 모드 전환은 정리 규칙이 있는 setMode를 쓰세요. */
  patch(
    p: Partial<
      Pick<
        UiState,
        | 'mode'
        | 'measuring'
        | 'scopeGroupId'
        | 'selectToggle'
        | 'snapEnabled'
        | 'gridVisible'
        | 'gridStep'
        | 'gridPanelOpen'
        | 'guidesVisible'
        | 'segmentDims'
        | 'heightLie'
        | 'heightSit'
        | 'heightPanelOpen'
        | 'backdropPanelOpen'
        | 'heightProbe'
        | 'sideView'
        | 'symmetryAxis'
        | 'symmetryMode'
        | 'showItems'
        | 'mobileSheet'
        | 'desktopPanel'
        | 'areaExpanded'
        | 'editorDialog'
        | 'guide'
        | 'axisLock'
        | 'keepRatio'
        | 'itemMaker'
        | 'measurements'
        | 'measureFirst'
      >
    >,
  ): void
}
export type UiStore = StoreApi<UiState>

const DEFAULT_VIEW: View = { zoom: 1, panX: 0, panY: 0 }

/** 배치 모드에서만 쓰는 모바일 시트(텐트 모드로 들어가면 닫음) */
const PLACE_ONLY_SHEETS: ReadonlySet<MobileSheet> = new Set<MobileSheet>(['selection', 'library', 'newShape', 'side'])

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/** 순서를 지키며 중복을 뺍니다. */
function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)]
}

function finiteOr(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback
}

/** 배율은 0.1~20, 위치는 유한한 값(아니면 0) */
function cleanView(v: View): View {
  return { zoom: clampZoom(v.zoom), panX: finiteOr(v.panX, 0), panY: finiteOr(v.panY, 0) }
}

function sameView(a: View, b: View): boolean {
  return a.zoom === b.zoom && a.panX === b.panX && a.panY === b.panY
}

/** 0 이상 유한한 값(아니면 0) */
function len(v: number): number {
  return Math.max(0, finiteOr(v, 0))
}

/** 같은 편집 대상인지('outer'끼리, 또는 같은 innerId) */
export function sameTentTarget(a: TentTarget | null, b: TentTarget | null): boolean {
  if (a === null || b === null) return a === b
  if (a === 'outer' || b === 'outer') return a === b
  return a.innerId === b.innerId
}

/** 잠금·외곽 없음 때문에 고를 수 없는 대상인지 */
export function tentTargetBlocked(s: Pick<UiState, 'tentLock' | 'outerPending'>, target: TentTarget | null): boolean {
  if (target === null) return false
  if (target === 'outer') return s.tentLock === 'outer' || s.outerPending
  return s.tentLock === 'inners'
}

/** 폴대는 외곽과 함께 다룹니다: 만들기 화면 이너 단계(외곽 잠금)·외곽 없음이면 고르거나 찍지 않습니다 */
export function polesBlocked(s: Pick<UiState, 'tentLock' | 'outerPending'>): boolean {
  return s.tentLock === 'outer' || s.outerPending
}

/** 꼭짓점 번호는 0 이상 정수만(아니면 null) */
function cleanVertexIndex(v: number | null | undefined): number | null {
  return v !== null && v !== undefined && Number.isInteger(v) && v >= 0 ? v : null
}

/** 대상의 꼭짓점 수. 원이면 0(꼭짓점 없음), 없는 이너면 null */
function vertexCountOf(layout: Layout, target: TentTarget): number | null {
  if (target === 'outer') return layout.tent.outer.kind === 'circle' ? 0 : targetWorldRing(layout, target).length
  const inner = layout.tent.inners.find((it) => it.id === target.innerId)
  if (inner === undefined) return null
  return inner.shape.kind === 'circle' ? 0 : targetWorldRing(layout, target).length
}

export function createUiStore(
  init?: Partial<
    Pick<UiState, 'mode' | 'snapEnabled' | 'gridVisible' | 'gridStep' | 'guidesVisible' | 'segmentDims' | 'heightLie' | 'heightSit' | 'symmetryAxis' | 'symmetryMode' | 'view' | 'size' | 'pointer'>
  >,
): UiStore {
  // 토스트 번호. 지운 뒤에도 줄지 않아서, 같은 문구를 다시 띄워도 새 id가 됩니다.
  let toastSeq = 0
  return createStore<UiState>()((set, get) => {
    const setViewIfChanged = (next: View): void => {
      const v = cleanView(next)
      if (!sameView(v, get().view)) set({ view: v })
    }
    return {
      mode: init?.mode ?? 'place',
      measuring: false,
      selection: [],
      scopeGroupId: null,
      selectToggle: false,
      tentTarget: null,
      vertexIndex: null,
      view: cleanView(init?.view ?? DEFAULT_VIEW),
      size: { width: len(init?.size?.width ?? 0), height: len(init?.size?.height ?? 0) },
      insets: { top: 0, bottom: 0 },
      snapEnabled: init?.snapEnabled ?? true,
      gridVisible: init?.gridVisible ?? true,
      gridStep: validGridStep(init?.gridStep),
      gridPanelOpen: false,
      guidesVisible: init?.guidesVisible ?? true,
      segmentDims: init?.segmentDims ?? false,
      symmetryAxis: init?.symmetryAxis ?? 'off',
      symmetryMode: init?.symmetryMode ?? 'mirror',
      pointer: init?.pointer ?? 'mouse',
      canvasPressed: false,
      revealRequest: 0,
      showItems: [],
      mobileSheet: 'none',
      desktopPanel: 'auto',
      areaExpanded: false,
      toast: null,
      editorDialog: null,
      guide: null,
      drawing: null,
      tentLock: 'none',
      outerPending: false,
      polygonFocus: null,
      poleId: null,
      polePlacing: null,
      linkIndex: null,
      linkPlacing: false,
      heightLie: init?.heightLie ?? false,
      heightSit: init?.heightSit ?? false,
      heightPanelOpen: false,
      backdropPanelOpen: false,
      heightProbe: false,
      sideView: null,
      axisLock: false,
      keepRatio: true,
      backdrop: null,
      itemMaker: null,
      measurements: [],
      measureFirst: null,

      setSelection(ids) {
        const next = unique(ids)
        if (!sameList(next, get().selection)) set({ selection: next })
      },
      toggleSelected(id) {
        const cur = get().selection
        set({ selection: cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id] })
      },
      clearSelection() {
        if (get().selection.length > 0) set({ selection: [] })
      },
      pruneSelection(layout) {
        const s = get()
        const ids = new Set(layout.items.map((it) => it.id))
        const selection = s.selection.filter((id) => ids.has(id))
        const scopeAlive = s.scopeGroupId === null || layout.groups.some((g) => g.id === s.scopeGroupId)
        if (selection.length === s.selection.length && scopeAlive) return
        set({ selection, scopeGroupId: scopeAlive ? s.scopeGroupId : null })
      },
      setMode(mode) {
        const s = get()
        // 측정 중에는 모드를 바꾸지 않습니다(§4.3 — 모드 토글 비활성. Plan 5 규칙 자리).
        if (s.mode === mode || s.measuring) return
        if (mode === 'tent') {
          // 배치 → 텐트: 물건 선택·그룹 안 편집·배치 전용 시트·새 도형 패널을 정리합니다(함정 R2).
          set({
            mode,
            selection: s.selection.length > 0 ? [] : s.selection,
            scopeGroupId: null,
            tentTarget: null,
            vertexIndex: null,
            drawing: null,
            polygonFocus: null,
            poleId: null,
            polePlacing: null,
            linkIndex: null,
            linkPlacing: false,
            heightProbe: false,
            sideView: null,
            mobileSheet: PLACE_ONLY_SHEETS.has(s.mobileSheet) ? 'none' : s.mobileSheet,
            desktopPanel: s.desktopPanel === 'newShape' ? 'auto' : s.desktopPanel,
          })
          return
        }
        // 텐트 → 배치: 편집 대상·꼭짓점 선택·그리기와 텐트 시트를 정리합니다.
        set({
          mode,
          tentTarget: null,
          vertexIndex: null,
          drawing: null,
          polygonFocus: null,
          poleId: null,
          polePlacing: null,
          linkIndex: null,
          linkPlacing: false,
          heightProbe: false,
          mobileSheet: s.mobileSheet === 'tent' ? 'none' : s.mobileSheet,
        })
      },
      selectTentTarget(target, vertexIndex) {
        const s = get()
        // 잠긴 대상은 고르지 않습니다(캔버스·목록·키보드가 한 번에 막힘, 설계 §1.1).
        const next = tentTargetBlocked(s, target) ? null : target
        const nextIndex = next === null ? null : cleanVertexIndex(vertexIndex)
        if (sameTentTarget(s.tentTarget, next) && s.vertexIndex === nextIndex) return
        // 다른 대상을 고르면 그리던 것을 버립니다(설계 §2.2 끝나는 조건).
        const changed = !sameTentTarget(s.tentTarget, next)
        const dropDrawing = s.drawing !== null && changed
        // 대상을 고르면 폴대 고르기·찍기를 풉니다(대상 해제는 폴대를 건드리지 않음).
        const dropPole = next !== null && (s.poleId !== null || s.polePlacing !== null)
        // 다른 대상·꼭짓점을 고르면 연결점 고르기·찍기를 풉니다
        const dropLink = (changed || nextIndex !== null) && (s.linkIndex !== null || s.linkPlacing)
        set({
          tentTarget: next,
          vertexIndex: nextIndex,
          ...(dropDrawing ? { drawing: null } : {}),
          ...(changed && s.polygonFocus !== null ? { polygonFocus: null } : {}),
          ...(dropPole ? { poleId: null, polePlacing: null } : {}),
          ...(dropLink ? { linkIndex: null, linkPlacing: false } : {}),
        })
      },
      pruneMeasurements(layout) {
        const s = get()
        const measurements = s.measurements.filter((m) => targetAlive(layout, m.a) && targetAlive(layout, m.b))
        const firstAlive = s.measureFirst === null || targetAlive(layout, s.measureFirst.target)
        if (measurements.length === s.measurements.length && firstAlive) return
        set({ measurements, measureFirst: firstAlive ? s.measureFirst : null })
      },
      pruneTentTarget(layout) {
        const s = get()
        // 다시 그리는 이너가 없어지면(실행 취소 등) 그리기도 끝냅니다. 새 이너 그리기는 대상이 null이라 아래 조기 return보다 먼저 봅니다.
        const goal = s.drawing?.goal
        if (goal !== undefined && typeof goal === 'object' && !layout.tent.inners.some((it) => it.id === goal.innerId)) {
          set({ drawing: null })
        }
        if (s.tentTarget === null) return
        const count = vertexCountOf(layout, s.tentTarget)
        if (count === null) {
          set({ tentTarget: null, vertexIndex: null, linkIndex: null, linkPlacing: false })
          return
        }
        if (s.vertexIndex !== null && s.vertexIndex >= count) set({ vertexIndex: null })
        const target = s.tentTarget
        if (s.linkIndex !== null && target !== 'outer') {
          const links = layout.tent.inners.find((it) => it.id === target.innerId)?.links ?? []
          if (s.linkIndex >= links.length) set({ linkIndex: null })
        }
      },
      startDrawing(goal) {
        const s = get()
        const target: TentTarget | null = goal === 'newInner' ? null : goal === 'outer' ? (s.outerPending ? null : 'outer') : { innerId: goal.innerId }
        set({ drawing: { goal, points: [] }, tentTarget: target, vertexIndex: null, poleId: null, polePlacing: null, linkIndex: null, linkPlacing: false, heightProbe: false })
      },
      setDrawPoints(points) {
        const d = get().drawing
        if (d !== null) set({ drawing: { goal: d.goal, points } })
      },
      endDrawing() {
        if (get().drawing !== null) set({ drawing: null })
      },
      setTentLock(lock) {
        const s = get()
        if (s.tentLock === lock) return
        const locked = tentTargetBlocked({ tentLock: lock, outerPending: s.outerPending }, s.tentTarget)
        set({
          tentLock: lock,
          drawing: null,
          polePlacing: null,
          linkPlacing: false,
          ...(locked ? { tentTarget: null, vertexIndex: null, linkIndex: null } : {}),
          ...(polesBlocked({ tentLock: lock, outerPending: s.outerPending }) ? { poleId: null } : {}),
        })
      },
      setOuterPending(pending) {
        if (get().outerPending !== pending) set({ outerPending: pending })
      },
      setPolygonFocus(focus) {
        const cur = get().polygonFocus
        if (cur === focus || (cur !== null && focus !== null && cur.kind === focus.kind && cur.index === focus.index)) return
        set({ polygonFocus: focus })
      },
      selectPole(id) {
        const s = get()
        const next = id !== null && polesBlocked(s) ? null : id
        if (next === null) {
          if (s.poleId !== null) set({ poleId: null })
          return
        }
        if (s.poleId === next && s.tentTarget === null && s.drawing === null && s.polePlacing === null) return
        set({ poleId: next, tentTarget: null, vertexIndex: null, drawing: null, polePlacing: null, polygonFocus: null, linkIndex: null, linkPlacing: false })
      },
      startPolePlacing(kind) {
        const s = get()
        if (polesBlocked(s)) return
        set({ polePlacing: { kind, points: [] }, poleId: null, tentTarget: null, vertexIndex: null, drawing: null, polygonFocus: null, linkIndex: null, linkPlacing: false, heightProbe: false })
      },
      setPolePlacePoints(points) {
        const p = get().polePlacing
        if (p !== null) set({ polePlacing: { kind: p.kind, points } })
      },
      endPolePlacing() {
        if (get().polePlacing !== null) set({ polePlacing: null })
      },
      selectLink(index) {
        const s = get()
        const next = index !== null && Number.isInteger(index) && index >= 0 && s.tentTarget !== null && s.tentTarget !== 'outer' ? index : null
        if (s.linkIndex === next && (next === null || (!s.linkPlacing && s.vertexIndex === null))) return
        set(next === null ? { linkIndex: null } : { linkIndex: next, linkPlacing: false, vertexIndex: null, polygonFocus: null })
      },
      startLinkPlacing() {
        const s = get()
        if (s.tentTarget === null || s.tentTarget === 'outer' || tentTargetBlocked(s, s.tentTarget)) return
        set({ linkPlacing: true, linkIndex: null, vertexIndex: null, drawing: null, polygonFocus: null, poleId: null, polePlacing: null, heightProbe: false })
      },
      endLinkPlacing() {
        if (get().linkPlacing) set({ linkPlacing: false })
      },
      prunePole(layout) {
        const s = get()
        const poles = layout.tent.poles ?? []
        if (s.poleId !== null && !poles.some((p) => p.id === s.poleId)) set({ poleId: null })
        // 폴대가 다 없어지면(실행 취소·지우기·텐트 바꾸기) 높이 창·실시간 높이 보기도 닫습니다(칩·메뉴가 사라짐)
        if (poles.length === 0 && (s.heightPanelOpen || s.heightProbe)) set({ heightPanelOpen: false, heightProbe: false })
      },
      showToast(text) {
        toastSeq += 1
        set({ toast: { id: toastSeq, text } })
      },
      dismissToast(id) {
        if (get().toast?.id === id) set({ toast: null })
      },
      setView(v) {
        setViewIfChanged(v)
      },
      setSize(s) {
        const next = { width: len(s.width), height: len(s.height) }
        const cur = get().size
        if (next.width !== cur.width || next.height !== cur.height) set({ size: next })
      },
      setInsets(i) {
        const next = { top: len(i.top), bottom: len(i.bottom) }
        const cur = get().insets
        if (next.top !== cur.top || next.bottom !== cur.bottom) set({ insets: next })
      },
      zoomAt(factor, screenPt) {
        setViewIfChanged(zoomViewAt(get().view, factor, screenPt))
      },
      panBy(dx, dy) {
        const v = get().view
        setViewIfChanged({ zoom: v.zoom, panX: v.panX + finiteOr(dx, 0), panY: v.panY + finiteOr(dy, 0) })
      },
      fitTo(bbox) {
        const s = get()
        setViewIfChanged(fitView(bbox, s.size, s.insets))
      },
      setPointer(p) {
        if (get().pointer !== p) set({ pointer: p })
      },
      setCanvasPressed(pressed) {
        if (get().canvasPressed !== pressed) set({ canvasPressed: pressed })
      },
      requestReveal() {
        set({ revealRequest: get().revealRequest + 1 })
      },
      setBackdrop(b) {
        if (b !== get().backdrop) set({ backdrop: b })
      },
      patch(p) {
        const cur = get()
        // undefined 값은 건너뜁니다(Partial이라 들어올 수 있음). 바뀐 키만 반영합니다.
        const changed = Object.entries(p).filter(([k, v]) => v !== undefined && v !== cur[k as keyof UiState])
        if (changed.length > 0) set(Object.fromEntries(changed) as Partial<UiState>)
      },
    }
  })
}
