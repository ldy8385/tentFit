import { describe, expect, it } from 'vitest'
import { createLayout, type Item, type Layout, type Tent } from '../core/model'
import { makeItem } from '../core/ops/items'
import { createDocStore } from '../store/doc'
import { createUiStore } from '../store/ui'
import { layoutBBox, worldToScreen } from '../view/viewport'
import { runShortcut, shortcutFor, type ShortcutKeyEvent } from './shortcuts'
import type { Stores } from './stores'

const TENT: Tent = { name: '시험 텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }

function key(code: string, over: Partial<ShortcutKeyEvent> = {}): ShortcutKeyEvent {
  return { code, key: code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, isComposing: false, ...over }
}
const OUT = { inInput: false }

function mat(name: string, x: number, y: number): Item {
  return makeItem({ name, shape: { kind: 'rect', w: 200, h: 60 }, color: 'blue', category: 'MAT', countsArea: true }, [x, y])
}

/** 물건이 미리 들어 있는 배치(기록 0칸)와, 시간을 손으로 돌리는 시계 */
function setup(items: Item[] = [mat('매트', 0, 0), mat('매트 2', 100, 50)]) {
  const layout: Layout = { ...createLayout(TENT, { name: '배치', now: '2026-10-08T00:00:00.000Z' }), items }
  let clock = 0
  const stores: Stores = { doc: createDocStore(layout, { now: () => clock }), ui: createUiStore() }
  return {
    stores,
    ids: items.map((it) => it.id),
    tick(ms: number) {
      clock += ms
    },
    item(id: string) {
      return stores.doc.getState().layout.items.find((it) => it.id === id)
    },
  }
}

describe('shortcutFor — event.code 기준(스펙 §4.5)', () => {
  it('표의 키를 동작으로 바꾼다', () => {
    expect(shortcutFor(key('Delete'), OUT)).toEqual({ type: 'delete' })
    expect(shortcutFor(key('Backspace'), OUT)).toEqual({ type: 'delete' })
    expect(shortcutFor(key('KeyZ', { ctrlKey: true }), OUT)).toEqual({ type: 'undo' })
    expect(shortcutFor(key('KeyZ', { metaKey: true }), OUT)).toEqual({ type: 'undo' })
    expect(shortcutFor(key('KeyZ', { ctrlKey: true, shiftKey: true }), OUT)).toEqual({ type: 'redo' })
    expect(shortcutFor(key('KeyZ', { metaKey: true, shiftKey: true }), OUT)).toEqual({ type: 'redo' })
    expect(shortcutFor(key('KeyY', { ctrlKey: true }), OUT)).toEqual({ type: 'redo' })
    expect(shortcutFor(key('KeyD', { ctrlKey: true }), OUT)).toEqual({ type: 'duplicate' })
    expect(shortcutFor(key('KeyD', { metaKey: true }), OUT)).toEqual({ type: 'duplicate' })
    expect(shortcutFor(key('KeyR'), OUT)).toEqual({ type: 'rotate90' })
    expect(shortcutFor(key('Digit1', { shiftKey: true, key: '!' }), OUT)).toEqual({ type: 'fit' })
    expect(shortcutFor(key('Escape'), OUT)).toEqual({ type: 'escape' })
  })

  it('화살표는 1cm, Shift+화살표는 10cm', () => {
    expect(shortcutFor(key('ArrowLeft'), OUT)).toEqual({ type: 'nudge', dx: -1, dy: 0 })
    expect(shortcutFor(key('ArrowRight'), OUT)).toEqual({ type: 'nudge', dx: 1, dy: 0 })
    expect(shortcutFor(key('ArrowUp'), OUT)).toEqual({ type: 'nudge', dx: 0, dy: -1 })
    expect(shortcutFor(key('ArrowDown', { shiftKey: true }), OUT)).toEqual({ type: 'nudge', dx: 0, dy: 10 })
    expect(shortcutFor(key('ArrowLeft', { shiftKey: true }), OUT)).toEqual({ type: 'nudge', dx: -10, dy: 0 })
  })

  it('한글 자판에서 key가 ㄱ이어도 code가 KeyR이면 90도 회전, KeyD+Ctrl이면 복제', () => {
    expect(shortcutFor(key('KeyR', { key: 'ㄱ' }), OUT)).toEqual({ type: 'rotate90' })
    expect(shortcutFor(key('KeyD', { key: 'ㅇ', ctrlKey: true }), OUT)).toEqual({ type: 'duplicate' })
    expect(shortcutFor(key('KeyZ', { key: 'ㅋ', metaKey: true }), OUT)).toEqual({ type: 'undo' })
  })

  it('Review Focus 3: 한글 조합 중(isComposing)에는 Backspace·R·화살표가 null', () => {
    for (const code of ['Backspace', 'Delete', 'KeyR', 'ArrowLeft', 'ArrowDown']) {
      expect(shortcutFor(key(code, { isComposing: true }), OUT)).toBeNull()
    }
    expect(shortcutFor(key('KeyZ', { ctrlKey: true, isComposing: true }), OUT)).toBeNull()
  })

  it("Review Focus 3: key가 'Process'(IME가 가로챈 키)면 null", () => {
    for (const code of ['Backspace', 'KeyR', 'ArrowUp', 'Digit1']) {
      expect(shortcutFor(key(code, { key: 'Process', shiftKey: code === 'Digit1' }), OUT)).toBeNull()
    }
  })

  it('Review Focus 3: 입력칸에 포커스가 있으면 null(입력칸 안 Ctrl+Z는 브라우저 기본)', () => {
    const IN = { inInput: true }
    for (const code of ['Backspace', 'Delete', 'KeyR', 'ArrowRight']) {
      expect(shortcutFor(key(code), IN)).toBeNull()
    }
    expect(shortcutFor(key('KeyZ', { ctrlKey: true }), IN)).toBeNull()
    expect(shortcutFor(key('KeyD', { metaKey: true }), IN)).toBeNull()
  })

  it('Esc는 입력 중·조합 중에도 동작한다', () => {
    expect(shortcutFor(key('Escape'), { inInput: true })).toEqual({ type: 'escape' })
    expect(shortcutFor(key('Escape', { isComposing: true, key: 'Process' }), OUT)).toEqual({ type: 'escape' })
  })

  it('브라우저·OS 조합(Ctrl+R 새로고침, Alt+화살표 뒤로 가기, Cmd+Y 기록, Shift+R)은 건드리지 않는다', () => {
    expect(shortcutFor(key('KeyR', { ctrlKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('KeyR', { metaKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('KeyR', { shiftKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('ArrowLeft', { altKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('ArrowLeft', { metaKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('KeyY', { metaKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('KeyZ', { ctrlKey: true, altKey: true }), OUT)).toBeNull()
    expect(shortcutFor(key('Digit1'), OUT)).toBeNull()
    expect(shortcutFor(key('KeyA'), OUT)).toBeNull()
  })

  it('보류 Minor #9: 메뉴에 포커스가 있으면 Esc 말고 모두 null', () => {
    const MENU = { inInput: false, inMenu: true }
    for (const code of ['Delete', 'Backspace', 'KeyR', 'ArrowLeft']) {
      expect(shortcutFor(key(code), MENU)).toBeNull()
    }
    expect(shortcutFor(key('KeyZ', { ctrlKey: true }), MENU)).toBeNull()
    expect(shortcutFor(key('Escape'), MENU)).toEqual({ type: 'escape' })
  })

  it('편집기 위 대화상자·오버레이가 열려 있으면 Esc까지 모두 null(대화상자가 Esc를 처리)', () => {
    const MODAL = { inInput: false, modalOpen: true }
    for (const code of ['Delete', 'Escape', 'KeyR', 'ArrowUp']) {
      expect(shortcutFor(key(code), MODAL)).toBeNull()
    }
    expect(shortcutFor(key('KeyZ', { metaKey: true }), MODAL)).toBeNull()
  })
})

describe('runShortcut', () => {
  it('선택이 없으면 delete·nudge·rotate90·duplicate는 false이고 문서가 그대로', () => {
    const { stores } = setup()
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'delete' }, stores)).toBe(false)
    expect(runShortcut({ type: 'nudge', dx: 1, dy: 0 }, stores)).toBe(false)
    expect(runShortcut({ type: 'rotate90' }, stores)).toBe(false)
    expect(runShortcut({ type: 'duplicate' }, stores)).toBe(false)
    expect(stores.doc.getState().layout).toBe(before)
    expect(stores.doc.getState().canUndo).toBe(false)
  })

  it('delete: 선택한 물건을 지우고 선택을 비운다. 실행 취소하면 돌아온다(Review Focus 4)', () => {
    const { stores, ids } = setup()
    stores.ui.getState().setSelection([ids[0]!])
    expect(runShortcut({ type: 'delete' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.items.map((it) => it.id)).toEqual([ids[1]])
    expect(stores.ui.getState().selection).toEqual([])
    expect(runShortcut({ type: 'undo' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.items.map((it) => it.id)).toEqual(ids)
  })

  it('nudge: 화살표 연타(500ms 안)는 실행 취소 1칸으로 합쳐진다', () => {
    const t = setup()
    const id = t.ids[0]!
    t.stores.ui.getState().setSelection([id])
    const right = shortcutFor(key('ArrowRight'), OUT)!
    expect(runShortcut(right, t.stores)).toBe(true)
    t.tick(100)
    runShortcut(right, t.stores)
    t.tick(100)
    runShortcut(right, t.stores)
    expect(t.item(id)?.x).toBe(3)
    expect(t.stores.doc.getState().undo()).toBe(true)
    expect(t.item(id)?.x).toBe(0)
    expect(t.stores.doc.getState().canUndo).toBe(false)
  })

  it('nudge: 쉬었다가 다시 누르면 따로 기록되고, Shift+화살표는 10cm', () => {
    const t = setup()
    const id = t.ids[0]!
    t.stores.ui.getState().setSelection([id])
    runShortcut(shortcutFor(key('ArrowDown', { shiftKey: true }), OUT)!, t.stores)
    t.tick(2000)
    runShortcut(shortcutFor(key('ArrowDown', { shiftKey: true }), OUT)!, t.stores)
    expect(t.item(id)?.y).toBe(20)
    t.stores.doc.getState().undo()
    expect(t.item(id)?.y).toBe(10)
    t.stores.doc.getState().undo()
    expect(t.item(id)?.y).toBe(0)
  })

  it('nudge: 선택이 바뀌면 500ms 안이어도 따로 기록된다', () => {
    const t = setup()
    const [a, b] = [t.ids[0]!, t.ids[1]!]
    t.stores.ui.getState().setSelection([a])
    runShortcut({ type: 'nudge', dx: 1, dy: 0 }, t.stores)
    t.tick(100)
    t.stores.ui.getState().setSelection([b])
    runShortcut({ type: 'nudge', dx: 1, dy: 0 }, t.stores)
    t.stores.doc.getState().undo()
    expect(t.item(a)?.x).toBe(1)
    expect(t.item(b)?.x).toBe(100)
  })

  it('nudge: 여러 개를 함께 옮긴다', () => {
    const t = setup()
    t.stores.ui.getState().setSelection(t.ids)
    runShortcut({ type: 'nudge', dx: -10, dy: 0 }, t.stores)
    expect(t.item(t.ids[0]!)?.x).toBe(-10)
    expect(t.item(t.ids[1]!)?.x).toBe(90)
  })

  it('rotate90: 1개면 제자리에서 90도', () => {
    const t = setup()
    const id = t.ids[1]!
    t.stores.ui.getState().setSelection([id])
    expect(runShortcut({ type: 'rotate90' }, t.stores)).toBe(true)
    expect(t.item(id)).toMatchObject({ x: 100, y: 50, rotation: 90 })
  })

  it('duplicate: 복제본이 생기고 새 물건이 선택된다', () => {
    const t = setup()
    t.stores.ui.getState().setSelection([t.ids[0]!])
    expect(runShortcut({ type: 'duplicate' }, t.stores)).toBe(true)
    const items = t.stores.doc.getState().layout.items
    expect(items).toHaveLength(3)
    const sel = t.stores.ui.getState().selection
    expect(sel).toHaveLength(1)
    expect(t.ids).not.toContain(sel[0])
  })

  it('undo·redo: 기록이 있을 때만 true', () => {
    const t = setup()
    expect(runShortcut({ type: 'undo' }, t.stores)).toBe(false)
    t.stores.ui.getState().setSelection([t.ids[0]!])
    runShortcut({ type: 'nudge', dx: 1, dy: 0 }, t.stores)
    expect(runShortcut({ type: 'undo' }, t.stores)).toBe(true)
    expect(runShortcut({ type: 'redo' }, t.stores)).toBe(true)
    expect(t.item(t.ids[0]!)?.x).toBe(1)
    expect(runShortcut({ type: 'redo' }, t.stores)).toBe(false)
  })

  it('fit: 배치 전체가 캔버스 가운데에 오게 맞춘다', () => {
    const t = setup()
    t.stores.ui.getState().setSize({ width: 800, height: 600 })
    expect(runShortcut({ type: 'fit' }, t.stores)).toBe(true)
    const v = t.stores.ui.getState().view
    const b = layoutBBox(t.stores.doc.getState().layout)
    const [cx, cy] = worldToScreen(v, [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2])
    expect(cx).toBeCloseTo(400, 0)
    expect(cy).toBeCloseTo(300, 0)
  })

  it('escape: 선택과 그룹 안 편집을 끝낸다. 끝낼 것이 없으면 false', () => {
    const t = setup()
    expect(runShortcut({ type: 'escape' }, t.stores)).toBe(false)
    t.stores.ui.getState().setSelection([t.ids[0]!])
    t.stores.ui.getState().patch({ scopeGroupId: 'g1' })
    expect(runShortcut({ type: 'escape' }, t.stores)).toBe(true)
    expect(t.stores.ui.getState().selection).toEqual([])
    expect(t.stores.ui.getState().scopeGroupId).toBeNull()
  })

  it('제스처(끌기·변형) 중에는 모든 단축키가 false이고 문서·선택이 그대로', () => {
    const t = setup()
    t.stores.ui.getState().setSelection([t.ids[0]!])
    t.stores.doc.getState().beginGesture()
    const before = t.stores.doc.getState().layout
    for (const a of [
      { type: 'delete' },
      { type: 'nudge', dx: 1, dy: 0 },
      { type: 'rotate90' },
      { type: 'duplicate' },
      { type: 'undo' },
      { type: 'fit' },
      { type: 'escape' },
    ] as const) {
      expect(runShortcut(a, t.stores)).toBe(false)
    }
    expect(t.stores.doc.getState().layout).toBe(before)
    expect(t.stores.ui.getState().selection).toEqual([t.ids[0]])
  })
})

describe('runShortcut — 텐트 편집 모드(R5)', () => {
  /** 사각형 400×300 외곽 + 매트 하나, 텐트 편집 모드 */
  function tentSetup(tent: Tent = TENT) {
    const item = mat('매트', 0, 0)
    const layout: Layout = { ...createLayout(tent, { name: '배치', now: '2026-10-08T00:00:00.000Z' }), items: [item] }
    const stores: Stores = { doc: createDocStore(layout), ui: createUiStore() }
    stores.ui.getState().setMode('tent')
    return { stores, itemId: item.id }
  }
  const TRIANGLE: Tent = {
    name: '세모',
    outer: { kind: 'polygon', points: [[-100, -100], [100, -100], [0, 100]] },
    inners: [],
  }

  it('Delete: 선택한 꼭짓점을 지우고 꼭짓점 선택을 비운다(실행 취소 1칸)', () => {
    const { stores } = tentSetup()
    stores.ui.getState().selectTentTarget('outer', 0)
    expect(runShortcut({ type: 'delete' }, stores)).toBe(true)
    const outer = stores.doc.getState().layout.tent.outer
    expect(outer.kind).toBe('polygon')
    expect(outer.kind === 'polygon' ? outer.points : []).toHaveLength(3)
    expect(stores.ui.getState().tentTarget).toBe('outer')
    expect(stores.ui.getState().vertexIndex).toBeNull()
    expect(runShortcut({ type: 'undo' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.tent.outer).toEqual({ kind: 'rect', w: 400, h: 300 })
  })

  it('Delete: 꼭짓점을 고르지 않았으면(대상만 있음) 아무것도 하지 않고 false', () => {
    const { stores } = tentSetup()
    stores.ui.getState().selectTentTarget('outer')
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'delete' }, stores)).toBe(false)
    expect(stores.doc.getState().layout).toBe(before)
  })

  it('Delete: 꼭짓점이 3개면 지우지 않고 사유를 토스트로 알린다(기록 없음)', () => {
    const { stores } = tentSetup(TRIANGLE)
    stores.ui.getState().selectTentTarget('outer', 1)
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'delete' }, stores)).toBe(true)
    expect(stores.doc.getState().layout).toBe(before)
    expect(stores.doc.getState().canUndo).toBe(false)
    expect(stores.ui.getState().toast).not.toBeNull()
  })

  it('Esc: 꼭짓점 선택 해제 → 대상 해제 → 끝낼 것이 없으면 false', () => {
    const { stores } = tentSetup()
    stores.ui.getState().selectTentTarget('outer', 2)
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState().tentTarget).toBe('outer')
    expect(stores.ui.getState().vertexIndex).toBeNull()
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState().tentTarget).toBeNull()
    expect(runShortcut({ type: 'escape' }, stores)).toBe(false)
    expect(stores.ui.getState().mode).toBe('tent')
  })

  it('화살표·R·Ctrl+D는 텐트 편집 모드에서 무시한다(물건이 선택돼 있어도 잠김)', () => {
    const { stores, itemId } = tentSetup()
    stores.ui.getState().setSelection([itemId])
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'nudge', dx: 10, dy: 0 }, stores)).toBe(false)
    expect(runShortcut({ type: 'rotate90' }, stores)).toBe(false)
    expect(runShortcut({ type: 'duplicate' }, stores)).toBe(false)
    expect(stores.doc.getState().layout).toBe(before)
  })

  it('Delete는 텐트 편집 모드에서 물건을 지우지 않는다', () => {
    const { stores, itemId } = tentSetup()
    stores.ui.getState().setSelection([itemId])
    expect(runShortcut({ type: 'delete' }, stores)).toBe(false)
    expect(stores.doc.getState().layout.items).toHaveLength(1)
  })

  it('실행 취소·다시 실행·맞춤 보기는 텐트 편집 모드에서도 그대로', () => {
    const { stores } = tentSetup()
    stores.ui.getState().selectTentTarget('outer', 3)
    runShortcut({ type: 'delete' }, stores)
    expect(runShortcut({ type: 'undo' }, stores)).toBe(true)
    expect(runShortcut({ type: 'redo' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.tent.outer.kind).toBe('polygon')
    stores.ui.getState().setSize({ width: 800, height: 600 })
    expect(runShortcut({ type: 'fit' }, stores)).toBe(true)
  })

  it('제스처(꼭짓점 끌기 등) 중에는 텐트 편집 단축키도 false', () => {
    const { stores } = tentSetup()
    stores.ui.getState().selectTentTarget('outer', 0)
    stores.doc.getState().beginGesture()
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'delete' }, stores)).toBe(false)
    expect(runShortcut({ type: 'escape' }, stores)).toBe(false)
    expect(stores.doc.getState().layout).toBe(before)
    expect(stores.ui.getState().vertexIndex).toBe(0)
  })
})

describe('runShortcut — 그리는 중(Plan 4.1 판단 Q5)', () => {
  function drawSetup() {
    const layout: Layout = createLayout(TENT, { name: '배치', now: '2026-10-12T00:00:00.000Z' })
    const stores: Stores = { doc: createDocStore(layout), ui: createUiStore() }
    stores.ui.getState().setMode('tent')
    stores.ui.getState().startDrawing('newInner')
    stores.ui.getState().setDrawPoints([[0, 0], [100, 0]])
    return stores
  }

  it('Ctrl/Cmd+Z는 문서가 아니라 마지막 점을 지운다', () => {
    const stores = drawSetup()
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'undo' }, stores)).toBe(true)
    expect(stores.ui.getState().drawing?.points).toEqual([[0, 0]])
    expect(stores.doc.getState().layout).toBe(before)
  })

  it('다시 실행은 무시(처리함으로 봄), Esc는 그리기 취소, Delete·화살표는 무시', () => {
    const stores = drawSetup()
    expect(runShortcut({ type: 'redo' }, stores)).toBe(true)
    expect(stores.ui.getState().drawing?.points).toHaveLength(2)
    expect(runShortcut({ type: 'delete' }, stores)).toBe(false)
    expect(runShortcut({ type: 'nudge', dx: 1, dy: 0 }, stores)).toBe(false)
    expect(stores.ui.getState().drawing?.points).toHaveLength(2)
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState().drawing).toBeNull()
  })
})

