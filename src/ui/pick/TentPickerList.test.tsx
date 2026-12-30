// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadGenericTents } from '../../test/genericTents'
import type { TentCatalog } from '../../app/tentCatalog'
import type { TentPreset } from '../../core/model'
import { installFakeMatchMedia, type FakeMedia } from '../shell/fakeMatchMedia'
import { DESKTOP_QUERY } from '../shell/useIsDesktop'
import { CATALOG_LOADING_TEXT, TentPickerList } from './TentPickerList'

let media: FakeMedia

beforeEach(() => {
  media = installFakeMatchMedia({ [DESKTOP_QUERY]: true })
})

afterEach(() => {
  media.restore()
})

const BRAND_A: TentPreset = {
  id: 'gana/shelter',
  brand: '가나텐트',
  model: '쉘터 L',
  tent: { name: '쉘터 L', outer: { kind: 'rect', w: 460, h: 330 }, outerTemplate: { kind: 'rect', w: 460, h: 330 }, inners: [] },
}
const BRAND_B: TentPreset = {
  id: 'dara/bell',
  brand: '다라',
  model: '벨 5m',
  tent: { name: '벨 5m', outer: { kind: 'circle', d: 500 }, outerTemplate: { kind: 'circle', d: 500 }, inners: [] },
}

function genericOnly(): TentCatalog {
  return { generic: loadGenericTents(), brands: [] }
}

function withBrands(): TentCatalog {
  return {
    generic: loadGenericTents(),
    brands: [
      { brand: '가나텐트', presets: [BRAND_A] },
      { brand: '다라', presets: [BRAND_B] },
    ],
  }
}

function renderList(p: Partial<Parameters<typeof TentPickerList>[0]> = {}) {
  const onPick = vi.fn()
  const onMake = vi.fn()
  const view = render(<TentPickerList catalog={genericOnly()} onPick={onPick} onMake={onMake} {...p} />)
  return { onPick, onMake, view }
}

function viewBoxSize(svg: Element): [number, number] {
  const parts = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number)
  return [parts[2]!, parts[3]!]
}

