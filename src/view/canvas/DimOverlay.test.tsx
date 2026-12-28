// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StoresProvider, createStores, type Stores } from '../../app/stores'
import { segmentStops } from '../../core/dimEdit'
import { createLayout, type Item, type Shape, type Tent } from '../../core/model'
import { installFakeMatchMedia, type FakeMedia } from '../../ui/shell/fakeMatchMedia'
import { DESKTOP_QUERY } from '../../ui/shell/useIsDesktop'
import { ringBBox, transformRing, worldRing } from '../../core/geom'
import { itemFromPreset } from '../../core/ops/items'
import { settlePeople } from '../../core/ops/people'
import { PERSON_PRESETS } from '../../core/person'
import { activeDimSubject, cornerPopoverPos, DimOverlay, placeDims } from './DimOverlay'

// 외곽 600×300(사각형 템플릿). 치수 층은 텐트 편집 모드(편집기·만들기·모양 편집 화면)만입니다(2026-10-15).
const TENT: Tent = { name: 't', outer: { kind: 'rect', w: 600, h: 300 }, outerTemplate: { kind: 'rect', w: 600, h: 300 }, inners: [] }
const MAT: Item = { id: 'm', name: '매트', shape: { kind: 'rect', w: 200, h: 60 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'MAT', countsArea: true }

let media: FakeMedia
beforeEach(() => {
  media = installFakeMatchMedia({ [DESKTOP_QUERY]: true })
})
afterEach(() => {
  cleanup()
  media.restore()
})

// 그림의 팔각형(가로 320 = 110/100/110, 세로 235 = 30/175/30)
const OCT_TENT: Tent = {
  name: 'oct',
  outer: { kind: 'polygon', points: [[-160, -87.5], [-50, -117.5], [50, -117.5], [160, -87.5], [160, 87.5], [50, 117.5], [-50, 117.5], [-160, 87.5]] },
  inners: [],
}

function setup(opts: { mode?: 'tent' | 'place'; busy?: boolean; tent?: Tent } = {}): Stores {
  const layout = createLayout(opts.tent ?? TENT, { name: 'l', id: 'L', now: '2026-10-15T00:00:00.000Z' })
  layout.items = [MAT]
  const stores = createStores(layout, { mode: opts.mode ?? 'tent' })
  stores.ui.getState().setSize({ width: 2000, height: 1600 })
  stores.ui.setState({ view: { zoom: 1, panX: 1000, panY: 800 } })
  if ((opts.mode ?? 'tent') === 'place') stores.ui.getState().setSelection(['m'])
  else stores.ui.getState().selectTentTarget('outer')
  render(
    <StoresProvider stores={stores}>
      <DimOverlay busy={opts.busy ?? false} hidden={false} />
    </StoresProvider>,
  )
  return stores
}

function outer(stores: Stores): Shape {
  return stores.doc.getState().layout.tent.outer
}

function editTo(name: string, text: string): void {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name.replace(/[()]/g, '\\$&')} `) }))
  const input = screen.getByRole('textbox', { name })
  fireEvent.change(input, { target: { value: text } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

describe('DimOverlay', () => {
  it('배치 모드: 외곽과 고른 물건 하나의 가로·세로만 읽기 전용으로(누를 수 없음, 소유자 요청 2026-10-15)', () => {
    const s = setup({ mode: 'place' })
    expect(screen.queryByTestId('dim-overlay')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    const dims = () => [...screen.getByTestId('dim-overlay-readonly').querySelectorAll('[data-dim]')].map((e) => [e.getAttribute('data-dim'), e.textContent])
    expect(dims()).toEqual([
      ['tent:w', '600'],
      ['tent:h', '300'],
      ['item:m:w', '200'],
      ['item:m:h', '60'],
    ])
    expect(screen.getByLabelText('물건 가로 200cm')).toBeTruthy()
    act(() => s.ui.getState().setSelection([]))
    expect(dims()).toEqual([
      ['tent:w', '600'],
      ['tent:h', '300'],
    ])
  })

  it('배치 모드: 끄는 중이면 숨김', () => {
    setup({ mode: 'place', busy: true })
    expect(screen.queryByTestId('dim-overlay-readonly')).toBeNull()
  })

  it('구간 치수(2026-10-16): 켜면 전체 길이를 꼭짓점 자리로 나눈 숫자(편집 대상이면 누를 수 있음), 끄면 없음', () => {
    const s = setup({ tent: OCT_TENT })
    const segs = () => [...screen.getByTestId('dim-overlay').querySelectorAll('[data-seg]')].map((e) => e.textContent)
    expect(segs()).toEqual([])
    act(() => s.ui.getState().patch({ segmentDims: true }))
    // 줌 1: 세로 위·아래 30cm(화면 30px)는 숫자를 숨기고 줄만
    expect(segs()).toEqual(['110', '100', '110', '175'])
    expect(screen.getByRole('button', { name: '가로 구간 2 100cm 고치기' })).toBeTruthy()
    // 전체 치수는 그대로 누를 수 있음
    expect(screen.getByRole('button', { name: '가로 320cm 고치기' })).toBeTruthy()
  })

  const segValues = (st: Stores, axis: 'w' | 'h') => {
    const stops = segmentStops(outer(st), axis)!
    return stops.slice(1).map((v, i) => Math.round((v - stops[i]!) * 10) / 10)
  }

  it('구간 숫자를 눌러 고침(2026-10-16): 그 구간만(가운데 기준), 비율 유지 스위치 없음, 실행 취소 1칸', () => {
    const s = setup({ tent: OCT_TENT })
    act(() => s.ui.getState().patch({ segmentDims: true }))
    fireEvent.click(screen.getByRole('button', { name: /^가로 구간 2 / }))
    expect(screen.queryByRole('switch', { name: '비율 유지' })).toBeNull()
    const input = screen.getByRole('textbox', { name: '가로 구간 2' })
    expect((input as HTMLInputElement).value).toBe('100')
    fireEvent.change(input, { target: { value: '120' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(segValues(s, 'w')).toEqual([110, 120, 110])
    expect(segValues(s, 'h')).toEqual([30, 175, 30])
    expect(screen.getByRole('button', { name: '가로 340cm 고치기' })).toBeTruthy()
    act(() => s.doc.getState().undo())
    expect(segValues(s, 'w')).toEqual([110, 100, 110])
  })

  it('구간: 대칭 「자동 맞춤」이면 반대편 짝 구간도 같이', () => {
    const s = setup({ tent: OCT_TENT })
    act(() => s.ui.getState().patch({ segmentDims: true, symmetryAxis: 'x', symmetryMode: 'mirror' }))
    editTo('가로 구간 3', '130')
    expect(segValues(s, 'w')).toEqual([130, 100, 130])
  })

  it('사람 모형의 치수는 전체 가로·세로 상자로(윤곽 점마다 구간이 나뉘지 않게, 소유자 요청 2026-12-22)', () => {
    const layout = createLayout(TENT, { name: 'l', id: 'L', now: '2026-12-22T00:00:00.000Z' })
    layout.items = [{ ...itemFromPreset(PERSON_PRESETS[0]!, [10, 20]), id: 'p', rotation: 30 }]
    const dim = placeDims({ mode: 'place', measuring: false, drawing: null, selection: ['p'] }, layout)[1]!
    expect(dim.shape.kind).toBe('rect')
    expect(dim.shape.kind === 'rect' && Math.round(dim.shape.h)).toBe(170)
    expect(dim.place).toEqual({ x: 10, y: 20, rotation: 30 })
  })

  it('의자에 앉은 사람(원점 = 엉덩이)의 치수도 보이는 몸에 맞춤', () => {
    const layout = createLayout(TENT, { name: 'l', id: 'L', now: '2026-12-22T00:00:00.000Z' })
    const chair: Item = { id: 'c', name: '의자', shape: { kind: 'rect', w: 60, h: 60 }, x: 10, y: 20, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true }
    layout.items = [chair, { ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!, [10, 20]), id: 'p', rotation: 30 }]
    settlePeople(layout)
    const sitting = layout.items[1]!
    expect(sitting.person?.seat).toBe(22.5)
    const dim = placeDims({ mode: 'place', measuring: false, drawing: null, selection: ['p'] }, layout)[1]!
    const box = (ring: [number, number][]) => ringBBox(transformRing(ring, 0, 0, -30)) // 몸 방향으로 세워서 비교
    const [seen, body] = [box(worldRing({ shape: dim.shape, ...dim.place })), box(worldRing(sitting))]
    for (const k of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(Math.abs(seen[k] - body[k])).toBeLessThan(0.2)
  })

  it('텐트 아래로 나온 물건이 있으면 텐트 가로 치수는 그 자리를 비켜 간다(소유자 요청 2026-12-28)', () => {
    const at = (y: number) => {
      const layout = createLayout(TENT, { name: 'l', id: 'L', now: '2026-12-28T00:00:00.000Z' })
      layout.items = [{ ...MAT, y }]
      return placeDims({ mode: 'place', measuring: false, drawing: null, selection: ['m'] }, layout).map((d) => d.belowBusy === true)
    }
    expect(at(0)).toEqual([false, false])
    expect(at(200)).toEqual([true, false])
  })

  it('구간 치수: 배치 모드 읽기 전용 치수에도', () => {
    const s = setup({ mode: 'place', tent: OCT_TENT })
    act(() => s.ui.getState().patch({ segmentDims: true }))
    const segs = [...screen.getByTestId('dim-overlay-readonly').querySelectorAll('[data-seg]')].map((e) => [e.getAttribute('data-seg'), e.textContent])
    expect(segs).toEqual([
      ['tent:sw0', '110'],
      ['tent:sw1', '100'],
      ['tent:sw2', '110'],
      ['tent:sh1', '175'],
    ])
    expect(screen.getByLabelText('텐트 세로 구간 2 175cm')).toBeTruthy()
  })

  it('외곽을 고르면 가로·세로 숫자', () => {
    setup()
    expect(screen.getByRole('button', { name: '가로 600cm 고치기' }).textContent).toBe('600')
    expect(screen.getByRole('button', { name: '세로 300cm 고치기' })).toBeTruthy()
  })

  it('숫자를 눌러 고치고 Enter → 비율 유지(기본)로 템플릿째 같은 배율, 실행 취소 1칸', () => {
    const s = setup()
    editTo('가로', '300')
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual({ kind: 'rect', w: 300, h: 150 })
    expect(screen.queryByRole('textbox')).toBeNull()
    act(() => s.doc.getState().undo())
    expect(s.doc.getState().layout.tent.outerTemplate).toEqual({ kind: 'rect', w: 600, h: 300 })
  })

  it('비율 유지를 끄면 그 축만', () => {
    const s = setup()
    fireEvent.click(screen.getByRole('button', { name: /^세로 / }))
    fireEvent.click(screen.getByRole('switch', { name: '비율 유지' }))
    expect(s.ui.getState().keepRatio).toBe(false)
    const input = screen.getByRole('textbox', { name: '세로' })
    fireEvent.change(input, { target: { value: '350' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(outer(s)).toEqual({ kind: 'rect', w: 600, h: 350 })
  })

  it('범위 밖이면 문구를 보이고 입력 유지, Esc는 반영 없이 닫음', () => {
    const s = setup()
    editTo('가로', '0')
    expect(screen.getByRole('alert').textContent).toBe('1~5,000 사이로 입력해 주세요')
    const input = screen.getByRole('textbox', { name: '가로' })
    fireEvent.change(input, { target: { value: '150' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(outer(s)).toEqual({ kind: 'rect', w: 600, h: 300 })
  })

  it('끄는 중이면 숨김', () => {
    setup({ busy: true })
    expect(screen.queryByTestId('dim-overlay')).toBeNull()
  })

  it('휴대폰: 키보드 위 막대에 이름·확인', () => {
    media.set(DESKTOP_QUERY, false)
    const s = setup()
    fireEvent.click(screen.getByRole('button', { name: /^가로 / }))
    const bar = screen.getByRole('group', { name: '가로 고치기' })
    expect(bar.className).toBe('tf-dimbar')
    fireEvent.change(screen.getByRole('textbox', { name: '가로' }), { target: { value: '660' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(outer(s)).toEqual({ kind: 'rect', w: 660, h: 330 })
  })
})

describe('모서리 포인트(소유자 요청 2026-10-14)', () => {
  it('뾰족한 모서리 점을 누르면 옆에 둥글기 창, 그 모서리만 둥글게(점은 그대로 보임)', () => {
    const s = setup()
    const dot = screen.getByRole('button', { name: '모서리 3(오른쪽 아래) 둥글기 0cm 고치기' })
    expect(dot.getAttribute('data-dot')).toBe('true')
    fireEvent.click(dot)
    const pop = screen.getByRole('group', { name: '모서리 3(오른쪽 아래) 둥글기 고치기' })
    expect(pop.className).toContain('tf-dimedit--corner')
    const input = screen.getByRole('textbox', { name: '모서리 3(오른쪽 아래) 둥글기' })
    fireEvent.change(input, { target: { value: '12' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(outer(s)).toEqual({ kind: 'rect', w: 600, h: 300, radii: [0, 0, 12, 0] })
    expect(screen.getByRole('button', { name: '모서리 3(오른쪽 아래) 둥글기 12cm 고치기' }).textContent).toBe('R 12')
  })

  it('창 자리: 바깥쪽 옆에 여백 두고, 화면 끝이면 반대쪽으로·안으로', () => {
    const area = { left: 0, top: 0, right: 1000, bottom: 800 }
    expect(cornerPopoverPos([500, 400], [0.7, 0.7], area)).toEqual({ left: 516, top: 376 })
    expect(cornerPopoverPos([500, 400], [-0.7, -0.7], area)).toEqual({ left: 500 - 16 - 196, top: 400 - 72 })
    expect(cornerPopoverPos([950, 400], [0.7, 0.7], area).left).toBe(950 - 16 - 196)
    expect(cornerPopoverPos([500, 790], [0.7, 0.7], area).top).toBe(800 - 8 - 96)
  })
})

describe('activeDimSubject', () => {
  const layout = { ...createLayout(TENT, { name: 'l', id: 'L', now: '2026-10-15T00:00:00.000Z' }), items: [MAT] }
  const tent = { mode: 'tent' as const, measuring: false, drawing: null, tentTarget: 'outer' as const, tentLock: 'none' as const, outerPending: false }

  it('텐트 편집 대상만: 배치 모드·측정 중·그리는 중·잠긴 단계면 없음', () => {
    expect(activeDimSubject(tent, layout)?.subject).toEqual({ kind: 'tent', target: 'outer' })
    expect(activeDimSubject({ ...tent, mode: 'place' }, layout)).toBeNull()
    expect(activeDimSubject({ ...tent, measuring: true }, layout)).toBeNull()
    expect(activeDimSubject({ ...tent, drawing: { goal: 'outer', points: [] } }, layout)).toBeNull()
    expect(activeDimSubject({ ...tent, tentLock: 'outer' }, layout)).toBeNull()
  })
})
