import { describe, expect, it } from 'vitest'
import { MigrateError, migrateExportFile, migrateLayout, NewerVersionError, readMyItems, readMyTents } from './migrate'
import type { ItemPreset, Layout, TentPreset } from './model'

/** 버전 1로 저장된 배치(폴대가 생기기 전, 2026-12-21) */
type LayoutV1 = Omit<Layout, 'schemaVersion'> & { schemaVersion: number }

function layoutV1(): LayoutV1 {
  return {
    schemaVersion: 1,
    id: 'layout-1',
    name: '터널 4인 배치',
    createdAt: '2026-10-07T03:00:00.000Z',
    updatedAt: '2026-10-07T03:10:00.000Z',
    tent: {
      name: '터널 4인 예시',
      outer: { kind: 'rect', w: 620, h: 320 },
      outerTemplate: { kind: 'rect', w: 620, h: 320 },
      inners: [
        { id: 'inner-1', name: '이너 1', shape: { kind: 'rect', w: 220, h: 300 }, x: -200, y: 0, rotation: 0 },
      ],
    },
    sourcePresetId: 'generic/tunnel-4',
    items: [
      {
        id: 'item-1',
        name: '매트',
        shape: { kind: 'rect', w: 200, h: 60 },
        x: -200,
        y: 0,
        rotation: 90,
        color: 'green',
        category: 'MAT',
        countsArea: true,
      },
    ],
    groups: [],
  }
}

const myTent: TentPreset = {
  id: 'my/우리 텐트',
  model: '우리 텐트',
  tent: { name: '우리 텐트', outer: { kind: 'circle', d: 400 }, outerTemplate: { kind: 'circle', d: 400 }, inners: [] },
}

const myItem: ItemPreset = {
  id: 'my-item-1',
  name: '아이스박스',
  category: 'ETC',
  shape: { kind: 'rect', w: 60, h: 40 },
  color: 'blue',
  countsArea: true,
}

function catchMigrate(fn: () => unknown): MigrateError {
  try {
    fn()
  } catch (e) {
    if (e instanceof MigrateError) return e
    throw e
  }
  throw new Error('MigrateError가 나지 않았어요')
}

describe('MigrateError', () => {
  it('Error를 상속하고 path를 가진다', () => {
    const e = new MigrateError('메시지', 'items.0.color')
    expect(e).toBeInstanceOf(Error)
    expect(e.name).toBe('MigrateError')
    expect(e.message).toBe('메시지')
    expect(e.path).toBe('items.0.color')
  })
})

describe('migrateLayout', () => {
  it('버전 1은 버전 7로 올린다(폴대·높이 없이 그대로)', () => {
    const raw = layoutV1()
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
  })

  it('버전 2(폴대 있음)는 7로 올리고 그대로 둔다', () => {
    const raw = { ...layoutV1(), schemaVersion: 2, tent: { ...layoutV1().tent, poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 120 }] } }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
  })

  it('버전 3(물건 높이 있음)은 7로 올리고 그대로 둔다', () => {
    const v1 = layoutV1()
    const raw = { ...v1, schemaVersion: 3, items: v1.items.map((it) => ({ ...it, height: 42 })) }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
  })

  it('버전 4(폴대 기울기 있음)는 7로 올리고 그대로 둔다', () => {
    const v1 = layoutV1()
    const raw = { ...v1, schemaVersion: 4, tent: { ...v1.tent, poles: [{ id: 'p', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150, lean: -25 }] } }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
  })

  it('버전 5(사람 모형 있음)는 7로 올리고 그대로 둔다', () => {
    const v1 = layoutV1()
    const raw = { ...v1, schemaVersion: 5, items: v1.items.map((it) => ({ ...it, category: 'PERSON', height: 92.5, person: { pose: 'sit', stature: 170 } })) }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
    const tall = { ...raw, items: raw.items.map((it) => ({ ...it, person: { pose: 'sit', stature: 300 } })) }
    expect(catchMigrate(() => migrateLayout(tall)).path).toBe('items.0.person.stature')
  })

  it('버전 6(의자 앉는 면 높이·사람 받침 있음)은 7로 올리고 그대로 둔다', () => {
    const v1 = layoutV1()
    const [first] = v1.items
    const raw = {
      ...v1,
      schemaVersion: 6,
      items: [
        { ...first!, category: 'CHAIR', height: 65, seatHeight: 22.5 },
        { ...first!, id: 'p1', category: 'PERSON', height: 115, person: { pose: 'sit', stature: 170, seat: 22.5 } },
        { ...first!, id: 'p2', category: 'PERSON', height: 32.8, person: { pose: 'lie', stature: 170, lift: 9 } },
      ],
    }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual({ ...raw, schemaVersion: 7 })
  })

  it('버전 7(야전침대·난로 분류 있음)을 그대로 통과시킨다', () => {
    const v1 = layoutV1()
    const [first] = v1.items
    const raw = { ...v1, schemaVersion: 7, items: [{ ...first!, category: 'COT', height: 16.5 }, { ...first!, id: 's', category: 'STOVE', height: 58.3 }] }
    expect(migrateLayout(JSON.parse(JSON.stringify(raw)))).toEqual(raw)
  })

  it('모르는 키는 버린다', () => {
    const raw = { ...layoutV1(), extra: 123 }
    expect('extra' in migrateLayout(raw)).toBe(false)
  })

  it('schemaVersion 8은 MigrateError(path schemaVersion)', () => {
    const e = catchMigrate(() => migrateLayout({ ...layoutV1(), schemaVersion: 8 }))
    expect(e.path).toBe('schemaVersion')
    expect(e.message).toContain('더 새로운 버전(8)')
  })

  it('schemaVersion이 없거나 숫자가 아니거나 0이면 MigrateError', () => {
    const noVersion: Record<string, unknown> = { ...layoutV1() }
    delete noVersion.schemaVersion
    expect(catchMigrate(() => migrateLayout(noVersion)).path).toBe('schemaVersion')
    expect(catchMigrate(() => migrateLayout({ ...layoutV1(), schemaVersion: '1' })).path).toBe('schemaVersion')
    expect(catchMigrate(() => migrateLayout({ ...layoutV1(), schemaVersion: 0 })).path).toBe('schemaVersion')
  })

  it('객체가 아니면 루트 경로', () => {
    expect(catchMigrate(() => migrateLayout(null)).path).toBe('')
    expect(catchMigrate(() => migrateLayout([layoutV1()])).path).toBe('')
    expect(catchMigrate(() => migrateLayout('layout')).path).toBe('')
  })

  it('필드 오류는 첫 이슈의 경로(items.0.color)', () => {
    const raw = JSON.parse(JSON.stringify(layoutV1())) as { items: Array<{ color: string }> }
    raw.items[0]!.color = 'red'
    const e = catchMigrate(() => migrateLayout(raw))
    expect(e.path).toBe('items.0.color')
    expect(e.message).toContain('items.0.color')
  })

  it('범위 밖 좌표도 경로로 알린다', () => {
    const raw = layoutV1()
    raw.tent.inners[0]!.x = 10001
    expect(catchMigrate(() => migrateLayout(raw)).path).toBe('tent.inners.0.x')
  })
})

