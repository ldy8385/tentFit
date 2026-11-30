// 로컬 개발 서버 전용 [프리셋으로 저장] 연결(소유자 요청 2026-10-14). 배포본(vite build)에는 없습니다.
// POST /__tentfit/item-presets { preset } → 검사 뒤 presets/items.json에 넣거나 바꿉니다.
// POST /__tentfit/tent-presets { entry } → 검사 뒤 presets/tents.json에 넣거나 바꿉니다(같은 id면 바꿈, 2026-10-15 파일 하나로).
// 이 파일이 바뀌어도 화면을 새로 고치지 않습니다(메모리에만 있는 배치를 잃지 않게). 앱은 저장 결과를 자기 목록에 바로 더합니다.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { existsSync } from 'node:fs'
import { ItemPresetFileSchema, ItemPresetSchema, TentFileEntrySchema, type TentFileEntry } from '../src/core/model'
import { parseTentPresetFile } from '../src/core/presets'
import { formatItemsFile, upsertItemPreset } from './itemPresetFile'
import { formatTentFile, upsertTentEntry } from './tentPresetFile'

export const ITEM_PRESET_ENDPOINT = '/__tentfit/item-presets'
export const TENT_PRESET_ENDPOINT = '/__tentfit/tent-presets'

/** Origin 헤더의 host(읽을 수 없으면 null, 예: 'null') */
function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host
  } catch {
    return null
  }
}

/**
 * 같은 개발 서버 화면에서 보낸 JSON 요청만 받습니다. 거부 사유(받으면 null).
 * 다른 사이트가 사전 요청 없는 단순 POST(text/plain)로 presets 파일을 바꿔 쓸 수 있었음(전체 점검 2026-11-30).
 * 브라우저는 POST에 Origin을 붙이므로 출처가 Host와 다르면 거부하고, JSON만 받아 다른 출처는 사전 요청(Vite cors)에 걸리게 합니다.
 * 헤더가 없는 도구 요청(curl 등)은 받습니다.
 */
export function presetRequestRejection(headers: Readonly<Record<string, string | string[] | undefined>>): string | null {
  const one = (k: string): string | undefined => {
    const v = headers[k]
    return Array.isArray(v) ? v[0] : v
  }
  const site = one('sec-fetch-site')
  if (site !== undefined && site !== 'same-origin') return '같은 화면에서 보낸 요청만 받아요'
  const origin = one('origin')
  if (origin !== undefined && hostOf(origin) !== one('host')) return '같은 화면에서 보낸 요청만 받아요'
  if (!/^application\/json\s*(;|$)/i.test(one('content-type') ?? '')) return 'content-type application/json만 받아요'
  return null
}

/** POST 본문(JSON)을 읽어 handle에 넘기고, 결과·오류를 JSON으로 답합니다. */
function jsonPost(handle: (body: unknown) => unknown): (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void {
  return (req, res) => {
    const send = (status: number, body: unknown) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(body))
    }
    if (req.method !== 'POST') return send(405, { error: 'POST만 받아요' })
    const rejected = presetRequestRejection(req.headers)
    if (rejected !== null) return send(403, { error: rejected })
    let raw = ''
    req.on('data', (c: Buffer) => (raw += c.toString('utf8')))
    req.on('end', () => {
      try {
        send(200, { ok: true, ...(handle(JSON.parse(raw)) as object) })
      } catch (e) {
        send(400, { error: e instanceof Error ? e.message : String(e) })
      }
    })
  }
}

export function devPresetPlugin(root: string): Plugin {
  const file = resolve(root, 'presets/items.json')
  const tentsFile = resolve(root, 'presets/tents.json')
  return {
    name: 'tentfit-dev-presets',
    apply: 'serve',
    handleHotUpdate(ctx) {
      const f = resolve(ctx.file)
      if (f === file || f === tentsFile) return []
    },
    configureServer(server) {
      // POST /__tentfit/tent-presets { entry } → presets/tents.json에 넣거나 바꿈
      server.middlewares.use(
        TENT_PRESET_ENDPOINT,
        jsonPost((body) => {
          const parsed = TentFileEntrySchema.parse((body as { entry?: unknown }).entry) as TentFileEntry
          const current = existsSync(tentsFile) ? ((JSON.parse(readFileSync(tentsFile, 'utf8')) as { presets?: TentFileEntry[] }).presets ?? []) : []
          const text = formatTentFile(upsertTentEntry(current, parsed))
          const { issues } = parseTentPresetFile(JSON.parse(text), { file: 'tents.json', requireBrand: true })
          if (issues.length > 0) throw new Error(issues.join('\n'))
          writeFileSync(tentsFile, text)
          return { id: parsed.id, file: 'presets/tents.json' }
        }),
      )
      server.middlewares.use(ITEM_PRESET_ENDPOINT, (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return send(405, { error: 'POST만 받아요' })
        const rejected = presetRequestRejection(req.headers)
        if (rejected !== null) return send(403, { error: rejected })
        let raw = ''
        req.on('data', (c: Buffer) => (raw += c.toString('utf8')))
        req.on('end', () => {
          try {
            const preset = ItemPresetSchema.parse((JSON.parse(raw) as { preset?: unknown }).preset)
            const current = ItemPresetFileSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
            writeFileSync(file, formatItemsFile(upsertItemPreset(current.items, preset)))
            send(200, { ok: true, id: preset.id })
          } catch (e) {
            send(400, { error: e instanceof Error ? e.message : String(e) })
          }
        })
      })
    },
  }
}
