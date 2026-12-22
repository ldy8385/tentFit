// 브라우저 저장(스펙 §5.5·§9, Plan 7 핵심 — 소유자 요청 2026-10-15 「텐트 만들면 저장 돼?」).
// - 배치는 메모리 보관소(memoryLayouts)가 원본이고, 바뀌면 1초 뒤 IndexedDB에 씁니다(떠날 때·flush 때는 바로).
// - 앱을 열 때 initStorage가 저장된 배치·마지막 배치·내 텐트를 메모리로 불러옵니다.
// - 읽지 못하는 배치·내 텐트·내 도형(더 새 버전이 저장한 것 등)은 건너뛰되 제자리에 원본 그대로 두고 개수를 알립니다. 새 버전에서 다시 열리게
//   지우거나 덮어쓰지 않습니다(소유자 2026-12-17, 전에는 알림 없이 corrupt:로 옮겨 다시 못 열었음). 목록 자체가 깨졌을 때만 corrupt:로 옮깁니다.
// - IndexedDB를 못 쓰면(사생활 보호·차단) 메모리로만 동작하고 상태를 'unavailable'로 알립니다(§9.6).
// - 전체 백업(내보내기 파일 §5.6)과 가져오기(§9.5: 전부 반영 또는 아무것도 안 함, 겹치는 id는 새 id·「(가져옴)」).
// - 내 도형(myItems, 2026-10-15): 물건을 이 브라우저의 라이브러리 「내 도형」으로. 배치 지우기도 여기서.
// - 내 텐트·내 도형은 쓸 때마다 저장소의 최신 목록을 읽어 이번 변경(추가·삭제)만 얹습니다(다른 탭이 그사이 저장한 것을 덮지 않게, 전체 점검 2026-11-30).
//   같은 배치를 두 탭에서 고치면 마지막에 저장한 쪽이 이깁니다(§9.1).
// 아직 없는 것: 여러 창 알림(BroadcastChannel — 다른 탭 변경은 다음 저장·새로 고침 때 보임), persist 요청, 백업 권유 배너.
import { useSyncExternalStore } from 'react'
import { migrateExportFile, migrateLayout, NewerVersionError, readMyItems, readMyTents, type StoredList } from '../../core/migrate'
import { newId, SCHEMA_VERSION, type ExportFile, type Item, type ItemPreset, type Layout, type Shape, type Tent, type TentPreset } from '../../core/model'
import { centerPolygon } from '../../core/polygonEdit'
import { withRadii } from '../../core/radii'
import { uniqueName } from '../../core/ops/items'
import { personHeight, personShape } from '../../core/person'
import { validateLayout } from '../../core/validate'
import { withPresetSeats } from '../presets'
import { deleteMemoryLayout, getMemoryLayout, listMemoryLayouts, putMemoryLayout } from '../memoryLayouts'
import type { Kv } from './kv'

export type StorageStatus = 'unknown' | 'ok' | 'unavailable' | 'failed'

/** 저장 불가·쓰기 실패 안내(시작 때 한 번, 저장 버튼·가져오기가 실패했을 때) */
export const STORAGE_UNAVAILABLE_MESSAGE = '이 브라우저에는 저장되지 않아요 · 메뉴의 [전체 백업]으로 파일에 남겨 주세요'

/** 저장 결과. writeFailed = 이번 쓰기가 실패함(저장 공간 부족 등). 저장소를 처음부터 못 쓰는 환경(메모리로만)은 false */
export type Saved<T> = { preset: T; writeFailed: boolean }

/** 저장 버튼 뒤 토스트: 쓰기가 실패했으면 성공 문구 대신 실패 안내(성공 문구가 실패 알림을 덮지 않게, 전체 점검 2026-11-30) */
export function savedToast(r: { writeFailed: boolean }, okText: string): string {
  return r.writeFailed ? STORAGE_UNAVAILABLE_MESSAGE : okText
}

/** 바뀐 뒤 저장까지(ms, §9.1) */
export const SAVE_DELAY_MS = 1000
const IMPORTED = ' (가져옴)'

let kv: Kv | null = null
let status: StorageStatus = 'unknown'
let restoredLast: string | null = null
/** 저장소 settings에 지금 적힌 마지막 배치(시작 때 읽은 값 → 쓸 때마다 갱신). 지운 배치가 이것일 때만 settings를 비웁니다 */
let savedLast: string | null = null
let myTents: TentPreset[] = []
let myItems: ItemPreset[] = []
/** 시작할 때 읽지 못해 제자리에 둔 것의 개수, 그 배치 id(가져오기가 같은 id로 덮어쓰지 않게) */
const unread = { layouts: new Set<string>(), tents: 0, items: 0 }
let unreadTold = false
const pendingLayouts = new Map<string, Layout>()
let pendingLast: string | null | undefined = undefined
let timer: ReturnType<typeof setTimeout> | null = null
let writing: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
let unbind: (() => void) | null = null

