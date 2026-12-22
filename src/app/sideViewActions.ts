// 옆면 보기 켜기·면 고르기·닫기(소유자 요청 2026-12-21). PC는 캔버스 「옆면 보기」 칩, 휴대폰은 ☰ 「옆면 보기」로 켭니다.
import type { SideFace } from '../core/sideView'
import type { Stores } from './stores'

export const SIDE_VIEW_HINT = '텐트 둘레의 화살표를 누르면 그쪽에서 본 모습이 나와요'

/** 켜기(화살표만)·끄기 */
export function toggleSideView(stores: Stores): void {
  const ui = stores.ui.getState()
  if (ui.sideView !== null) {
    closeSideView(stores)
    return
  }
  ui.patch({ sideView: { face: null } })
  // 따라 하기 안내 줄이 같은 말을 하고 있으면 띄우지 않습니다(휴대폰에서 화살표를 가림).
  if (ui.guide !== 'side') ui.showToast(SIDE_VIEW_HINT)
}

/** 면 고르기. 휴대폰은 「옆면」 시트를 엽니다(PC는 오른쪽 패널 맨 위). */
export function pickSideFace(stores: Stores, face: SideFace, variant: 'desktop' | 'mobile'): void {
  stores.ui.getState().patch(variant === 'mobile' ? { sideView: { face }, mobileSheet: 'side' } : { sideView: { face } })
}

export function closeSideView(stores: Stores): void {
  const ui = stores.ui.getState()
  ui.patch(ui.mobileSheet === 'side' ? { sideView: null, mobileSheet: 'none' } : { sideView: null })
}
