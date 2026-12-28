// 따라 하기 안내 줄(소유자 요청 2026-12-22). 캔버스를 덮지 않게 그 위에 한 줄로 끼웁니다(PC 가운데 칸 맨 위, 휴대폰 상단 바 아래).
// 지금 단계는 ui.guide, 넘어가는 규칙은 app/guide. 텐트 편집·거리 재기 중에는 숨고, 배치로 돌아오면 이어집니다.
import type { JSX } from 'react'
import { endGuide, guideSteps, nextGuideStep } from '../../app/guide'
import { useDoc, useStores, useUi } from '../../app/stores'
import { BED_CATEGORIES } from '../../core/model'
import type { GuideStep } from '../../store/ui'
import './guide.css'

type Variant = 'desktop' | 'mobile'

/** 지금 보이는 단계(없으면 null) */
export function useGuideStep(): GuideStep | null {
  return useUi((s) => (s.mode === 'place' && !s.measuring ? s.guide : null))
}

/** 셸이 누를 곳을 강조할 단계(data-guide, guide.css). 옆면 보기를 켠 뒤에는 화살표가 보이고, 사람을 놓은 뒤에는 끌면 되므로 강조하지 않습니다. */
export function useGuideTarget(): GuideStep | undefined {
  const step = useGuideStep()
  const sideOn = useUi((s) => s.sideView !== null)
  const hasPerson = useDoc((s) => s.layout.items.some((it) => it.person !== undefined))
  return step === null || (step === 'side' && sideOn) || (step === 'person' && hasPerson) ? undefined : step
}

const PICKED = '다 골랐으면 [완료]를 눌러 보세요. 고른 물건은 텐트 아래쪽에 있어요'

function useGuideText(step: GuideStep, variant: Variant): string {
  const mobile = variant === 'mobile'
  const libraryOpen = useUi((s) => s.mobileSheet === 'library')
  const sideOn = useUi((s) => s.sideView !== null)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  const hasPlace = useDoc((s) => s.layout.items.some((it) => it.category === 'CHAIR' || BED_CATEGORIES.includes(it.category)))
  const hasPerson = useDoc((s) => s.layout.items.some((it) => it.person !== undefined))
  const picking = mobile && libraryOpen // 휴대폰은 물건을 놓아도 목록이 열려 있음(2026-12-28)
  const addText = () => {
    if (!mobile) return '왼쪽 목록에서 매트나 의자를 눌러 보세요. 텐트 아래쪽에 놓여요'
    return libraryOpen ? '목록에서 매트나 의자를 하나 눌러 보세요' : '아래 [물건]을 눌러 매트나 의자를 놓아 보세요'
  }
  switch (step) {
    case 'add':
      return addText()
    case 'person':
      if (!hasPlace) return addText()
      if (hasPerson && picking) return PICKED
      if (hasPerson) return '사람을 끌어 매트나 의자 위에 올려 보세요. 그 높이만큼 올라가요'
      if (mobile && libraryOpen) return '목록의 [사람]에서 하나 눌러 보세요'
      return `${mobile ? '아래 [물건]' : '왼쪽 목록'}의 [사람]에서 하나 골라 매트나 의자 위에 놓아 보세요`
    case 'move':
      return picking ? PICKED : '텐트 안으로 끌어서 옮기고, 둥근 손잡이로 돌려 보세요'
    case 'check':
      return hasPoles ? '벽 밖으로 삐져나가거나 천장에 닿는 부분은 빨간 빗금으로 보여요' : '벽 밖으로 삐져나간 부분은 빨간 빗금으로 보여요'
    case 'side':
      if (sideOn) return '텐트 둘레의 화살표를 하나 눌러 보세요'
      return mobile ? '왼쪽 위 ☰ 메뉴에서 [옆면 보기]를 눌러 보세요' : '텐트 위쪽의 [옆면 보기]를 눌러 보세요'
    case 'end':
      return `배치는 자동으로 저장돼요. 이 안내는 ${mobile ? '☰' : '[파일]'} 메뉴의 「사용법」에서 다시 볼 수 있어요`
  }
}

export function GuideBar(p: { variant: Variant }): JSX.Element | null {
  const step = useGuideStep()
  return step === null ? null : <GuideLine step={step} variant={p.variant} />
}

function GuideLine(p: { step: GuideStep; variant: Variant }): JSX.Element {
  const stores = useStores()
  const steps = useDoc((s) => guideSteps(s.layout).join(' ')).split(' ')
  const text = useGuideText(p.step, p.variant)
  const end = p.step === 'end'
  return (
    <section className="tf-guide" data-variant={p.variant} data-step={p.step} aria-label="따라 하기">
      <span className="tf-guide__count">{end ? '다 됐어요' : `${String(steps.indexOf(p.step) + 1)}/${String(steps.length)}`}</span>
      <p className="tf-guide__text" role="status">
        {text}
      </p>
      {p.step === 'check' && <span className="tf-guide__hatch" aria-hidden="true" />}
      <div className="tf-guide__actions">
        {!end && (
          <button type="button" className="tf-guide__quiet" onClick={() => endGuide(stores)}>
            그만 보기
          </button>
        )}
        <button type="button" className={end || p.step === 'check' ? 'tf-guide__next' : 'tf-guide__quiet'} onClick={() => (end ? endGuide(stores) : nextGuideStep(stores))}>
          {end ? '끝내기' : p.step === 'check' ? '다음' : '건너뛰기'}
        </button>
      </div>
    </section>
  )
}
