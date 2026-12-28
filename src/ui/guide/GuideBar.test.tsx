// @vitest-environment happy-dom
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadGuide, nextGuideStep } from '../../app/guide'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Item, type Tent } from '../../core/model'
import { addItem, itemFromPreset, makeItem } from '../../core/ops/items'
import { PERSON_PRESETS } from '../../core/person'
import { DEFAULT_FORMS, tentFromForm } from '../../core/tentForm'
import type { GuideStep } from '../../store/ui'
import { GuideBar } from './GuideBar'

const DOME: Tent = { name: '돔', inners: [], ...tentFromForm(DEFAULT_FORMS.dome) }
const FLAT: Tent = { name: '폴대 없음', outer: { kind: 'rect', w: 300, h: 200 }, inners: [] }

let stores: Stores
const show = (step: GuideStep | null, variant: 'desktop' | 'mobile' = 'desktop', tent = DOME) => {
  stores = createStores(createLayout(tent, { name: '시험' }))
  stores.ui.getState().patch({ guide: step })
  return render(
    <StoresProvider stores={stores}>
      <GuideBar variant={variant} />
    </StoresProvider>,
  )
}
const bar = () => screen.getByRole('region', { name: '따라 하기' })
const text = () => within(bar()).getByRole('status').textContent
const patch = (p: Parameters<ReturnType<Stores['ui']['getState']>['patch']>[0]) => act(() => stores.ui.getState().patch(p))

beforeEach(() => localStorage.clear())

describe('따라 하기 안내 줄(소유자 요청 2026-12-22)', () => {
  it('꺼져 있으면 아무것도 없음', () => {
    show(null)
    expect(screen.queryByRole('region', { name: '따라 하기' })).toBeNull()
  })

  it('PC와 휴대폰은 누를 곳을 각자 자리로 말함', () => {
    const pc = show('add')
    expect(text()).toBe('왼쪽 목록에서 매트나 의자를 눌러 보세요. 텐트 아래쪽에 놓여요')
    expect(bar().textContent).toContain('1/5')
    pc.unmount()
    show('add', 'mobile')
    expect(text()).toBe('아래 [물건]을 눌러 매트나 의자를 놓아 보세요')
    patch({ mobileSheet: 'library' })
    expect(text()).toBe('목록에서 매트나 의자를 하나 눌러 보세요')
    act(() => nextGuideStep(stores)) // 하나 놓음: 목록은 열린 채
    expect(text()).toBe('다 골랐으면 [완료]를 눌러 보세요. 고른 물건은 텐트 아래쪽에 있어요')
    patch({ mobileSheet: 'none' })
    expect(text()).toBe('텐트 안으로 끌어서 옮기고, 둥근 손잡이로 돌려 보세요')
  })

  it('[건너뛰기]·[다음]은 다음 단계, [그만 보기]는 닫고 기억', () => {
    show('add')
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }))
    expect(stores.ui.getState().guide).toBe('move')
    expect(text()).toBe('텐트 안으로 끌어서 옮기고, 둥근 손잡이로 돌려 보세요')
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }))
    expect(stores.ui.getState().guide).toBe('person')
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }))
    expect(text()).toBe('벽 밖으로 삐져나가거나 천장에 닿는 부분은 빨간 빗금으로 보여요')
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(stores.ui.getState().guide).toBe('side')
    fireEvent.click(screen.getByRole('button', { name: '그만 보기' }))
    expect(screen.queryByRole('region', { name: '따라 하기' })).toBeNull()
    expect(loadGuide()).toBeNull()
  })

  it('사람 단계(소유자 요청 2026-12-22): 목록에서 고르기 → 매트·의자 위로 끌기, 올릴 곳이 없으면 매트·의자부터', () => {
    const add = (it: Item) => act(() => void stores.doc.getState().commit((d) => addItem(d, it)))
    const lying = { ...itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'lie')!, [100, 0]), id: 'p' }
    const mat = makeItem({ name: '매트', category: 'MAT', shape: { kind: 'rect', w: 60, h: 180 }, color: 'green', countsArea: true }, [0, 0])
    const pc = show('person')
    expect(text()).toBe('왼쪽 목록에서 매트나 의자를 눌러 보세요. 텐트 아래쪽에 놓여요')
    add(mat)
    expect(text()).toBe('왼쪽 목록의 [사람]에서 하나 골라 매트나 의자 위에 놓아 보세요')
    expect(bar().textContent).toContain('3/5')
    act(() => void stores.doc.getState().commit((d) => { d.items = [{ ...d.items[0]!, category: 'COT' }] })) // 야전침대에도 올릴 수 있음
    expect(text()).toBe('왼쪽 목록의 [사람]에서 하나 골라 매트나 의자 위에 놓아 보세요')
    add(lying)
    expect(text()).toBe('사람을 끌어 매트나 의자 위에 올려 보세요. 그 높이만큼 올라가요')
    pc.unmount()
    show('person', 'mobile')
    add(mat)
    expect(text()).toBe('아래 [물건]의 [사람]에서 하나 골라 매트나 의자 위에 놓아 보세요')
    patch({ mobileSheet: 'library' })
    expect(text()).toBe('목록의 [사람]에서 하나 눌러 보세요')
    add(lying)
    expect(text()).toBe('다 골랐으면 [완료]를 눌러 보세요. 고른 물건은 텐트 아래쪽에 있어요')
  })

  it('옆면 단계: 위쪽의 [옆에서]를 누르라고 함(소유자 승인 2026-12-28)', () => {
    const phone = show('side', 'mobile')
    expect(text()).toBe('화면 위쪽의 [옆에서]를 눌러 보세요')
    phone.unmount()
    show('side')
    expect(text()).toBe('텐트 위쪽의 [옆에서]를 눌러 보세요')
  })

  it('폴대가 없는 텐트: 네 단계뿐이고 천장 이야기는 하지 않음', () => {
    show('check', 'desktop', FLAT)
    expect(bar().textContent).toContain('4/4')
    expect(text()).toBe('벽 밖으로 삐져나간 부분은 빨간 빗금으로 보여요')
  })

  it('끝 인사는 저장과 다시 보는 곳을 알리고 [끝내기]만', () => {
    show('end')
    expect(text()).toBe('배치는 자동으로 저장돼요. 이 안내는 [파일] 메뉴의 「사용법」에서 다시 볼 수 있어요')
    expect(within(bar()).getAllByRole('button').map((b) => b.textContent)).toEqual(['끝내기'])
    fireEvent.click(screen.getByRole('button', { name: '끝내기' }))
    expect(stores.ui.getState().guide).toBeNull()
  })

  it('텐트 편집·거리 재기 중에는 숨었다가 돌아오면 이어짐', () => {
    show('move')
    act(() => stores.ui.getState().setMode('tent'))
    expect(screen.queryByRole('region', { name: '따라 하기' })).toBeNull()
    act(() => stores.ui.getState().setMode('place'))
    expect(bar()).toBeTruthy()
  })
})
