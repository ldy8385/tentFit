// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StoresProvider, createStores, type Stores } from '../../app/stores'
import { createLayout, type Item, type Tent } from '../../core/model'
import { itemFromPreset } from '../../core/ops/items'
import { PERSON_PRESETS } from '../../core/person'
import { SelectionSheet } from './SelectionSheet'

afterEach(cleanup)

const TENT: Tent = { name: '테스트 텐트', outer: { kind: 'rect', w: 600, h: 300 }, inners: [] }

function item(id: string, over: Partial<Item> = {}): Item {
  return {
    id,
    name: '롤테이블',
    shape: { kind: 'rect', w: 90, h: 60 },
    x: 0,
    y: 0,
    rotation: 0,
    color: 'green',
    category: 'TABLE',
    countsArea: true,
    ...over,
  }
}

function setup(items: Item[], selection: string[]): Stores {
  const layout = createLayout(TENT, { name: '배치', id: 'L1', now: '2026-10-08T00:00:00.000Z' })
  layout.items = items
  const stores = createStores(layout)
  stores.ui.getState().setSelection(selection)
  stores.ui.getState().patch({ mobileSheet: 'selection' })
  render(
    <StoresProvider stores={stores}>
      <SelectionSheet />
    </StoresProvider>,
  )
  return stores
}

function sheet(): HTMLElement {
  return screen.getByTestId('selection-sheet')
}

describe('SelectionSheet 1개', () => {
  it('제목은 이름, 요약 줄은 치수 · 회전, 버튼은 [90도][복제][삭제]', () => {
    setup([item('a')], ['a'])
    expect(screen.getByRole('heading', { name: '롤테이블' })).toBeTruthy()
    expect(screen.getByText('90×60cm · 회전 0°')).toBeTruthy()
    for (const name of ['90도', '복제', '삭제']) expect(screen.getByRole('button', { name })).toBeTruthy()
    expect(screen.queryByLabelText('가로')).toBeNull() // 접힌 상태
  })

  it('매트·의자 위에 있는 사람은 요약 줄에 얼마나 올라갔는지(소유자 요청 2026-12-22)', () => {
    const lying = { ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'lie')!, [0, 0]), id: 'p' }
    setup([item('m', { category: 'MAT', height: 9, shape: { kind: 'rect', w: 60, h: 190 } }), lying], ['p'])
    expect(screen.getByText('키 170cm · 회전 0° · 매트 위 +9cm')).toBeTruthy()
    cleanup()
    const sitting = { ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!, [0, 0]), id: 'p' }
    setup([item('c', { category: 'CHAIR' }), sitting], ['p'])
    expect(screen.getByText('키 170cm · 회전 0° · 의자에 앉음')).toBeTruthy()
  })

  it('×(이름 「선택 해제」, R14) = 선택 해제, 시트도 닫힘(mobileSheet none)', () => {
    const stores = setup([item('a')], ['a'])
    expect(screen.queryByRole('button', { name: '닫기' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '선택 해제' }))
    expect(stores.ui.getState().selection).toEqual([])
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(screen.queryByTestId('selection-sheet')).toBeNull()
    expect(stores.doc.getState().layout.items).toHaveLength(1)
  })

  it('[90도]는 요약 줄에 바로 반영된다', () => {
    const stores = setup([item('a')], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '90도' }))
    expect(stores.doc.getState().layout.items[0]?.rotation).toBe(90)
    expect(screen.getByText('90×60cm · 회전 90°')).toBeTruthy()
  })

  it('[복제]하면 복제본이 선택되어 제목이 바뀐다', () => {
    const stores = setup([item('a')], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '복제' }))
    const copy = stores.doc.getState().layout.items[1]
    expect(stores.ui.getState().selection).toEqual([copy?.id])
    expect(screen.getByRole('heading', { name: '롤테이블 2' })).toBeTruthy()
  })

  it('[삭제]하면 물건이 사라지고 선택이 비며 시트가 닫힌다', () => {
    const stores = setup([item('a')], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    expect(stores.doc.getState().layout.items).toHaveLength(0)
    expect(stores.ui.getState().selection).toEqual([])
    expect(stores.ui.getState().mobileSheet).toBe('none')
    expect(screen.queryByTestId('selection-sheet')).toBeNull()
  })

  it('펼치면 상세 속성(ItemFields compact)이 나오고 버튼은 겹치지 않는다', () => {
    setup([item('a')], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '펼치기' }))
    expect(sheet().getAttribute('data-expanded')).toBe('true')
    expect(screen.getByTestId('item-size').textContent).toBe('90×60 cm')
    expect(screen.getAllByRole('button', { name: '복제' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: '90도' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: '모양 편집' })).toHaveLength(1)
  })

})

describe('SelectionSheet 사람 모형(소유자 요청 2026-12-22)', () => {
  it('요약 줄은 키, 펼치면 키 입력', () => {
    setup([{ ...itemFromPreset(PERSON_PRESETS[0]!, [0, 0]), id: 'p' }], ['p'])
    expect(screen.getByText('키 170cm · 회전 0°')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /펼치기/ }))
    expect((screen.getByLabelText('키') as HTMLInputElement).value).toBe('170')
  })

  it('여러 개를 고르면 목록에도 키', () => {
    setup([{ ...itemFromPreset(PERSON_PRESETS[0]!, [0, 0]), id: 'p' }, item('a')], ['p', 'a'])
    fireEvent.click(screen.getByRole('button', { name: /펼치기/ }))
    expect(screen.getByText('키 170cm')).toBeTruthy()
    expect(screen.getByText('90×60')).toBeTruthy()
  })
})

describe('SelectionSheet 여러 개', () => {
  it("제목은 'N개 선택됨', 펼치면 선택 칩·회전 입력이고 크기 입력은 없다", () => {
    setup([item('a', { name: '자충매트 1' }), item('b', { name: '자충매트 2' })], ['a', 'b'])
    expect(screen.getByRole('heading', { name: '2개 선택됨' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '펼치기' }))
    expect(screen.getByRole('button', { name: '자충매트 1 선택에서 빼기' })).toBeTruthy()
    expect(screen.getByLabelText('회전')).toBeTruthy()
    expect(screen.queryByLabelText('가로')).toBeNull()
    expect(screen.getAllByRole('button', { name: '삭제' })).toHaveLength(1)
  })

  it('선택이 없으면 아무것도 그리지 않는다', () => {
    setup([item('a')], [])
    expect(screen.queryByTestId('selection-sheet')).toBeNull()
  })
})

describe('상하좌우로만 이동 토글(휴대폰, Shift 대신)', () => {
  it('[상하좌우] 버튼이 ui.axisLock을 켜고 끄며 눌림 상태를 보인다', () => {
    const a = item('a')
    const stores = setup([a], ['a'])
    const toggle = screen.getByRole('button', { name: '상하좌우로만 이동' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(toggle)
    expect(stores.ui.getState().axisLock).toBe(true)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(toggle)
    expect(stores.ui.getState().axisLock).toBe(false)
  })
})
