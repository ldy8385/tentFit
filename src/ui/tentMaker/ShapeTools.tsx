// 만들기 화면 도구 줄(설계 2026-10-12 §1.1): 예시 [사각형][사다리꼴][정N각형][원] · [자유 그리기].
// 텐트 외곽 단계에는 그 앞에 텐트 형태 [돔텐트][티피텐트][터널텐트](바닥과 폴대를 함께, 소유자 요청 2026-12-22)를 두고, 예시는 「바닥만」이라 부릅니다.
// 단계 ①은 외곽(예시 = 외곽을 그 예시로, 자유 그리기 = 외곽 그리기), 단계 ②는 이너(예시 = 이너 추가, 자유 그리기 = 새 이너 그리기).
// 그리는 중·측정 중에는 꺼집니다. 문서 동작은 app/tentActions만 부릅니다.
import type { JSX } from 'react'
import { useStores, useUi } from '../../app/stores'
import { addInnerShape, setMakerForm, setMakerOuterShape, startDrawingAction, tentControlsEnabled } from '../../app/tentActions'
import { defaultItemTemplate, type TemplateKind } from '../../core/templates'
import { DEFAULT_FORMS, type TentFormKind } from '../../core/tentForm'
import { ShapeCircleIcon, ShapeFreeIcon, ShapeHexagonIcon, ShapeNgonIcon, ShapePentagonIcon, ShapeRectIcon, ShapeTrapezoidIcon, TentDomeIcon, TentTipiIcon, TentTunnelIcon } from '../shell/icons'
import { FREE_DRAW_LABEL, KIND_LABELS, TEMPLATE_KINDS } from '../tent/shapeMenu'
import { FORM_TITLES, useMakerForm } from './FormFields'

const FORM_TOOLS: ReadonlyArray<{ kind: TentFormKind; Icon: typeof TentDomeIcon }> = [
  { kind: 'dome', Icon: TentDomeIcon },
  { kind: 'tipi', Icon: TentTipiIcon },
  { kind: 'tunnel', Icon: TentTunnelIcon },
]

function KindIcon(p: { kind: TemplateKind }): JSX.Element {
  switch (p.kind) {
    case 'rect':
      return <ShapeRectIcon size={20} />
    case 'trapezoid':
      return <ShapeTrapezoidIcon size={20} />
    case 'hexagon':
      return <ShapeHexagonIcon size={20} />
    case 'pentagon':
      return <ShapePentagonIcon size={20} />
    case 'ngon':
      return <ShapeNgonIcon size={20} />
    case 'circle':
      return <ShapeCircleIcon size={20} />
  }
}

/** 텐트 형태 버튼 셋(누르면 그 형태의 처음 숫자로 바닥과 폴대를 만듦). 지금 텐트의 형태가 눌린 모양 */
function FormTools(p: { enabled: boolean }): JSX.Element {
  const stores = useStores()
  const current = useMakerForm()?.kind
  return (
    <div className="tf-maker__forms" role="group" aria-label="텐트 형태">
      <span className="tf-maker__tools-label" aria-hidden="true">
        텐트 형태
      </span>
      {FORM_TOOLS.map(({ kind, Icon }) => (
        <button key={kind} type="button" className="tf-maker__tool" aria-label={FORM_TITLES[kind]} aria-pressed={kind === current} disabled={!p.enabled} onClick={() => setMakerForm(stores, DEFAULT_FORMS[kind])}>
          <Icon size={20} />
          <span>{FORM_TITLES[kind]}</span>
        </button>
      ))}
      <span className="tf-maker__tools-sep" aria-hidden="true" />
    </div>
  )
}

/** 휴대폰에서는 덧붙은 말(「(전실)」·「자유 」)을 숨깁니다(tentMaker.css .tf-maker__tool-extra). 읽는 이름(aria-label)은 늘 전체 이름입니다. */
function ToolLabel(p: { text: string }): JSX.Element {
  const m = /^(자유 )?([^(]*)(\(.*\))?$/.exec(p.text)
  return (
    <span>
      {m?.[1] !== undefined && <span className="tf-maker__tool-extra">{m[1]}</span>}
      {m?.[2] ?? p.text}
      {m?.[3] !== undefined && <span className="tf-maker__tool-extra">{m[3]}</span>}
    </span>
  )
}

export function ShapeTools(p: { step: 1 | 2; item?: boolean }): JSX.Element {
  const stores = useStores()
  const drawing = useUi((s) => s.drawing !== null)
  const enabled = useUi((s) => tentControlsEnabled(s)) && !drawing
  const forms = p.step === 1 && p.item !== true
  const pick = (kind: TemplateKind) => {
    if (p.step === 1) setMakerOuterShape(stores, kind, p.item === true ? defaultItemTemplate(kind) : undefined)
    else addInnerShape(stores, kind)
  }
  return (
    <div className="tf-maker__tools" role="toolbar" aria-label="모양 도구" data-testid="maker-shape-tools">
      {forms && <FormTools enabled={enabled} />}
      <span className="tf-maker__tools-label" aria-hidden="true">
        {forms ? '바닥만' : '예시'}
      </span>
      {TEMPLATE_KINDS.map((kind) => (
        <button key={kind} type="button" className="tf-maker__tool" aria-label={KIND_LABELS[kind]} disabled={!enabled} onClick={() => pick(kind)}>
          <KindIcon kind={kind} />
          <ToolLabel text={KIND_LABELS[kind]} />
        </button>
      ))}
      <span className="tf-maker__tools-sep" aria-hidden="true" />
      <button
        type="button"
        className="tf-maker__tool"
        aria-label={FREE_DRAW_LABEL}
        disabled={!enabled}
        onClick={() => startDrawingAction(stores, p.step === 1 ? 'outer' : 'newInner')}
      >
        <ShapeFreeIcon size={20} />
        <ToolLabel text={FREE_DRAW_LABEL} />
      </button>
    </div>
  )
}
