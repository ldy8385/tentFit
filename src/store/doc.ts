// 문서 스토어(스펙 §7·§8). 배치(Layout)의 유일한 원본이고, immer 패치로 실행 취소·다시 실행을 기록합니다.
// - 모든 문서 변경은 commit(recipe) 한 곳으로 들어옵니다. recipe는 src/core/ops/** 함수를 부릅니다.
// - 실행 취소 대상은 tent·items·groups 경로의 패치뿐입니다. name·updatedAt·sourcePresetId는 바꾸되 기록하지 않습니다.
//   예외: 텐트 바꾸기처럼 tent·items·groups와 같은 커밋에서 바꾼 sourcePresetId·name은 그 칸에 함께 기록합니다(전체 점검 2026-11-30, 2026-12-28).
// - 사람이 무엇 위에 있는지(core/ops/people)는 배치를 열 때와 커밋마다 다시 정합니다. 커밋에서 바뀐 것은 그 커밋의 실행 취소 칸에 함께 들어갑니다.
// - 기록(패치 목록)은 상태 밖(클로저)에 두고, 화면에는 canUndo·canRedo만 내보냅니다.
import { applyPatches, enablePatches, produce, produceWithPatches, type Patch } from 'immer'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Layout } from '../core/model'
import { settlePeople } from '../core/ops/people'

enablePatches()

/** 실행 취소 최대 단계(§8). */
export const HISTORY_LIMIT = 200
/** 같은 coalesceKey 커밋을 1칸으로 합치는 간격(ms). 마지막 커밋 뒤부터 잽니다(§8 화살표 이동). */
export const COALESCE_MS = 500

/** coalesceKey: 같은 키로 COALESCE_MS 안에 연달아 커밋하면 실행 취소 1칸으로 합칩니다(예: 'nudge:<선택 id들>'). */
export type CommitOptions = { coalesceKey?: string }

export type DocState = {
  layout: Layout
  canUndo: boolean
  canRedo: boolean
  inGesture: boolean
  /** 배치를 통째로 바꾸고 실행 취소 기록을 비웁니다(배치 전환·새 배치). */
  load(layout: Layout): void
  /**
   * recipe로 배치를 바꿉니다(immer draft). 바뀐 게 없으면 false이고 아무것도 남기지 않습니다.
   * 바뀌면 updatedAt을 지금 시각으로 바꾸고(기록 밖) true입니다. recipe의 반환값은 버립니다.
   */
  commit(recipe: (d: Layout) => void, opts?: CommitOptions): boolean
  /** 배치 이름 바꾸기. 실행 취소 기록 밖입니다(§8). */
  rename(name: string): void
  /** 이 배치 텐트의 출처 프리셋 id(없으면 지움). 실행 취소 기록 밖입니다(로컬 [텐트 프리셋으로 저장]이 고칠 프리셋, 2026-10-16). */
  setSourcePresetId(id: string | undefined): void
  /** 제스처 중(inGesture)이면 무시하고 false. */
  undo(): boolean
  /** 제스처 중(inGesture)이면 무시하고 false. */
  redo(): boolean
  /** 끌기·변형 시작. 끝날 때까지 실행 취소·다시 실행을 막습니다. */
  beginGesture(): void
  endGesture(): void
}

export type DocStore = StoreApi<DocState>

/** 실행 취소 1칸. patches는 앞으로, inverse는 뒤로 적용할 순서 그대로 둡니다. */
type Entry = { patches: Patch[]; inverse: Patch[] }

/** 실행 취소 대상 경로(배치 최상위 키). */
const UNDO_ROOTS: ReadonlySet<string | number> = new Set(['tent', 'items', 'groups'])
/**
 * 혼자서는 기록하지 않지만 UNDO_ROOTS 변경과 같은 커밋이면 그 칸에 함께 기록하는 경로.
 * 텐트 바꾸기(swapTent)가 tent와 출처 프리셋을 함께 바꾸는데, 출처만 남으면 실행 취소 뒤 [프리셋 고치기]가 다른 프리셋을 덮었음.
 * 배치 이름도 자동으로 붙은 이름이면 같이 바뀝니다(2026-12-28).
 */
const ATTACHED_ROOTS: ReadonlySet<string | number> = new Set(['sourcePresetId', 'name'])

