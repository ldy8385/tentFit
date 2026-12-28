// 캔버스 위 컨트롤(화면에만 있고 PNG에는 넣지 않음, 스펙 §4.1·§4.3·§4.6·§4.7-10).
// 모드 안내 칩(모바일은 3초 뒤 접힘), 축척 막대, PC 확대·축소·맞춤 버튼, 토스트(「빈 공간이 부족해요」 등),
// PC 그리기 막대(Plan 4.1). 텐트 바꾸기 대화상자·만들기 화면은 셸이 바뀌어도 남게 App의 EditorShell에 있습니다. 스냅 상태 칩은 Plan 5.
// 축척 막대·확대 버튼·토스트는 만들기 화면도 씁니다(export).
// 아래쪽 컨트롤은 시트 높이(insets.bottom)만큼 올려서 시트에 가리지 않게 합니다.
// 물건 0개 안내 카드(「아직 놓은 물건이 없어요」, §4.7-10)는 소유자 요청으로 뺐습니다(2026-12-21).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useStores, useUi } from '../../app/stores'
import { fitToLayout, zoomByStep, ZOOM_STEP } from '../../app/viewActions'
import type { Mode } from '../../store/ui'
import { ZOOM_MAX, ZOOM_MIN } from '../../view/viewport'
import { ToastView } from '../common/Toast'
import { DrawTools } from '../tent/DrawTools'
import { MeasurePanel } from '../area/MeasurePanel'
import { useGuideStep } from '../guide/GuideBar'
import { SideArrows } from '../sideView/SideView'
import { CornerControls } from './GridStepControl'
import { PngDialog } from './PngDialog'
import { FitIcon, MinusIcon, PlusIcon, PointerIcon } from './icons'
import { scaleBar } from './scaleBar'
import './shell.css'
import './modeShell.css'

export const MODE_CHIP_TEXT: Readonly<Record<Mode, string>> = {
  place: '배치 모드 · 텐트는 잠겨 있어요',
  tent: '텐트 편집 · 물건은 잠겨 있어요',
}

/** 거리 재기 중 안내 칩(§4.3) */
export const MEASURE_CHIP_TEXT = {
  desktop: '측정 중 · 대상 두 개를 누르면 최단 거리가 나와요 · Esc로 끝내기',
  mobile: '측정 중 · 대상 두 개를 탭하세요',
} as const

/** 모바일 모드 안내 칩이 접히기까지(ms). 요약 칩을 가리지 않게 합니다(스펙 §4.3). */
export const MODE_CHIP_COLLAPSE_MS = 3000

type Variant = 'desktop' | 'mobile'

function ModeChip(p: { text: string; collapsible: boolean }) {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    if (!p.collapsible || collapsed) return
    const timer = window.setTimeout(() => setCollapsed(true), MODE_CHIP_COLLAPSE_MS)
    return () => window.clearTimeout(timer)
  }, [p.collapsible, collapsed])

  if (collapsed) {
    return (
      <button
        type="button"
        className="shell-modechip shell-modechip--mobile shell-modechip--collapsed"
        aria-label={p.text}
        onClick={() => setCollapsed(false)}
      >
        <PointerIcon size={16} />
      </button>
    )
  }
  return (
    <div className={p.collapsible ? 'shell-modechip shell-modechip--mobile' : 'shell-modechip'} role="status">
      <PointerIcon size={14} />
      <span>{p.text}</span>
    </div>
  )
}

