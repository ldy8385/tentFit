import { beforeEach, describe, expect, it } from 'vitest'
import { outerRing, pointInRing } from '../core/geom'
import { createLayout, type ItemPreset, type Layout } from '../core/model'
import {
  addCustomItem,
  addDrawnItem,
  addPresetItem,
  deleteAndDeselect,
  deleteSelected,
  duplicateSelected,
  replaceItemShape,
  resize,
  rotateBy90,
  rotateSelected90,
  setProps,
  setRotation,
} from './actions'
import legacyItems from '../test/fixtures/legacy-items.json'
import { defaultTentPreset } from '../test/genericTents'
import { itemPresetsFrom } from './presets'
import { createStores, type Stores } from './stores'

const MAT: ItemPreset = {
  id: 'items/mat-single-200x60',
  name: '캠핑 매트 1인',
  category: 'MAT',
  shape: { kind: 'rect', w: 200, h: 60 },
  color: 'green',
  countsArea: true,
}

function tunnelLayout(): Layout {
  return createLayout(defaultTentPreset().tent, { name: '테스트 배치', id: 'L1', now: '2026-10-08T00:00:00.000Z' })
}

let stores: Stores

/** 화면 800×600, 보기 가운데(400,300)가 월드 (0,0)이 되게 둡니다. */
beforeEach(() => {
  stores = createStores(tunnelLayout())
  const ui = stores.ui.getState()
  ui.setSize({ width: 800, height: 600 })
  ui.setInsets({ top: 0, bottom: 0 })
  ui.setView({ zoom: 1, panX: 400, panY: 300 })
})

const layout = () => stores.doc.getState().layout
const selection = () => stores.ui.getState().selection

describe('addPresetItem', () => {
  it('화면 가운데에 놓고 새 물건만 선택하고 id를 돌려준다', () => {
    const id = addPresetItem(stores, MAT)
    expect(layout().items).toHaveLength(1)
    const item = layout().items[0]
    expect(item).toMatchObject({ id, name: '캠핑 매트 1인', x: 0, y: 0, rotation: 0, presetId: MAT.id, countsArea: true })
    expect(item?.shape).toEqual({ kind: 'rect', w: 200, h: 60 })
    expect(selection()).toEqual([id])
  })

  it('같은 프리셋을 두 번 놓으면 이름에 번호가 붙고 (+20,+20) 비켜 놓는다', () => {
    addPresetItem(stores, MAT)
    const id2 = addPresetItem(stores, MAT)
    expect(layout().items.map((it) => it.name)).toEqual(['캠핑 매트 1인', '캠핑 매트 1인 2'])
    expect(layout().items[1]).toMatchObject({ id: id2, x: 20, y: 20 })
    expect(selection()).toEqual([id2])
  })

  it('리뷰 회귀: 라이브러리 시트(insets.bottom 684)가 열려 있어도 시트를 빼지 않은 화면 가운데에 놓는다', () => {
    // 휴대폰 캔버스 390×730, 4배 확대. 시트를 빼면 위 46px 띠의 가운데(월드 y −85.5)에 놓이던 문제
    const ui = stores.ui.getState()
    ui.setSize({ width: 390, height: 730 })
    ui.setInsets({ top: 0, bottom: 684 })
    ui.setView({ zoom: 4, panX: 195, panY: 365 })
    addPresetItem(stores, MAT)
    expect(layout().items[0]).toMatchObject({ x: 0, y: 0 })
  })

  it('위 배너(insets.top)는 빼고 가운데를 잡는다', () => {
    const ui = stores.ui.getState()
    ui.setInsets({ top: 40, bottom: 300 })
    addPresetItem(stores, MAT)
    expect(layout().items[0]).toMatchObject({ x: 0, y: 20 })
  })

  it('재검증 회귀: 추가하면 새 물건을 보이게 해 달라고 요청한다(revealRequest)', () => {
    const before = stores.ui.getState().revealRequest
    addPresetItem(stores, MAT)
    expect(stores.ui.getState().revealRequest).toBe(before + 1)
  })

  it('화면 가운데가 외곽 밖이면 외곽 안에 놓는다', () => {
    stores.ui.getState().setView({ zoom: 1, panX: -5000, panY: -5000 })
    addPresetItem(stores, MAT)
    const it0 = layout().items[0]
    if (!it0) throw new Error('물건이 없음')
    expect(pointInRing([it0.x, it0.y], outerRing(layout().tent))).toBe(true)
  })

  it('실행 취소 1번이면 물건이 사라지고 선택에서도 빠진다', () => {
    addPresetItem(stores, MAT)
    expect(stores.doc.getState().undo()).toBe(true)
    expect(layout().items).toHaveLength(0)
    expect(selection()).toEqual([])
  })

  it('파일 형식 프리셋(원형 스툴, 테스트 고정 데이터)도 놓을 수 있다', () => {
    const stool = itemPresetsFrom(legacyItems).find((p) => p.id === 'items/stool-round-d35')
    if (!stool) throw new Error('원형 스툴 프리셋 없음')
    addPresetItem(stores, stool)
    expect(layout().items[0]?.shape).toEqual({ kind: 'circle', d: 35 })
  })
})

