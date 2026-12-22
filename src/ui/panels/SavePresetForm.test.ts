import { describe, expect, it } from 'vitest'
import type { Item } from '../../core/model'
import { presetFromItem } from './SavePresetForm'

describe('presetFromItem', () => {
  const item: Item = { id: 'i', name: '의자', shape: { kind: 'rect', w: 50, h: 50 }, x: 9, y: 9, rotation: 30, color: 'red', category: 'CHAIR', countsArea: true }

  it('물건 높이가 있으면 프리셋에 옮기고(점유 면적 다음), 없으면 칸을 만들지 않는다(2026-12-21)', () => {
    const p = presetFromItem({ ...item, height: 72 }, 'Chair', 'Helinox', 'items/c')
    expect(p).toEqual({ id: 'items/c', name: 'Chair', brand: 'Helinox', category: 'CHAIR', shape: item.shape, color: 'red', countsArea: true, height: 72 })
    expect(Object.keys(p).at(-1)).toBe('height')
    expect('height' in presetFromItem(item, 'Chair', '', 'items/c')).toBe(false)
  })

  it('의자의 앉는 면 높이도 옮긴다(높이 다음, 2026-12-22)', () => {
    const p = presetFromItem({ ...item, height: 72, seatHeight: 20 }, 'Chair', '', 'items/c')
    expect(p.seatHeight).toBe(20)
    expect(Object.keys(p).at(-1)).toBe('seatHeight')
    expect('seatHeight' in presetFromItem(item, 'Chair', '', 'items/c')).toBe(false)
  })
})
