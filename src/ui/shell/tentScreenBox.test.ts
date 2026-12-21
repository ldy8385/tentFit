import { describe, expect, it } from 'vitest'
import type { Tent } from '../../core/model'
import { tentScreenBox } from './tentScreenBox'

describe('tentScreenBox', () => {
  it('텐트 화면 사각형은 외곽 bbox를 보기로 옮긴 것', () => {
    const tent: Tent = { name: '시험 텐트', outer: { kind: 'rect', w: 400, h: 300 }, inners: [] }
    expect(tentScreenBox(tent, { zoom: 2, panX: 100, panY: 50 })).toEqual({ left: -300, top: -250, right: 500, bottom: 350 })
  })
})