describe('addCustomItem', () => {
  it('입력값대로 만들고 선택한다(치수는 0.1cm로 반올림)', () => {
    const id = addCustomItem(stores, {
      name: '새 도형',
      shape: { kind: 'rect', w: 100.04, h: 50 },
      color: 'pink',
      category: 'RUG',
      countsArea: false,
    })
    expect(layout().items[0]).toMatchObject({ id, name: '새 도형', color: 'pink', category: 'RUG', countsArea: false, x: 0, y: 0 })
    expect(layout().items[0]?.shape).toEqual({ kind: 'rect', w: 100, h: 50 })
    expect(layout().items[0]?.presetId).toBeUndefined()
    expect(selection()).toEqual([id])
  })
})

describe('deleteSelected', () => {
  it('선택한 물건을 지우고 선택을 비운다. 실행 취소하면 돌아온다', () => {
    const a = addPresetItem(stores, MAT)
    const b = addPresetItem(stores, MAT)
    stores.ui.getState().setSelection([a])
    deleteSelected(stores)
    expect(layout().items.map((it) => it.id)).toEqual([b])
    expect(selection()).toEqual([])
    stores.doc.getState().undo()
    expect(layout().items.map((it) => it.id)).toEqual([a, b])
  })

  it('선택이 없으면 아무것도 커밋하지 않는다', () => {
    addPresetItem(stores, MAT)
    stores.ui.getState().clearSelection()
    const before = layout()
    deleteSelected(stores)
    expect(layout()).toBe(before)
  })
})

describe('duplicateSelected', () => {
  it('복제본을 (+20,+20)에 다음 번호 이름으로 만들고 복제본을 선택한다', () => {
    const a = addPresetItem(stores, MAT)
    const created = duplicateSelected(stores)
    expect(created).toHaveLength(1)
    expect(created[0]).not.toBe(a)
    expect(layout().items.map((it) => it.name)).toEqual(['캠핑 매트 1인', '캠핑 매트 1인 2'])
    expect(layout().items[1]).toMatchObject({ id: created[0], x: 20, y: 20 })
    expect(selection()).toEqual(created)
  })

  it('재검증 회귀: 복제하면 복제본을 보이게 해 달라고 요청하고, 선택이 없으면 요청하지 않는다', () => {
    addPresetItem(stores, MAT)
    const before = stores.ui.getState().revealRequest
    duplicateSelected(stores)
    expect(stores.ui.getState().revealRequest).toBe(before + 1)
    stores.ui.getState().setSelection([])
    duplicateSelected(stores)
    expect(stores.ui.getState().revealRequest).toBe(before + 1)
  })

  it('선택이 없으면 빈 배열이고 문서는 그대로다', () => {
    addPresetItem(stores, MAT)
    stores.ui.getState().clearSelection()
    const before = layout()
    expect(duplicateSelected(stores)).toEqual([])
    expect(layout()).toBe(before)
  })
})

