import { describe, expect, it } from 'vitest'
import tentsJson from '../../presets/tents.json'
import { BRAND_NAMES_KO, TENT_NAMES_KO, tentNameKo } from './tentNamesKo'

const presets = (tentsJson as unknown as { presets: { id: string; brand: string }[] }).presets

describe('텐트 한글 이름(소유자 요청 2026-12-28)', () => {
  it('저장소에 있는 프리셋과 브랜드의 이름만 있다', () => {
    const ids = new Set(presets.map((p) => p.id))
    const brands = new Set(presets.map((p) => p.brand))
    expect(Object.keys(TENT_NAMES_KO).filter((id) => !ids.has(id))).toEqual([])
    expect(Object.keys(BRAND_NAMES_KO).filter((b) => !brands.has(b))).toEqual([])
  })

  it('이름마다 한글이 들어 있고 앞뒤에 빈칸이 없다', () => {
    for (const name of [...Object.values(TENT_NAMES_KO), ...Object.values(BRAND_NAMES_KO)].flat()) {
      expect(name).toMatch(/[가-힣]/)
      expect(name).toBe(name.trim())
    }
  })

  it('보일 이름은 첫째 표기이고, 표기를 못 찾은 텐트는 null이다', () => {
    expect(tentNameKo('snow-peak/land-lock')).toBe('랜드록')
    expect(tentNameKo('helsport/adventure-sarek-4')).toBeNull()
  })
})
