// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { createLayout, type Item, type Tent } from '../core/model'
import { addItem, itemFromPreset } from '../core/ops/items'
import { PERSON_PRESETS } from '../core/person'
import { DEFAULT_FORMS, tentFromForm } from '../core/tentForm'
import { armGuide, endGuide, guideSteps, guideUnseen, loadGuide, nextGuideStep, startGuide, watchGuide } from './guide'
import { createStores, type Stores } from './stores'

const DOME: Tent = { name: '돔', inners: [], ...tentFromForm(DEFAULT_FORMS.dome) }
const FLAT: Tent = { name: '폴대 없음', outer: { kind: 'rect', w: 300, h: 200 }, inners: [] }
const MAT: Item = { id: 'm1', name: '매트', category: 'MAT', shape: { kind: 'rect', w: 51, h: 183 }, color: 'green', countsArea: true, x: 0, y: 0, rotation: 0 }
const LYING = PERSON_PRESETS.find((p) => p.person?.pose === 'lie')!

let stores: Stores
const guide = () => stores.ui.getState().guide
const commit = (f: Parameters<ReturnType<Stores['doc']['getState']>['commit']>[0]) => stores.doc.getState().commit(f)

beforeEach(() => {
  localStorage.clear()
  stores = createStores(createLayout(DOME, { name: '시험' }))
})

describe('처음 온 사람 안내(소유자 요청 2026-12-22): 시작과 기억', () => {
  it('한 번도 안 봤을 때만 준비되고, 준비하면 첫 단계부터 이어짐', () => {
    expect(guideUnseen()).toBe(true)
    expect(loadGuide()).toBeNull()
    armGuide()
    expect(guideUnseen()).toBe(false)
    expect(loadGuide()).toBe('add')
  })

  it('그만 보면 다시 뜨지 않고, 준비도 다시 되지 않음', () => {
    startGuide(stores)
    endGuide(stores)
    expect(guide()).toBeNull()
    expect(loadGuide()).toBeNull()
    armGuide()
    expect(loadGuide()).toBeNull()
  })

  it('단계는 기억해 새로 고쳐도 이어지고, 다시 시작하면 첫 단계부터', () => {
    startGuide(stores)
    nextGuideStep(stores)
    expect(loadGuide()).toBe('move')
    endGuide(stores)
    startGuide(stores)
    expect(guide()).toBe('add')
    expect(loadGuide()).toBe('add')
  })

  it('기억값이 이상하면 보지 않은 단계로 치지 않고 안내도 띄우지 않음', () => {
    localStorage.setItem('tentfit.guide', '???')
    expect(loadGuide()).toBeNull()
    expect(guideUnseen()).toBe(false)
  })
})

describe('안내 단계 넘어가기', () => {
  it('[다음]은 순서대로, 폴대가 없는 텐트는 옆면 단계를 뺌', () => {
    expect(guideSteps(stores.doc.getState().layout)).toEqual(['add', 'move', 'person', 'check', 'side'])
    startGuide(stores)
    const seen = [guide()]
    for (let i = 0; i < 5; i++) {
      nextGuideStep(stores)
      seen.push(guide())
    }
    expect(seen).toEqual(['add', 'move', 'person', 'check', 'side', 'end'])
    stores = createStores(createLayout(FLAT, { name: '시험' }))
    expect(guideSteps(stores.doc.getState().layout)).toEqual(['add', 'move', 'person', 'check'])
    stores.ui.getState().patch({ guide: 'check' })
    nextGuideStep(stores)
    expect(guide()).toBe('end')
  })

  it('물건을 놓으면 「옮기기」, 옮기거나 돌리면 「사람 올리기」로 저절로 넘어감', () => {
    const off = watchGuide(stores)
    startGuide(stores)
    commit((d) => addItem(d, MAT))
    expect(guide()).toBe('move')
    commit((d) => {
      d.items[0]!.color = 'blue'
    })
    expect(guide()).toBe('move')
    commit((d) => {
      d.items[0]!.rotation = 90
    })
    expect(guide()).toBe('person')
    off()
  })

  it('끄는 동안에는 기다렸다가 놓을 때 넘어감', () => {
    const off = watchGuide(stores)
    startGuide(stores)
    commit((d) => addItem(d, MAT))
    stores.doc.getState().beginGesture()
    commit((d) => {
      d.items[0]!.x = 30
    })
    expect(guide()).toBe('move')
    stores.doc.getState().endGesture()
    expect(guide()).toBe('person')
    off()
  })

  it('옮기기 전에 물건을 모두 지우면 「놓기」로 돌아감', () => {
    const off = watchGuide(stores)
    startGuide(stores)
    commit((d) => addItem(d, MAT))
    stores.doc.getState().undo()
    expect(guide()).toBe('add')
    off()
  })

  it('물건 없이 「놓기」를 건너뛰어도, 그 뒤에 놓은 물건을 옮기면 넘어감', () => {
    const off = watchGuide(stores)
    startGuide(stores)
    nextGuideStep(stores)
    commit((d) => addItem(d, MAT))
    expect(guide()).toBe('move')
    commit((d) => {
      d.items[0]!.x = 30
    })
    expect(guide()).toBe('person')
    off()
  })

  it('사람을 매트나 의자 위에 올리면(소유자 요청 2026-12-22) 「들어가는지 보기」로, 바닥에 놓기만 하면 그대로', () => {
    const off = watchGuide(stores)
    commit((d) => addItem(d, MAT))
    stores.ui.getState().patch({ guide: 'person' })
    commit((d) => addItem(d, { ...itemFromPreset(LYING, [80, 0]), id: 'p' }))
    expect(guide()).toBe('person')
    commit((d) => {
      d.items[1]!.x = 0
    })
    expect(guide()).toBe('check')
    off()
  })

  it('옮기다가 이미 사람을 올렸으면 「사람 올리기」는 건너뜀', () => {
    const off = watchGuide(stores)
    startGuide(stores)
    commit((d) => addItem(d, { ...itemFromPreset(LYING, [80, 0]), id: 'p' }))
    commit((d) => addItem(d, MAT))
    commit((d) => {
      d.items[0]!.x = 0
    })
    expect(guide()).toBe('check')
    off()
  })

  it('옆면을 고르면 끝 인사로, 이미 옆면을 보고 있었으면 바로 끝 인사로', () => {
    const off = watchGuide(stores)
    stores.ui.getState().patch({ guide: 'side' })
    stores.ui.getState().patch({ sideView: { face: null } })
    expect(guide()).toBe('side')
    stores.ui.getState().patch({ sideView: { face: 'front' } })
    expect(guide()).toBe('end')
    stores.ui.getState().patch({ guide: 'check' })
    nextGuideStep(stores)
    expect(guide()).toBe('end')
    off()
  })

  it('안내가 꺼져 있으면 물건을 놓아도 켜지지 않음', () => {
    const off = watchGuide(stores)
    commit((d) => addItem(d, MAT))
    expect(guide()).toBeNull()
    off()
  })
})
