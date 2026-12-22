// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StoresProvider, createStores, type Stores } from '../../app/stores'
import { createLayout, type Item, type Tent } from '../../core/model'
import { itemFromPreset, moveItems } from '../../core/ops/items'
import { PERSON_PRESETS, personShape } from '../../core/person'
import { PropertiesPanel } from './PropertiesPanel'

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
  render(
    <StoresProvider stores={stores}>
      <PropertiesPanel />
    </StoresProvider>,
  )
  return stores
}

function docItem(stores: Stores, id: string): Item | undefined {
  return stores.doc.getState().layout.items.find((it) => it.id === id)
}

function input(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement
}

function typeAndEnter(label: string, text: string): void {
  const el = input(label)
  act(() => el.focus())
  fireEvent.change(el, { target: { value: text } })
  fireEvent.keyDown(el, { key: 'Enter' })
}

describe('PropertiesPanel 빈 상태', () => {
  it('선택이 없으면 빈 안내만 보인다', () => {
    setup([item('a')], [])
    expect(screen.getByText(/^캔버스에서 물건을 선택하면/)).toBeTruthy()
    expect(screen.queryByLabelText('이름')).toBeNull()
  })
})

describe('ItemFields 크기(배치 모드 = 이동·회전만, 2026-10-15)', () => {
  it('크기는 읽기 전용 글자, 크기·모서리 칸은 없고 [모양 편집]이 그 물건의 모양 편집 화면을 엶', () => {
    const stores = setup([item('a')], ['a'])
    expect(screen.getByRole('heading', { name: '선택한 물건' })).toBeTruthy()
    expect(screen.getByTestId('item-size').textContent).toBe('90×60 cm')
    expect(screen.queryByLabelText('가로')).toBeNull()
    expect(screen.queryByLabelText('모서리 둥글기')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '모양 편집' }))
    expect(stores.ui.getState().itemMaker).toEqual({ editId: 'a' })
  })

  it('높이는 배치 화면에서도 고침(소유자 요청 2026-12-21): 값이 없으면 분류 기본값(테이블 30)을 보이고, 넣으면 그 값·되돌리기 한 번', () => {
    const stores = setup([item('a', { category: 'TABLE' })], ['a'])
    expect(input('높이').value).toBe('30')
    expect(screen.queryByTestId('item-height')).toBeNull()
    typeAndEnter('높이', '42')
    expect(stores.doc.getState().layout.items[0]?.height).toBe(42)
    expect(input('높이').value).toBe('42')
    act(() => stores.doc.getState().undo())
    expect(stores.doc.getState().layout.items[0]?.height).toBeUndefined()
  })

  it('높이 값이 있으면 그 값, 같은 값을 넣으면 바꾸지 않음', () => {
    const stores = setup([item('b', { category: 'TABLE', height: 42 })], ['b'])
    expect(input('높이').value).toBe('42')
    const before = stores.doc.getState().layout
    typeAndEnter('높이', '42')
    expect(stores.doc.getState().layout).toBe(before)
  })

  it('원은 지름으로 보임', () => {
    setup([item('a', { name: '스툴', shape: { kind: 'circle', d: 35 } })], ['a'])
    expect(screen.getByTestId('item-size').textContent).toBe('⌀35 cm')
    expect(screen.queryByLabelText('지름')).toBeNull()
  })
})

describe('ItemFields 회전', () => {
  it('400을 넣으면 40으로 정규화한다(위치는 그대로)', () => {
    const stores = setup([item('a', { x: 30, y: -20 })], ['a'])
    typeAndEnter('회전', '400')
    expect(docItem(stores, 'a')).toMatchObject({ rotation: 40, x: 30, y: -20 })
    expect(input('회전').value).toBe('40')
  })

  it('[90도] 두 번이면 180, 피벗은 그 물건의 원점', () => {
    const stores = setup([item('a', { x: 30, y: -20 })], ['a'])
    const btn = screen.getByRole('button', { name: '90도' })
    fireEvent.click(btn)
    fireEvent.click(btn)
    expect(docItem(stores, 'a')).toMatchObject({ rotation: 180, x: 30, y: -20 })
    expect(input('회전').value).toBe('180')
  })
})

