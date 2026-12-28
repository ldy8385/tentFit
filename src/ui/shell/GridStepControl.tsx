// 격자 간격 칩(소유자 요청 2026-10-15): 캔버스 오른쪽 위 [격자 10cm]. 누르면 간격(1~1000cm) 입력과 빠른 선택.
// 휴대폰 편집 화면은 위쪽 가운데 요약 칩과 겹치므로 칩 없이 ☰ 메뉴「격자 간격」으로 같은 창을 엽니다(ui.gridPanelOpen).
// 가는 선 = 간격, 굵은 선 = 그 10배. 그리기·꼭짓점·물건 맞춤이 같은 간격을 씁니다(app/gridActions).
import type { JSX } from 'react'
import { GRID_STEP_PRESETS, openCornerPanel, setGridStep, setHeightBand, setSegmentDims } from '../../app/gridActions'
import { BAND_LIE, BAND_SIT } from '../../core/canopy'
import '../area/area.css'
import { useDoc, useStores, useUi } from '../../app/stores'
import { GRID_STEP_RANGE } from '../../core/snap'
import { NumberField } from '../fields/NumberField'
import { BackdropControl } from './BackdropControl'
import { ViewSegments } from './ViewSegments'
import '../panels/panels.css'
import './backdrop.css'

export function GridStepControl(p: { chip: boolean }): JSX.Element {
  const stores = useStores()
  const step = useUi((s) => s.gridStep)
  const open = useUi((s) => s.gridPanelOpen)
  const setOpen = (v: boolean) => openCornerPanel(stores, v ? 'grid' : null)
  return (
    <div className={p.chip ? 'tf-gridstep' : 'tf-gridstep tf-gridstep--nochip'}>
      {p.chip && (
        <button type="button" className="tf-backdrop__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {`격자 ${String(step)}cm`}
        </button>
      )}
      {open && (
        <div className="tf-backdrop__panel tf-gridstep__panel" role="group" aria-label="격자 간격 설정">
          <NumberField
            label="격자 간격"
            unit="cm"
            value={step}
            targetId="grid-step"
            min={GRID_STEP_RANGE[0]}
            max={GRID_STEP_RANGE[1]}
            onCommit={(_id, v) => setGridStep(stores, v)}
          />
          <div className="tf-gridstep__presets">
            {GRID_STEP_PRESETS.map((v) => (
              <button key={v} type="button" className="tf-btn" aria-pressed={v === step} onClick={() => setGridStep(stores, v)}>
                {`${String(v)}cm`}
              </button>
            ))}
          </div>
          <p className="tf-gridstep__hint">{`굵은 선은 ${String(step * 10)}cm마다`}</p>
          <button type="button" className="tf-btn" onClick={() => setOpen(false)}>
            닫기
          </button>
        </div>
      )}
    </div>
  )
}

/** 구간 치수 켜기·끄기 칩(2026-10-16). [보기] 메뉴가 없는 텐트 만들기 화면용, 값은 편집기 메뉴와 같음(기억함) */
function SegmentDimsChip(): JSX.Element {
  const stores = useStores()
  const on = useUi((s) => s.segmentDims)
  return (
    <button type="button" className="tf-backdrop__toggle" aria-pressed={on} onClick={() => setSegmentDims(stores, !on)}>
      구간 치수
    </button>
  )
}

/** 실시간 높이 보기를 켤 때의 안내(PC = 마우스, 휴대폰 편집 화면 = 손가락) */
export const PROBE_HINT = {
  mouse: '캔버스에 마우스를 올리면 그 자리 높이가 나와요. 다른 곳을 누르면 꺼져요',
  touch: '캔버스에 손가락을 대고 끌면 그 자리 높이가 나와요. 톡 누르면 꺼져요',
} as const

/**
 * 높이 창(소유자 요청 2026-12-21): 폴대가 있는 텐트에서만. 격자처럼 창이 열리고
 * [실시간 높이 보기](켜면 창을 닫음, 다른 곳을 누르면 꺼짐)·[누울 수 있는 곳]·[앉을 수 있는 곳](띠마다 따로 켜고 끔, 기억)·[닫기].
 * chip = 「높이」 칩도 그림(만들기 화면). 편집 화면은 칩 대신 [위에서][옆에서][높이](ViewSegments)가 엽니다.
 */
function HeightControl(p: { chip: boolean; touch: boolean }): JSX.Element | null {
  const stores = useStores()
  const lie = useUi((s) => s.heightLie)
  const sit = useUi((s) => s.heightSit)
  const probe = useUi((s) => s.heightProbe)
  const open = useUi((s) => s.heightPanelOpen)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  if (!hasPoles) return null
  const setOpen = (v: boolean) => openCornerPanel(stores, v ? 'height' : null)
  const startProbe = () => {
    const ui = stores.ui.getState()
    ui.patch({ heightProbe: true, heightPanelOpen: false })
    ui.showToast(p.touch ? PROBE_HINT.touch : PROBE_HINT.mouse)
  }
  return (
    <div className={p.chip ? 'tf-gridstep' : 'tf-gridstep tf-gridstep--nochip'}>
      {p.chip && (
        <button
          type="button"
          className="tf-backdrop__toggle"
          aria-expanded={open}
          data-active={lie || sit || probe ? 'true' : 'false'}
          onClick={() => setOpen(!open)}
        >
          높이
        </button>
      )}
      {open && (
        <div className="tf-backdrop__panel tf-gridstep__panel tf-height__panel" role="group" aria-label="높이 보기 설정">
          <button type="button" className="tf-btn" onClick={startProbe}>
            실시간 높이 보기
          </button>
          <button type="button" className="tf-btn tf-height__band" aria-pressed={lie} onClick={() => setHeightBand(stores, 'lie', !lie)}>
            <span className="tf-area__band tf-area__band--lie" aria-hidden="true" />
            {`누울 수 있는 곳(${String(BAND_LIE)}cm 이상)`}
          </button>
          <button type="button" className="tf-btn tf-height__band" aria-pressed={sit} onClick={() => setHeightBand(stores, 'sit', !sit)}>
            <span className="tf-area__band tf-area__band--sit" aria-hidden="true" />
            {`앉을 수 있는 곳(${String(BAND_SIT)}cm 이상)`}
          </button>
          <button type="button" className="tf-btn" onClick={() => setOpen(false)}>
            닫기
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * 캔버스 오른쪽 위 묶음.
 * - desktop(PC 편집 화면): [위에서│옆에서│높이] [격자 ○cm] [배경 이미지]
 * - mobile(휴대폰 편집 화면): 칩 없이 창만. 높이는 상단 바, 격자·배경 이미지는 ☰ 메뉴가 엶(왼쪽 요약 칩에 자리를 내줌, 2026-12-28)
 * - maker(만들기 화면): [높이] [구간 치수] [격자 ○cm] [배경 이미지]. [보기] 메뉴가 없어 구간 치수도 칩으로
 */
export function CornerControls(p: { variant: 'desktop' | 'mobile' | 'maker' }): JSX.Element {
  const chips = p.variant !== 'mobile'
  return (
    <div className="tf-corner" data-variant={p.variant} data-canvas-ui="">
      {p.variant === 'desktop' ? (
        <div className="tf-gridstep">
          <ViewSegments variant="desktop" />
          <HeightControl chip={false} touch={false} />
        </div>
      ) : (
        <HeightControl chip={chips} touch={!chips} />
      )}
      {p.variant === 'maker' && <SegmentDimsChip />}
      <GridStepControl chip={chips} />
      <BackdropControl chip={chips} />
    </div>
  )
}
