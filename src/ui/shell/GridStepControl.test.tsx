// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout } from '../../core/model'
import { CornerControls } from './GridStepControl'

afterEach(() => {
  cleanup()
  localStorage.removeItem('tentfit.gridStep')
  localStorage.removeItem('tentfit.segmentDims')
})

function setup(gridChip = true, segmentChip = false): Stores {
  const stores = createStores(createLayout({ name: 't', outer: { kind: 'rect', w: 600, h: 300 }, inners: [] }, { name: 'l' }))
  render(
    <StoresProvider stores={stores}>
      <CornerControls gridChip={gridChip} segmentChip={segmentChip} />
    </StoresProvider>,
  )
  return stores
}

describe('격자 간격 칩(소유자 요청 2026-10-15)', () => {
  it('「격자 10cm」를 누르면 간격 입력·빠른 선택, 굵은 선 안내', () => {
    const s = setup()
    fireEvent.click(screen.getByRole('button', { name: '격자 10cm' }))
    expect(screen.getByText('굵은 선은 100cm마다')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '1cm' }))
    expect(s.ui.getState().gridStep).toBe(1)
    expect(screen.getByRole('button', { name: '격자 1cm' })).toBeTruthy()
    expect(screen.getByText('굵은 선은 10cm마다')).toBeTruthy()
    const input = screen.getByLabelText('격자 간격')
    fireEvent.change(input, { target: { value: '250' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(s.ui.getState().gridStep).toBe(250)
  })

  it('칩 없이(휴대폰 편집 화면 = ☰ 메뉴에서 엶): 화면 상태로 열고 [닫기]로 닫음', () => {
    const s = setup(false)
    expect(screen.queryByRole('button', { name: /^격자 / })).toBeNull()
    act(() => s.ui.getState().patch({ gridPanelOpen: true }))
    fireEvent.click(screen.getByRole('button', { name: '50cm' }))
    expect(s.ui.getState().gridStep).toBe(50)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(s.ui.getState().gridPanelOpen).toBe(false)
    expect(screen.queryByText('굵은 선은 500cm마다')).toBeNull()
  })

  it('배경 이미지 칩도 같은 자리에', () => {
    setup()
    expect(screen.getByRole('button', { name: '배경 이미지' })).toBeTruthy()
  })
})

// 텐트 만들기 화면은 [보기] 메뉴가 없어 구간 치수를 칩으로 켭니다(소유자 2026-10-16: "텐트 만들기 화면에서 보고있어")
describe('구간 치수 칩', () => {
  it('켜고 끄며 이 브라우저에 기억(편집기 [보기] 메뉴와 같은 값)', () => {
    const s = setup(true, true)
    const chip = screen.getByRole('button', { name: '구간 치수' })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(s.ui.getState().segmentDims).toBe(true)
    expect(localStorage.getItem('tentfit.segmentDims')).toBe('true')
    expect(screen.getByRole('button', { name: '구간 치수' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(chip)
    expect(s.ui.getState().segmentDims).toBe(false)
  })

  it('편집기(메뉴가 있는 화면)에는 칩이 없음', () => {
    setup()
    expect(screen.queryByRole('button', { name: '구간 치수' })).toBeNull()
  })
})

describe('높이 칩·창(소유자 요청 2026-12-21)', () => {
  afterEach(() => {
    for (const k of ['tentfit.heightView', 'tentfit.heightLie', 'tentfit.heightSit']) localStorage.removeItem(k)
  })
  const addPole = (s: Stores) => act(() => void s.doc.getState().commit((d) => void (d.tent.poles = [{ id: 'q', kind: 'post', at: [0, 0], h: 120 }])))
  const panel = () => screen.getByRole('group', { name: '높이 보기 설정' })

  it('폴대가 생기면 「높이」 칩이 나오고, 누르면 격자처럼 창: 실시간 높이 보기·누울 수 있는 곳·앉을 수 있는 곳(따로 켜고 끔, 기억)·닫기', () => {
    const s = setup()
    expect(screen.queryByRole('button', { name: '높이' })).toBeNull()
    addPole(s)
    const chip = screen.getByRole('button', { name: '높이' })
    expect(chip.getAttribute('aria-expanded')).toBe('false')
    expect(chip.dataset.active).toBe('false')
    fireEvent.click(chip)
    expect(chip.getAttribute('aria-expanded')).toBe('true')
    const names = within(panel())
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(names).toEqual(['실시간 높이 보기', '누울 수 있는 곳(40cm 이상)', '앉을 수 있는 곳(90cm 이상)', '닫기'])
    const lie = within(panel()).getByRole('button', { name: '누울 수 있는 곳(40cm 이상)' })
    const sit = within(panel()).getByRole('button', { name: '앉을 수 있는 곳(90cm 이상)' })
    fireEvent.click(lie)
    expect(s.ui.getState()).toMatchObject({ heightLie: true, heightSit: false })
    expect(lie.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('tentfit.heightLie')).toBe('true')
    expect(chip.dataset.active).toBe('true')
    fireEvent.click(sit)
    fireEvent.click(lie)
    expect(s.ui.getState()).toMatchObject({ heightLie: false, heightSit: true })
    fireEvent.click(within(panel()).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('group', { name: '높이 보기 설정' })).toBeNull()
    expect(chip.dataset.active).toBe('true')
  })

  it('[실시간 높이 보기]: 창을 닫고 켜며, 끄는 법 안내 토스트(PC = 마우스를 올리면)', () => {
    const s = setup()
    addPole(s)
    fireEvent.click(screen.getByRole('button', { name: '높이' }))
    fireEvent.click(within(panel()).getByRole('button', { name: '실시간 높이 보기' }))
    expect(s.ui.getState()).toMatchObject({ heightProbe: true, heightPanelOpen: false })
    expect(s.ui.getState().toast?.text).toBe('캔버스에 마우스를 올리면 그 자리 높이가 나와요. 다른 곳을 누르면 꺼져요')
    expect(screen.getByRole('button', { name: '높이' }).dataset.active).toBe('true')
  })

  it('휴대폰 편집 화면(격자 칩 없음): 칩 없이 ☰ 「높이 보기」가 연 창만, 안내는 손가락으로 끌기', () => {
    const s = setup(false)
    addPole(s)
    expect(screen.queryByRole('button', { name: '높이' })).toBeNull()
    act(() => s.ui.getState().patch({ heightPanelOpen: true }))
    fireEvent.click(within(panel()).getByRole('button', { name: '실시간 높이 보기' }))
    expect(s.ui.getState().toast?.text).toBe('캔버스에 손가락을 대고 끌면 그 자리 높이가 나와요. 톡 누르면 꺼져요')
  })
})

describe('격자·높이 창은 하나만(겹치지 않게)', () => {
  it('높이 창을 열면 격자 창이 닫히고, 격자 창을 열면 높이 창이 닫힌다', () => {
    const s = setup()
    act(() => void s.doc.getState().commit((d) => void (d.tent.poles = [{ id: 'q', kind: 'post', at: [0, 0], h: 120 }])))
    fireEvent.click(screen.getByRole('button', { name: '격자 10cm' }))
    fireEvent.click(screen.getByRole('button', { name: '높이' }))
    expect(s.ui.getState()).toMatchObject({ heightPanelOpen: true, gridPanelOpen: false })
    fireEvent.click(screen.getByRole('button', { name: '격자 10cm' }))
    expect(s.ui.getState()).toMatchObject({ heightPanelOpen: false, gridPanelOpen: true })
  })
})

describe('「옆면 보기」 칩(소유자 요청 2026-12-21)', () => {
  it('PC 배치 모드에만: 누르면 켜고(눌림), 다시 누르면 끔', () => {
    const s = setup()
    const chip = screen.getByRole('button', { name: '옆면 보기' })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(s.ui.getState().sideView).toEqual({ face: null })
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(chip)
    expect(s.ui.getState().sideView).toBeNull()
    act(() => s.ui.getState().setMode('tent'))
    expect(screen.queryByRole('button', { name: '옆면 보기' })).toBeNull()
  })

  it('칩 없는 화면(휴대폰)에는 없음', () => {
    setup(false)
    expect(screen.queryByRole('button', { name: '옆면 보기' })).toBeNull()
  })
})
