// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addPresetItem, duplicateSelected } from '../../app/actions'
import { duplicateAndSelect } from '../panels/commands'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Tent } from '../../core/model'
import { addItem, makeItem } from '../../core/ops/items'
import { AREA_NOTE } from '../area/AreaNote'
import { SHEET_BOUNDS_ATTR } from '../sheets/BottomSheet'
import { MobileShell, SUMMARY_CHIP_ZONE_PX } from './MobileShell'
import { selectionBBox } from './revealSelection'
import { tentTargetBBox } from '../../view/tentEdit'
import { worldToScreen } from '../../view/viewport'
import { FakeResizeObserver } from './fakeResizeObserver'

vi.mock('../../view/canvas/Board', () => ({ Board: () => <div data-testid="mock-board" /> }))
vi.mock('../sheets/SelectionSheet', () => ({ SelectionSheet: () => <div data-testid="mock-selection-sheet" /> }))
vi.mock('../library/LibrarySheet', () => ({ LibrarySheet: () => <div data-testid="mock-library-sheet" /> }))
vi.mock('../area/SummaryChip', () => ({ SummaryChip: () => <div data-testid="mock-summary-chip" /> }))
vi.mock('../area/AreaDetail', () => ({ AreaDetail: () => <div data-testid="mock-area-detail" /> }))
vi.mock('../area/WarningPanel', () => ({
  WarningPanel: (p: { inSheet?: boolean }) => <div data-testid="mock-warning-panel" data-in-sheet={String(p.inSheet === true)} />,
}))
vi.mock('../library/NewShapeForm', () => ({
  NewShapeForm: (p: { onDone(): void; onCancel(): void; inSheet?: boolean }) => (
    <button type="button" data-testid="mock-new-shape" data-in-sheet={String(p.inSheet === true)} onClick={p.onDone}>
      추가 완료
    </button>
  ),
}))
vi.mock('../tent/TentEditor', () => ({
  TentEditor: (p: { variant: string }) => <div data-testid="mock-tent-editor" data-variant={p.variant} />,
}))
// 시트 껍데기만 바꿉니다(SHEET_BOUNDS_ATTR 등 상수는 실제 값). ×의 이름은 closeLabel, 없으면 '시트 닫기'
vi.mock('../sheets/BottomSheet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../sheets/BottomSheet')>()),
  BottomSheet: (p: {
    title: string
    onClose(): void
    closeLabel?: string
    onToggleExpand?(): void
    children: ReactNode
    testId?: string
  }) => (
    <section data-testid={p.testId} data-expandable={String(p.onToggleExpand !== undefined)}>
      <h2>{p.title}</h2>
      <button type="button" aria-label={p.closeLabel ?? '시트 닫기'} onClick={p.onClose} />
      {p.children}
    </section>
  ),
}))

const STOOL = { id: 'items/stool', name: '스툴', category: 'CHAIR', shape: { kind: 'circle', d: 40 }, color: 'sky', countsArea: true } as const

