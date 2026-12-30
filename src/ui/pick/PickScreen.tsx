// 텐트 고르기 화면(#/pick, 스펙 §4.7-1, 시안 01). 화면 자체가 세로 스크롤 영역입니다(html·body는 스크롤하지 않음).
// 상단 바: 로고 tentFit + 부제, 오른쪽 "내 배치"(배치가 1개 이상일 때만, 휴대폰은 아이콘 아래 글자), [취소](R3).
// 처음 온 사람에게만 제목 옆(좁으면 아래)에 예시 그림(HeroPicture, 소유자 요청 2026-12-22). 도움말 `?`는 두지 않습니다(D25, 「사용법」은 편집기 메뉴). 목록은 TentPickerList.
import type { JSX } from 'react'
import { AD_SLOTS } from '../../app/ads'
import { CONTACT_EMAIL, CONTACT_LABEL, contactHref, PRESET_REQUEST_SUBJECT } from '../../app/contact'
import type { TentCatalog } from '../../app/tentCatalog'
import type { TentPreset } from '../../core/model'
import { AdSlot } from '../common/AdSlot'
import { FolderIcon, LogoIcon } from '../shell/icons'
import { useIsDesktop } from '../shell/useIsDesktop'
import { HeroPicture } from './HeroPicture'
import { TentPickerList } from './TentPickerList'
import './pick.css'

export const PICK_TITLE = '어떤 텐트로 시작할까요?'
export const PICK_SUBTITLE = '텐트를 고르면 바닥 평면이 만들어져요. 모든 데이터는 이 브라우저에만 저장됩니다.'
export const APP_TAGLINE = '텐트 배치 시뮬레이터'

export function PickScreen(p: {
  catalog: TentCatalog | null
  error?: string
  /** 부제 아래 안내 한 줄(읽지 못한 저장 데이터) */
  notice?: string | null
  layoutCount: number
  /** 처음 온 사람(저장된 배치도, 따라 하기를 본 적도 없음) */
  newcomer?: boolean
  showCancel: boolean
  onPick(preset: TentPreset): void
  onMake(): void
  onOpenMyLayouts(): void
  onCancel(): void
  /** 목록 오류의 [다시 시도](TentPickerList.onRetry로 넘김) */
  onRetry?(): void
}): JSX.Element {
  const desktop = useIsDesktop()
  return (
    <div className="tf-pick" data-testid="pick-screen" data-layout={desktop ? 'desktop' : 'mobile'}>
      <header className="tf-pick__bar">
        <div className="tf-pick__brand">
          <span className="tf-pick__logo">
            <LogoIcon size={22} />
            <span>tentFit</span>
          </span>
          <span className="tf-pick__tagline">{APP_TAGLINE}</span>
        </div>
        <div className="tf-pick__actions">
          {p.layoutCount >= 1 && (
            <button type="button" className="tf-pick__mine" onClick={p.onOpenMyLayouts}>
              <FolderIcon size={desktop ? 18 : 22} />
              <span>내 배치</span>
            </button>
          )}
          {p.showCancel && (
            <button type="button" className="tf-pick__cancel" onClick={p.onCancel}>
              취소
            </button>
          )}
        </div>
      </header>
      <main className="tf-pick__scroll">
        <div className="tf-pick__body">
          <div className="tf-pick__intro">
            <div>
              <h1 className="tf-pick__title">{PICK_TITLE}</h1>
              <p className="tf-pick__subtitle">{PICK_SUBTITLE}</p>
              <p className="tf-pick__request">
                텐트 프리셋 추가를 원하시면{' '}
                <a className="tf-pick__email" href={contactHref(PRESET_REQUEST_SUBJECT)}>
                  {CONTACT_EMAIL}
                </a>
                으로 연락해 주세요.
              </p>
              {p.notice != null && (
                <p className="tf-pick__notice" role="status">
                  {p.notice}
                </p>
              )}
            </div>
            {p.newcomer === true && <HeroPicture />}
          </div>
          <TentPickerList catalog={p.catalog} error={p.error} onPick={p.onPick} onMake={p.onMake} onRetry={p.onRetry} ad={<AdSlot slot={AD_SLOTS.pick} />} />
        </div>
        {/* 하단(소유자 요청 2026-12-22): 문의, 오픈소스 고지(scripts/licenses), 개인정보처리방침(public/privacy.html, 광고를 넣으며 더함), 상표·참고용 안내, 저작권 */}
        <footer className="tf-pick__foot">
          <p className="tf-pick__links">
            <a href={contactHref()}>{CONTACT_LABEL}</a>
            <span className="tf-pick__email">{CONTACT_EMAIL}</span>
            <a href="/licenses.txt" target="_blank" rel="noreferrer">
              오픈소스 라이선스
            </a>
            <a href="/privacy" target="_blank" rel="noreferrer">
              개인정보처리방침
            </a>
          </p>
          <p>제품 이름과 상표는 각 회사의 것이며, tentFit은 그 회사들과 관련이 없습니다. 치수와 높이는 참고용이라 실제와 다를 수 있습니다.</p>
          <p>© 2026 tentFit. All rights reserved.</p>
        </footer>
      </main>
    </div>
  )
}