function undoable(patches: Patch[]): Patch[] {
  const root = (p: Patch) => (p.path.length > 0 ? p.path[0] : undefined)
  if (!patches.some((p) => UNDO_ROOTS.has(root(p) ?? ''))) return []
  return patches.filter((p) => {
    const r = root(p)
    return r !== undefined && (UNDO_ROOTS.has(r) || ATTACHED_ROOTS.has(r))
  })
}

export function createDocStore(initial: Layout, opts: { now?: () => number; historyLimit?: number } = {}): DocStore {
  const now = opts.now ?? Date.now
  const limit = Math.max(0, Math.floor(opts.historyLimit ?? HISTORY_LIMIT))
  let past: Entry[] = []
  let future: Entry[] = []
  /** 합칠 수 있는 맨 위 칸의 키와 마지막 커밋 시각. 다른 기록 조작이 끼면 null. */
  let open: { key: string; at: number } | null = null

  const stamp = (layout: Layout, at: number): Layout =>
    produce(layout, (d) => {
      d.updatedAt = new Date(at).toISOString()
    })

  /** 전에 저장한 배치에는 받침이 없음(저장 형식 5까지) */
  const settled = (layout: Layout): Layout =>
    produce(layout, (d) => {
      settlePeople(d)
    })

  return createStore<DocState>()((set, get) => {
    const flags = () => ({ canUndo: past.length > 0, canRedo: future.length > 0 })

    /** from 맨 위 칸을 꺼내 적용하고 to에 쌓습니다. */
    const travel = (from: Entry[], to: Entry[], pick: (e: Entry) => Patch[], left: (e: Entry) => Patch[]): boolean => {
      if (get().inGesture) return false
      const entry = from.pop()
      if (entry === undefined) return false
      to.push(entry)
      open = null
      // 그 뒤에 사용자가 고친 이름은 덮어쓰지 않음: 이 칸이 남긴 이름 그대로일 때만 되돌림
      const { name } = get().layout
      const named = left(entry).some((p) => p.path[0] === 'name' && p.value === name)
      const patches = pick(entry).filter((p) => p.path[0] !== 'name' || named)
      set({ layout: stamp(applyPatches(get().layout, patches), now()), ...flags() })
      return true
    }

    return {
      layout: settled(initial),
      canUndo: false,
      canRedo: false,
      inGesture: false,

      load(layout) {
        past = []
        future = []
        open = null
        set({ layout: settled(layout), canUndo: false, canRedo: false, inGesture: false })
      },

      commit(recipe, commitOpts) {
        const [next, patches, inverse] = produceWithPatches(get().layout, (d) => {
          recipe(d)
          settlePeople(d)
        })
        if (patches.length === 0) return false
        const at = now()
        const recorded = undoable(patches)
        if (recorded.length > 0) {
          const key = commitOpts?.coalesceKey
          const top = past[past.length - 1]
          if (key !== undefined && top !== undefined && open !== null && open.key === key && at - open.at <= COALESCE_MS) {
            top.patches.push(...recorded)
            top.inverse.unshift(...undoable(inverse))
          } else {
            past.push({ patches: recorded, inverse: undoable(inverse) })
            if (past.length > limit) past.splice(0, past.length - limit)
          }
          future = []
          open = key !== undefined ? { key, at } : null
        }
        set({ layout: stamp(next, at), ...flags() })
        return true
      },

      rename(name) {
        const layout = get().layout
        if (layout.name === name) return
        set({
          layout: produce(layout, (d) => {
            d.name = name
            d.updatedAt = new Date(now()).toISOString()
          }),
        })
      },

      setSourcePresetId(id) {
        const layout = get().layout
        if (layout.sourcePresetId === id) return
        set({
          layout: produce(layout, (d) => {
            if (id === undefined) delete d.sourcePresetId
            else d.sourcePresetId = id
            d.updatedAt = new Date(now()).toISOString()
          }),
        })
      },

      undo: () => travel(past, future, (e) => e.inverse, (e) => e.patches),
      redo: () => travel(future, past, (e) => e.patches, (e) => e.inverse),

      beginGesture() {
        if (!get().inGesture) set({ inGesture: true })
      },
      endGesture() {
        if (get().inGesture) set({ inGesture: false })
      },
    }
  })
}