/** 내 텐트·내 도형 목록 변경. 같은 변경을 여러 번 얹어도 결과가 같아야 합니다(id 기준 추가·삭제) */
type ListOp<T> = (current: T[]) => T[]
/** 아직 저장소에 반영되지 않은 변경(반영되면 저장소 결과 위에 남은 것만 다시 얹어 화면 목록을 맞춤) */
const tentOps: Array<ListOp<TentPreset>> = []
const itemOps: Array<ListOp<ItemPreset>> = []

function addIfAbsent<T extends { id: string }>(add: readonly T[]): ListOp<T> {
  return (current) => [...current, ...add.filter((a) => !current.some((c) => c.id === a.id))]
}

function removeId<T extends { id: string }>(id: string): ListOp<T> {
  return (current) => current.filter((c) => c.id !== id)
}

/** 저장소 값을 목록으로. 없으면 빈 목록, 깨졌으면 이 탭의 목록. 더 새 버전의 목록이면 덮어쓰지 않게 던집니다(쓰기 실패로 알림) */
function storedList<T>(raw: unknown, read: (raw: unknown) => StoredList<T>, fallback: T[]): StoredList<T> {
  try {
    return read(raw)
  } catch (e) {
    if (e instanceof NewerVersionError) throw e
    return { items: fallback, unread: [] }
  }
}

/** 저장할 목록: 고친 목록 뒤에 읽지 못한 항목을 원본 그대로 */
function listEntry<T>(key: string, items: T[], stored: StoredList<T>): [string, unknown] {
  return [key, { schemaVersion: SCHEMA_VERSION, items: [...items, ...stored.unread] }]
}

function dropOp<T>(ops: Array<ListOp<T>>, op: ListOp<T> | undefined): void {
  if (op === undefined) return
  const i = ops.indexOf(op)
  if (i >= 0) ops.splice(i, 1)
}

/**
 * 내 텐트·내 도형을 바꿉니다. 화면 목록에는 바로 얹고, 저장소에는 한 트랜잭션에서 최신 목록을 읽어 얹어 씁니다(sets도 같이).
 * 저장소가 없으면 메모리로만.
 */
async function commitLists(change: { tents?: ListOp<TentPreset>; items?: ListOp<ItemPreset>; sets?: Array<[string, unknown]> }): Promise<boolean> {
  const { tents, items } = change
  const sets = change.sets ?? []
  if (tents !== undefined) myTents = tents(myTents)
  if (items !== undefined) myItems = items(myItems)
  notify()
  if (kv === null) return true
  if (tents === undefined && items === undefined) return write(sets)
  const target = kv
  if (tents !== undefined) tentOps.push(tents)
  if (items !== undefined) itemOps.push(items)
  const keys = [...(tents !== undefined ? ['myTents'] : []), ...(items !== undefined ? ['myItems'] : [])]
  return enqueue(async () => {
    const saved: { tents?: TentPreset[]; items?: ItemPreset[] } = {}
    try {
      await target.update(keys, (current) => {
        const out: Array<[string, unknown]> = [...sets]
        if (tents !== undefined) {
          const stored = storedList(current[0], readMyTents, myTents)
          saved.tents = tents(stored.items)
          out.push(listEntry('myTents', saved.tents, stored))
        }
        if (items !== undefined) {
          const stored = storedList(current[tents !== undefined ? 1 : 0], readMyItems, myItems)
          saved.items = items(stored.items)
          out.push(listEntry('myItems', saved.items, stored))
        }
        return out
      })
    } finally {
      dropOp(tentOps, tents)
      dropOp(itemOps, items)
    }
    // 저장소 결과(다른 탭 것 포함) 위에 아직 남은 변경을 얹어 화면 목록을 맞춤
    if (saved.tents !== undefined) myTents = tentOps.reduce((l, op) => op(l), saved.tents)
    if (saved.items !== undefined) myItems = itemOps.reduce((l, op) => op(l), saved.items)
    notify()
  })
}

function notify(): void {
  for (const l of listeners) l()
}

function fail(): void {
  if (status === 'ok') {
    status = 'failed'
    notify()
  }
}

/** 쓰기를 차례로 줄 세웁니다. 실패하면 상태를 'failed'로 알리고 false(다음 쓰기는 계속) */
function enqueue(op: () => Promise<void>): Promise<boolean> {
  const done = writing.then(op).then(
    () => true,
    () => {
      fail()
      return false
    },
  )
  writing = done.then(() => undefined)
  return done
}

