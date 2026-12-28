// 옆면 보기의 면 고르기·닫기(소유자 요청 2026-12-21). 켜는 곳은 [옆에서](app/viewMode).
import type { SideFace } from '../core/sideView'
import type { Stores } from './stores'

/** 면 고르기. 휴대폰은 「옆면」 시트를 엽니다(PC는 오른쪽 패널 맨 위). */
export function pickSideFace(stores: Stores, face: SideFace, variant: 'desktop' | 'mobile'): void {
  stores.ui.getState().patch(variant === 'mobile' ? { sideView: { face }, mobileSheet: 'side' } : { sideView: { face } })
}

export function closeSideView(stores: Stores): void {
  const ui = stores.ui.getState()
  ui.patch(ui.mobileSheet === 'side' ? { sideView: null, mobileSheet: 'none' } : { sideView: null })
}
