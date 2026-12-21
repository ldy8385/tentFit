// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Layout, type Tent } from '../../core/model'
import { SwapTentDialog } from '../tent/SwapTentDialog'
import { CanvasOverlay, MODE_CHIP_COLLAPSE_MS } from './CanvasOverlay'

// 텐트 바꾸기 대화상자가 열리면 목록을 불러옵니다. 이 파일은 "열렸는지"만 보므로 끝나지 않는 Promise로 둡니다.
vi.mock('../../app/tentCatalog', () => ({ loadTentCatalog: () => new Promise(() => {}) }))

const TENT: Tent = { name: '시험 텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }
const PLACE_TEXT = '배치 모드 · 텐트는 잠겨 있어요'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function renderOverlay(variant: 'desktop' | 'mobile', layout: Layout = createLayout(TENT, { name: '배치' })): Stores {
  const stores = createStores(layout)
  stores.ui.getState().setSize({ width: 800, height: 600 })
  stores.ui.getState().setView({ zoom: 1.2, panX: 0, panY: 0 })
  render(
    <StoresProvider stores={stores}>
      <CanvasOverlay variant={variant} />
      {/* 앱에서는 셸 밖(App의 EditorShell)에 있습니다 */}
      <SwapTentDialog />
    </StoresProvider>,
  )
  return stores
}

describe('CanvasOverlay — 빈 안내 카드 없음(소유자 요청 2026-12-21)', () => {
  it('물건이 0개여도 「아직 놓은 물건이 없어요」 안내 창을 띄우지 않는다(PC·휴대폰)', () => {
    for (const variant of ['desktop', 'mobile'] as const) {
      renderOverlay(variant)
      expect(screen.queryByText('아직 놓은 물건이 없어요')).toBeNull()
      expect(screen.queryByTestId('empty-card')).toBeNull()
      cleanup()
    }
  })
})

describe('CanvasOverlay — PC', () => {
  it('모드 안내 칩 문구를 보여 주고 접지 않는다', () => {
    vi.useFakeTimers()
    renderOverlay('desktop')
    expect(screen.getByText(PLACE_TEXT)).toBeTruthy()
    act(() => vi.advanceTimersByTime(MODE_CHIP_COLLAPSE_MS * 2))
    expect(screen.getByText(PLACE_TEXT)).toBeTruthy()
  })

  it('확대·축소·맞춤 보기 버튼(44px 묶음)이 보기를 바꾼다', () => {
    const stores = renderOverlay('desktop')
    fireEvent.click(screen.getByRole('button', { name: '확대' }))
    expect(stores.ui.getState().view.zoom).toBeCloseTo(1.5, 10)
    fireEvent.click(screen.getByRole('button', { name: '축소' }))
    expect(stores.ui.getState().view.zoom).toBeCloseTo(1.2, 10)
    fireEvent.click(screen.getByRole('button', { name: '맞춤 보기' }))
    expect(stores.ui.getState().view.zoom).not.toBeCloseTo(1.2, 3)
  })

  it('배율 끝에서는 확대(20)·축소(0.1) 버튼을 막는다', () => {
    const stores = renderOverlay('desktop')
    act(() => stores.ui.getState().setView({ zoom: 20, panX: 0, panY: 0 }))
    expect((screen.getByRole('button', { name: '확대' }) as HTMLButtonElement).disabled).toBe(true)
    act(() => stores.ui.getState().setView({ zoom: 0.1, panX: 0, panY: 0 }))
    expect((screen.getByRole('button', { name: '축소' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('축척 막대: 0·50·100cm, 끝 눈금에만 단위', () => {
    renderOverlay('desktop')
    const bar = screen.getByTestId('scale-bar')
    expect(Array.from(bar.querySelectorAll('.shell-scalebar__tick'), (el) => el.textContent)).toEqual(['0', '50', '100cm'])
    expect(bar.style.width).toBe('120px')
  })
})

describe('CanvasOverlay — 토스트', () => {
  it('ui.toast를 보여 주고 2500ms 뒤 지운다(dismissToast)', () => {
    vi.useFakeTimers()
    const stores = renderOverlay('desktop')
    act(() => stores.ui.getState().showToast('빈 공간이 부족해요'))
    expect(screen.getByText('빈 공간이 부족해요')).toBeTruthy()
    act(() => vi.advanceTimersByTime(2499))
    expect(screen.getByText('빈 공간이 부족해요')).toBeTruthy()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.queryByText('빈 공간이 부족해요')).toBeNull()
    expect(stores.ui.getState().toast).toBeNull()
  })

  it('모바일에서도 같은 자리에 토스트를 그린다', () => {
    const stores = renderOverlay('mobile')
    act(() => stores.ui.getState().showToast('빈 공간이 부족해요'))
    expect(screen.getByText('빈 공간이 부족해요')).toBeTruthy()
  })
})

describe('CanvasOverlay — 모바일', () => {
  it('모드 안내 칩은 3초 뒤 접히고(요약 칩을 가리지 않음), 누르면 다시 펼쳐진다', () => {
    vi.useFakeTimers()
    renderOverlay('mobile')
    expect(screen.getByText(PLACE_TEXT)).toBeTruthy()
    act(() => vi.advanceTimersByTime(MODE_CHIP_COLLAPSE_MS - 1))
    expect(screen.getByText(PLACE_TEXT)).toBeTruthy()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.queryByText(PLACE_TEXT)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: PLACE_TEXT }))
    expect(screen.getByText(PLACE_TEXT)).toBeTruthy()
  })

  it('확대·축소 버튼은 PC에만 있다(모바일은 핀치·메뉴의 맞춤 보기)', () => {
    renderOverlay('mobile')
    expect(screen.queryByRole('button', { name: '확대' })).toBeNull()
    expect(screen.queryByRole('button', { name: '맞춤 보기' })).toBeNull()
  })

  it('아래 컨트롤은 시트 높이만큼 올라간다(insets.bottom → CSS 변수)', () => {
    const stores = renderOverlay('mobile')
    act(() => stores.ui.getState().setInsets({ top: 0, bottom: 280 }))
    expect(screen.getByTestId('canvas-overlay').style.getPropertyValue('--overlay-bottom')).toBe('280px')
  })
})

describe('CanvasOverlay — 그리기 막대(Plan 4.1 §3)', () => {
  it('PC는 그리는 중 캔버스 위에 안내와 [점 되돌리기]·[그리기 완료]·[그리기 취소]', () => {
    const stores = renderOverlay('desktop')
    expect(screen.queryByRole('toolbar', { name: '그리기' })).toBeNull()
    act(() => {
      stores.ui.getState().setMode('tent')
      stores.ui.getState().startDrawing('newInner')
    })
    const bar = screen.getByRole('toolbar', { name: '그리기' })
    expect(within(bar).getByText('점을 찍어 그리세요 · 첫 점을 누르면 닫혀요')).toBeTruthy()
    expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      '점 되돌리기',
      '그리기 완료',
      '그리기 취소',
    ])
    fireEvent.click(within(bar).getByRole('button', { name: '그리기 취소' }))
    expect(stores.ui.getState().drawing).toBeNull()
  })

  it('최종 리뷰: PC 그리는 중에는 모드 칩을 숨겨 그리기 막대와 겹치지 않는다', () => {
    const stores = renderOverlay('desktop')
    act(() => stores.ui.getState().setMode('tent'))
    expect(screen.getByText('텐트 편집 · 물건은 잠겨 있어요')).toBeTruthy()
    act(() => stores.ui.getState().startDrawing('newInner'))
    expect(screen.queryByText('텐트 편집 · 물건은 잠겨 있어요')).toBeNull()
  })

  it('휴대폰은 막대 대신 툴바가 같은 버튼을 가진다(여기에는 막대 없음)', () => {
    const stores = renderOverlay('mobile')
    act(() => {
      stores.ui.getState().setMode('tent')
      stores.ui.getState().startDrawing('newInner')
    })
    expect(screen.queryByRole('toolbar', { name: '그리기' })).toBeNull()
  })
})
