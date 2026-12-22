import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLayout, type Item, type Layout, type Tent } from '../../core/model'
import { itemFromPreset } from '../../core/ops/items'
import { PERSON_PRESETS, personHeight, personShape } from '../../core/person'
import { clearLayoutRepo, deleteAllLayouts, deleteLayout, getLastLayoutId, getLayout, listLayoutSummaries, putLayout, setLastLayoutId } from '../layoutRepo'
import { getMemoryLayout } from '../memoryLayouts'
import { loadItemPresets } from '../presets'
import { memoryKv } from './kv'
import {
  buildBackup,
  deleteMyItem,
  deleteAllStoredLayouts,
  deleteMyTent,
  deleteStoredLayout,
  listMyItems,
  saveMyItem,
  flushSaves,
  importBackup,
  initStorage,
  listMyTents,
  resetStorageForTest,
  saveMyTent,
  savedToast,
  STORAGE_UNAVAILABLE_MESSAGE,
  storageStatus,
  takeUnreadableNotice,
  unreadableNotice,
} from './storage'

const TENT: Tent = { name: '터널', outer: { kind: 'rect', w: 600, h: 300 }, inners: [] }
const NOW = '2026-10-15T00:00:00.000Z'

function layout(id: string, name = `배치 ${id}`): Layout {
  return createLayout(TENT, { name, id, now: NOW })
}

afterEach(() => {
  resetStorageForTest()
  clearLayoutRepo()
  vi.useRealTimers()
})

describe('브라우저 저장(Plan 7)', () => {
  it('시작할 때 저장된 배치·마지막 배치·내 텐트를 불러옴, 깨진 배치는 건너뛰고 계속(지우지 않음)', async () => {
    const kv = memoryKv([
      ['layout:a', layout('a')],
      ['layout:bad', { nope: true }],
      ['settings', { lastLayoutId: 'a' }],
      ['myTents', { schemaVersion: 1, items: [{ id: 'my/1', model: '내 터널', tent: TENT }] }],
    ])
    await initStorage(kv)
    expect(storageStatus()).toBe('ok')
    expect(getLayout('a')?.name).toBe('배치 a')
    expect(getLayout('bad')).toBeUndefined()
    expect(getLastLayoutId()).toBe('a')
    expect(listMyTents().map((t) => t.model)).toEqual(['내 터널'])
    expect(kv.data.get('layout:bad')).toEqual({ nope: true })
  })

  it('배치를 바꾸면 1초 뒤 저장, flush는 바로, 마지막 배치도 저장', async () => {
    vi.useFakeTimers()
    const kv = memoryKv()
    await initStorage(kv)
    putLayout(layout('x'))
    expect(kv.data.has('layout:x')).toBe(false)
    await vi.advanceTimersByTimeAsync(1100)
    expect((kv.data.get('layout:x') as Layout).name).toBe('배치 x')
    putLayout({ ...layout('x'), name: '바뀜' })
    await flushSaves()
    expect((kv.data.get('layout:x') as Layout).name).toBe('바뀜')
    setLastLayoutId('x')
    await flushSaves()
    expect(kv.data.get('settings')).toMatchObject({ lastLayoutId: 'x' })
  })

  it('저장소가 없으면 메모리로만(상태 unavailable)', async () => {
    await initStorage(null)
    expect(storageStatus()).toBe('unavailable')
    putLayout(layout('m'))
    await flushSaves()
    expect(getLayout('m')).toBeDefined()
  })

  it('내 텐트 저장·지우기(새 id, 이름 겹치면 번호)', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    const a = (await saveMyTent({ ...TENT, name: '우리 텐트' })).preset
    const b = (await saveMyTent({ ...TENT, name: '우리 텐트' })).preset
    expect(listMyTents().map((t) => t.model)).toEqual(['우리 텐트', '우리 텐트 2'])
    expect(a.id).not.toBe(b.id)
    expect((kv.data.get('myTents') as { items: unknown[] }).items).toHaveLength(2)
    await deleteMyTent(a.id)
    expect(listMyTents().map((t) => t.id)).toEqual([b.id])
  })

  it('전체 백업 → 가져오기 왕복: 겹치는 id는 새 id·이름 「(가져옴)」, 모두 반영 또는 아무것도 안 함', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    putLayout(layout('p', '캠핑'))
    await saveMyTent({ ...TENT, name: '내 것' })
    await flushSaves()
    const backup = buildBackup(NOW)
    expect(backup).toMatchObject({ format: 'tentfit', layouts: [{ id: 'p' }], myTents: [{ model: '내 것' }] })
    const r = await importBackup(JSON.parse(JSON.stringify(backup)))
    expect(r).toEqual({ ok: true, layouts: 1, myTents: 1, writeFailed: false })
    const names = listLayoutSummaries().map((s) => s.name).sort()
    expect(names).toEqual(['캠핑', '캠핑 (가져옴)'])
    expect(listMyTents().map((t) => t.model)).toEqual(['내 것', '내 것 (가져옴)'])
    const bad = await importBackup({ format: 'tentfit', schemaVersion: 1, layouts: [{ id: 1 }] })
    expect(bad.ok).toBe(false)
    expect(listLayoutSummaries()).toHaveLength(2)
  })
})

