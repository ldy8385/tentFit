// @vitest-environment happy-dom
// 텐트 편집 패널의 「폴대」 칸(소유자 요청 2026-12-21)
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StoresProvider, createStores, type Stores } from '../../app/stores'
import { createLayout, type Pole, type Tent } from '../../core/model'
import { TentEditor } from './TentEditor'

afterEach(cleanup)

const DOME: Tent = { name: '돔', outer: { kind: 'rect', w: 210, h: 130 }, inners: [] }
const POLES: Pole[] = [
  { id: 'a', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 },
  { id: 'q', kind: 'post', at: [0, 0], h: 120 },
  { id: 'r', kind: 'ridge', a: [-50, 0], b: [50, 0], h: 90 },
]

function setup(tent: Tent, opts: { poles?: boolean; before?: (s: Stores) => void } = {}): Stores {
  const stores = createStores(createLayout(tent, { name: '배치', id: 'L1', now: '2026-12-21T00:00:00.000Z' }))
  stores.ui.getState().setMode('tent')
  opts.before?.(stores)
  render(
    <StoresProvider stores={stores}>
      <TentEditor variant="panel" {...(opts.poles === undefined ? {} : { poles: opts.poles })} />
    </StoresProvider>,
  )
  return stores
}

const section = () => screen.getByRole('group', { name: '폴대' })

describe('폴대 칸', () => {
  it('폴대가 없으면 추가 버튼 셋, 누르면 찍기 안내와 [취소]', () => {
    const s = setup(DOME)
    const g = section()
    fireEvent.click(within(g).getByRole('button', { name: '+ 가로지르는 폴대' }))
    expect(s.ui.getState().polePlacing).toEqual({ kind: 'arch', points: [] })
    expect(within(g).getByText(/한쪽 발 자리를 누르세요/)).toBeTruthy()
    act(() => s.ui.getState().setPolePlacePoints([[-105, -65]]))
    expect(within(g).getByText(/반대쪽 발 자리를 누르세요/)).toBeTruthy()
    fireEvent.click(within(g).getByRole('button', { name: '취소' }))
    expect(s.ui.getState().polePlacing).toBeNull()
    expect(within(g).getByRole('button', { name: '+ 꽂는 폴대' })).toBeTruthy()
    expect(within(g).getByRole('button', { name: '+ 릿지폴' })).toBeTruthy()
  })

  it('목록: 종류별 번호와 높이, 누르면 그 폴대를 고르고 높이 칸·[폴대 지우기]', () => {
    const s = setup({ ...DOME, poles: POLES })
    const g = section()
    const row = within(g).getByRole('button', { name: /가로지르는 폴대 1/ })
    expect(row.textContent).toContain('105cm')
    expect(within(g).getByRole('button', { name: /꽂는 폴대 1/ }).textContent).toContain('120cm')
    fireEvent.click(row)
    expect(s.ui.getState().poleId).toBe('a')
    const field = within(g).getByLabelText('높이')
    fireEvent.change(field, { target: { value: '110' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(s.doc.getState().layout.tent.poles?.[0]?.h).toBe(110)
    fireEvent.click(within(g).getByRole('button', { name: '폴대 지우기' }))
    expect(s.doc.getState().layout.tent.poles?.map((p) => p.id)).toEqual(['q', 'r'])
  })

  it('릿지폴은 「끝 높이」', () => {
    setup({ ...DOME, poles: POLES }, { before: (s) => s.ui.getState().selectPole('r') })
    expect(within(section()).getByLabelText('끝 높이')).toBeTruthy()
  })

  it('물건 모양 편집(poles=false)·만들기 화면 이너 단계에는 없음', () => {
    setup(DOME, { poles: false })
    expect(screen.queryByRole('group', { name: '폴대' })).toBeNull()
    cleanup()
    setup(DOME, { before: (s) => s.ui.getState().setTentLock('outer') })
    expect(screen.queryByRole('group', { name: '폴대' })).toBeNull()
  })
})

describe('앞·옆 모습', () => {
  it('폴대가 있으면 앞(가로)·옆(세로)에서 본 그림과 가장 높은 곳, 없으면 그림 없음', () => {
    setup({ ...DOME, poles: [POLES[0]!, { id: 'b2', kind: 'arch', a: [105, -65], b: [-105, 65], h: 105 }] })
    const front = screen.getByRole('img', { name: /앞에서 본 모습 · 가로 210cm · 가장 높은 곳 105cm/ })
    const side = screen.getByRole('img', { name: /옆에서 본 모습 · 세로 130cm/ })
    expect(front.querySelector('[data-part="skin"]')).not.toBeNull()
    expect(front.querySelectorAll('[data-part="pole"]')).toHaveLength(2)
    expect(side.querySelector('[data-part="skin"]')).not.toBeNull()
    cleanup()
    setup(DOME)
    expect(screen.queryByRole('img', { name: /앞에서 본 모습/ })).toBeNull()
  })

  it('기운 폴대는 앞에서 볼 때 꼭대기가 안쪽으로 비스듬한 선(소유자 요청 2026-12-22)', () => {
    setup({ name: '井', outer: { kind: 'rect', w: 300, h: 300 }, inners: [], poles: [{ id: 's', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150, lean: -25 }] })
    const front = screen.getByRole('img', { name: /앞에서 본 모습/ })
    const line = front.querySelector('[data-part="pole"]')!.getAttribute('points')!.split(' ')
    expect(line[0]).toMatch(/^-71,-?0$/)
    const [u, z] = line[12]!.split(',').map(Number)
    expect(u).toBeCloseTo(-46, 6)
    expect(z).toBeCloseTo(-150, 6)
  })

  it('기둥 자리에 놓인 가로지르는 폴대는 기둥 꼭대기에서 시작해 그림(소유자 요청 2026-12-22)', () => {
    const corners: Array<[number, number]> = [[-105, -65], [105, -65], [105, 65], [-105, 65]]
    setup({ ...DOME, poles: [POLES[0]!, ...corners.map((at, i): Pole => ({ id: `c${String(i)}`, kind: 'post', at, h: 70 }))] })
    const front = screen.getByRole('img', { name: /앞에서 본 모습 · 가로 210cm · 가장 높은 곳 105cm/ })
    const line = front.querySelector('[data-part="pole"]')!.getAttribute('points')!.split(' ')
    expect(line[0]).toBe('-105,-70')
    expect(line.at(-1)).toBe('105,-70')
  })
})

describe('칸 보이기(휴대폰 시트)', () => {
  it('찍기를 시작하거나 폴대를 고르면 폴대 칸을 스크롤해 보인다', () => {
    const scroll = vi.fn()
    const orig = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    try {
      const s = setup({ ...DOME, poles: POLES })
      scroll.mockClear()
      act(() => s.ui.getState().startPolePlacing('post'))
      expect(scroll).toHaveBeenCalledTimes(1)
      expect(scroll.mock.contexts[0]).toBe(screen.getByRole('group', { name: '폴대' }))
      act(() => s.ui.getState().selectPole('q'))
      expect(scroll).toHaveBeenCalledTimes(2)
      act(() => s.ui.getState().selectPole(null))
      expect(scroll).toHaveBeenCalledTimes(2)
    } finally {
      Element.prototype.scrollIntoView = orig
    }
  })
})
