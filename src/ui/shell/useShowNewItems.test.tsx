// @vitest-environment happy-dom
import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCustomItem } from '../../app/actions'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout } from '../../core/model'
import { worldToScreen } from '../../view/viewport'
import { useShowNewItems } from './useShowNewItems'

let stores: Stores
const ui = () => stores.ui.getState()
const add = () => addCustomItem(stores, { name: '매트', shape: { kind: 'rect', w: 200, h: 60 }, color: 'green', category: 'MAT', countsArea: true })
/** 새 물건 아래 끝(텐트 아래 80cm)의 화면 y */
const bottomY = () => worldToScreen(ui().view, [0, 230])[1]

function Probe(p: { mobile: boolean }) {
  useShowNewItems(p.mobile)
  return null
}

function show(mobile: boolean) {
  render(
    <StoresProvider stores={stores}>
      <Probe mobile={mobile} />
    </StoresProvider>,
  )
}

beforeEach(() => {
  stores = createStores(createLayout({ name: '텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }, { name: '배치' }))
  ui().setSize({ width: 400, height: 600 })
  ui().setView({ zoom: 2, panX: 200, panY: 300 }) // y 0~600 = 월드 −150~150: 텐트만 보임
})

describe('새 물건이 화면 밖이면 다 보이게(소유자 승인 2026-12-28)', () => {
  it('PC: 놓자마자 맞추고 기다리는 목록을 비운다', () => {
    show(false)
    act(() => void add())
    expect(bottomY()).toBeLessThan(600)
    expect(ui().showItems).toEqual([])
  })

  it('휴대폰: 물건 목록이 열려 있는 동안은 그대로 두고, 선택 시트가 열리면 그 위에 보이게', () => {
    show(true)
    const before = ui().view
    act(() => {
      ui().patch({ mobileSheet: 'library' })
      add()
    })
    expect(ui().view).toBe(before)
    act(() => ui().patch({ mobileSheet: 'none' })) // 선택이 있어 선택 시트가 곧 열림
    expect(ui().view).toBe(before)
    act(() => {
      ui().setInsets({ top: 0, bottom: 250 })
      ui().patch({ mobileSheet: 'selection' })
    })
    expect(bottomY()).toBeLessThan(350)
    expect(ui().showItems).toEqual([])
  })

  it('휴대폰: 선택 없이 목록을 닫으면 바로 맞춘다', () => {
    show(true)
    act(() => {
      ui().patch({ mobileSheet: 'library' })
      add()
      ui().clearSelection()
    })
    act(() => ui().patch({ mobileSheet: 'none' }))
    expect(bottomY()).toBeLessThan(600)
  })

  it('캔버스 크기를 아직 모르면 잴 때까지 기다린다', () => {
    ui().setSize({ width: 0, height: 0 })
    show(false)
    act(() => void add())
    expect(ui().showItems).toHaveLength(1)
    act(() => ui().setSize({ width: 400, height: 600 }))
    expect(bottomY()).toBeLessThan(600)
  })
})