describe('배치 지우기·내 도형(2026-10-15)', () => {
  it('배치를 지우면 메모리·저장소에서 빠지고, 마지막 배치였으면 그것도 비움', async () => {
    const kv = memoryKv([['layout:a', layout('a')], ['settings', { lastLayoutId: 'a' }]])
    await initStorage(kv)
    await deleteStoredLayout('a')
    expect(getLayout('a')).toBeUndefined()
    expect(kv.data.has('layout:a')).toBe(false)
    expect(getLastLayoutId()).toBeNull()
  })

  it('배치 전체 지우기: 메모리·저장소의 배치(저장 대기 중 포함)와 마지막 배치 기억이 빠지고, 내 텐트·복구 백업은 그대로(2026-10-16)', async () => {
    const kv = memoryKv([['layout:a', layout('a')], ['layout:b', layout('b')], ['settings', { lastLayoutId: 'a' }], ['corrupt:z', { broken: true }]])
    await initStorage(kv)
    await saveMyTent(TENT)
    putLayout(layout('c'))
    await deleteAllStoredLayouts()
    expect(listLayoutSummaries()).toEqual([])
    expect([...kv.data.keys()].filter((k) => k.startsWith('layout:'))).toEqual([])
    expect(getLastLayoutId()).toBeNull()
    expect((kv.data.get('settings') as { lastLayoutId?: string }).lastLayoutId).toBeUndefined()
    expect(listMyTents()).toHaveLength(1)
    expect(kv.data.has('myTents')).toBe(true)
    expect(kv.data.has('corrupt:z')).toBe(true)
    await flushSaves()
    expect([...kv.data.keys()].filter((k) => k.startsWith('layout:'))).toEqual([])
  })

  it('보관소 deleteAllLayouts는 이번에 연 배치 기억도 비운다', async () => {
    const kv = memoryKv([['layout:a', layout('a')], ['layout:b', layout('b')]])
    await initStorage(kv)
    setLastLayoutId('b')
    await deleteAllLayouts()
    expect(getLastLayoutId()).toBeNull()
    expect(getLayout('a')).toBeUndefined()
    expect(getLayout('b')).toBeUndefined()
  })

  it('내 도형 저장은 물건 높이를 옮기고, 높이가 없으면 칸을 만들지 않는다(2026-12-21)', async () => {
    await initStorage(memoryKv())
    const item = { id: 'h', name: '의자', shape: { kind: 'rect' as const, w: 50, h: 50 }, x: 0, y: 0, rotation: 0, color: 'red' as const, category: 'CHAIR' as const, countsArea: true }
    expect((await saveMyItem({ ...item, height: 72 })).preset.height).toBe(72)
    expect('height' in (await saveMyItem(item)).preset).toBe(false)
  })

  it('내 도형 저장은 사람 모형의 자세·키를 옮기고, 다시 열어도 사람(소유자 요청 2026-12-22)', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    const sit = itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!, [0, 0])
    const { preset } = await saveMyItem(sit)
    expect(preset).toMatchObject({ category: 'PERSON', person: { pose: 'sit', stature: 170 }, height: 92.5 })
    await initStorage(kv)
    expect(listMyItems().find((p) => p.id === preset.id)?.person).toEqual({ pose: 'sit', stature: 170 })
  })

  it('내 도형 저장은 의자 앉는 면 높이를 옮기고, 매트·의자 위에 있던 사람은 바닥에 앉은 사람으로(소유자 요청 2026-12-22)', async () => {
    await initStorage(memoryKv())
    const chair = { id: 'x', name: '의자', shape: { kind: 'rect' as const, w: 50, h: 50 }, x: 0, y: 0, rotation: 0, color: 'green' as const, category: 'CHAIR' as const, countsArea: true }
    expect((await saveMyItem({ ...chair, seatHeight: 30 })).preset.seatHeight).toBe(30)
    expect('seatHeight' in (await saveMyItem(chair)).preset).toBe(false)
    const sit = PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!
    for (const on of [{ seat: 22.5 }, { lift: 9 }]) {
      const person = { pose: 'sit' as const, stature: 170, ...on }
      const { preset } = await saveMyItem({ ...itemFromPreset(sit, [0, 0]), person, shape: personShape(person), height: personHeight(person) })
      expect(preset).toMatchObject({ person: { pose: 'sit', stature: 170 }, height: 92.5, shape: sit.shape })
      expect(Object.keys(preset.person!)).toEqual(['pose', 'stature'])
    }
  })

  it('전에 놓은 프리셋 의자는 열 때 그 제품의 앉는 면 높이를 채움(직접 만든 의자·이미 있는 값은 그대로)', async () => {
    const chair = (id: string, over: object) => ({ id, name: id, shape: { kind: 'rect', w: 50, h: 50 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true, ...over })
    const preset = loadItemPresets().find((p) => p.name === 'Chair Zero')!
    const old = { ...layout('old'), schemaVersion: 5, items: [chair('a', { presetId: preset.id }), chair('b', {}), chair('c', { presetId: preset.id, seatHeight: 30 })] }
    const seats = (id: string) => getMemoryLayout(id)!.items.map((it) => it.seatHeight)
    const kv = memoryKv()
    kv.data.set('layout:old', old)
    await initStorage(kv)
    expect(preset.seatHeight).toBe(16.5)
    expect(seats('old')).toEqual([16.5, undefined, 30])
    await importBackup({ format: 'tentfit', schemaVersion: 5, exportedAt: NOW, layouts: [{ ...old, id: 'imp' }], myTents: [], myItems: [] })
    expect(seats('imp')).toEqual([16.5, undefined, 30])
  })

  it('내 도형 저장(새 id·이름 겹치면 번호)·지우기, 다시 열면 불러오고 백업에도 들어감', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    const item = { id: 'x', name: '내 매트', shape: { kind: 'rect' as const, w: 190, h: 60 }, x: 5, y: 5, rotation: 30, color: 'green' as const, category: 'MAT' as const, countsArea: true }
    const a = (await saveMyItem(item)).preset
    await saveMyItem(item)
    expect(listMyItems().map((p) => p.name)).toEqual(['내 매트', '내 매트 2'])
    expect(a).toMatchObject({ category: 'MAT', shape: { kind: 'rect', w: 190, h: 60 }, color: 'green' })
    expect(a.id.startsWith('my/')).toBe(true)
    expect(buildBackup(NOW).myItems).toHaveLength(2)
    resetStorageForTest()
    await initStorage(kv)
    expect(listMyItems()).toHaveLength(2)
    await deleteMyItem(a.id)
    expect(listMyItems().map((p) => p.name)).toEqual(['내 매트 2'])
  })
})

