// 격자 간격 칩(소유자 요청 2026-10-15): 캔버스 오른쪽 위 [격자 10cm]. 누르면 간격(1~1000cm) 입력과 빠른 선택.
// 휴대폰 편집 화면은 위쪽 가운데 요약 칩과 겹치므로 칩 없이 ☰ 메뉴「격자 간격」으로 같은 창을 엽니다(ui.gridPanelOpen).
// 가는 선 = 간격, 굵은 선 = 그 10배. 그리기·꼭짓점·물건 맞춤이 같은 간격을 씁니다(app/gridActions).
import type { JSX } from 'react'
import { GRID_STEP_PRESETS, setGridStep, setHeightBand, setSegmentDims } from '../../app/gridActions'
import { BAND_LIE, BAND_SIT } from '../../core/canopy'
import '../area/area.css'
import { useDoc, useStores, useUi } from '../../app/stores'
import { toggleSideView } from '../../app/sideViewActions'
import { GRID_STEP_RANGE } from '../../core/snap'
import { NumberField } from '../fields/NumberField'
import { BackdropControl } from './BackdropControl'
import '../panels/panels.css'
import './backdrop.css'

export function GridStepControl(p: { chip: boolean }): JSX.Element {
  const stores = useStores()
  const step = useUi((s) => s.gridStep)
  const open = useUi((s) => s.gridPanelOpen)
  // 격자·높이 창은 하나만(같은 자리에 열려 겹침)
  const setOpen = (v: boolean) => stores.ui.getState().patch(v ? { gridPanelOpen: true, heightPanelOpen: false } : { gridPanelOpen: false })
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

/** 실시간 높이 보기를 켤 때의 안내(칩이 있는 PC = 마우스, 칩 없는 휴대폰 = 손가락) */
export const PROBE_HINT = {
  mouse: '캔버스에 마우스를 올리면 그 자리 높이가 나와요. 다른 곳을 누르면 꺼져요',
  touch: '캔버스에 손가락을 대고 끌면 그 자리 높이가 나와요. 톡 누르면 꺼져요',
} as const

/**
 * 높이 칩·창(소유자 요청 2026-12-21): 폴대가 있는 텐트에서만. 「높이」를 누르면 격자처럼 창이 열리고
 * [실시간 높이 보기](켜면 창을 닫음, 다른 곳을 누르면 꺼짐)·[누울 수 있는 곳]·[앉을 수 있는 곳](띠마다 따로 켜고 끔, 기억)·[닫기].
 * chip=false(휴대폰 편집 화면)는 칩 없이 ☰ 「높이 보기」가 연 창만 둡니다(위쪽 가운데 요약 칩과 겹침).
 */
function HeightControl(p: { chip: boolean }): JSX.Element | null {
  const stores = useStores()
  const lie = useUi((s) => s.heightLie)
  const sit = useUi((s) => s.heightSit)
  const probe = useUi((s) => s.heightProbe)
  const open = useUi((s) => s.heightPanelOpen)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  if (!hasPoles) return null
  const setOpen = (v: boolean) => stores.ui.getState().patch(v ? { heightPanelOpen: true, gridPanelOpen: false } : { heightPanelOpen: false })
  const startProbe = () => {
    const ui = stores.ui.getState()
    ui.patch({ heightProbe: true, heightPanelOpen: false })
    ui.showToast(p.chip ? PROBE_HINT.mouse : PROBE_HINT.touch)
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
 * 캔버스 오른쪽 위 묶음: [높이] [구간 치수] [격자 ○cm] [배경 이미지]. [높이]는 폴대가 있을 때만. gridChip=false면 격자·높이 칩 없이 창만(휴대폰 편집 화면, 둘 다 ☰ 메뉴가 엶),
 * segmentChip은 [보기] 메뉴가 없는 텐트 만들기 화면에서만.
 */
/** 「옆면 보기」 칩(소유자 요청 2026-12-21): PC 배치 모드만(휴대폰은 ☰ 메뉴). 켜면 텐트 둘레에 네 면 화살표 */
function SideViewChip(): JSX.Element | null {
  const stores = useStores()
  const place = useUi((s) => s.mode === 'place')
  const on = useUi((s) => s.sideView !== null)
  if (!place) return null
  return (
    <button type="button" className="tf-backdrop__toggle" data-guide-target="side" aria-pressed={on} data-active={on ? 'true' : 'false'} onClick={() => toggleSideView(stores)}>
      옆면 보기
    </button>
  )
}

export function CornerControls(p: { gridChip?: boolean; segmentChip?: boolean }): JSX.Element {
  return (
    <div className="tf-corner" data-canvas-ui="">
      {(p.gridChip ?? true) && <SideViewChip />}
      <HeightControl chip={p.gridChip ?? true} />
      {p.segmentChip === true && <SegmentDimsChip />}
      <GridStepControl chip={p.gridChip ?? true} />
      <BackdropControl />
    </div>
  )
}
