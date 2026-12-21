// @vitest-environment happy-dom
// 텐트 편집 패널의 「이너텐트 연결점」 칸(소유자 요청 2026-12-21)
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StoresProvider, createStores, type Stores } from '../../app/stores'
import { createLayout, type Tent } from '../../core/model'
import { TentEditor } from './TentEditor'

afterEach(cleanup)

/** 200×200 사각뿔(가운데 기둥 100cm), 왼쪽 이너 80×100(가운데 (−50, 0)) */
const TENT: Tent = {
  name: '뿔',
  outer: { kind: 'rect', w: 200, h: 200 },
  inners: [{ id: 'in', name: '이너 1', shape: { kind: 'rect', w: 80, h: 100 }, x: -50, y: 0, rotation: 0 }],
  poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
}

function setup(tent: Tent = TENT): Stores {
  const stores = createStores(createLayout(tent, { name: '배치', id: 'L1', now: '2026-12-21T00:00:00.000Z' }))
  stores.ui.getState().setMode('tent')
  stores.ui.getState().selectTentTarget({ innerId: 'in' })
  render(
    <StoresProvider stores={stores}>
      <TentEditor variant="panel" />
    </StoresProvider>,
  )
  return stores
}

const section = () => screen.getByRole('group', { name: '이너텐트 연결점' })

describe('이너텐트 연결점 칸', () => {
  it('연결점이 없으면 자동 안내와 [+ 연결점]·「천과 간격」 10cm, 누르면 찍기 안내와 [완료]', () => {
    const s = setup()
    const g = section()
    expect(within(g).getByText(/연결점이 없으면 플라이에서 「천과 간격」만큼 안쪽으로 자동 계산해요/)).toBeTruthy()
    expect((within(g).getByLabelText('천과 간격', { exact: false }) as HTMLInputElement).value).toBe('10')
    fireEvent.click(within(g).getByRole('button', { name: '+ 연결점' }))
    expect(s.ui.getState().linkPlacing).toBe(true)
    expect(within(g).getByRole('status').textContent).toMatch(/이너 바닥 위 연결점 자리를 누르세요/)
    fireEvent.click(within(g).getByRole('button', { name: '완료' }))
    expect(s.ui.getState().linkPlacing).toBe(false)
  })

  it('목록: 번호와 그 자리 이너 높이(플라이 − 간격), 바닥 밖은 계산에서 빠짐. 고르면 지우기', () => {
    // (−50, 0): 플라이 50 → 40, (−30, 10): 플라이 70 → 60. 이너 기준 (60, 0) = 월드 (10, 0)은 바닥 밖
    const tent: Tent = { ...TENT, inners: [{ ...TENT.inners[0]!, links: [[0, 0], [20, 10], [60, 0]] }] }
    const s = setup(tent)
    const list = within(section()).getByRole('list', { name: '연결점 목록' })
    const rows = within(list).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual(['연결점 1높이 40cm', '연결점 2높이 60cm', '연결점 3바닥 밖 · 계산에서 빠짐'])
    fireEvent.click(rows[1]!)
    expect(s.ui.getState().linkIndex).toBe(1)
    fireEvent.click(within(section()).getByRole('button', { name: '연결점 지우기' }))
    expect(s.doc.getState().layout.tent.inners[0]!.links).toEqual([
      [0, 0],
      [60, 0],
    ])
  })

  it('「천과 간격」을 고치면 저장(실행 취소 1번)', () => {
    const s = setup()
    const input = within(section()).getByLabelText('천과 간격', { exact: false }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '25' } })
    fireEvent.blur(input)
    expect(s.doc.getState().layout.tent.inners[0]!.gap).toBe(25)
    act(() => {
      s.doc.getState().undo()
    })
    expect(s.doc.getState().layout.tent.inners[0]!.gap).toBeUndefined()
  })

  it('폴대가 없거나 외곽을 고르면 칸이 없음', () => {
    setup({ name: TENT.name, outer: TENT.outer, inners: TENT.inners })
    expect(screen.queryByRole('group', { name: '이너텐트 연결점' })).toBeNull()
    cleanup()
    const t = setup()
    act(() => t.ui.getState().selectTentTarget('outer'))
    expect(screen.queryByRole('group', { name: '이너텐트 연결점' })).toBeNull()
  })
})
