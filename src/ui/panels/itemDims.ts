// 물건 치수 표시(스펙 §4.1 선택 속성: 사각형 가로·세로, 원 지름, 다각형 바운딩 박스 가로·세로).
import { outlineSize } from '../../core/dimEdit'
import { round1, type Person, type Shape } from '../../core/model'

export type ItemDims = { kind: 'rect' | 'polygon'; w: number; h: number } | { kind: 'circle'; d: number }

/** 입력칸에 보일 치수. 다각형은 보이는 윤곽(둥근 모서리 포함)의 로컬 바운딩 박스를 0.1cm로 반올림합니다(dimActions가 같은 기준으로 늘림). */
export function itemDims(shape: Shape): ItemDims {
  switch (shape.kind) {
    case 'rect':
      return { kind: 'rect', w: shape.w, h: shape.h }
    case 'circle':
      return { kind: 'circle', d: shape.d }
    case 'polygon': {
      const s = outlineSize(shape)
      return { kind: 'polygon', w: round1(s.w), h: round1(s.h) }
    }
  }
}

/** 목록·시트 요약용 치수 글자: '200×60', 원은 '⌀35'. 단위는 붙이지 않습니다. */
export function dimsText(shape: Shape): string {
  const d = itemDims(shape)
  return d.kind === 'circle' ? `⌀${d.d}` : `${d.w}×${d.h}`
}

/** 물건은 치수('200×60'), 사람 모형은 키('키 170cm', 2026-12-22) */
export function sizeText(it: { shape: Shape; person?: Person | undefined }): string {
  return it.person === undefined ? dimsText(it.shape) : `키 ${it.person.stature}cm`
}

/** 사람이 무엇 위에 있는지(소유자 요청 2026-12-22): '매트 위 +9cm', '야전침대 위 +38cm', '의자에 앉음'. 바닥이거나 물건이면 null */
export function restText(it: { person?: Person | undefined }, unit: 'cm' | ' cm' = 'cm'): string | null {
  if (it.person?.seat !== undefined) return '의자에 앉음'
  return it.person?.lift === undefined ? null : `${it.person.cot ? '야전침대' : '매트'} 위 +${it.person.lift}${unit}`
}
