// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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

describe('높이 칩(소유자 요청 2026-12-21)', () => {
  afterEach(() => localStorage.removeItem('tentfit.heightView'))

  it('폴대가 없으면 칩이 없고, 폴대가 생기면 「높이」 칩으로 높이 보기를 켜고 끈다(기억함)', () => {
    const s = setup()
    expect(screen.queryByRole('button', { name: '높이' })).toBeNull()
    act(() => s.doc.getState().commit((d) => void (d.tent.poles = [{ id: 'q', kind: 'post', at: [0, 0], h: 120 }])))
    const chip = screen.getByRole('button', { name: '높이' })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(s.ui.getState().heightView).toBe(true)
    expect(localStorage.getItem('tentfit.heightView')).toBe('true')
    expect(screen.getByRole('button', { name: '높이' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('휴대폰 편집 화면(격자 칩 없음)에는 칩을 두지 않는다(☰ 메뉴의 「높이 보기」로)', () => {
    const s = setup(false)
    act(() => s.doc.getState().commit((d) => void (d.tent.poles = [{ id: 'q', kind: 'post', at: [0, 0], h: 120 }])))
    expect(screen.queryByRole('button', { name: '높이' })).toBeNull()
  })
})