describe('여러 탭(전체 점검 2026-11-30): 내 텐트·내 도형은 저장소의 최신 목록에 이번 변경만 얹어 씀', () => {
  const OTHER_TENT = { id: 'my/other', model: '다른 탭 텐트', tent: { ...TENT, name: '다른 탭 텐트' } }
  const OTHER_ITEM = { id: 'my/other-item', name: '다른 탭 도형', category: 'MAT' as const, shape: { kind: 'rect' as const, w: 100, h: 50 }, color: 'blue' as const, countsArea: true }

  it('다른 탭이 그사이 저장한 내 텐트를 지우지 않고, 이 탭 목록에도 보인다', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    // 다른 탭이 이 탭이 시작한 뒤에 저장
    kv.data.set('myTents', { schemaVersion: 1, items: [OTHER_TENT] })
    const mine = (await saveMyTent({ ...TENT, name: '이 탭 텐트' })).preset
    const stored = (kv.data.get('myTents') as { items: Array<{ id: string }> }).items.map((t) => t.id)
    expect(stored).toEqual(['my/other', mine.id])
    expect(listMyTents().map((t) => t.id)).toEqual(['my/other', mine.id])
    // 이 탭에서 자기 것을 지워도 다른 탭 것은 남음
    await deleteMyTent(mine.id)
    expect((kv.data.get('myTents') as { items: Array<{ id: string }> }).items.map((t) => t.id)).toEqual(['my/other'])
  })

  it('다른 탭이 그사이 저장한 내 도형을 지우지 않는다', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    kv.data.set('myItems', { schemaVersion: 1, items: [OTHER_ITEM] })
    const { preset: mine } = await saveMyItem({ id: 'i1', name: '이 탭 도형', shape: { kind: 'rect', w: 80, h: 40 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'CHAIR', countsArea: true })
    expect((kv.data.get('myItems') as { items: Array<{ id: string }> }).items.map((t) => t.id)).toEqual(['my/other-item', mine.id])
    expect(listMyItems().map((t) => t.id)).toEqual(['my/other-item', mine.id])
    await deleteMyItem(mine.id)
    expect((kv.data.get('myItems') as { items: Array<{ id: string }> }).items.map((t) => t.id)).toEqual(['my/other-item'])
  })

  it('가져오기도 다른 탭이 그사이 저장한 내 텐트·내 도형 뒤에 붙인다', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    kv.data.set('myTents', { schemaVersion: 1, items: [OTHER_TENT] })
    kv.data.set('myItems', { schemaVersion: 1, items: [OTHER_ITEM] })
    const file = { format: 'tentfit', schemaVersion: 1, exportedAt: NOW, layouts: [layout('imp')], myTents: [{ id: 'my/f', model: '파일 텐트', tent: TENT }], myItems: [] }
    expect((await importBackup(file)).ok).toBe(true)
    expect((kv.data.get('myTents') as { items: Array<{ id: string }> }).items.map((t) => t.id)).toEqual(['my/other', 'my/f'])
    expect((kv.data.get('myItems') as { items: Array<{ id: string }> }).items.map((t) => t.id)).toEqual(['my/other-item'])
    expect(kv.data.has('layout:imp')).toBe(true)
  })

  it('연달아 저장해도(앞 저장이 끝나기 전) 둘 다 남고 목록이 잠깐 비지 않는다', async () => {
    const kv = memoryKv()
    await initStorage(kv)
    const a = saveMyTent({ ...TENT, name: 'A' })
    const b = saveMyTent({ ...TENT, name: 'B' })
    expect(listMyTents().map((t) => t.model)).toEqual(['A', 'B'])
    await Promise.all([a, b])
    expect(listMyTents().map((t) => t.model)).toEqual(['A', 'B'])
    expect((kv.data.get('myTents') as { items: Array<{ model: string }> }).items.map((t) => t.model)).toEqual(['A', 'B'])
  })
})

