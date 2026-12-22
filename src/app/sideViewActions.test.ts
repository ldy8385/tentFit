import { describe, expect, it } from 'vitest'
import { createLayout } from '../core/model'
import { defaultTentPreset } from '../test/genericTents'
import { closeSideView, pickSideFace, SIDE_VIEW_HINT, toggleSideView } from './sideViewActions'
import { createStores } from './stores'

const make = () => createStores(createLayout(defaultTentPreset().tent, { name: '옆면', id: 'L', now: '2026-12-21T00:00:00.000Z' }))

describe('옆면 보기 동작(소유자 요청 2026-12-21)', () => {
  it('켜면 화살표만(면 없음)과 안내 토스트, 다시 누르면 꺼짐', () => {
    const stores = make()
    toggleSideView(stores)
    expect(stores.ui.getState().sideView).toEqual({ face: null })
    expect(stores.ui.getState().toast?.text).toBe(SIDE_VIEW_HINT)
    toggleSideView(stores)
    expect(stores.ui.getState().sideView).toBeNull()
  })

  it('따라 하기 안내가 같은 말을 하고 있으면 토스트를 띄우지 않음(화살표를 가림, 2026-12-22)', () => {
    const stores = make()
    stores.ui.getState().patch({ guide: 'side' })
    toggleSideView(stores)
    expect(stores.ui.getState().sideView).toEqual({ face: null })
    expect(stores.ui.getState().toast).toBeNull()
  })

  it('면 고르기: 휴대폰은 옆면 시트를 열고, PC는 시트를 건드리지 않음', () => {
    const stores = make()
    toggleSideView(stores)
    pickSideFace(stores, 'left', 'desktop')
    expect(stores.ui.getState().sideView).toEqual({ face: 'left' })
    expect(stores.ui.getState().mobileSheet).toBe('none')
    pickSideFace(stores, 'back', 'mobile')
    expect(stores.ui.getState().sideView).toEqual({ face: 'back' })
    expect(stores.ui.getState().mobileSheet).toBe('side')
  })

  it('닫기: 꺼지고 옆면 시트만 닫음(다른 시트는 그대로)', () => {
    const stores = make()
    pickSideFace(stores, 'front', 'mobile')
    closeSideView(stores)
    expect(stores.ui.getState().sideView).toBeNull()
    expect(stores.ui.getState().mobileSheet).toBe('none')
    pickSideFace(stores, 'front', 'desktop')
    stores.ui.getState().patch({ mobileSheet: 'area' })
    closeSideView(stores)
    expect(stores.ui.getState().mobileSheet).toBe('area')
  })
})