describe('runShortcut — 이너텐트 연결점(소유자 요청 2026-12-21)', () => {
  function linkSetup() {
    const tent: Tent = {
      ...TENT,
      inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 100 }, x: 0, y: 0, rotation: 0, links: [[0, 0], [10, 0]] }],
      poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 120 }],
    }
    const stores: Stores = { doc: createDocStore(createLayout(tent, { name: '배치', now: '2026-12-21T00:00:00.000Z' })), ui: createUiStore() }
    stores.ui.getState().setMode('tent')
    stores.ui.getState().selectTentTarget({ innerId: 'in' })
    return stores
  }

  it('찍는 중 Esc는 찍기만 끝냄(이너는 그대로 고름)', () => {
    const stores = linkSetup()
    stores.ui.getState().startLinkPlacing()
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState()).toMatchObject({ linkPlacing: false, tentTarget: { innerId: 'in' } })
  })

  it('고른 연결점: Delete는 그 점을 지우고, Esc는 고르기만 푼다', () => {
    const stores = linkSetup()
    stores.ui.getState().selectLink(1)
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState()).toMatchObject({ linkIndex: null, tentTarget: { innerId: 'in' } })
    stores.ui.getState().selectLink(0)
    expect(runShortcut({ type: 'delete' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.tent.inners[0]!.links).toEqual([[10, 0]])
    expect(stores.ui.getState().linkIndex).toBeNull()
  })
})