describe('쓰기 실패(전체 점검 2026-11-30): 저장 공간 부족 등으로 못 쓰면 성공 문구 대신 실패를 알림', () => {
  function failingKv() {
    const kv = memoryKv()
    const quota = () => Promise.reject(new DOMException('가득 참', 'QuotaExceededError'))
    return { ...kv, setMany: quota, update: quota }
  }

  it('내 텐트·내 도형 저장과 가져오기가 쓰기 실패를 돌려주고, 문구는 실패 안내', async () => {
    await initStorage(failingKv())
    const t = await saveMyTent(TENT)
    expect(t.writeFailed).toBe(true)
    expect(storageStatus()).toBe('failed')
    expect(listMyTents()).toHaveLength(1) // 이번 세션에는 쓸 수 있음(메모리)
    expect(savedToast(t, '저장했어요')).toBe(STORAGE_UNAVAILABLE_MESSAGE)
    const i = await saveMyItem({ id: 'x', name: '매트', shape: { kind: 'rect', w: 190, h: 60 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'MAT', countsArea: true })
    expect(i.writeFailed).toBe(true)
    const r = await importBackup({ format: 'tentfit', schemaVersion: 1, exportedAt: NOW, layouts: [layout('imp')], myTents: [], myItems: [] })
    expect(r).toMatchObject({ ok: true, writeFailed: true })
  })

  it('쓰기가 되면 실패 아님, 문구는 그대로', async () => {
    await initStorage(memoryKv())
    const t = await saveMyTent(TENT)
    expect(t.writeFailed).toBe(false)
    expect(savedToast(t, '저장했어요')).toBe('저장했어요')
  })
})

describe('마지막 배치 기억(전체 점검 2026-11-30)', () => {
  it('시작 때 기억된 배치를 지워도, 그 뒤에 연 배치 기억은 남는다(저장 전·후 모두)', async () => {
    for (const flushFirst of [true, false]) {
      resetStorageForTest()
      clearLayoutRepo()
      const kv = memoryKv([['layout:a', layout('a')], ['layout:b', layout('b')], ['settings', { lastLayoutId: 'a' }]])
      await initStorage(kv)
      setLastLayoutId('a')
      setLastLayoutId('b')
      if (flushFirst) await flushSaves()
      await deleteLayout('a')
      await flushSaves()
      expect(kv.data.get('settings')).toEqual({ lastLayoutId: 'b' })
      expect(getLastLayoutId()).toBe('b')
    }
  })
})

describe('읽지 못하는 저장 데이터(전체 점검 2026-11-30): 더 새 버전이 저장한 것 등은 지우지 않고 제자리에 두고 알림', () => {
  const v2 = (id: string) => ({ ...layout(id), schemaVersion: 7, tent: { future: true } })
  const myTent = (id: string, model: string) => ({ id, model, tent: { ...TENT, name: model } })
  const FUTURE_TENT = { id: 'my/future', model: '새 형식 텐트', tent: { name: '새 형식', outer: { kind: 'spline' }, inners: [] } }
  const FUTURE_ITEM = { id: 'my/future-item', name: '새 형식 도형', shape: { kind: 'spline' } }
  const MAT: Item = { id: 'x', name: '매트', shape: { kind: 'rect', w: 190, h: 60 }, x: 0, y: 0, rotation: 0, color: 'green', category: 'MAT', countsArea: true }
  const items = (kv: ReturnType<typeof memoryKv>, key: string) => (kv.data.get(key) as { items: Array<{ id: string }> }).items

  it('배치: 원본이 그대로 남고, 저장·전체 지우기를 해도 남아 새 버전에서 다시 열린다', async () => {
    const kv = memoryKv([['layout:a', layout('a')], ['layout:n', v2('n')], ['settings', { lastLayoutId: 'n' }]])
    await initStorage(kv)
    expect(storageStatus()).toBe('ok')
    expect(listLayoutSummaries().map((l) => l.id)).toEqual(['a'])
    putLayout({ ...layout('a'), name: '고침' })
    await flushSaves()
    await deleteAllStoredLayouts()
    expect(kv.data.get('layout:n')).toEqual(v2('n'))
    expect([...kv.data.keys()].filter((k) => k.startsWith('corrupt:'))).toEqual([])
  })

  it('가져온 배치의 id가 읽지 못한 배치와 겹치면 새 id로(덮어쓰지 않음)', async () => {
    const kv = memoryKv([['layout:n', v2('n')]])
    await initStorage(kv)
    const file = { format: 'tentfit', schemaVersion: 1, exportedAt: NOW, layouts: [layout('n', '캠핑')], myTents: [], myItems: [] }
    expect(await importBackup(file)).toMatchObject({ ok: true, writeFailed: false })
    expect(kv.data.get('layout:n')).toEqual(v2('n'))
    expect(listLayoutSummaries().map((l) => l.name)).toEqual(['캠핑 (가져옴)'])
  })

  it('내 텐트·내 도형: 읽히는 것만 불러오고, 새로 저장하거나 지워도 못 읽은 것은 원본 그대로 남는다', async () => {
    const kv = memoryKv([
      ['myTents', { schemaVersion: 1, items: [FUTURE_TENT, myTent('my/1', '내 터널')] }],
      ['myItems', { schemaVersion: 1, items: [FUTURE_ITEM] }],
    ])
    await initStorage(kv)
    expect(listMyTents().map((t) => t.model)).toEqual(['내 터널'])
    expect(listMyItems()).toEqual([])
    const { preset } = await saveMyTent({ ...TENT, name: '추가' })
    await deleteMyTent('my/1')
    await saveMyItem(MAT)
    expect(listMyTents().map((t) => t.id)).toEqual([preset.id])
    expect(items(kv, 'myTents')).toHaveLength(2)
    expect(items(kv, 'myTents')).toContainEqual(FUTURE_TENT)
    expect(items(kv, 'myItems')).toContainEqual(FUTURE_ITEM)
    expect(items(kv, 'myItems')).toHaveLength(2)
  })

  it('목록 전체가 더 새 버전이면 덮어쓰지 않고 저장 실패로 알린다. 배치만 든 파일 가져오기는 된다', async () => {
    const future = { schemaVersion: 7, items: [FUTURE_TENT] }
    const kv = memoryKv([['myTents', future]])
    await initStorage(kv)
    const file = { format: 'tentfit', schemaVersion: 1, exportedAt: NOW, layouts: [layout('imp')], myTents: [], myItems: [] }
    expect(await importBackup(file)).toMatchObject({ ok: true, writeFailed: false })
    expect(kv.data.has('layout:imp')).toBe(true)
    expect((await saveMyTent(TENT)).writeFailed).toBe(true)
    expect(kv.data.get('myTents')).toEqual(future)
  })

  it('목록 자체가 깨졌으면 지금처럼 corrupt:로 옮기고 새로 시작한다', async () => {
    const kv = memoryKv([['myTents', 'broken']])
    await initStorage(kv)
    expect(kv.data.get('corrupt:myTents')).toBe('broken')
    expect((await saveMyTent(TENT)).writeFailed).toBe(false)
    expect(items(kv, 'myTents')).toHaveLength(1)
  })

  it('안내 문구: 종류별 개수, 편집기 토스트용은 한 번만. 못 읽은 것이 없으면 없음', async () => {
    await initStorage(memoryKv([['layout:a', layout('a')]]))
    expect(unreadableNotice()).toBeNull()
    expect(takeUnreadableNotice()).toBeNull()
    resetStorageForTest()
    await initStorage(
      memoryKv([
        ['layout:n', v2('n')],
        ['layout:m', v2('m')],
        ['myTents', { schemaVersion: 7, items: [FUTURE_TENT] }],
        ['myItems', { schemaVersion: 1, items: [FUTURE_ITEM] }],
      ]),
    )
    const text = '열 수 없는 배치 2개·내 텐트 1개·내 도형 1개가 있어요 · 지우지 않고 그대로 두었으니 새로 고쳐 최신 버전으로 열어 주세요'
    expect(unreadableNotice()).toBe(text)
    expect(takeUnreadableNotice()).toBe(text)
    expect(takeUnreadableNotice()).toBeNull()
    expect(unreadableNotice()).toBe(text)
  })
})
