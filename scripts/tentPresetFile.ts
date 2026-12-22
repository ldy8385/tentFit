// presets/tents.json 쓰기(로컬 개발 서버의 [텐트 프리셋으로 저장], 소유자 요청 2026-10-15. 모든 텐트를 파일 하나에).
// 템플릿이 있으면 템플릿을 적고, 도형은 템플릿이 없거나 모서리 반지름이 있을 때만 적습니다.
import type { ShapeTemplate, Shape, Tent, TentFileEntry } from '../src/core/model'
import { inlineJson } from './itemPresetFile'

const LINE_MAX = 160

function hasRadii(shape: Shape): boolean {
  return shape.kind !== 'circle' && (shape.radii ?? []).some((r) => r > 0)
}

function shapePart(shape: Shape, template: ShapeTemplate | undefined): { shape?: Shape; template?: ShapeTemplate } {
  if (template === undefined) return { shape }
  return hasRadii(shape) ? { template, shape } : { template }
}

/** id 조각: 글자(한글 포함)·숫자만 남기고 나머지는 -로, 소문자. 남는 글자가 없으면 시각 */
function idPart(text: string): string {
  const part = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return part || Date.now().toString(36)
}

/**
 * 지금 텐트 → 파일 항목. id를 주면 그 id(프리셋 고치기: 제조사·모델을 바꿔도 같은 항목, 2026-10-16),
 * 없으면 '<제조사 조각>/<모델 조각>'(같은 제조사·모델로 다시 저장하면 같은 id라 고쳐짐).
 */
export function entryFromTent(tent: Tent, opts: { brand: string; model: string; id?: string }): TentFileEntry {
  const outer = shapePart(tent.outer, tent.outerTemplate)
  return {
    id: opts.id ?? `${idPart(opts.brand)}/${idPart(opts.model)}`,
    brand: opts.brand,
    model: opts.model,
    tent: {
      // 목록·배치 제목은 텐트 이름을 보이므로 새로 적은 모델명으로(다른 프리셋을 고쳐 만들면 옛 이름이 남던 문제, 2026-12-22)
      name: opts.model,
      ...(outer.template !== undefined ? { outerTemplate: outer.template } : {}),
      ...(outer.shape !== undefined ? { outer: outer.shape } : {}),
      inners: tent.inners.map((inner) => {
        const part = shapePart(inner.shape, inner.template)
        return {
          id: inner.id,
          name: inner.name,
          x: inner.x,
          y: inner.y,
          rotation: inner.rotation,
          ...(part.template !== undefined ? { template: part.template } : {}),
          ...(part.shape !== undefined ? { shape: part.shape } : {}),
          ...(inner.color !== undefined ? { color: inner.color } : {}),
          ...(inner.links !== undefined ? { links: inner.links } : {}),
          ...(inner.gap !== undefined ? { gap: inner.gap } : {}),
        }
      }),
      ...(tent.color !== undefined ? { color: tent.color } : {}),
      ...(tent.poles !== undefined ? { poles: tent.poles } : {}),
    },
  }
}

function block(obj: Record<string, unknown>, indent: string, render: (k: string, v: unknown, ind: string) => string): string {
  const inner = indent + '  '
  const lines = Object.entries(obj)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${inner}${JSON.stringify(k)}: ${render(k, v, inner)}`)
  return `{\n${lines.join(',\n')}\n${indent}}`
}

function inlineOrBlock(v: unknown, indent: string): string {
  const one = inlineJson(v)
  if (indent.length + one.length <= LINE_MAX || v === null || typeof v !== 'object' || Array.isArray(v)) return one
  return block(v as Record<string, unknown>, indent, (_k, x) => inlineJson(x))
}

/** 파일 전체 글자(끝 줄바꿈 포함) */
export function formatTentFile(presets: readonly TentFileEntry[]): string {
  const entries = presets.map((p) =>
    `    ${block(p as unknown as Record<string, unknown>, '    ', (k, v, ind) => {
      if (k !== 'tent') return inlineJson(v)
      return block(v as Record<string, unknown>, ind, (tk, tv, tind) => {
        if (tk !== 'inners' && tk !== 'poles') return inlineJson(tv)
        const list = tv as unknown[]
        if (list.length === 0) return '[]'
        return `[\n${list.map((x) => `${tind}  ${inlineOrBlock(x, `${tind}  `)}`).join(',\n')}\n${tind}]`
      })
    })}`,
  )
  const body = entries.length === 0 ? '  "presets": []' : `  "presets": [\n${entries.join(',\n')}\n  ]`
  return `{\n  "$schema": "./tents.schema.json",\n${body}\n}\n`
}

/**
 * 같은 id면 그 자리를 바꾸고, 없으면 끝에 더합니다. 바꿀 때 entry에 없는 기존 필드(손으로 적은 source·checkedAt·note,
 * presets/README.md)는 남기고 필드 순서도 그대로 둡니다. 통째로 바꿔 지워지던 문제(전체 점검 2026-11-30).
 */
export function upsertTentEntry(list: readonly TentFileEntry[], entry: TentFileEntry): TentFileEntry[] {
  const i = list.findIndex((p) => p.id === entry.id)
  if (i < 0) return [...list, entry]
  const next = [...list]
  next[i] = { ...list[i], ...entry }
  return next
}