export function ScaleBarView(p: { zoom: number }) {
  const bar = scaleBar(p.zoom)
  return (
    <div className="shell-scalebar" data-testid="scale-bar" style={{ width: bar.widthPx }}>
      <div className="shell-scalebar__bar">
        <span className="shell-scalebar__seg" />
        <span className="shell-scalebar__seg" />
      </div>
      <div className="shell-scalebar__ticks">
        {bar.ticks.map((t) => (
          <span key={t.label} className="shell-scalebar__tick" style={{ left: t.px }}>
            {t.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function ZoomControls(p: { zoom: number }) {
  const stores = useStores()
  return (
    <div className="shell-zoom" role="group" aria-label="확대·축소">
      <button
        type="button"
        className="shell-zoom__btn"
        aria-label="확대"
        disabled={p.zoom >= ZOOM_MAX}
        onClick={() => zoomByStep(stores, ZOOM_STEP)}
      >
        <PlusIcon />
      </button>
      <button
        type="button"
        className="shell-zoom__btn"
        aria-label="축소"
        disabled={p.zoom <= ZOOM_MIN}
        onClick={() => zoomByStep(stores, 1 / ZOOM_STEP)}
      >
        <MinusIcon />
      </button>
      <button type="button" className="shell-zoom__btn" aria-label="맞춤 보기" onClick={() => fitToLayout(stores)}>
        <FitIcon />
      </button>
    </div>
  )
}

/** ui.toast를 그립니다. 2500ms 뒤 ToastView가 dismissToast(id)를 부릅니다(그사이 새 토스트면 그 id는 무시). */
export function ToastHost() {
  const stores = useStores()
  const toast = useUi((s) => s.toast)
  const onDismiss = useCallback((id: number) => stores.ui.getState().dismissToast(id), [stores])
  return <ToastView toast={toast} onDismiss={onDismiss} />
}

export function CanvasOverlay(p: { variant: Variant }) {
  const mode = useUi((s) => s.mode)
  const measuring = useUi((s) => s.measuring)
  const zoom = useUi((s) => s.view.zoom)
  const insetTop = useUi((s) => s.insets.top)
  const insetBottom = useUi((s) => s.insets.bottom)
  const drawing = useUi((s) => s.drawing !== null)
  // 좁은 PC 창(2026-12-28): 왼쪽 위 모드 표시가 오른쪽 위 칩(약 380px)에 가리면 그 아랫줄로(low), 칩도 한 줄에 안 들면 두 줄로(wrap)
  const narrow = useUi((s) => (p.variant !== 'desktop' ? undefined : s.size.width < 410 ? 'wrap' : s.size.width < (s.measuring ? 800 : 620) ? 'low' : undefined))
  // 휴대폰은 따라 하기 안내 줄이 있는 동안 모드 표시를 빼 자리를 비웁니다(시트가 열리면 축척 막대와 겹침).
  const guided = useGuideStep() !== null && p.variant === 'mobile'

  const style = { '--overlay-top': `${insetTop}px`, '--overlay-bottom': `${insetBottom}px` } as CSSProperties

  return (
    <div className="shell-overlay" data-narrow={narrow} style={style} data-testid="canvas-overlay">
      {/* PC 그리는 중에는 그리기 막대가 모드 안내를 대신합니다(좁은 캔버스에서 겹치지 않게, 최종 리뷰). */}
      {!guided && !(p.variant === 'desktop' && drawing) && (
        <ModeChip
          key={measuring ? 'measure' : mode}
          text={measuring ? (p.variant === 'mobile' ? MEASURE_CHIP_TEXT.mobile : MEASURE_CHIP_TEXT.desktop) : MODE_CHIP_TEXT[mode]}
          collapsible={p.variant === 'mobile'}
        />
      )}
      <ScaleBarView zoom={zoom} />
      {/* 옆면 보기 화살표(2026-12-21): 텐트 둘레 네 면 */}
      <SideArrows variant={p.variant} />
      <CornerControls variant={p.variant} />
      {p.variant === 'desktop' && <ZoomControls zoom={zoom} />}
      {/* 그리는 중 PC 그리기 막대(휴대폰은 툴바가 같은 버튼, Plan 4.1) */}
      {p.variant === 'desktop' && drawing && <DrawTools variant="bar" />}
      {p.variant === 'mobile' && measuring && <MeasurePanel variant="bar" />}
      <div className="shell-toast">
        <ToastHost />
      </div>
      <PngDialog />
    </div>
  )
}
