// 개발자에게 문의하기(소유자 요청 2026-12-22). 서버 없이 사용자의 메일 앱에서 새 메일을 엽니다(보내는 것은 사용자).
import type { Stores } from './stores'

/** 문의 받는 주소(소유자가 정함). 공개 저장소·사이트에 그대로 보입니다 */
export const CONTACT_EMAIL = 'ldy8385ldy@gmail.com'
export const CONTACT_LABEL = '개발자에게 문의하기'
const CONTACT_SUBJECT = 'tentFit 문의'
/** 처음 화면 위쪽 「텐트 프리셋 추가」 안내의 메일 제목(소유자 요청 2026-12-22) */
export const PRESET_REQUEST_SUBJECT = 'tentFit 텐트 추가 요청'

/** 받는 사람·제목이 채워진 메일 링크 */
export function contactHref(subject = CONTACT_SUBJECT): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`
}

/** 메뉴에서 누름: 새 메일을 열고, 메일 앱이 없는 기기는 아무 반응이 없으므로 주소를 알립니다 */
export function openContact(stores: Stores): void {
  const a = document.createElement('a')
  a.href = contactHref()
  a.click()
  stores.ui.getState().showToast(`메일 앱이 안 열리면 ${CONTACT_EMAIL}으로 보내 주세요`)
}
