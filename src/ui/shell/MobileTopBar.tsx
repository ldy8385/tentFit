// 모바일 상단 바(스펙 §4.2): ☰ 메뉴(처음 화면, 다시 실행, 격자 보이기, 높이 보기(폴대가 있을 때), 옆면 보기(배치 모드), 맞춤 보기), 배치 이름, 실행 취소.
// 메뉴의 파일 항목·스냅 켜기·설치 안내는 Plan 5·7·8에서 붙입니다.
import { CONTACT_LABEL, openContact } from '../../app/contact'
import { endMeasuring, startMeasuring } from '../../app/measureActions'
import { setGuidesVisible, setSegmentDims } from '../../app/gridActions'
import { goHome } from '../../app/PickRoute'
import { useDoc, useStores, useUi } from '../../app/stores'
import { toggleSideView } from '../../app/sideViewActions'
import { downloadBackup, pickAndImport } from '../../app/persist/files'
import { fitToLayout } from '../../app/viewActions'
import { MenuIcon, UndoIcon } from './icons'
import { LayoutNameField } from './LayoutNameField'
import { HELP_TITLE } from '../guide/HelpDialog'
import { MenuButton } from './MenuButton'
import './shell.css'

export function MobileTopBar() {
  const stores = useStores()
  // 그리는 중·측정 중에는 문서 실행 취소·다시 실행을 끕니다(판단 Q5, §4.3).
  const drawing = useUi((s) => s.drawing !== null)
  const measuring = useUi((s) => s.measuring)
  const canUndo = useDoc((s) => s.canUndo) && !drawing && !measuring
  const canRedo = useDoc((s) => s.canRedo) && !drawing && !measuring
  const gridVisible = useUi((s) => s.gridVisible)
  const gridStep = useUi((s) => s.gridStep)
  const snapEnabled = useUi((s) => s.snapEnabled)
  const guidesVisible = useUi((s) => s.guidesVisible)
  const segmentDims = useUi((s) => s.segmentDims)
  const hasPoles = useDoc((s) => (s.layout.tent.poles?.length ?? 0) > 0)
  const place = useUi((s) => s.mode === 'place')
  const sideOn = useUi((s) => s.sideView !== null)

  return (
    <header className="shell-mtopbar" data-testid="mobile-top-bar">
      <MenuButton
        label="메뉴"
        icon={<MenuIcon size={22} />}
        align="left"
        items={[
          { label: '처음 화면', onSelect: () => goHome(stores.doc.getState().layout.id) },
          { label: '다시 실행', disabled: !canRedo, onSelect: () => stores.doc.getState().redo() },
          {
            label: '격자 보이기',
            checked: gridVisible,
            onSelect: () => stores.ui.getState().patch({ gridVisible: !stores.ui.getState().gridVisible }),
          },
          { label: `격자 간격 (${String(gridStep)}cm)`, onSelect: () => stores.ui.getState().patch({ gridPanelOpen: true, heightPanelOpen: false }) },
          {
            label: '자석 맞춤',
            checked: snapEnabled,
            onSelect: () => stores.ui.getState().patch({ snapEnabled: !stores.ui.getState().snapEnabled }),
          },
          { label: '정렬 안내선', checked: guidesVisible, onSelect: () => setGuidesVisible(stores, !stores.ui.getState().guidesVisible) },
          { label: '구간 치수', checked: segmentDims, onSelect: () => setSegmentDims(stores, !stores.ui.getState().segmentDims) },
          // 높이 창(소유자 요청 2026-12-21): PC는 캔버스 「높이」 칩, 휴대폰은 칩 자리가 없어 여기서 엶. 폴대가 있을 때만
          ...(hasPoles ? [{ label: '높이 보기', onSelect: () => stores.ui.getState().patch({ heightPanelOpen: true, gridPanelOpen: false }) }] : []),
          // 옆면 보기(소유자 요청 2026-12-21): 배치 모드만. 켜면 텐트 둘레 화살표, 고른 면은 「옆면」 시트
          ...(place ? [{ label: '옆면 보기', checked: sideOn, onSelect: () => toggleSideView(stores) }] : []),
          { label: '맞춤 보기', onSelect: () => fitToLayout(stores) },
          { label: measuring ? '거리 재기 끝내기' : '거리 재기', onSelect: () => (measuring ? endMeasuring(stores) : startMeasuring(stores)) },
          { label: '전체 백업(파일로 내려받기)', onSelect: () => downloadBackup() },
          { label: '파일 불러오기', onSelect: () => pickAndImport(stores) },
          { label: 'PNG로 저장', onSelect: () => stores.ui.getState().patch({ editorDialog: 'png' }) },
          { label: HELP_TITLE, onSelect: () => stores.ui.getState().patch({ editorDialog: 'help' }) },
          { label: CONTACT_LABEL, onSelect: () => openContact(stores) },
        ]}
      />
      <LayoutNameField className="shell-name--mobile" />
      <button
        type="button"
        className="shell-icon-btn"
        aria-label="실행 취소"
        disabled={!canUndo}
        onClick={() => stores.doc.getState().undo()}
      >
        <UndoIcon size={22} />
      </button>
    </header>
  )
}