describe('rotateSelected90', () => {
  it('1개면 제자리에서 90° 돈다', () => {
    addPresetItem(stores, MAT)
    rotateSelected90(stores)
    expect(layout().items[0]).toMatchObject({ x: 0, y: 0, rotation: 90 })
    rotateSelected90(stores)
    expect(layout().items[0]?.rotation).toBe(180)
  })

  it('여러 개면 선택 전체 바운딩 박스 중심을 기준으로 돈다', () => {
    const a = addPresetItem(stores, MAT) // (0,0) 200×60
    const b = addPresetItem(stores, MAT) // (20,20)
    stores.ui.getState().setSelection([a, b])
    rotateSelected90(stores)
    // 바운딩 박스 x −100~120, y −30~50 → 중심 (10, 10). (0,0) → (20,0), (20,20) → (0,20)
    expect(layout().items[0]).toMatchObject({ x: 20, y: 0, rotation: 90 })
    expect(layout().items[1]).toMatchObject({ x: 0, y: 20, rotation: 90 })
  })

  it('선택이 없으면 문서는 그대로다', () => {
    addPresetItem(stores, MAT)
    stores.ui.getState().clearSelection()
    const before = layout()
    rotateSelected90(stores)
    expect(layout()).toBe(before)
  })
})

describe('패널 동작(commands.ts에서 옮겨 온 구현)', () => {
  it('rotateBy90은 넘긴 id를 돌리고, rotateSelected90과 같은 결과다(선택 1개)', () => {
    const a = addPresetItem(stores, MAT)
    rotateBy90(stores, [a])
    expect(layout().items[0]).toMatchObject({ x: 0, y: 0, rotation: 90 })
    stores.ui.getState().setSelection([a])
    rotateSelected90(stores)
    expect(layout().items[0]?.rotation).toBe(180)
  })

  it('rotateBy90에 빈 목록을 주면 문서는 그대로다', () => {
    addPresetItem(stores, MAT)
    const before = layout()
    rotateBy90(stores, [])
    expect(layout()).toBe(before)
  })

  it('deleteAndDeselect는 넘긴 id를 지우고 선택을 비운다. 실행 취소 1번에 돌아온다', () => {
    const a = addPresetItem(stores, MAT)
    const b = addPresetItem(stores, MAT)
    stores.ui.getState().setSelection([a, b])
    deleteAndDeselect(stores, [b])
    expect(layout().items.map((it) => it.id)).toEqual([a])
    expect(selection()).toEqual([])
    stores.doc.getState().undo()
    expect(layout().items.map((it) => it.id)).toEqual([a, b])
  })

  it('setRotation은 기준 물건의 회전을 normAngle(deg)로 맞추고, 같은 각이면 커밋하지 않는다', () => {
    const a = addPresetItem(stores, MAT)
    setRotation(stores, [a], 400)
    expect(layout().items[0]?.rotation).toBe(40)
    const before = layout()
    setRotation(stores, [a], 40)
    expect(layout()).toBe(before)
  })

  it('setProps·resize는 그 물건만 바꾼다', () => {
    const a = addPresetItem(stores, MAT)
    setProps(stores, a, { name: '두꺼운 매트', color: 'pink' })
    resize(stores, a, { w: 190 })
    expect(layout().items[0]).toMatchObject({ name: '두꺼운 매트', color: 'pink' })
    expect(layout().items[0]?.shape).toEqual({ kind: 'rect', w: 190, h: 60 })
  })
})

describe('물건 높이(모양 편집 화면 「높이」 칸, 2026-12-21)', () => {
  it('그려서 추가: 매트 기본 높이(9)와 같으면 칸을 만들지 않고, 다르면 그 높이로', () => {
    const shape = { kind: 'rect' as const, w: 100, h: 50 }
    const a = addDrawnItem(stores, '매트', shape, 9)
    const b = addDrawnItem(stores, '박스', shape, 35)
    expect('height' in layout().items.find((it) => it.id === a)!).toBe(false)
    expect(layout().items.find((it) => it.id === b)!.height).toBe(35)
  })

  it('모양 편집 적용: 모양과 높이가 실행 취소 1칸, 높이가 그대로면 칸을 만들지 않는다', () => {
    const id = addCustomItem(stores, { name: '의자', shape: { kind: 'rect', w: 50, h: 50 }, color: 'red', category: 'CHAIR', countsArea: true })
    replaceItemShape(stores, id, { kind: 'rect', w: 60, h: 50 }, 50)
    expect('height' in layout().items.find((it) => it.id === id)!).toBe(false)
    replaceItemShape(stores, id, { kind: 'rect', w: 60, h: 50 }, 72)
    expect(layout().items.find((it) => it.id === id)!.height).toBe(72)
    stores.doc.getState().undo()
    expect('height' in layout().items.find((it) => it.id === id)!).toBe(false)
  })
})
