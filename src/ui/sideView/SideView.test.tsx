// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Item, type Tent } from '../../core/model'
import { itemFromPreset } from '../../core/ops/items'
import { PERSON_PRESETS } from '../../core/person'
import { SideArrows, SideViewPanel } from './SideView'

afterEach(cleanup)

/** 200×100 바닥, 가운데 기둥 100cm(사각뿔) */
const PYRAMID: Tent = { name: '뿔', outer: { kind: 'rect', w: 200, h: 100 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }] }

function thing(id: string, x: number, y: number, over: Partial<Item> = {}): Item {
  return { id, name: id, shape: { kind: 'rect', w: 40, h: 40 }, x, y, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true, ...over }
}

function setup(ui: ReactElement, tent: Tent = PYRAMID, items: Item[] = []): Stores {
  const layout = createLayout(tent, { name: 'l' })
  layout.items = items
  const stores = createStores(layout)
  const s = stores.ui.getState()
  s.setSize({ width: 800, height: 600 })
  s.setView({ zoom: 1, panX: 400, panY: 300 })
  render(<StoresProvider stores={stores}>{ui}</StoresProvider>)
  return stores
}

describe('옆면 보기 패널(소유자 요청 2026-12-21)', () => {
  it('고른 면에서 본 모습: 바닥 폭·가장 높은 곳, 물건 상자, 벽 밖으로 나간 자리는 단면 선만 빨갛게(상자 테두리는 원래 색)', () => {
    const stores = setup(<SideViewPanel variant="panel" />, PYRAMID, [thing('table', 60, 20, { category: 'TABLE' }), thing('chair', 0, 0)])
    act(() => stores.ui.getState().patch({ sideView: { face: 'front' } }))
    const img = screen.getByRole('img', { name: '앞에서 본 모습 · 바닥 폭 200cm · 가장 높은 곳 100cm' })
    const boxes = [...img.querySelectorAll('[data-part="item"]')]
    expect(boxes.map((b) => b.getAttribute('data-id'))).toEqual(['chair', 'table'])
    expect(boxes.map((b) => b.getAttribute('data-clash'))).toEqual(['false', 'true'])
    expect(img.querySelector('[data-part="skin"]')).toBeTruthy()
    // 상자 테두리는 원래 색(빨간 테두리 없음, 소유자 요청 2026-12-21)
    expect(boxes.map((b) => b.getAttribute('stroke'))).not.toContain('#C62F23')
    expect(screen.getByText(/빨간 선은 물건이 텐트 벽 밖으로 나간 자리/)).toBeTruthy()
    expect(screen.queryByText(/빨간 테두리/)).toBeNull()
    // 천장선: 물건마다 바로 위 텐트 높이, 닿는 물건은 상자 안으로 들어간 부분만 빨갛게
    const lines = [...img.querySelectorAll('[data-part="ceiling"]')]
    expect(lines.map((l) => l.getAttribute('data-id'))).toEqual(['chair', 'table'])
    expect(img.querySelectorAll('[data-part="ceiling-over"]')).toHaveLength(1)
    expect(img.querySelector('[data-part="ceiling-over"]')!.getAttribute('data-id')).toBe('table')
    expect(screen.getByText(/물건 위 선은 그 물건 바로 위 텐트 높이/)).toBeTruthy()
  })

  it('사람 모형은 상자 대신 몸 윤곽(소유자 요청 2026-12-22), 닿은 부위만 빨간 선', () => {
    const wide: Tent = { name: '넓은 뿔', outer: { kind: 'rect', w: 400, h: 400 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 150 }] }
    const sit = PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!
    const stores = setup(<SideViewPanel variant="panel" />, wide, [{ ...itemFromPreset(sit, [80, 0]), id: 'me' }, thing('chair', 0, 0)])
    act(() => stores.ui.getState().patch({ sideView: { face: 'front' } }))
    const img = screen.getByRole('img', { name: /앞에서 본 모습/ })
    expect(img.querySelectorAll('rect[data-part="item"]')).toHaveLength(1)
    const body = img.querySelector('path[data-part="item"]')!
    expect(body.getAttribute('data-id')).toBe('me')
    expect(body.getAttribute('data-clash')).toBe('true')
    expect(body.getAttribute('stroke-dasharray')).toBeNull() // 사람은 늘 실선
    expect(body.querySelector('title')!.textContent).toBe('앉은 사람 · 키 170cm · 높이 93cm')
    expect([...img.querySelectorAll('[data-part="ceiling-over"]')].map((e) => e.getAttribute('data-id'))).toEqual(['me'])
  })

  it('면 버튼으로 바꾸고 [닫기]로 끔', () => {
    const stores = setup(<SideViewPanel variant="panel" />)
    act(() => stores.ui.getState().patch({ sideView: { face: 'front' } }))
    const faces = screen.getByRole('group', { name: '보는 면' })
    expect(within(faces).getByRole('button', { name: '앞' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(faces).getByRole('button', { name: '오른쪽' }))
    expect(stores.ui.getState().sideView).toEqual({ face: 'right' })
    expect(screen.getByRole('img', { name: '오른쪽에서 본 모습 · 바닥 폭 100cm · 가장 높은 곳 100cm' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(stores.ui.getState().sideView).toBeNull()
  })

  it('이너가 있으면 이너 윤곽을 점선으로(소유자 요청 2026-12-21)', () => {
    const tent: Tent = { ...PYRAMID, inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 60 }, x: 0, y: 0, rotation: 0 }] }
    const stores = setup(<SideViewPanel variant="panel" />, tent)
    act(() => stores.ui.getState().patch({ sideView: { face: 'front' } }))
    const img = screen.getByRole('img', { name: /앞에서 본 모습/ })
    const inner = img.querySelector('[data-part="inner-skin"]')!
    expect(inner.getAttribute('data-id')).toBe('in')
    expect(inner.getAttribute('stroke-dasharray')).toBeTruthy()
    expect(screen.getByText(/점선 윤곽은 이너/)).toBeTruthy()
  })

  it('폴대가 없으면 바닥 폭만 그리고 안내', () => {
    const stores = setup(<SideViewPanel variant="panel" />, { name: '평', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] }, [thing('mat', 0, 0, { category: 'MAT' })])
    act(() => stores.ui.getState().patch({ sideView: { face: 'left' } }))
    const img = screen.getByRole('img', { name: '왼쪽에서 본 모습 · 바닥 폭 100cm' })
    expect(img.querySelector('[data-part="skin"]')).toBeNull()
    expect(img.querySelectorAll('[data-part="item"]')).toHaveLength(1)
    expect(screen.getByText('폴대를 넣으면 텐트 모양이 나와요')).toBeTruthy()
  })
})

