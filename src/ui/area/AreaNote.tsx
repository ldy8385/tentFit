import { useTentHeights } from '../../app/derived'
import { BAND_LIE, BAND_SIT } from '../../core/canopy'
import { formatM2 } from '../../core/stats'
import './area.css'

/** 면적 현황 안내(소유자 요청 2026-11-12): 점유율·들어감 판단은 바닥 면적만 보고, 벽 기울기·높이는 계산하지 않습니다(스펙: 벽경사 제외). */
export const AREA_NOTE = '본 결과는 바닥 면적 기준의 참고용입니다. 텐트 벽의 기울기와 높이는 반영되지 않으므로, 벽 가까이 배치한 물건은 실제 공간이 부족할 수 있습니다.'

/** 폴대가 있는 텐트의 안내(소유자 결정 2026-12-21): 높이는 폴대·팩 지점으로 계산한 근사치 */
export const POLE_NOTE = '높이는 폴대와 팩 지점으로 계산한 근사치입니다. 천의 처짐과 재질은 반영하지 않았습니다.'

/**
 * PC 면적 현황 맨 아래·모바일 면적 시트 아래의 작은 회색 안내 한 단락.
 * 폴대가 있는 텐트는 그 위에 높이 줄(가장 높은 곳, 누울·앉을 수 있는 바닥 넓이)을 보이고 안내를 폴대 기준으로 바꿉니다(소유자 요청 2026-12-21).
 * 바닥 넓이는 이너 바닥을 이너 높이로 셉니다(가장 높은 곳은 플라이).
 */
export function AreaNote() {
  const heights = useTentHeights()
  if (heights === null) return <p className="tf-area__note">{AREA_NOTE}</p>
  return (
    <>
      <div className="tf-area__height" role="group" aria-label="높이(폴대 기준)">
        <div className="tf-area__height-row">
          <span>가장 높은 곳</span>
          <span className="tf-num">{`${String(Math.round(heights.fly.peak * 10) / 10)}cm`}</span>
        </div>
        <div className="tf-area__height-row">
          <span>
            <span className="tf-area__band tf-area__band--lie" aria-hidden="true" />
            {`누울 수 있는 바닥(${String(BAND_LIE)}cm 이상)`}
          </span>
          <span className="tf-num">{formatM2(heights.lieArea)}</span>
        </div>
        <div className="tf-area__height-row">
          <span>
            <span className="tf-area__band tf-area__band--sit" aria-hidden="true" />
            {`앉을 수 있는 바닥(${String(BAND_SIT)}cm 이상)`}
          </span>
          <span className="tf-num">{formatM2(heights.sitArea)}</span>
        </div>
      </div>
      <p className="tf-area__note">{POLE_NOTE}</p>
    </>
  )
}
