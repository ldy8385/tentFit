// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createLayout } from '../core/model'
import { defaultTentPreset } from '../test/genericTents'
import { createStores } from './stores'
import { currentView, pickView } from './viewMode'

const make = () => createStores(createLayout(defaultTentPreset().tent, { name: '보기', id: 'L', now: '2026-12-28T00:00:00.000Z' }))

describe('위·옆·높이 보기(소유자 요청 2026-12-28)', () => {
  afterEach(() => localStorage.clear())

  it('처음은 위에서, 「옆에서」는 바로 앞면이 열린다(휴대폰은 옆면 시트)', () => {
    const { ui } = make()
    expect(currentView(ui.getState())).toBe('top')
    const pc = make()
    pickView(pc, 'side', 'desktop')
    expect(pc.ui.getState()).toMatchObject({ sideView: { face: 'front' }, mobileSheet: 'none' })
    expect(currentView(pc.ui.getState())).toBe('side')
    const phone = make()
    pickView(phone, 'side', 'mobile')
    expect(phone.ui.getState()).toMatchObject({ sideView: { face: 'front' }, mobileSheet: 'side' })
  })

  it('휴대폰에서 다른 시트에 가려진 옆면은 「옆에서」를 다시 누르면 보던 면으로 돌아온다', () => {
    const stores = make()
    stores.ui.getState().patch({ sideView: { face: 'left' }, mobileSheet: 'selection' })
    pickView(stores, 'side', 'mobile')
    expect(stores.ui.getState()).toMatchObject({ sideView: { face: 'left' }, mobileSheet: 'side' })
  })

  it('「높이」는 높이 창을 열고 닫으며, 옆면·격자 창은 닫는다', () => {
    const stores = make()
    pickView(stores, 'side', 'mobile')
    stores.ui.getState().patch({ gridPanelOpen: true })
    pickView(stores, 'height', 'mobile')
    expect(stores.ui.getState()).toMatchObject({ sideView: null, mobileSheet: 'none', heightPanelOpen: true, gridPanelOpen: false })
    expect(currentView(stores.ui.getState())).toBe('height')
    pickView(stores, 'height', 'mobile')
    expect(stores.ui.getState().heightPanelOpen).toBe(false)
    expect(currentView(stores.ui.getState())).toBe('top')
  })

  it('창을 닫아도 띠나 실시간 높이가 켜져 있으면 높이 보기이고, 「높이」를 누르면 창이 다시 열린다', () => {
    const stores = make()
    stores.ui.getState().patch({ heightLie: true })
    expect(currentView(stores.ui.getState())).toBe('height')
    stores.ui.getState().patch({ heightLie: false, heightProbe: true })
    expect(currentView(stores.ui.getState())).toBe('height')
    pickView(stores, 'height', 'desktop')
    expect(stores.ui.getState().heightPanelOpen).toBe(true)
  })

  it('「위에서」는 옆면·높이 창·띠·실시간 높이를 모두 끈다(다음에 열 때도 꺼진 채)', () => {
    const stores = make()
    pickView(stores, 'side', 'mobile')
    stores.ui.getState().patch({ heightPanelOpen: true, heightLie: true, heightSit: true, heightProbe: true })
    pickView(stores, 'top', 'mobile')
    expect(stores.ui.getState()).toMatchObject({ sideView: null, mobileSheet: 'none', heightPanelOpen: false, heightLie: false, heightSit: false, heightProbe: false })
    expect(currentView(stores.ui.getState())).toBe('top')
    expect(localStorage.getItem('tentfit.heightLie')).toBe('false')
  })

  it('「옆에서」는 높이 창과 실시간 높이를 끄고 띠는 둔다', () => {
    const stores = make()
    stores.ui.getState().patch({ heightPanelOpen: true, heightLie: true, heightProbe: true })
    pickView(stores, 'side', 'desktop')
    expect(stores.ui.getState()).toMatchObject({ heightPanelOpen: false, heightProbe: false, heightLie: true })
    expect(currentView(stores.ui.getState())).toBe('side')
  })
})
