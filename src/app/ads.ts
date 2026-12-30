// 구글 애드센스(소유자 요청 2026-12-30). 광고 자리는 두 곳: 텐트 고르기 화면(ui/pick/TentPickerList의 ad), PC 배치 화면 오른쪽 맨 아래(ui/shell/DesktopShell).
// 광고 코드는 광고 칸이 화면에 나올 때만 불러옵니다(광고가 없는 화면에서는 구글에 아무것도 묻지 않음).
// 애드센스의 「자동 광고」는 꺼 둡니다. 켜면 구글이 배치 화면의 버튼 사이에도 광고를 끼웁니다.

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

export const AD_CLIENT = 'ca-pub-8725652445501420'
/** 실제 광고를 청하는 주소. 다른 곳(개발 서버 등)에서는 시험 광고로 청합니다 */
export const AD_HOST = 'tentfit.dongstudio.link'
/** 애드센스에서 만든 광고 단위 번호. 비어 있으면 그 자리를 그리지 않습니다(심사를 통과한 뒤 채움) */
export const AD_SLOTS = { pick: '', edit: '' }

export const STANDALONE_QUERY = '(display-mode: standalone)'

/** 홈 화면에 추가해 주소창 없이 연 창에는 광고를 넣을 수 없습니다(애드센스 게재위치 정책) */
export function canShowAds(): boolean {
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return !ios && !window.matchMedia(STANDALONE_QUERY).matches
}

let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.async = true
    script.crossOrigin = 'anonymous'
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`
    script.addEventListener('load', () => resolve())
    script.addEventListener('error', () => {
      loading = null
      reject(new Error('광고 코드를 불러오지 못함'))
    })
    document.head.append(script)
  })
  return loading
}

/** 화면에 있는 빈 광고 칸 하나를 채워 달라고 합니다. 오프라인이거나 막혀 있으면 실패합니다 */
export function requestAd(): Promise<void> {
  ;(window.adsbygoogle ??= []).push({})
  return loadScript()
}
