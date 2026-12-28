// [위에서][옆에서][높이](소유자 요청 2026-12-28). PC는 캔버스 오른쪽 위, 휴대폰은 상단 바 이름 아래(가로로 돌리면 이름 옆).
// 옆에서 = 배치 모드만, 높이 = 폴대가 있는 텐트만. 고를 것이 하나뿐이면 그리지 않습니다.
// 켜진 것을 다시 눌러도 뜻이 있어(높이 창 열고 닫기, 가려진 옆면 시트) SegmentedControl(라디오) 대신 누름 버튼입니다.
import type { JSX } from 'react'
import { useDoc, useStores, useUi } from '../../app/stores'
import { currentView, pickView, type ViewMode } from '../../app/viewMode'
import '../common/common.css'
import './backdrop.css'

export function ViewSegments(p: { variant: 'desktop' | 'mobile' }): JSX.Element | null {
  const stores = useStores()
  const view = useUi(currentView)
  const place = useUi((s) => s.mode === 'place')
  const panelOpen = useUi((s) => s.heightPanelOpen)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  const options: { value: ViewMode; label: string }[] = [
    { value: 'top', label: '위에서' },
    ...(place ? [{ value: 'side' as const, label: '옆에서' }] : []),
    ...(hasPoles ? [{ value: 'height' as const, label: '높이' }] : []),
  ]
  if (options.length < 2) return null
  // 폴대가 없으면 기억해 둔 높이 띠는 보이지 않으므로 「위에서」
  const now = view === 'height' && !hasPoles ? 'top' : view
  return (
    <div className="tf-seg tf-viewseg" role="group" aria-label="보는 방식">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="tf-seg__item"
          aria-pressed={o.value === now}
          aria-expanded={o.value === 'height' ? panelOpen : undefined}
          data-guide-target={o.value === 'side' ? 'side' : undefined}
          onClick={() => pickView(stores, o.value, p.variant)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