/** 저장소에 씁니다. 쓰기가 실패했으면 false(저장소가 없으면 쓸 것이 없으니 true) */
async function write(entries: Array<[string, unknown]>, deletes: string[] = []): Promise<boolean> {
  if (kv === null || (entries.length === 0 && deletes.length === 0)) return true
  const target = kv
  return enqueue(async () => {
    if (entries.length > 0) await target.setMany(entries)
    if (deletes.length > 0) await target.delMany(deletes)
  })
}

/** 읽지 못한 목록의 항목 수 */
function countItems(raw: unknown): number {
  const items = (raw as { items?: unknown } | null)?.items
  return Array.isArray(items) ? items.length : 1
}

/**
 * 저장소를 열고 저장된 것을 메모리로 불러옵니다(앱 시작 때 한 번, 화면을 그리기 전).
 * store가 null이면 저장소 없이(메모리로만). 떠날 때(pagehide·숨김) 대기 중인 저장을 바로 씁니다.
 */
export async function initStorage(store: Kv | null): Promise<void> {
  kv = store
  if (store === null) {
    status = 'unavailable'
    notify()
    return
  }
  try {
    const entries = await store.entries()
    const corrupt: Array<[string, unknown]> = []
    const drop: string[] = []
    const moveToCorrupt = (key: string, value: unknown) => {
      corrupt.push([`corrupt:${key}`, value])
      drop.push(key)
    }
    for (const [key, value] of entries) {
      if (key.startsWith('layout:')) {
        try {
          putMemoryLayout(withPresetSeats(validateLayout(migrateLayout(value)).layout))
        } catch {
          unread.layouts.add(key.slice('layout:'.length))
        }
      } else if (key === 'settings') {
        const last = (value as { lastLayoutId?: unknown } | null)?.lastLayoutId
        restoredLast = typeof last === 'string' ? last : null
        savedLast = restoredLast
      } else if (key === 'myTents') {
        try {
          const stored = readMyTents(value)
          myTents = stored.items
          unread.tents = stored.unread.length
        } catch (e) {
          if (e instanceof NewerVersionError) unread.tents = countItems(value)
          else moveToCorrupt(key, value)
        }
      } else if (key === 'myItems') {
        try {
          const stored = readMyItems(value)
          myItems = stored.items
          unread.items = stored.unread.length
        } catch (e) {
          if (e instanceof NewerVersionError) unread.items = countItems(value)
          else moveToCorrupt(key, value)
        }
      }
    }
    status = 'ok'
    await write(corrupt, drop)
  } catch {
    kv = null
    status = 'unavailable'
  }
  notify()
  if (typeof window !== 'undefined' && unbind === null) {
    const flushNow = () => void flushSaves()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow()
    }
    window.addEventListener('pagehide', flushNow)
    document.addEventListener('visibilitychange', onVisibility)
    unbind = () => {
      window.removeEventListener('pagehide', flushNow)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }
}

export function storageStatus(): StorageStatus {
  return status
}

/** 읽지 못해 제자리에 둔 저장 데이터 안내(고르기 화면에 늘 보임). 없으면 null */
export function unreadableNotice(): string | null {
  const parts = [
    ['배치', unread.layouts.size],
    ['내 텐트', unread.tents],
    ['내 도형', unread.items],
  ]
    .filter(([, n]) => n !== 0)
    .map(([name, n]) => `${name} ${n}개`)
  if (parts.length === 0) return null
  return `열 수 없는 ${parts.join('·')}가 있어요 · 지우지 않고 그대로 두었으니 새로 고쳐 최신 버전으로 열어 주세요`
}

/** 같은 안내를 앱을 연 뒤 처음 한 번만(편집기 토스트용) */
export function takeUnreadableNotice(): string | null {
  if (unreadTold) return null
  const text = unreadableNotice()
  unreadTold = text !== null
  return text
}

/** 저장 상태를 구독(저장 불가 알림용) */
export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, storageStatus, storageStatus)
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** 시작할 때 불러온 마지막 배치 id */
export function restoredLastLayoutId(): string | null {
  return restoredLast
}

function schedule(): void {
  if (kv === null) return
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void flushSaves()
  }, SAVE_DELAY_MS)
}

/** 배치가 바뀜(보관소가 부름): 1초 뒤 저장 */
export function layoutChanged(layout: Layout): void {
  pendingLayouts.set(layout.id, layout)
  schedule()
}

