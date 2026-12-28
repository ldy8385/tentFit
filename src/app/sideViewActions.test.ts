import { describe, expect, it } from 'vitest'
import { createLayout } from '../core/model'
import { defaultTentPreset } from '../test/genericTents'
import { closeSideView, pickSideFace } from './sideViewActions'
import { createStores } from './stores'

const make = () => createStores(createLayout(defaultTentPreset().tent, { name: '옆면', id: 'L', now: '2026-12-21T00:00:00.000Z' }))

describe('옆면 보기 동작(소유자 요청 2026-12-21)', () => {
  it('면 고르기: 휴대폰은 옆면 시트를 열고, PC는 시트를 건드리지 않음', () => {
    const stores = make()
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