const TENT: Tent = { name: '시험 텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }

/** 외곽 400×300, 이너 A 80×60 @(0,−100) → 화면 y 170~230, 이너 B 80×60 @(100,100) → 화면 y 370~430(보기 panY 300) */
const TENT_INNERS: Tent = {
  name: '이너 텐트',
  outer: { kind: 'rect', w: 400, h: 300 },
  outerTemplate: { kind: 'rect', w: 400, h: 300 },
  inners: [
    { id: 'A', name: '침실', shape: { kind: 'rect', w: 80, h: 60 }, x: 0, y: -100, rotation: 0 },
    { id: 'B', name: '이너 2', shape: { kind: 'rect', w: 80, h: 60 }, x: 100, y: 100, rotation: 0 },
  ],
}

beforeEach(() => {
  FakeResizeObserver.all = []
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderShell(tent: Tent = TENT): { stores: Stores; ids: string[]; unmount(): void } {
  const a = makeItem({ name: '매트', shape: { kind: 'rect', w: 200, h: 60 }, color: 'blue', category: 'MAT', countsArea: true }, [0, 0])
  const b = makeItem({ name: '의자', shape: { kind: 'rect', w: 50, h: 50 }, color: 'teal', category: 'CHAIR', countsArea: true }, [150, 100])
  const stores = createStores(createLayout(tent, { name: '배치' }))
  stores.doc.getState().commit((d) => {
    addItem(d, a)
    addItem(d, b)
  })
  stores.ui.getState().setSize({ width: 390, height: 650 })
  stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 300 })
  const view = render(
    <StoresProvider stores={stores}>
      <MobileShell />
    </StoresProvider>,
  )
  return { stores, ids: [a.id, b.id], unmount: view.unmount }
}

describe('MobileShell', () => {
  it('상단 바·캔버스(canvas-host 안에 Board)·요약 칩·툴바를 그리고, 처음에는 시트가 없다', () => {
    const { stores } = renderShell()
    expect(screen.getByTestId('mobile-top-bar')).toBeTruthy()
    expect(within(screen.getByTestId('canvas-host')).getByTestId('mock-board')).toBeTruthy()
    expect(screen.getByTestId('mock-summary-chip')).toBeTruthy()
    expect(screen.getByTestId('toolbar')).toBeTruthy()
    expect(screen.getByTestId('sheet-host').childElementCount).toBe(0)
    expect(stores.ui.getState().mobileSheet).toBe('none')
  })

  it('따라 하기 중: 누를 곳을 강조하고(옆면 보기를 켜면 ☰ 강조는 끝), 「배치 모드」 표시는 안내 줄에 자리를 내줌(소유자 요청 2026-12-22)', () => {
    const { stores } = renderShell()
    const guide = () => screen.getByTestId('mobile-shell').getAttribute('data-guide')
    const chip = () => screen.queryByText('배치 모드 · 텐트는 잠겨 있어요')
    expect(guide()).toBeNull()
    expect(chip()).toBeTruthy()
    act(() => stores.ui.getState().patch({ guide: 'side' }))
    expect(guide()).toBe('side')
    expect(chip()).toBeNull()
    act(() => stores.ui.getState().patch({ sideView: { face: null } }))
    expect(guide()).toBeNull()
  })

  it("선택이 생기면 mobileSheet='selection'이고 선택 시트가 열린다. 선택이 비면 닫힌다", () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[0]!]))
    expect(stores.ui.getState().mobileSheet).toBe('selection')
    expect(screen.getByTestId('mock-selection-sheet')).toBeTruthy()
    act(() => stores.ui.getState().clearSelection())
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(screen.queryByTestId('mock-selection-sheet')).toBeNull()
  })

  it('면적 시트에는 상세 아래에 바닥 면적 기준 참고용 안내', () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().patch({ mobileSheet: 'area' }))
    const sheet = screen.getByTestId('sheet-area')
    expect(within(sheet).getByTestId('mock-area-detail')).toBeTruthy()
    expect(within(sheet).getByText(AREA_NOTE)).toBeTruthy()
  })

  it('옆면 시트: 고른 면의 모습, ×로 닫으면 옆면 보기도 꺼짐(2026-12-21)', () => {
    const { stores } = renderShell()
    act(() => stores.ui.getState().patch({ sideView: { face: 'left' }, mobileSheet: 'side' }))
    const sheet = screen.getByTestId('sheet-side')
    expect(within(sheet).getByRole('img', { name: /^왼쪽에서 본 모습/ })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: '시트 닫기' }))
    expect(stores.ui.getState().sideView).toBeNull()
    expect(stores.ui.getState().mobileSheet).toBe('none')
  })

  it('선택이 있는 채로 면적 시트를 열면 유지되고, 닫으면 선택 시트로 돌아온다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[0]!]))
    act(() => stores.ui.getState().patch({ mobileSheet: 'area' }))
    expect(screen.getByTestId('mock-area-detail')).toBeTruthy()
    expect(stores.ui.getState().mobileSheet).toBe('area')
    fireEvent.click(screen.getByRole('button', { name: '시트 닫기' }))
    expect(stores.ui.getState().mobileSheet).toBe('selection')
  })

  it('경고 시트에서 다른 물건이 선택되면 선택 시트로 바뀐다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().patch({ mobileSheet: 'warnings' }))
    expect(within(screen.getByTestId('sheet-warnings')).getByTestId('mock-warning-panel').dataset.inSheet).toBe('true')
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    expect(stores.ui.getState().mobileSheet).toBe('selection')
  })

  it('라이브러리 시트 → 새 도형 시트, 새 도형 시트의 ×는 라이브러리 시트로', () => {
    const { stores } = renderShell()
    fireEvent.click(screen.getByRole('button', { name: '+물건' }))
    expect(screen.getByTestId('mock-library-sheet')).toBeTruthy()
    act(() => stores.ui.getState().patch({ mobileSheet: 'newShape' }))
    const sheet = screen.getByTestId('sheet-new-shape')
    expect(within(sheet).getByText('새 도형 만들기')).toBeTruthy()
    expect(within(sheet).getByTestId('mock-new-shape').dataset.inSheet).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '시트 닫기' }))
    expect(stores.ui.getState().mobileSheet).toBe('library')
  })

  it('시트 높이를 insets.bottom에 반영하고, 셸이 사라지면 0으로 돌린다', () => {
    const { stores, ids, unmount } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[0]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 280.4))
    expect(stores.ui.getState().insets.bottom).toBe(280)
    act(() => unmount())
    expect(stores.ui.getState().insets.bottom).toBe(0)
  })

  it('시트가 열리면 시트에 가린 선택 물건이 시트 위 영역에 보이도록 화면을 옮긴다', () => {
    const { stores, ids } = renderShell()
    // 의자(150,100) 50×50 → 화면 y 375~425. 시트 300px이면 보이는 영역 아래 끝은 650-300-16=334
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    const v = stores.ui.getState().view
    expect(v.zoom).toBe(1)
    expect(v.panY + 125).toBe(650 - 300 - 16)
  })

  it('요약 칩 아래에 가린 선택 물건은 칩 아래로 내린다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: -60 }))
    // 의자 y 75~125 → 화면 15~65. 위쪽 한계는 요약 칩 영역 56 + 여백 16 = 72
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 200))
    expect(stores.ui.getState().view.panY + 75).toBe(SUMMARY_CHIP_ZONE_PX + 16)
  })

  it('선택 시트가 아닌 시트(라이브러리)의 높이로는 화면을 옮기지 않는다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => stores.ui.getState().patch({ mobileSheet: 'library' }))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 600))
    expect(stores.ui.getState().view.panY).toBe(300)
  })

  it('리뷰 회귀: 캔버스를 누르고 있는 동안 열린 시트로는 화면을 옮기지 않고, 손을 떼면 옮긴다', () => {
    const { stores, ids } = renderShell()
    // 선택 안 된 물건을 누르는 순간 선택 시트가 열립니다. 이때 화면이 옮겨지면 그 이동량이 끌기에 섞입니다.
    act(() => stores.ui.getState().setCanvasPressed(true))
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    expect(stores.ui.getState().view.panY).toBe(300)
    act(() => stores.ui.getState().setCanvasPressed(false))
    expect(stores.ui.getState().view.panY + 125).toBe(650 - 300 - 16)
  })

  it('리뷰 회귀: 시트 높이가 그대로면 손을 뗄 때 화면을 다시 옮기지 않는다(사용자가 옮긴 화면 유지)', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    act(() => stores.ui.getState().setCanvasPressed(true))
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 300 }))
    act(() => stores.ui.getState().setCanvasPressed(false))
    expect(stores.ui.getState().view.panY).toBe(300)
  })

  it('리뷰 회귀: 시트 위에 요약 칩까지 뺀 영역이 남지 않으면 칩 영역을 빼지 않고 보인다', () => {
    const { stores, ids } = renderShell()
    // 시트 570px → 칩까지 빼면 72~64(없음). 칩을 빼지 않으면 16~64(48px)라 의자(50px)를 가운데에 맞춥니다.
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 570))
    expect(stores.ui.getState().view.panY + 100).toBe((16 + 64) / 2)
  })

  it('재검증 회귀: 라이브러리 시트와 선택 시트 높이가 같아도(낮은 화면에서 둘 다 45dvh) 추가한 물건을 시트 위로 옮긴다', () => {
    const { stores } = renderShell()
    const host = screen.getByTestId('sheet-host')
    act(() => stores.ui.getState().patch({ mobileSheet: 'library' }))
    act(() => FakeResizeObserver.resize(host, 400))
    // 카드를 누른 것처럼: 추가(가운데에 놓음) + 선택 시트로 바꿈. 시트 높이는 400 그대로
    act(() => {
      addPresetItem(stores, STOOL)
      stores.ui.getState().patch({ mobileSheet: 'selection' })
    })
    act(() => FakeResizeObserver.resize(host, 400))
    const ui = stores.ui.getState()
    const box = selectionBBox(stores.doc.getState().layout, ui.selection)!
    expect(worldToScreen(ui.view, [box.maxX, box.maxY])[1]).toBeLessThanOrEqual(650 - 400 - 16 + 1e-9)
  })

  it('재검증 회귀: 복제한 물건도 시트 높이가 그대로면 시트 위로 옮긴다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    // 의자를 시트 위 끝에 붙여 두고 복제하면 복제본(+20,+20)이 시트 뒤로 갑니다.
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 650 - 300 - 16 - 125 }))
    act(() => {
      duplicateSelected(stores)
    })
    const ui = stores.ui.getState()
    const box = selectionBBox(stores.doc.getState().layout, ui.selection)!
    expect(worldToScreen(ui.view, [box.maxX, box.maxY])[1]).toBeLessThanOrEqual(650 - 300 - 16 + 1e-9)
  })

  it('재검증 회귀: 선택 시트의 [복제] 경로(duplicateAndSelect)도 복제본을 시트 위로 옮긴다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 650 - 300 - 16 - 125 }))
    act(() => {
      duplicateAndSelect(stores, [ids[1]!])
    })
    const ui = stores.ui.getState()
    const box = selectionBBox(stores.doc.getState().layout, ui.selection)!
    expect(worldToScreen(ui.view, [box.maxX, box.maxY])[1]).toBeLessThanOrEqual(650 - 300 - 16 + 1e-9)
  })

  it('재검증 회귀: 펼친 라이브러리 시트(473)에서 추가해도 바뀌기 전 시트 높이로 화면을 옮기지 않는다', () => {
    const { stores } = renderShell()
    const host = screen.getByTestId('sheet-host')
    act(() => stores.ui.getState().patch({ mobileSheet: 'library' }))
    act(() => FakeResizeObserver.resize(host, 473))
    act(() => stores.ui.getState().setView({ zoom: 0.4, panX: 195, panY: 220 })) // 텐트와 그 아래가 다 보이는 배율
    const before = stores.ui.getState().view
    // 선택 시트로 바뀐 커밋에서 잰 새 높이(ResizeObserver는 그다음에 알림)
    host.getBoundingClientRect = () => ({ height: 150 }) as DOMRect
    act(() => {
      addPresetItem(stores, STOOL)
      stores.ui.getState().patch({ mobileSheet: 'selection' })
    })
    act(() => FakeResizeObserver.resize(host, 150))
    // 새 물건이 선택 시트(150) 위에 이미 보입니다.
    expect(stores.ui.getState().view).toEqual(before)
    expect(stores.ui.getState().insets.bottom).toBe(150)
  })

  it('3차 재검증: 라이브러리·면적 시트가 열린 채 단축키로 복제해도 바뀌기 전 시트 높이로 화면을 옮기지 않는다', () => {
    for (const other of ['library', 'area'] as const) {
      const { stores, ids, unmount } = renderShell()
      const host = screen.getByTestId('sheet-host')
      act(() => stores.ui.getState().setSelection([ids[0]!]))
      act(() => stores.ui.getState().patch({ mobileSheet: other }))
      act(() => FakeResizeObserver.resize(host, 473))
      const before = stores.ui.getState().view
      host.getBoundingClientRect = () => ({ height: 150 }) as DOMRect
      act(() => {
        duplicateSelected(stores)
      })
      act(() => FakeResizeObserver.resize(host, 150))
      expect(stores.ui.getState().mobileSheet).toBe('selection')
      expect(stores.ui.getState().view).toEqual(before)
      unmount()
    }
  })

  it('3차 재검증: 면적 시트에서 선택 시트로 돌아오면(높이가 같아도) 시트에 가린 선택 물건을 다시 보이게 옮긴다', () => {
    const { stores, ids } = renderShell()
    const host = screen.getByTestId('sheet-host')
    // 두 시트 모두 300px(레이아웃 효과가 재는 값)
    host.getBoundingClientRect = () => ({ height: 300 }) as DOMRect
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(host, 300))
    act(() => stores.ui.getState().patch({ mobileSheet: 'area' }))
    // 면적 시트를 보는 동안 의자(화면 y 375~425)를 시트 밑으로 옮겨 둡니다.
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 300 }))
    act(() => stores.ui.getState().patch({ mobileSheet: 'selection' }))
    expect(stores.ui.getState().view.panY + 125).toBe(650 - 300 - 16)
  })

  it('끌기 중(제스처)에는 화면을 옮기지 않는다', () => {
    const { stores, ids } = renderShell()
    act(() => stores.doc.getState().beginGesture())
    act(() => stores.ui.getState().setSelection([ids[1]!]))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    expect(stores.ui.getState().view.panY).toBe(300)
  })
})