/** 마지막으로 연 배치(보관소가 부름) */
export function lastLayoutChanged(id: string | null): void {
  pendingLast = id
  schedule()
}

/** 대기 중인 저장을 바로 씁니다(떠날 때·배치 전환·가져오기 전). */
export async function flushSaves(): Promise<void> {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  const entries: Array<[string, unknown]> = [...pendingLayouts.values()].map((l): [string, unknown] => [`layout:${l.id}`, l])
  pendingLayouts.clear()
  if (pendingLast !== undefined) {
    entries.push(['settings', { lastLayoutId: pendingLast ?? undefined }])
    savedLast = pendingLast
    pendingLast = undefined
  }
  await write(entries)
  await writing
}

// ── 내 텐트(§5.5 myTents) ───────────────────────────────────────

export function listMyTents(): TentPreset[] {
  return myTents
}

/** 내 텐트 목록 구독(고르기 화면) */
export function useMyTents(): TentPreset[] {
  return useSyncExternalStore(subscribe, listMyTents, listMyTents)
}

/** 지금 텐트를 내 텐트로(새 id, 이름이 겹치면 번호). 만든 프리셋과 쓰기 실패 여부를 돌려줍니다. */
export async function saveMyTent(tent: Tent): Promise<Saved<TentPreset>> {
  const model = uniqueName(
    myTents.map((t) => t.model),
    tent.name.trim() === '' ? '내 텐트' : tent.name.trim(),
  )
  const preset: TentPreset = { id: `my/${newId()}`, model, tent: { ...structuredClone(tent), name: model } }
  const ok = await commitLists({ tents: addIfAbsent([preset]) })
  return { preset, writeFailed: !ok }
}

export async function deleteMyTent(id: string): Promise<void> {
  await commitLists({ tents: removeId(id) })
}

// ── 배치 지우기 ──────────────────────────────────────────────────

/**
 * 배치를 메모리·저장소에서 지웁니다. 저장소에 마지막 배치로 적혀 있으면(아직 쓰지 않은 것 포함) 그 기억도 비웁니다.
 * 시작 때 읽은 값만 보면, 그 뒤 다른 배치를 연 기억까지 지워 새로 고칠 때 엉뚱한 배치가 열렸음(전체 점검 2026-11-30).
 */
export async function deleteStoredLayout(id: string): Promise<void> {
  deleteMemoryLayout(id)
  pendingLayouts.delete(id)
  if (restoredLast === id) restoredLast = null
  const clearLast = pendingLast === id || (pendingLast === undefined && savedLast === id)
  if (clearLast) {
    pendingLast = undefined
    savedLast = null
  }
  notify()
  await write(clearLast ? [['settings', { lastLayoutId: undefined }]] : [], [`layout:${id}`])
}

/**
 * 배치를 모두 지웁니다(내 배치 [전체 지우기], 2026-10-16). 저장 대기 중인 배치와 마지막 배치 기억도 비웁니다.
 * 내 텐트·내 도형·읽지 못해 제자리에 둔 배치·복구 백업(corrupt:)은 그대로입니다.
 */
export async function deleteAllStoredLayouts(): Promise<void> {
  const ids = new Set([...listMemoryLayouts().map((l) => l.id), ...pendingLayouts.keys()])
  for (const id of ids) deleteMemoryLayout(id)
  pendingLayouts.clear()
  restoredLast = null
  savedLast = null
  pendingLast = undefined
  notify()
  await write([['settings', { lastLayoutId: undefined }]], [...ids].map((id) => `layout:${id}`))
}

// ── 내 도형(§5.5 myItems) ───────────────────────────────────────

export function listMyItems(): ItemPreset[] {
  return myItems
}

/** 내 도형 목록 구독(라이브러리) */
export function useMyItems(): ItemPreset[] {
  return useSyncExternalStore(subscribe, listMyItems, listMyItems)
}

/** 다각형은 바운딩 박스 가운데가 원점이 되게(반지름 유지) */
function centered(shape: Shape): Shape {
  if (shape.kind !== 'polygon') return structuredClone(shape)
  return withRadii({ kind: 'polygon', points: centerPolygon(shape.points).points }, shape.radii)
}

