// @vitest-environment happy-dom
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Tent } from '../../core/model'
import { addItem, makeItem } from '../../core/ops/items'
import { DesktopShell, TALL_QUERY } from './DesktopShell'
import { installFakeMatchMedia } from './fakeMatchMedia'

// 이웃 작업의 화면은 자리만 확인합니다(각자 테스트가 따로 있음). Board는 react-konva라 happy-dom에서 그리지 않습니다.
vi.mock('../../view/canvas/Board', () => ({ Board: () => <div data-testid="mock-board" /> }))
vi.mock('../library/LibraryPanel', () => ({
  LibraryPanel: (p: { onCollapse?: () => void }) => (
    <div data-testid="mock-library-panel">
      <h2>라이브러리</h2>
      <button type="button" onClick={p.onCollapse}>
        라이브러리 접기
      </button>
    </div>
  ),
}))
vi.mock('../panels/PropertiesPanel', () => ({ PropertiesPanel: () => <div data-testid="mock-properties" /> }))
vi.mock('../area/AreaSummary', () => ({ AreaSummary: () => <div data-testid="mock-area-summary" /> }))
vi.mock('../common/AdSlot', () => ({ AdSlot: (p: { small?: boolean }) => <div data-testid="mock-ad" data-small={p.small} /> }))
vi.mock('../area/WarningPanel', () => ({ WarningPanel: () => <div data-testid="mock-warning-panel" /> }))
vi.mock('../tent/TentEditor', () => ({
  TentEditor: (p: { variant: string }) => <div data-testid="mock-tent-editor" data-variant={p.variant} />,
}))
vi.mock('../library/NewShapeForm', () => ({
  NewShapeForm: (p: { onDone(): void; onCancel(): void }) => (
    <div data-testid="mock-new-shape">
      <button type="button" onClick={p.onDone}>
        추가 완료
      </button>
      <button type="button" onClick={p.onCancel}>
        폼 취소
      </button>
    </div>
  ),
}))

