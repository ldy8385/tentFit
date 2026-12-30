// 구글 광고 한 칸(소유자 요청 2026-12-30, app/ads). 번호가 없거나 광고를 못 넣는 창이면 아무것도 그리지 않습니다.
// 채울 광고가 없거나 광고 코드를 못 불러오면 빈칸을 남기지 않습니다.
import { useEffect, useRef, useState, type JSX } from 'react'
import { AD_CLIENT, AD_HOST, canShowAds, requestAd } from '../../app/ads'
import './adSlot.css'

/** small = 배치 화면 오른쪽 패널에 들어가는 234×60 */
export function AdSlot(p: { slot: string; small?: boolean }): JSX.Element | null {
  const box = useRef<HTMLModElement>(null)
  const [failed, setFailed] = useState(false)
  const show = p.slot !== '' && !failed && canShowAds()

  useEffect(() => {
    // 같은 칸을 두 번 청하면 애드센스가 오류를 냅니다(개발 모드는 효과를 두 번 돌림)
    if (box.current === null || box.current.dataset.asked === 'true') return
    box.current.dataset.asked = 'true'
    requestAd().catch(() => setFailed(true))
  }, [show])

  if (!show) return null
  return (
    <aside className={p.small === true ? 'tf-ad tf-ad--small' : 'tf-ad'} aria-label="광고">
      <p className="tf-ad__label">광고</p>
      <ins
        ref={box}
        className="adsbygoogle tf-ad__box"
        data-ad-client={AD_CLIENT}
        data-ad-slot={p.slot}
        data-adtest={window.location.hostname === AD_HOST ? undefined : 'on'}
      />
    </aside>
  )
}
