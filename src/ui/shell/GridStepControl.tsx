// 격자 간격 칩(소유자 요청 2026-10-15): 캔버스 오른쪽 위 [격자 10cm]. 누르면 간격(1~1000cm) 입력과 빠른 선택.
// 휴대폰 편집 화면은 위쪽 가운데 요약 칩과 겹치므로 칩 없이 ☰ 메뉴「격자 간격」으로 같은 창을 엽니다(ui.gridPanelOpen).
// 가는 선 = 간격, 굵은 선 = 그 10배. 그리기·꼭짓점·물건 맞춤이 같은 간격을 씁니다(app/gridActions).
import type { JSX } from 'react'
import { GRID_STEP_PRESETS, setGridStep, setHeightView, setSegmentDims } from '../../app/gridActions'
import { useDoc, useStores, useUi } from '../../app/stores'
import { GRID_STEP_RANGE } from '../../core/snap'
import { NumberField } from '../fields/NumberField'
import { BackdropControl } from './BackdropControl'
import '../panels/panels.css'
import './backdrop.css'

export function GridStepControl(p: { chip: boolean }): JSX.Element {
  const stores = useStores()
  const step = useUi((s) => s.gridStep)
  const open = useUi((s) => s.gridPanelOpen)
  const setOpen = (v: boolean) => stores.ui.getState().patch({ gridPanelOpen: v })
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

/** 높이 보기 칩(소유자 요청 2026-12-21): 폴대가 있는 텐트에서만. 켜면 바닥에 높이 띠(누울·앉을 수 있는 곳)를 깝니다(기억함) */
function HeightChip(): JSX.Element | null {
  const stores = useStores()
  const on = useUi((s) => s.heightView)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  if (!hasPoles) return null
  return (
    <button
      type="button"
      className="tf-backdrop__toggle"
      aria-pressed={on}
      title="바닥에 높이 띠: 옅은 초록 = 누울 수 있는 곳(40cm 이상), 진한 초록 = 앉을 수 있는 곳(90cm 이상)"
      onClick={() => setHeightView(stores, !on)}
    >
      높이
    </button>
  )
}

/**
 * 캔버스 오른쪽 위 묶음: [높이] [구간 치수] [격자 ○cm] [배경 이미지]. [높이]는 폴대가 있을 때만. gridChip=false면 격자·높이 칩 없이 창만(휴대폰 편집 화면, 둘 다 ☰ 메뉴에),
 * segmentChip은 [보기] 메뉴가 없는 텐트 만들기 화면에서만.
 */
export function CornerControls(p: { gridChip?: boolean; segmentChip?: boolean }): JSX.Element {
  return (
    <div className="tf-corner" data-canvas-ui="">
      {(p.gridChip ?? true) && <HeightChip />}
      {p.segmentChip === true && <SegmentDimsChip />}
      <GridStepControl chip={p.gridChip ?? true} />
      <BackdropControl />
    </div>
  )
}
