import type { z } from 'zod'
import { ExportFileSchema, ItemPresetSchema, LayoutSchema, SCHEMA_VERSION, TentPresetSchema } from './model'
import type { ExportFile, ItemPreset, Layout, TentPreset } from './model'

/** 형식 변환·검사 실패. path는 'items.0.color'처럼 점으로 이은 필드 경로(루트면 '')입니다. */
export class MigrateError extends Error {
  readonly path: string

  constructor(message: string, path: string) {
    super(message)
    this.name = 'MigrateError'
    this.path = path
  }
}

/** 이 앱보다 새 버전이 저장한 데이터. 최신 버전으로 열면 읽을 수 있으므로 지우거나 덮어쓰지 않습니다. */
export class NewerVersionError extends MigrateError {}

type Doc = Record<string, unknown>
type DocKind = 'layout' | 'export' | 'myTents' | 'myItems'

/**
 * schemaVersion N → N+1 단계 함수 표. 키는 "변환 전" 버전입니다.
 * 각 단계는 문서 종류(kind)를 보고 그 종류에 맞게 고칩니다. 내보내기 파일 안의 배치는 migrateExportFile이 따로 올립니다.
 */
const STEPS: Record<number, (doc: Doc, kind: DocKind) => Doc> = {
  /** 1 → 2: 텐트 폴대가 생김(선택 항목이라 고칠 것 없음, 2026-12-21) */
  1: (doc) => ({ ...doc, schemaVersion: 2 }),
  /** 2 → 3: 물건 높이가 생김(선택 항목이라 고칠 것 없음, 2026-12-21) */
  2: (doc) => ({ ...doc, schemaVersion: 3 }),
  /** 3 → 4: 가로지르는 폴대의 기울기가 생김(선택 항목이라 고칠 것 없음, 2026-12-22) */
  3: (doc) => ({ ...doc, schemaVersion: 4 }),
  /** 4 → 5: 사람 모형이 생김(선택 항목이라 고칠 것 없음, 2026-12-22) */
  4: (doc) => ({ ...doc, schemaVersion: 5 }),
  /** 5 → 6: 의자의 앉는 면 높이와 사람 받침이 생김(선택 항목. 받침은 배치를 열 때 정함, 2026-12-22) */
  5: (doc) => ({ ...doc, schemaVersion: 6 }),
  /** 6 → 7: 물건 분류에 야전침대·난로가 생김(있던 물건은 그대로, 2026-12-22) */
  6: (doc) => ({ ...doc, schemaVersion: 7 }),
}

function isDoc(v: unknown): v is Doc {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function joinPath(prefix: string, rest: string): string {
  if (prefix === '') return rest
  return rest === '' ? prefix : `${prefix}.${rest}`
}

/** schemaVersion을 현재 버전까지 한 단계씩 올립니다. */
function upgrade(raw: unknown, kind: DocKind, pathPrefix = ''): Doc {
  if (!isDoc(raw)) throw new MigrateError('객체 형식이 아니에요', pathPrefix)
  let doc = raw
  const first = doc.schemaVersion
  const versionPath = joinPath(pathPrefix, 'schemaVersion')
  if (typeof first !== 'number' || !Number.isInteger(first) || first < 1) {
    throw new MigrateError('schemaVersion이 없거나 잘못됐어요', versionPath)
  }
  if (first > SCHEMA_VERSION) {
    throw new NewerVersionError(`더 새로운 버전(${first})의 데이터예요. 앱을 새로고침해 업데이트해 주세요`, versionPath)
  }
  let version: number = first
  while (version < SCHEMA_VERSION) {
    const step = STEPS[version]
    if (step === undefined) throw new MigrateError(`버전 ${version}을(를) 변환할 수 없어요`, versionPath)
    doc = step(doc, kind)
    const next: unknown = doc.schemaVersion
    if (typeof next !== 'number' || next <= version) {
      throw new MigrateError(`버전 ${version} 변환 결과가 잘못됐어요`, versionPath)
    }
    version = next
  }
  return doc
}

function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown, pathPrefix = ''): z.output<T> {
  const r = schema.safeParse(value)
  if (r.success) return r.data
  const first = r.error.issues[0]
  const path = joinPath(pathPrefix, first ? first.path.map(String).join('.') : '')
  const message = first ? first.message : '형식이 맞지 않아요'
  throw new MigrateError(`형식이 맞지 않아요(${path === '' ? '루트' : path}): ${message}`, path)
}

export function migrateLayout(raw: unknown): Layout {
  return parseOrThrow(LayoutSchema, upgrade(raw, 'layout'))
}

export function migrateExportFile(raw: unknown): ExportFile {
  if (!isDoc(raw)) throw new MigrateError('객체 형식이 아니에요', '')
  if (raw.format !== 'tentfit') throw new MigrateError('tentFit 파일이 아니에요', 'format')
  const file = upgrade(raw, 'export')
  const layouts = Array.isArray(file.layouts)
    ? file.layouts.map((layout: unknown, i) => upgrade(layout, 'layout', `layouts.${i}`))
    : file.layouts
  return parseOrThrow(ExportFileSchema, { ...file, layouts })
}

/** 저장된 목록. unread = 이 버전이 읽지 못한 항목(원본 그대로, 다시 저장할 때 함께 써서 잃지 않게) */
export type StoredList<T> = { items: T[]; unread: unknown[] }

/** 항목 하나를 읽지 못해도 나머지는 읽습니다(전체 점검 2026-11-30). 목록 자체를 읽지 못하면 MigrateError */
function readList<T extends z.ZodType>(raw: unknown, kind: DocKind, schema: T): StoredList<z.output<T>> {
  const out: StoredList<z.output<T>> = { items: [], unread: [] }
  if (raw === undefined) return out
  const list = upgrade(raw, kind).items
  if (!Array.isArray(list)) throw new MigrateError('목록 형식이 아니에요', 'items')
  for (const item of list as unknown[]) {
    const r = schema.safeParse(item)
    if (r.success) out.items.push(r.data)
    else out.unread.push(item)
  }
  return out
}

/** IndexedDB 'myTents' 값. 키가 없으면(undefined) 빈 목록입니다. */
export function readMyTents(raw: unknown): StoredList<TentPreset> {
  return readList(raw, 'myTents', TentPresetSchema)
}

/** IndexedDB 'myItems' 값. 키가 없으면(undefined) 빈 목록입니다. */
export function readMyItems(raw: unknown): StoredList<ItemPreset> {
  return readList(raw, 'myItems', ItemPresetSchema)
}
