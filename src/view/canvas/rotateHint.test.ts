import type Konva from 'konva'
import { describe, expect, it } from 'vitest'
import type { Pt } from '../../core/model'
import { ANCHOR_HIT_PX, ANCHOR_SIZE_PX } from './transformerConfig'
import { drawRotater, ROTATE_CURSOR, ROTATE_HINT_RADIUS_PX, ROTATE_HINT_STROKE_PX, rotateHintArrows } from './rotateHint'

const dist = (p: Pt, c: number) => Math.hypot(p[0] - c, p[1] - c)

describe('rotateHintArrows', () => {
  const size = ANCHOR_SIZE_PX
  const c = size / 2
  const arrows = rotateHintArrows(size)

  it('둥근 화살표 두 개가 회전 점을 감싸고, 원과 겹치지 않으며 잡는 영역(마우스 24px) 안에 든다', () => {
    expect(arrows).toHaveLength(2)
    // 화살표 선 안쪽 가장자리가 원 테두리(반지름 + 테두리 절반) 바깥
    expect(ROTATE_HINT_RADIUS_PX - ROTATE_HINT_STROKE_PX / 2).toBeGreaterThan(c + 0.75)
    for (const a of arrows) {
      expect(a.to - a.from).toBeCloseTo(Math.PI / 2, 9)
      for (const p of a.head) expect(dist(p, c)).toBeLessThanOrEqual(ANCHOR_HIT_PX.mouse / 2)
    }
  })

  it('두 화살표는 가운데 기준 반대편(180° 돌린 모양), 화살촉은 시계 방향 끝에', () => {
    const [a, b] = arrows as [(typeof arrows)[0], (typeof arrows)[0]]
    expect(b.from - a.from).toBeCloseTo(Math.PI, 9)
    a.head.forEach((p, i) => {
      const q = b.head[i] as Pt
      expect(q[0]).toBeCloseTo(2 * c - p[0], 9)
      expect(q[1]).toBeCloseTo(2 * c - p[1], 9)
    })
    // 화살촉 끝은 호의 끝(to)에서 시계 방향(각이 커지는 쪽)으로 나가 있음
    const end: Pt = [c + ROTATE_HINT_RADIUS_PX * Math.cos(a.to), c + ROTATE_HINT_RADIUS_PX * Math.sin(a.to)]
    const tangent: Pt = [-Math.sin(a.to), Math.cos(a.to)]
    const tip = a.head[0]
    expect((tip[0] - end[0]) * tangent[0] + (tip[1] - end[1]) * tangent[1]).toBeGreaterThan(0)
  })
})

describe('drawRotater', () => {
  it('흰 원(도형의 채움·테두리)을 그린 뒤 화살표 두 개를 선택 색으로 긋고 화살촉을 채운다', () => {
    const calls: string[] = []
    const attrs: Record<string, unknown> = {}
    const ctx = {
      beginPath: () => calls.push('beginPath'),
      closePath: () => calls.push('closePath'),
      arc: (x: number, y: number, r: number, a: number, b: number) => calls.push(`arc ${x} ${y} ${r} ${a.toFixed(3)} ${b.toFixed(3)}`),
      moveTo: () => calls.push('moveTo'),
      lineTo: () => calls.push('lineTo'),
      stroke: () => calls.push(`stroke ${String(attrs.strokeStyle)} ${String(attrs.lineWidth)}`),
      fill: () => calls.push(`fill ${String(attrs.fillStyle)}`),
      fillStrokeShape: () => calls.push('fillStrokeShape'),
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      setAttr: (k: string, v: unknown) => {
        attrs[k] = v
      },
    }
    const shape = { width: () => 12, height: () => 12 }
    drawRotater(ctx as unknown as Konva.Context, shape as unknown as Konva.Shape, '#1F6FEB')
    // 원: 가운데 (6,6) 반지름 6 한 바퀴 → 도형 스타일로 채우고 테두리
    expect(calls.slice(0, 4)).toEqual(['beginPath', `arc 6 6 6 0.000 ${(Math.PI * 2).toFixed(3)}`, 'closePath', 'fillStrokeShape'])
    expect(calls.filter((s) => s.startsWith(`arc 6 6 ${ROTATE_HINT_RADIUS_PX} `))).toHaveLength(2)
    expect(calls.filter((s) => s === `stroke #1F6FEB ${ROTATE_HINT_STROKE_PX}`)).toHaveLength(2)
    expect(calls.filter((s) => s === 'fill #1F6FEB')).toHaveLength(2)
    expect(calls.at(-1)).toBe('restore')
  })
})

describe('ROTATE_CURSOR', () => {
  it('둥근 화살표 SVG 커서(가운데가 기준점), 못 쓰면 grab', () => {
    expect(ROTATE_CURSOR.startsWith('url("data:image/svg+xml,')).toBe(true)
    expect(ROTATE_CURSOR.endsWith('") 12 12, grab')).toBe(true)
    const svg = decodeURIComponent(ROTATE_CURSOR.slice('url("data:image/svg+xml,'.length, ROTATE_CURSOR.indexOf('")')))
    expect(svg).toContain('<svg')
    expect(svg).toContain('width="24"')
    expect(svg.match(/ A /g)).toHaveLength(4) // 흰 테두리 + 파란 선, 화살표 둘
  })
})