describe('runShortcut — 폴대(소유자 요청 2026-12-21)', () => {
  function poleSetup() {
    const tent: Tent = { ...TENT, poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 120 }] }
    const stores: Stores = { doc: createDocStore(createLayout(tent, { name: '배치', now: '2026-12-21T00:00:00.000Z' })), ui: createUiStore() }
    stores.ui.getState().setMode('tent')
    return stores
  }

  it('찍는 중: Ctrl/Cmd+Z는 마지막 점을 지우고, Esc는 찍기를 끝낸다(문서 그대로)', () => {
    const stores = poleSetup()
    stores.ui.getState().startPolePlacing('arch')
    stores.ui.getState().setPolePlacePoints([[0, 0]])
    const before = stores.doc.getState().layout
    expect(runShortcut({ type: 'undo' }, stores)).toBe(true)
    expect(stores.ui.getState().polePlacing?.points).toEqual([])
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState().polePlacing).toBeNull()
    expect(stores.doc.getState().layout).toBe(before)
  })

  it('고른 폴대: Delete는 그 폴대를 지우고, Esc는 고르기를 푼다', () => {
    const stores = poleSetup()
    stores.ui.getState().selectPole('p')
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState().poleId).toBeNull()
    stores.ui.getState().selectPole('p')
    expect(runShortcut({ type: 'delete' }, stores)).toBe(true)
    expect(stores.doc.getState().layout.tent.poles).toBeUndefined()
  })

  it('실시간 높이 보기 중 Esc는 그것만 끈다(고른 폴대·선택은 그대로)', () => {
    const stores = poleSetup()
    stores.ui.getState().selectPole('p')
    stores.ui.getState().patch({ heightProbe: true })
    expect(runShortcut({ type: 'escape' }, stores)).toBe(true)
    expect(stores.ui.getState()).toMatchObject({ heightProbe: false, poleId: 'p' })
  })
})