describe('MobileShell 텐트 시트(§4.4-3)', () => {
  /** 텐트 편집 모드로 바꾸고 대상을 고릅니다(캔버스 탭과 같은 결과). */
  function tentMode(stores: Stores, target: 'outer' | string | null): void {
    act(() => {
      stores.ui.getState().setMode('tent')
      if (target !== null) stores.ui.getState().selectTentTarget(target === 'outer' ? 'outer' : { innerId: target })
    })
  }

  it('캔버스 영역(main)에 시트 경계 표시가 있다(키보드 시트 높이 기준, 보류 Minor #13)', () => {
    renderShell()
    expect(screen.getByRole('main').hasAttribute(SHEET_BOUNDS_ATTR)).toBe(true)
  })

  it("텐트 편집 모드에서 대상이 생기면 mobileSheet='tent'(제목 = 대상 이름, 펼치기 있음), 대상이 없어지면 닫힌다", () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, null)
    expect(stores.ui.getState().mobileSheet).toBe('none')
    act(() => stores.ui.getState().selectTentTarget({ innerId: 'A' }))
    expect(stores.ui.getState().mobileSheet).toBe('tent')
    const sheet = screen.getByTestId('sheet-tent')
    expect(within(sheet).getByRole('heading', { name: '침실' })).toBeTruthy()
    expect(sheet.dataset.expandable).toBe('true')
    expect(within(sheet).getByTestId('mock-tent-editor').dataset.variant).toBe('sheet')
    act(() => stores.ui.getState().selectTentTarget('outer'))
    expect(within(screen.getByTestId('sheet-tent')).getByRole('heading', { name: '외곽' })).toBeTruthy()
    act(() => stores.ui.getState().selectTentTarget(null))
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(screen.queryByTestId('sheet-tent')).toBeNull()
  })

  it('Plan 4.1: 그리는 중에는 텐트 시트를 닫고(캔버스를 넓게), 그리기가 끝나 대상이 있으면 다시 연다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    expect(stores.ui.getState().mobileSheet).toBe('tent')
    act(() => stores.ui.getState().startDrawing({ innerId: 'A' }))
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(screen.queryByTestId('sheet-tent')).toBeNull()
    act(() => stores.ui.getState().endDrawing())
    expect(stores.ui.getState().mobileSheet).toBe('tent')
  })

  it('R14: 텐트 시트 ×(이름 「선택 해제」)는 대상을 해제하고 시트를 닫는다(모드는 그대로)', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    fireEvent.click(screen.getByRole('button', { name: '선택 해제' }))
    expect(stores.ui.getState().tentTarget).toBeNull()
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(stores.ui.getState().mode).toBe('tent')
  })

  it('면적 시트가 열린 채 다른 대상을 고르면 텐트 시트로 바뀌고, 면적 시트를 닫으면 텐트 시트로 돌아온다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    act(() => stores.ui.getState().patch({ mobileSheet: 'area' }))
    fireEvent.click(screen.getByRole('button', { name: '시트 닫기' }))
    expect(stores.ui.getState().mobileSheet).toBe('tent')
    act(() => stores.ui.getState().patch({ mobileSheet: 'area' }))
    act(() => stores.ui.getState().selectTentTarget({ innerId: 'B' }))
    expect(stores.ui.getState().mobileSheet).toBe('tent')
  })

  it('폴대(소유자 요청 2026-12-21): 찍는 동안·고른 동안에도 텐트 시트를 열어 두고(제목 「폴대」), ×는 찍기·고르기를 풀고 닫는다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    act(() => stores.ui.getState().startPolePlacing('arch'))
    expect(stores.ui.getState().mobileSheet).toBe('tent')
    expect(within(screen.getByTestId('sheet-tent')).getByRole('heading', { name: '폴대' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '선택 해제' }))
    expect(stores.ui.getState()).toMatchObject({ polePlacing: null, mobileSheet: 'none' })
    act(() => {
      stores.doc.getState().commit((d) => void (d.tent.poles = [{ id: 'q', kind: 'post', at: [0, 0], h: 120 }]))
      stores.ui.getState().selectPole('q')
    })
    expect(stores.ui.getState().mobileSheet).toBe('tent')
    fireEvent.click(screen.getByRole('button', { name: '선택 해제' }))
    expect(stores.ui.getState()).toMatchObject({ poleId: null, mobileSheet: 'none' })
  })

  it('배치 모드로 돌아가면 텐트 시트가 닫힌다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    act(() => stores.ui.getState().setMode('place'))
    expect(stores.ui.getState().mobileSheet).toBe('none')
  })

  it('텐트 시트가 열리면 시트에 가린 대상(이너)을 시트 위 영역에 보이게 옮긴다', () => {
    const { stores } = renderShell(TENT_INNERS)
    // 이너 B 화면 y 370~430, 시트 300px이면 보이는 영역 아래 끝은 650−300−16 = 334
    tentMode(stores, 'B')
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    const ui = stores.ui.getState()
    expect(ui.view.zoom).toBe(1)
    const box = tentTargetBBox(stores.doc.getState().layout, { innerId: 'B' })!
    expect(worldToScreen(ui.view, [box.maxX, box.maxY])[1]).toBe(650 - 300 - 16)
  })

  it('작업 간 상호작용: 캔버스를 누르고 있는 동안 열린 텐트 시트로는 화면을 옮기지 않고, 손을 떼면 옮긴다', () => {
    const { stores } = renderShell(TENT_INNERS)
    act(() => stores.ui.getState().setMode('tent'))
    // 선택 안 된 이너를 누르는 순간 대상이 바뀌고 텐트 시트가 열립니다. 이때 화면이 옮겨지면 이너 끌기에 이동량이 섞입니다.
    act(() => stores.ui.getState().setCanvasPressed(true))
    act(() => stores.ui.getState().selectTentTarget({ innerId: 'B' }))
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    expect(stores.ui.getState().view.panY).toBe(300)
    act(() => stores.ui.getState().setCanvasPressed(false))
    expect(stores.ui.getState().view.panY + 130).toBe(650 - 300 - 16)
  })

  it('시트 높이가 같아도 대상이 바뀌면(이너 A → 가려진 이너 B) 새 대상을 보이게 옮긴다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'A')
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    expect(stores.ui.getState().view.panY).toBe(300) // 이너 A(화면 y 170~230)는 이미 보임
    act(() => stores.ui.getState().selectTentTarget({ innerId: 'B' }))
    expect(stores.ui.getState().view.panY + 130).toBe(650 - 300 - 16)
  })

  it('시트 높이·대상이 그대로면 사용자가 옮긴 화면을 다시 옮기지 않는다', () => {
    const { stores } = renderShell(TENT_INNERS)
    tentMode(stores, 'B')
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    act(() => stores.ui.getState().setCanvasPressed(true))
    act(() => stores.ui.getState().setView({ zoom: 1, panX: 195, panY: 300 }))
    act(() => stores.ui.getState().setCanvasPressed(false))
    expect(stores.ui.getState().view.panY).toBe(300)
  })

  it('끌기 중(제스처)에는 텐트 시트로 화면을 옮기지 않는다', () => {
    const { stores } = renderShell(TENT_INNERS)
    act(() => stores.doc.getState().beginGesture())
    tentMode(stores, 'B')
    act(() => FakeResizeObserver.resize(screen.getByTestId('sheet-host'), 300))
    expect(stores.ui.getState().view.panY).toBe(300)
  })
})