describe('텐트 둘레 화살표', () => {
  it('켜져 있으면 네 면 화살표, 누르면 그 면(앞 화살표는 텐트 아래)', () => {
    const stores = setup(<SideArrows variant="desktop" />)
    expect(screen.queryByRole('button', { name: '앞에서 보기' })).toBeNull()
    act(() => stores.ui.getState().patch({ sideView: { face: 'back' } }))
    for (const name of ['앞에서 보기', '뒤에서 보기', '왼쪽에서 보기', '오른쪽에서 보기']) expect(screen.getByRole('button', { name })).toBeTruthy()
    const front = screen.getByRole('button', { name: '앞에서 보기' })
    expect(parseFloat(front.style.top)).toBeGreaterThan(350) // 텐트 아래 끝 = 화면 350px
    fireEvent.click(front)
    expect(stores.ui.getState().sideView).toEqual({ face: 'front' })
    expect(front.getAttribute('aria-pressed')).toBe('true')
  })

  it('시트에 가려 앞·뒤 화살표가 겹칠 만큼 좁으면 안 보임(시트의 면 버튼으로 바꿈, 2026-12-28)', () => {
    const stores = setup(<SideArrows variant="mobile" />)
    act(() => stores.ui.getState().patch({ sideView: { face: 'front' } }))
    expect(screen.getByRole('button', { name: '뒤에서 보기' })).toBeTruthy()
    act(() => stores.ui.getState().setInsets({ top: 0, bottom: 450 }))
    expect(screen.queryByRole('button', { name: '뒤에서 보기' })).toBeNull()
  })

  it('휴대폰은 누르면 「옆면」 시트, 텐트 모드에서는 안 보임', () => {
    const stores = setup(<SideArrows variant="mobile" />)
    act(() => stores.ui.getState().patch({ sideView: { face: 'back' } }))
    fireEvent.click(screen.getByRole('button', { name: '왼쪽에서 보기' }))
    expect(stores.ui.getState().mobileSheet).toBe('side')
    act(() => stores.ui.getState().patch({ mode: 'tent' }))
    expect(screen.queryByRole('button', { name: '왼쪽에서 보기' })).toBeNull()
  })
})
