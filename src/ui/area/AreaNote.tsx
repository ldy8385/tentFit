import './area.css'

/** 면적 현황 안내(소유자 요청 2026-11-12): 점유율·들어감 판단은 바닥 면적만 보고, 벽 기울기·높이는 계산하지 않습니다(스펙: 벽경사 제외). */
export const AREA_NOTE = '본 결과는 바닥 면적 기준의 참고용입니다. 텐트 벽의 기울기와 높이는 반영되지 않으므로, 벽 가까이 배치한 물건은 실제 공간이 부족할 수 있습니다.'

/** PC 면적 현황 맨 아래·모바일 면적 시트 아래의 작은 회색 안내 한 단락 */
export function AreaNote() {
  return <p className="tf-area__note">{AREA_NOTE}</p>
}