const TENT: Tent = { name: '시험 텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }

function renderShell(): { stores: Stores; itemId: string } {
  const item = makeItem({ name: '매트', shape: { kind: 'rect', w: 200, h: 60 }, color: 'blue', category: 'MAT', countsArea: true }, [0, 0])
  const stores = createStores(createLayout(TENT, { name: '배치' }))
  stores.doc.getState().commit((d) => addItem(d, item))
  render(
    <StoresProvider stores={stores}>
      <DesktopShell />
    </StoresProvider>,
  )
  return { stores, itemId: item.id }
}

describe('DesktopShell', () => {
  it('작은 광고는 오른쪽 맨 아래 면적 현황 다음 한 곳, 창이 낮으면 없음(소유자 결정 2026-12-30)', () => {
    const media = installFakeMatchMedia({ [TALL_QUERY]: true })
    renderShell()
    const ads = screen.getAllByTestId('mock-ad')
    expect(ads).toHaveLength(1)
    expect(ads[0]!.dataset.small).toBe('true')
    expect(ads[0]!.previousElementSibling).toBe(screen.getByTestId('mock-area-summary'))
    act(() => media.set(TALL_QUERY, false))
    expect(screen.queryByTestId('mock-ad')).toBeNull()
    media.restore()
  })

  it('상단 바·왼쪽 라이브러리·가운데 캔버스(canvas-host 안에 Board)·오른쪽 속성+면적 현황', () => {
    renderShell()
    expect(screen.getByTestId('top-bar')).toBeTruthy()
    expect(screen.getByTestId('mock-library-panel')).toBeTruthy()
    const host = screen.getByTestId('canvas-host')
    expect(host.classList.contains('canvas-host')).toBe(true)
    expect(within(host).getByTestId('mock-board')).toBeTruthy()
    expect(screen.getByTestId('canvas-overlay')).toBeTruthy()
    expect(within(screen.getByTestId('right-panel')).getByTestId('mock-properties')).toBeTruthy()
    expect(screen.getByTestId('mock-area-summary')).toBeTruthy()
  })

  it("desktopPanel 'newShape'면 새 도형 폼, 완료·취소하면 속성 패널로", () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().patch({ desktopPanel: 'newShape' }))
    expect(screen.getByTestId('mock-new-shape')).toBeTruthy()
    expect(screen.queryByTestId('mock-properties')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '추가 완료' }))
    expect(stores.ui.getState().desktopPanel).toBe('auto')
    act(() => stores.ui.getState().patch({ desktopPanel: 'newShape' }))
    fireEvent.click(screen.getByRole('button', { name: '폼 취소' }))
    expect(stores.ui.getState().desktopPanel).toBe('auto')
    expect(screen.getByTestId('mock-properties')).toBeTruthy()
  })

  it("desktopPanel 'warnings'면 경고 패널(제목 줄·×는 경고 패널 자신이 그림)", () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().patch({ desktopPanel: 'warnings' }))
    expect(within(screen.getByTestId('right-panel')).getByTestId('mock-warning-panel')).toBeTruthy()
    expect(screen.queryByTestId('mock-properties')).toBeNull()
    act(() => stores.ui.getState().patch({ desktopPanel: 'auto' }))
    expect(screen.getByTestId('mock-properties')).toBeTruthy()
  })

  it('텐트 편집 모드면 오른쪽 위 자리에 텐트 편집 패널, 배치 모드로 돌아오면 속성 패널(§4.1)', () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().setMode('tent'))
    const editor = within(screen.getByTestId('right-panel')).getByTestId('mock-tent-editor')
    expect(editor.dataset.variant).toBe('panel')
    expect(screen.queryByTestId('mock-properties')).toBeNull()
    act(() => stores.ui.getState().setMode('place'))
    expect(screen.queryByTestId('mock-tent-editor')).toBeNull()
    expect(screen.getByTestId('mock-properties')).toBeTruthy()
  })

  it('옆면 보기에서 면을 고르면 오른쪽 위 자리 맨 위에 옆면 보기, 속성 패널은 그 아래(2026-12-21)', () => {
    const { stores } = renderShell()
    expect(screen.queryByTestId('side-view-panel')).toBeNull()
    act(() => stores.ui.getState().patch({ sideView: { face: 'back' } }))
    const panel = screen.getByTestId('right-panel')
    const side = within(panel).getByTestId('side-view-panel')
    expect(side.compareDocumentPosition(within(panel).getByTestId('mock-properties')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(side).getByRole('button', { name: '닫기' }))
    expect(screen.queryByTestId('side-view-panel')).toBeNull()
  })

  it('텐트 편집 모드에서도 경고 패널을 열면 경고 패널이 먼저다', () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().setMode('tent'))
    act(() => stores.ui.getState().patch({ desktopPanel: 'warnings' }))
    expect(within(screen.getByTestId('right-panel')).getByTestId('mock-warning-panel')).toBeTruthy()
    expect(screen.queryByTestId('mock-tent-editor')).toBeNull()
    act(() => stores.ui.getState().patch({ desktopPanel: 'auto' }))
    expect(screen.getByTestId('mock-tent-editor')).toBeTruthy()
  })
})

describe('라이브러리 접기(2026-10-14)', () => {
  it('[‹]로 접으면 얇은 띠, [›]로 펼침, 이 브라우저에 기억', () => {
    window.localStorage.removeItem('tentfit.libraryCollapsed')
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: '라이브러리 접기' }))
    expect(screen.getByTestId('desktop-shell').getAttribute('data-lib-collapsed')).toBe('true')
    expect(screen.queryByRole('heading', { name: '라이브러리' })).toBeNull()
    expect(window.localStorage.getItem('tentfit.libraryCollapsed')).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: '라이브러리 펼치기' }))
    expect(screen.getByRole('heading', { name: '라이브러리' })).toBeTruthy()
    expect(window.localStorage.getItem('tentfit.libraryCollapsed')).toBe('0')
  })
})