describe('TentPickerList', () => {
  it('광고는 두 번째와 세 번째 브랜드 사이 한 곳. 찾거나 브랜드를 고르면, 뒤에 브랜드가 없으면 없음(소유자 결정 2026-12-30)', () => {
    const third: TentPreset = { ...BRAND_B, id: 'mama/bell', brand: '마마' }
    const brands = [...withBrands().brands, { brand: '마마', presets: [third] }]
    const { view } = renderList({ catalog: { generic: loadGenericTents(), brands }, ad: <i data-testid="ad" /> })
    const ad = screen.getByTestId('ad')
    expect(ad.previousElementSibling!.querySelector('h2')!.textContent).toBe('다라')
    expect(ad.nextElementSibling!.querySelector('h2')!.textContent).toBe('마마')
    fireEvent.change(screen.getByLabelText('텐트 찾기'), { target: { value: '벨' } })
    expect(screen.queryByTestId('ad')).toBeNull()
    fireEvent.change(screen.getByLabelText('텐트 찾기'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('브랜드'), { target: { value: '다라' } })
    expect(screen.queryByTestId('ad')).toBeNull()
    view.unmount()
    renderList({ catalog: withBrands(), ad: <i data-testid="ad" /> })
    expect(screen.queryByTestId('ad')).toBeNull()
  })

  it('구역 순서는 일반 예시 → 브랜드마다 한 구역(제목 = 브랜드 이름), 공개 자료 안내는 첫 브랜드 구역에', () => {
    renderList({ catalog: withBrands() })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['일반 예시', '가나텐트', '다라'])
    const generic = screen.getByRole('region', { name: '일반 예시' })
    const gana = screen.getByRole('region', { name: '가나텐트' })
    const dara = screen.getByRole('region', { name: '다라' })
    expect(within(generic).getByText('흔한 크기로 만든 예시예요')).toBeTruthy()
    expect(within(gana).getByText('치수는 제조사 공개 자료 기준이며 실제와 다를 수 있어요')).toBeTruthy()
    expect(within(dara).queryByText('치수는 제조사 공개 자료 기준이며 실제와 다를 수 있어요')).toBeNull()
    expect(within(generic).getAllByRole('button')).toHaveLength(5)
    expect(within(gana).getAllByRole('button').map((b) => b.getAttribute('data-preset-id'))).toEqual(['gana/shelter'])
    expect(within(dara).getAllByRole('button').map((b) => b.getAttribute('data-preset-id'))).toEqual(['dara/bell'])
  })

  it('브랜드 필터(소유자 요청 2026-10-15): 고른 브랜드 구역만, 「브랜드 전체」로 되돌림', () => {
    renderList({ catalog: withBrands() })
    const select = screen.getByRole('combobox', { name: '브랜드' }) as HTMLSelectElement
    expect(Array.from(select.options, (o) => o.textContent)).toEqual(['브랜드 전체', '가나텐트', '다라'])
    fireEvent.change(select, { target: { value: '다라' } })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['다라'])
    fireEvent.change(select, { target: { value: '' } })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['일반 예시', '가나텐트', '다라'])
  })

  it('브랜드 프리셋이 없으면 브랜드 구역도 안내 문구도 필터도 없다', () => {
    renderList()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['일반 예시'])
    expect(screen.queryByText('치수는 제조사 공개 자료 기준이며 실제와 다를 수 있어요')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  describe('이름으로 찾기(소유자 요청 2026-12-28)', () => {
    const NATUREHIKE: TentPreset = {
      id: 'naturehike/village-13',
      brand: 'Naturehike',
      model: 'Village 13',
      tent: { name: 'Village 13', outer: { kind: 'rect', w: 475, h: 320 }, outerTemplate: { kind: 'rect', w: 475, h: 320 }, inners: [] },
    }
    const catalog = (): TentCatalog => {
      const base = withBrands()
      return { ...base, brands: [...base.brands, { brand: 'Naturehike', presets: [NATUREHIKE] }] }
    }
    const search = () => screen.getByRole('searchbox', { name: '텐트 찾기' }) as HTMLInputElement
    const ids = () => Array.from(document.querySelectorAll('.tf-tentcard'), (c) => c.getAttribute('data-preset-id'))

    it('한글 이름으로 찾으면 구역 대신 찾은 텐트만 개수와 함께 보인다', () => {
      renderList({ catalog: catalog() })
      fireEvent.change(search(), { target: { value: '빌리지' } })
      expect(ids()).toEqual(['naturehike/village-13'])
      expect(screen.getByRole('status').textContent).toBe('찾은 텐트 1개')
      expect(screen.queryByRole('region', { name: '일반 예시' })).toBeNull()
      expect(document.querySelector('.tf-tentcard__ko mark')?.textContent).toBe('빌리지')
    })

    it('[×]를 누르면 검색어를 지우고 전체 목록으로 돌아간다', () => {
      renderList({ catalog: catalog() })
      expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull()
      fireEvent.change(search(), { target: { value: '빌리지' } })
      fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }))
      expect(search().value).toBe('')
      expect(document.activeElement).toBe(search())
      expect(screen.getByRole('region', { name: '일반 예시' })).toBeTruthy()
    })

    it('고른 브랜드 안에서만 찾는다', () => {
      renderList({ catalog: catalog() })
      fireEvent.change(screen.getByRole('combobox', { name: '브랜드' }), { target: { value: '다라' } })
      fireEvent.change(search(), { target: { value: '빌리지' } })
      expect(ids()).toEqual([])
      expect(screen.getByRole('status').textContent).toContain('찾는 텐트가 없어요')
    })

    it('카드에 한글 이름을 영어 이름 아래 보이고, 없으면 그 줄을 두지 않는다', () => {
      renderList({ catalog: catalog() })
      expect(screen.getByRole('button', { name: 'Village 13' }).querySelector('.tf-tentcard__ko')?.textContent).toBe('빌리지 13')
      expect(screen.getByRole('button', { name: '쉘터 L' }).querySelector('.tf-tentcard__ko')).toBeNull()
    })

    it('브랜드 목록에도 한글 이름을 함께 적는다', () => {
      renderList({ catalog: catalog() })
      const select = screen.getByRole('combobox', { name: '브랜드' }) as HTMLSelectElement
      expect(Array.from(select.options, (o) => o.textContent)).toEqual(['브랜드 전체', '가나텐트', '다라', 'Naturehike 네이처하이크'])
    })
  })

  it('카드 이름은 텐트 이름이고, 누르면 확인 없이 onPick(그 프리셋)', () => {
    const catalog = genericOnly()
    const { onPick } = renderList({ catalog })
    const tunnel = catalog.generic.find((t) => t.id === 'generic/tunnel-4p')!
    fireEvent.click(screen.getByRole('button', { name: '터널 4인 예시' }))
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick.mock.calls[0]![0]).toBe(tunnel)
  })

  it('일반 예시 카드는 브랜드 자리가 비어 있고 외곽 크기만, 브랜드 카드는 브랜드 · 크기', () => {
    renderList({ catalog: withBrands() })
    const tunnel = screen.getByRole('button', { name: '터널 4인 예시' })
    expect(tunnel.querySelector('.tf-tentcard__brand')).toBeNull()
    expect(tunnel.querySelector('.tf-tentcard__meta')?.textContent).toBe('620 × 320 cm')
    const bell = screen.getByRole('button', { name: '벨텐트 4m 예시' })
    expect(bell.querySelector('.tf-tentcard__meta')?.textContent).toBe('지름 400 cm')
    const shelter = screen.getByRole('button', { name: '쉘터 L' })
    expect(shelter.querySelector('.tf-tentcard__brand')?.textContent).toBe('가나텐트')
    expect(shelter.querySelector('.tf-tentcard__size')?.textContent).toBe('460 × 330 cm')
    expect(shelter.getAttribute('aria-describedby')).toBe(shelter.querySelector('.tf-tentcard__meta')?.id)
  })

  it('맨 앞은 [직접 만들기] 카드(부제 포함)이고 누르면 onMake', () => {
    const { onMake } = renderList()
    const buttons = screen.getAllByRole('button')
    expect(buttons[0]!.getAttribute('data-testid')).toBe('make-tent-card')
    expect(buttons[0]!.textContent).toContain('직접 만들기')
    expect(buttons[0]!.textContent).toContain('돔·티피·터널 또는 직접 그리기')
    fireEvent.click(buttons[0]!)
    expect(onMake).toHaveBeenCalledTimes(1)
  })

  it('미니 평면도는 목록 안에서 같은 축척이다(viewBox 크기가 모두 같고, 가장 큰 외곽 변 기준)', () => {
    const { view } = renderList({ catalog: withBrands() })
    const svgs = Array.from(view.container.querySelectorAll('.tf-tentcard__thumb svg'))
    expect(svgs).toHaveLength(7)
    const sizes = svgs.map(viewBoxSize)
    for (const s of sizes) expect(s).toEqual(sizes[0])
    // 가장 큰 변 = 터널 4인 620cm(+ 여백). 한 변 620 이상이면 모든 외곽이 들어갑니다.
    expect(sizes[0]![0]).toBeGreaterThanOrEqual(620)
    // 썸네일은 장식(이름은 카드 글자가 맡음)
    expect(view.container.querySelector('.tf-tentcard__thumb')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('catalog가 null이면 불러오는 중(role=status), 직접 만들기는 그대로 누를 수 있다', () => {
    const { onMake } = renderList({ catalog: null })
    expect(screen.getByRole('status').textContent).toBe(CATALOG_LOADING_TEXT)
    expect(CATALOG_LOADING_TEXT).toBe('텐트 목록을 불러오는 중…')
    expect(screen.queryAllByRole('heading')).toHaveLength(0)
    fireEvent.click(screen.getByTestId('make-tent-card'))
    expect(onMake).toHaveBeenCalledTimes(1)
  })

  it('error가 있으면 오류 문구(role=alert), onRetry가 있으면 [다시 시도]', () => {
    const onRetry = vi.fn()
    const { view } = renderList({ catalog: null, error: '텐트 목록을 불러오지 못했어요', onRetry })
    expect(screen.getByRole('alert').textContent).toContain('텐트 목록을 불러오지 못했어요')
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    view.rerender(<TentPickerList catalog={null} error="실패" onPick={vi.fn()} onMake={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull()
  })

  it('PC는 4열 카드(data-layout desktop), 휴대폰은 1열 행 카드에 › 표시', () => {
    const { view } = renderList()
    expect(view.container.querySelector('.tf-picker')?.getAttribute('data-layout')).toBe('desktop')
    expect(view.container.querySelectorAll('.tf-tentcard__chevron')).toHaveLength(0)
    media.set(DESKTOP_QUERY, false)
    view.rerender(<TentPickerList catalog={genericOnly()} onPick={vi.fn()} onMake={vi.fn()} />)
    expect(view.container.querySelector('.tf-picker')?.getAttribute('data-layout')).toBe('mobile')
    expect(view.container.querySelectorAll('.tf-tentcard__chevron')).toHaveLength(5)
    expect(view.container.querySelectorAll('.tf-makecard__chevron')).toHaveLength(1)
  })
})