describe('migrateExportFile', () => {
  const file = () => ({
    format: 'tentfit',
    schemaVersion: 1,
    exportedAt: '2026-10-07T12:00:00+09:00',
    layouts: [layoutV1()],
    myTents: [myTent],
    myItems: [myItem],
  })

  it('버전 1 파일은 안의 배치까지 버전 7로 올린다', () => {
    const f = file()
    expect(migrateExportFile(JSON.parse(JSON.stringify(f)))).toEqual({ ...f, schemaVersion: 7, layouts: [{ ...layoutV1(), schemaVersion: 7 }] })
  })

  it('format이 다르면 path format', () => {
    expect(catchMigrate(() => migrateExportFile({ ...file(), format: 'other' })).path).toBe('format')
    expect(catchMigrate(() => migrateExportFile({ layouts: [] })).path).toBe('format')
  })

  it('파일 버전 8은 MigrateError', () => {
    expect(catchMigrate(() => migrateExportFile({ ...file(), schemaVersion: 8 })).path).toBe('schemaVersion')
  })

  it('안의 배치 버전·필드 오류는 layouts.N 경로', () => {
    const v2 = file()
    v2.layouts = [{ ...layoutV1(), schemaVersion: 8 }]
    expect(catchMigrate(() => migrateExportFile(v2)).path).toBe('layouts.0.schemaVersion')

    const badColor = JSON.parse(JSON.stringify(file())) as { layouts: Array<{ items: Array<{ color: string }> }> }
    badColor.layouts[0]!.items[0]!.color = 'red'
    expect(catchMigrate(() => migrateExportFile(badColor)).path).toBe('layouts.0.items.0.color')
  })
})

describe('readMyTents / readMyItems', () => {
  it('정상 값에서 목록을 꺼낸다', () => {
    expect(readMyTents({ schemaVersion: 1, items: [myTent] })).toEqual({ items: [myTent], unread: [] })
    expect(readMyItems({ schemaVersion: 1, items: [myItem] })).toEqual({ items: [myItem], unread: [] })
  })

  it('키가 없으면(undefined) 빈 목록', () => {
    expect(readMyTents(undefined)).toEqual({ items: [], unread: [] })
    expect(readMyItems(undefined)).toEqual({ items: [], unread: [] })
  })

  it('항목 하나를 읽지 못해도 나머지는 읽고, 못 읽은 것은 원본 그대로 돌려준다(전체 점검 2026-11-30)', () => {
    const badTent = { ...myTent, model: '' }
    expect(readMyTents({ schemaVersion: 1, items: [badTent, myTent] })).toEqual({ items: [myTent], unread: [badTent] })
    const badItem = { ...myItem, color: 'red' }
    expect(readMyItems({ schemaVersion: 1, items: [myItem, badItem, null] })).toEqual({ items: [myItem], unread: [badItem, null] })
  })

  it('더 새 버전은 NewerVersionError, 목록이 아니면 MigrateError', () => {
    expect(catchMigrate(() => readMyTents({ schemaVersion: 8, items: [] }))).toBeInstanceOf(NewerVersionError)
    expect(catchMigrate(() => migrateLayout({ ...layoutV1(), schemaVersion: 8 }))).toBeInstanceOf(NewerVersionError)
    expect(catchMigrate(() => readMyItems({ schemaVersion: 1, items: 'x' })).path).toBe('items')
    const nothing = catchMigrate(() => readMyItems(null))
    expect(nothing.path).toBe('')
    expect(nothing).not.toBeInstanceOf(NewerVersionError)
  })
})