describe('ItemFields 이름·색·카테고리·점유 면적', () => {
  it('이름을 바꾸면 번호 없이 그대로 저장되고 실행 취소 1칸', () => {
    const stores = setup([item('a'), item('b', { name: '캠핑의자' })], ['a'])
    typeAndEnter('이름', '캠핑의자')
    expect(docItem(stores, 'a')?.name).toBe('캠핑의자')
    act(() => {
      stores.doc.getState().undo()
    })
    expect(docItem(stores, 'a')?.name).toBe('롤테이블')
  })

  it('색 견본 8개(44px 누름), 누르면 그 색이 되고 선택 표시가 옮겨 간다', () => {
    const stores = setup([item('a')], ['a'])
    const group = screen.getByRole('group', { name: '색' })
    const swatches = group.querySelectorAll('button')
    expect([...swatches].map((b) => b.getAttribute('aria-label'))).toEqual([
      '파랑',
      '청록',
      '초록',
      '보라',
      '분홍',
      '회색',
      '하늘',
      '갈색',
    ])
    expect(screen.getByRole('button', { name: '초록' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '하늘' }))
    expect(docItem(stores, 'a')?.color).toBe('sky')
    expect(screen.getByRole('button', { name: '하늘' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '초록' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('카테고리 select는 바꾸는 즉시 반영하고 글자는 16px', () => {
    const stores = setup([item('a')], ['a'])
    const select = screen.getByLabelText('카테고리') as HTMLSelectElement
    expect(select.style.fontSize).toBe('16px')
    expect([...select.options].map((o) => o.textContent)).toEqual(['매트', '야전침대', '의자', '테이블', '수납·가구', '난로', '깔개', '기타'])
    fireEvent.change(select, { target: { value: 'FURNITURE' } })
    expect(docItem(stores, 'a')?.category).toBe('FURNITURE')
  })

  it("'점유 면적에 포함' 토글", () => {
    const stores = setup([item('a')], ['a'])
    const toggle = screen.getByRole('switch', { name: '점유 면적에 포함' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    fireEvent.click(toggle)
    expect(docItem(stores, 'a')?.countsArea).toBe(false)
  })
})

describe('ItemFields 복제·삭제', () => {
  it('[복제]하면 (+20,+20)에 번호 붙은 복제본이 생기고 그것이 선택된다', () => {
    const stores = setup([item('a', { x: 10, y: 10 })], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '복제' }))
    const items = stores.doc.getState().layout.items
    expect(items).toHaveLength(2)
    const copy = items[1]
    expect(copy).toMatchObject({ name: '롤테이블 2', x: 30, y: 30 })
    expect(stores.ui.getState().selection).toEqual([copy?.id])
    expect(input('이름').value).toBe('롤테이블 2')
  })

  it('[삭제]하면 물건이 사라지고 선택이 비며 빈 안내로 바뀐다', () => {
    const stores = setup([item('a')], ['a'])
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    expect(stores.doc.getState().layout.items).toHaveLength(0)
    expect(stores.ui.getState().selection).toEqual([])
    expect(screen.getByText(/^캔버스에서 물건을 선택하면/)).toBeTruthy()
  })
})

describe('Review Focus 2: 입력 중 다른 물건을 고름', () => {
  it('회전을 고치다 선택이 b로 바뀐 뒤 blur돼도 값은 a에 들어가고, 칸은 b의 값을 보여 준다', () => {
    const stores = setup([item('a'), item('b', { name: '자충매트', rotation: 30 })], ['a'])
    const el = input('회전')
    act(() => el.focus())
    fireEvent.change(el, { target: { value: '45' } })
    act(() => stores.ui.getState().setSelection(['b']))
    act(() => el.blur())
    expect(docItem(stores, 'a')?.rotation).toBe(45)
    expect(docItem(stores, 'b')?.rotation).toBe(30)
    expect(input('회전').value).toBe('30')
    expect(input('이름').value).toBe('자충매트')
  })
})

describe('사람 모형(소유자 요청 2026-12-22)', () => {
  const sitting = (): Item => ({ ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!, [10, 20]), id: 'p' })

  it('키를 넣으면 모양·높이가 바뀌고 크기 줄에 보인다(한 번에 되돌리기)', () => {
    const stores = setup([sitting()], ['p'])
    expect(input('키').value).toBe('170')
    expect(screen.getByTestId('item-size').textContent).toBe('82.2×53.7 cm · 높이 92.5 cm')
    typeAndEnter('키', '185')
    expect(docItem(stores, 'p')).toMatchObject({ person: { pose: 'sit', stature: 185 }, shape: personShape({ pose: 'sit', stature: 185 }), x: 10, y: 20 })
    expect(screen.getByTestId('item-size').textContent).toContain('높이 100.6 cm')
    act(() => stores.doc.getState().undo())
    expect(docItem(stores, 'p')?.person?.stature).toBe(170)
  })

  it('매트·의자 위에 있으면 얼마나 올라갔는지 보이고, 바닥이면 없다', () => {
    const mat = item('m', { category: 'MAT', height: 9, shape: { kind: 'rect', w: 200, h: 200 } })
    const chair = item('c', { category: 'CHAIR', seatHeight: 22.5, shape: { kind: 'rect', w: 60, h: 60 }, x: 200 })
    const stores = setup([mat, chair, sitting()], ['p'])
    expect(screen.getByTestId('item-rest').textContent).toBe('매트 위 +9 cm')
    expect(screen.getByTestId('item-size').textContent).toContain('높이 101.5 cm')
    act(() => void stores.doc.getState().commit((d) => { Object.assign(d.items[0]!, { category: 'COT', height: 38 }) }))
    expect(screen.getByTestId('item-rest').textContent).toBe('야전침대 위 +38 cm')
    act(() => void stores.doc.getState().commit((d) => moveItems(d, ['p'], 190, 0)))
    expect(screen.getByTestId('item-rest').textContent).toBe('의자에 앉음 · 앉는 면 22.5 cm')
    act(() => void stores.doc.getState().commit((d) => moveItems(d, ['p'], 0, 300)))
    expect(screen.queryByTestId('item-rest')).toBeNull()
  })

  it('의자에는 「앉는 면 높이」 칸: 없으면 22.5, 고치면 앉은 사람도 따라감. 다른 물건에는 없음', () => {
    const chair = item('c', { category: 'CHAIR', shape: { kind: 'rect', w: 60, h: 60 }, x: 10, y: 10 })
    const stores = setup([chair, sitting()], ['c'])
    expect(input('앉는 면 높이').value).toBe('22.5')
    typeAndEnter('앉는 면 높이', '30')
    expect(docItem(stores, 'c')?.seatHeight).toBe(30)
    expect(docItem(stores, 'p')).toMatchObject({ person: { seat: 30 }, height: 122.5 })
    act(() => stores.doc.getState().undo())
    expect(docItem(stores, 'p')?.person?.seat).toBe(22.5)
    cleanup()
    setup([item('t'), sitting()], ['t'])
    expect(screen.queryByLabelText('앉는 면 높이')).toBeNull()
  })

  it('앉는 면 높이 칸에 지금 값을 그대로 넣으면 바꾸지 않는다', () => {
    const stores = setup([item('c', { category: 'CHAIR' })], ['c'])
    typeAndEnter('앉는 면 높이', '22.5')
    expect(docItem(stores, 'c')?.seatHeight).toBeUndefined()
    expect(stores.doc.getState().canUndo).toBe(false)
  })

  it('범위(50~250) 밖은 반영하지 않는다', () => {
    const stores = setup([sitting()], ['p'])
    typeAndEnter('키', '300')
    expect(docItem(stores, 'p')?.person?.stature).toBe(170)
  })

  it('키로 정해지는 칸(높이)과 물건에만 쓰는 칸(카테고리·모양 편집·프리셋으로 저장)은 없고 나머지는 그대로', () => {
    setup([sitting()], ['p'])
    expect(screen.queryByLabelText('높이')).toBeNull()
    expect(screen.queryByLabelText('카테고리')).toBeNull()
    expect(screen.queryByRole('button', { name: '모양 편집' })).toBeNull()
    expect(screen.queryByRole('button', { name: /프리셋으로 저장/ })).toBeNull()
    for (const label of ['이름', '회전']) expect(input(label)).toBeTruthy()
    expect(screen.getByRole('button', { name: '내 도형으로 저장' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: '점유 면적에 포함' })).toBeTruthy()
  })

  it('물건의 카테고리에는 「사람」이 없다', () => {
    setup([item('a')], ['a'])
    expect([...(input('카테고리') as unknown as HTMLSelectElement).options].map((o) => o.text)).toEqual(['매트', '야전침대', '의자', '테이블', '수납·가구', '난로', '깔개', '기타'])
  })
})