/** 물건을 내 도형으로(새 id, 이름이 겹치면 번호, 위치·회전은 빼고 모양·색·카테고리·점유 면적만). 쓰기 실패 여부도 돌려줍니다 */
export async function saveMyItem(item: Item): Promise<Saved<ItemPreset>> {
  const name = uniqueName(
    myItems.map((p) => p.name),
    item.name.trim() === '' ? '내 도형' : item.name.trim(),
  )
  const preset: ItemPreset = { id: `my/${newId()}`, name, category: item.category, shape: centered(item.shape), color: item.color, countsArea: item.countsArea }
  if (item.height !== undefined) preset.height = item.height
  if (item.category === 'CHAIR' && item.seatHeight !== undefined) preset.seatHeight = item.seatHeight
  if (item.person !== undefined) {
    // 매트·의자 위에 있던 사람도 바닥에 있는 사람으로(받침은 놓을 때 다시 정함)
    const person = { pose: item.person.pose, stature: item.person.stature }
    preset.person = person
    preset.shape = personShape(person)
    preset.height = personHeight(person)
  }
  const ok = await commitLists({ items: addIfAbsent([preset]) })
  return { preset, writeFailed: !ok }
}

export async function deleteMyItem(id: string): Promise<void> {
  await commitLists({ items: removeId(id) })
}

/** 내 도형인지(id가 my/로 시작) */
export function isMyItem(p: { id: string }): boolean {
  return p.id.startsWith('my/')
}

// ── 백업·가져오기(§5.6·§9.5) ────────────────────────────────────

/** 전체 백업 파일 내용(모든 배치 + 내 텐트) */
export function buildBackup(now: string = new Date().toISOString()): ExportFile {
  return { format: 'tentfit', schemaVersion: SCHEMA_VERSION, exportedAt: now, layouts: listMemoryLayouts(), myTents, myItems }
}

/** ok = 파일을 받아들여 이 세션에 반영함. writeFailed = 그런데 브라우저 저장소에 쓰지 못함(새로 고치면 사라짐) */
export type ImportResult = { ok: true; layouts: number; myTents: number; writeFailed: boolean } | { ok: false; error: string }

/** 백업 파일을 합칩니다. 하나라도 틀리면 아무것도 바꾸지 않습니다. */
export async function importBackup(raw: unknown): Promise<ImportResult> {
  let file: ExportFile
  try {
    file = migrateExportFile(raw)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const layouts: Layout[] = []
  for (const [i, l] of file.layouts.entries()) {
    const v = validateLayout(l)
    if (!v.ok) return { ok: false, error: `배치 ${i + 1}(${l.name}): ${v.issues.find((x) => !x.fixed)?.message ?? '형식이 맞지 않아요'}` }
    layouts.push(v.layout)
  }
  await flushSaves()
  const names = listMemoryLayouts().map((l) => l.name)
  for (const l of layouts) {
    if (getMemoryLayout(l.id) !== undefined || unread.layouts.has(l.id)) {
      l.id = newId()
      l.name = uniqueName(names, `${l.name}${IMPORTED}`)
    }
    names.push(l.name)
    putMemoryLayout(withPresetSeats(l))
  }
  // 겹치는 id·이름은 이 탭 목록 기준으로 한 번만 정하고, 저장소에는 최신 목록 뒤에 붙입니다(배치와 한 트랜잭션)
  const tents = [...myTents]
  const addTents: TentPreset[] = []
  for (const t of file.myTents) {
    const clash = tents.some((x) => x.id === t.id)
    const add = clash ? { ...t, id: `my/${newId()}`, model: uniqueName(tents.map((x) => x.model), `${t.model}${IMPORTED}`) } : t
    tents.push(add)
    addTents.push(add)
  }
  const items = [...myItems]
  const addItems: ItemPreset[] = []
  for (const p of file.myItems) {
    const clash = items.some((x) => x.id === p.id)
    const add = clash ? { ...p, id: `my/${newId()}`, name: uniqueName(items.map((x) => x.name), `${p.name}${IMPORTED}`) } : p
    items.push(add)
    addItems.push(add)
  }
  // 더할 것이 있는 목록만 건드립니다(더 새 버전의 내 텐트 목록이 있어도 배치 가져오기는 되게)
  const saved = await commitLists({
    tents: addTents.length > 0 ? addIfAbsent(addTents) : undefined,
    items: addItems.length > 0 ? addIfAbsent(addItems) : undefined,
    sets: layouts.map((l): [string, unknown] => [`layout:${l.id}`, l]),
  })
  return { ok: true, layouts: layouts.length, myTents: file.myTents.length, writeFailed: !saved }
}

/** 시험용 */
export function resetStorageForTest(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
  kv = null
  status = 'unknown'
  restoredLast = null
  savedLast = null
  myTents = []
  myItems = []
  unread.layouts.clear()
  unread.tents = 0
  unread.items = 0
  unreadTold = false
  tentOps.length = 0
  itemOps.length = 0
  pendingLayouts.clear()
  pendingLast = undefined
  writing = Promise.resolve()
  unbind?.()
  unbind = null
}
