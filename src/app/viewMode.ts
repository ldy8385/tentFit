// 보는 방식 [위에서][옆에서][높이](소유자 요청 2026-12-28): PC는 캔버스 오른쪽 위, 휴대폰은 상단 바 이름 아래.
// 따로 저장하는 값이 아니라 지금 화면에 켜진 것(옆면·높이 창·띠·실시간 높이)에서 읽습니다. 다른 곳에서 꺼도 늘 맞습니다.
import type { UiState } from '../store/ui'
import { openCornerPanel, setHeightBand } from './gridActions'
import { closeSideView, pickSideFace } from './sideViewActions'
import type { Stores } from './stores'

export type ViewMode = 'top' | 'side' | 'height'

export function currentView(s: Pick<UiState, 'sideView' | 'heightPanelOpen' | 'heightProbe' | 'heightLie' | 'heightSit'>): ViewMode {
  if (s.sideView !== null) return 'side'
  return s.heightPanelOpen || s.heightProbe || s.heightLie || s.heightSit ? 'height' : 'top'
}

/** 위에서 = 다 끔, 옆에서 = 보던 면(처음엔 앞), 높이 = 높이 창 열고 닫기 */
export function pickView(stores: Stores, view: ViewMode, variant: 'desktop' | 'mobile'): void {
  const ui = stores.ui.getState()
  if (view === 'side') {
    ui.patch({ heightPanelOpen: false, heightProbe: false })
    pickSideFace(stores, ui.sideView?.face ?? 'front', variant)
    return
  }
  closeSideView(stores)
  if (view === 'height') {
    openCornerPanel(stores, ui.heightPanelOpen ? null : 'height')
    return
  }
  ui.patch({ heightPanelOpen: false, heightProbe: false })
  if (ui.heightLie) setHeightBand(stores, 'lie', false)
  if (ui.heightSit) setHeightBand(stores, 'sit', false)
}
