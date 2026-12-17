// 도형 위 치수 편집 계산(소유자 요청 2026-10-14): 변·가로·세로·모서리 반지름, 비율 유지 켬 = 전체 같은 배율, 끔 = 그 변·축만.
import { describe, expect, it } from 'vitest'
import { dimValue, editDim, editTip, outlineDims, outlineSize, segmentStops, setAllRadii, type DimKey, type ShapeSpec } from './dimEdit'
import { cornerRing, ringBBox } from './geom'
import type { Pt, Shape, ShapeTemplate } from './model'
import { edgeLengths, setAnyEdgeLength } from './polygonEdit'
import { radiiOf, withRadii } from './radii'
import { shapeFromTemplate, shapesEqual } from './templates'

const E = (index: number): DimKey => ({ kind: 'edge', index })
const W: DimKey = { kind: 'w' }
const H: DimKey = { kind: 'h' }
const R = (index: number): DimKey => ({ kind: 'radius', index })

function ok(r: ReturnType<typeof editDim>): ShapeSpec {
  if (!r.ok) throw new Error(`거부됨: ${r.reason}`)
  return r.spec
}

const tri: Pt[] = [
  [0, 0],
  [100, 0],
  [0, 50],
]

describe('dimValue·outlineSize', () => {
  it('사각형 변은 [가로, 세로, 가로, 세로], 원은 지름', () => {
    const rect: Shape = { kind: 'rect', w: 200, h: 60 }
    expect([0, 1, 2, 3].map((i) => dimValue(rect, E(i)))).toEqual([200, 60, 200, 60])
    expect(dimValue({ kind: 'circle', d: 80 }, W)).toBe(80)
    expect(dimValue({ kind: 'circle', d: 80 }, E(0))).toBeNull()
  })

  it('가로·세로는 보이는 윤곽 기준(뾰족한 꼭짓점이 깎이면 줄어듦)', () => {
    const s: Shape = { kind: 'polygon', points: [[0, 0], [100, 50], [0, 100]], radii: [0, 20, 0] }
    expect(outlineSize(s).w).toBeLessThan(100)
    expect(outlineSize({ kind: 'rect', w: 200, h: 60, radii: [10, 10, 10, 10] })).toEqual({ w: 200, h: 60 })
  })

  it('반지름은 실제로 쓰는 값', () => {
    expect(dimValue({ kind: 'rect', w: 200, h: 60, radii: [100, 0, 0, 0] }, R(0))).toBeCloseTo(60, 6)
  })
})

describe('비율 유지 켬: 전체를 같은 배율로', () => {
  it('사각형 가로 → 세로·반지름도 같이', () => {
    const spec = ok(editDim({ shape: { kind: 'rect', w: 200, h: 60, radii: [10, 10, 10, 10] } }, W, 100, true))
    expect(spec.shape).toEqual({ kind: 'rect', w: 100, h: 30, radii: [5, 5, 5, 5] })
  })

  it('템플릿은 템플릿째로(사다리꼴 모든 값 × 배율)', () => {
    const t = { kind: 'trapezoid', front: 200, back: 100, depth: 150, offset: 10 } as const
    const spec = ok(editDim({ shape: shapeFromTemplate(t), template: t }, E(0), 200, true))
    expect(spec.template).toEqual({ kind: 'trapezoid', front: 400, back: 200, depth: 300, offset: 20 })
    expect(spec.shape).toEqual(shapeFromTemplate(spec.template!))
  })

  it('다각형: 변 하나를 바꾸면 모든 변이 같은 비율, 가운데 그대로', () => {
    const spec = ok(editDim({ shape: { kind: 'polygon', points: tri } }, E(1), Math.hypot(100, 50) * 2, true))
    const lens = edgeLengths(cornerRing(spec.shape))
    expect(lens[0]).toBeCloseTo(200, 6)
    expect(lens[2]).toBeCloseTo(100, 6)
    const b = ringBBox(cornerRing(spec.shape))
    expect((b.minX + b.maxX) / 2).toBeCloseTo(50, 6)
    expect((b.minY + b.maxY) / 2).toBeCloseTo(25, 6)
  })

  it('원은 지름', () => {
    expect(ok(editDim({ shape: { kind: 'circle', d: 80 } }, W, 100, true)).shape).toEqual({ kind: 'circle', d: 100 })
  })

  it('범위를 넘으면 거부(5000 초과)', () => {
    const r = editDim({ shape: { kind: 'rect', w: 200, h: 60 } }, H, 6000, true)
    expect(r).toEqual({ ok: false, reason: 'range' })
    const r2 = editDim({ shape: { kind: 'rect', w: 4000, h: 60 } }, H, 120, true)
    expect(r2).toEqual({ ok: false, reason: 'range' })
  })
})

describe('비율 유지 끔: 그 변·축만', () => {
  it('사각형 위 변 = 가로만, 옆 변 = 세로만', () => {
    expect(ok(editDim({ shape: { kind: 'rect', w: 200, h: 60 } }, E(2), 190, false)).shape).toEqual({ kind: 'rect', w: 190, h: 60 })
    expect(ok(editDim({ shape: { kind: 'rect', w: 200, h: 60 } }, E(3), 70, false)).shape).toEqual({ kind: 'rect', w: 200, h: 70 })
    const tpl = { kind: 'rect', w: 200, h: 60 } as const
    expect(ok(editDim({ shape: shapeFromTemplate(tpl), template: tpl }, H, 80, false)).template).toEqual({ kind: 'rect', w: 200, h: 80 })
  })

  it('사다리꼴 뒷변·앞변은 템플릿 값, 옆변은 자유 다각형으로', () => {
    const t = { kind: 'trapezoid', front: 200, back: 100, depth: 150, offset: 0 } as const
    const spec: ShapeSpec = { shape: shapeFromTemplate(t), template: t }
    expect(ok(editDim(spec, E(0), 120, false)).template).toEqual({ ...t, back: 120 })
    expect(ok(editDim(spec, E(2), 220, false)).template).toEqual({ ...t, front: 220 })
    const side = ok(editDim(spec, E(1), 200, false))
    expect(side.template).toBeUndefined()
    expect(Math.round(edgeLengths(cornerRing(side.shape))[1]! * 10) / 10).toBe(200)
  })

  it('육각형 윗·아랫변 = edge(가로보다 길면 거부), 가로·세로 = w·h', () => {
    const t = { kind: 'hexagon', w: 400, h: 300, edge: 200 } as const
    const spec: ShapeSpec = { shape: shapeFromTemplate(t), template: t }
    expect(ok(editDim(spec, E(3), 250, false)).template).toEqual({ ...t, edge: 250 })
    expect(editDim(spec, E(0), 450, false)).toEqual({ ok: false, reason: 'hexagon-edge' })
    expect(ok(editDim(spec, W, 500, false)).template).toEqual({ ...t, w: 500 })
  })

  it('다각형 닫는 변도 바꿀 수 있음(앞 변이 흡수)', () => {
    const sq: Pt[] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ]
    const spec = ok(editDim({ shape: { kind: 'polygon', points: sq } }, E(3), 150, false))
    const lens = edgeLengths(cornerRing(spec.shape))
    expect(lens[3]).toBeCloseTo(150, 6)
    expect(lens[0]).toBeCloseTo(100, 6)
    expect(lens[1]).toBeCloseTo(100, 6)
  })

  it('다각형 가로만: 보이는 윤곽 가로가 입력값이 되게(둥근 꼭짓점도)', () => {
    const s: Shape = { kind: 'polygon', points: [[0, 0], [100, 50], [0, 100]], radii: [0, 20, 0] }
    const spec = ok(editDim({ shape: s }, W, 150, false))
    expect(outlineSize(spec.shape).w).toBeCloseTo(150, 1)
    expect(outlineSize(spec.shape).h).toBeCloseTo(outlineSize(s).h, 6)
  })

  it('원 가로 = 지름', () => {
    expect(ok(editDim({ shape: { kind: 'circle', d: 80 } }, H, 90, false)).shape).toEqual({ kind: 'circle', d: 90 })
  })

  it('변이 꼬이면 거부(invalid)', () => {
    const L: Pt[] = [
      [0, 0],
      [100, 0],
      [100, 10],
      [10, 10],
      [10, 100],
      [0, 100],
    ]
    expect(editDim({ shape: { kind: 'polygon', points: L } }, E(2), 200, false)).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('모서리 반지름', () => {
  it('한 꼭짓점: 그 값으로, 너무 크면 실제로 되는 값으로 저장, 템플릿 유지', () => {
    const tpl = { kind: 'rect', w: 200, h: 60 } as const
    const spec = ok(editDim({ shape: shapeFromTemplate(tpl), template: tpl }, R(1), 15, true))
    expect(spec.template).toEqual(tpl)
    expect(spec.shape).toEqual({ kind: 'rect', w: 200, h: 60, radii: [0, 15, 0, 0] })
    const big = ok(editDim({ shape: { kind: 'rect', w: 200, h: 60 } }, R(0), 500, false))
    expect(big.shape).toEqual({ kind: 'rect', w: 200, h: 60, radii: [60, 0, 0, 0] })
  })

  it('0이면 뾰족(radii 없음), 음수는 거부, 원은 거부', () => {
    expect(ok(editDim({ shape: { kind: 'rect', w: 10, h: 10, radii: [2, 0, 0, 0] } }, R(0), 0, false)).shape).toEqual({
      kind: 'rect',
      w: 10,
      h: 10,
    })
    expect(editDim({ shape: { kind: 'rect', w: 10, h: 10 } }, R(0), -1, false)).toEqual({ ok: false, reason: 'range' })
    expect(editDim({ shape: { kind: 'circle', d: 10 } }, R(0), 1, false)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('setAllRadii: 모든 꼭짓점 같은 값(실제로 되는 값)', () => {
    const r = setAllRadii({ shape: { kind: 'rect', w: 200, h: 60 } }, 100)
    expect(r.ok && r.spec.shape).toEqual({ kind: 'rect', w: 200, h: 60, radii: [30, 30, 30, 30] })
  })
})

describe('setAnyEdgeLength', () => {
  it('마지막 변이 아니면 setEdgeLength와 같음, 마지막 변은 앞 변이 흡수', () => {
    const out = setAnyEdgeLength(tri, 2, 80)
    const lens = edgeLengths(out)
    expect(lens[2]).toBeCloseTo(80, 6)
    expect(lens[0]).toBeCloseTo(100, 6)
  })
})

describe('반올림해도 입력한 값 그대로(소유자 피드백 2026-10-14 「183이 183.1로」)', () => {
  // 비스듬한 변·소수 좌표의 오각형(그린 매트 같은)
  const penta: Pt[] = [
    [-91.3, -20.7],
    [60.2, -27.4],
    [93.1, 3.3],
    [55.6, 26.1],
    [-88.8, 24.9],
  ]
  const shown = (v: number) => Math.round(v * 10) / 10

  for (const radii of [undefined, [6, 0, 9.5, 4, 3]]) {
    it(`비율 유지 끔: 가로 183 → 세로 51 → 둘 다 표시값 그대로(반지름 ${radii ? '있음' : '없음'})`, () => {
      const start: Shape = radii ? { kind: 'polygon', points: penta, radii } : { kind: 'polygon', points: penta }
      const a = ok(editDim({ shape: start }, W, 183, false))
      expect(shown(outlineSize(a.shape).w)).toBe(183)
      const b = ok(editDim(a, H, 51, false))
      expect(shown(outlineSize(b.shape).h)).toBe(51)
      expect(shown(outlineSize(b.shape).w)).toBe(183)
      // 결과는 이미 저장 단위(0.1cm)로 반올림된 점
      for (const [x, y] of cornerRing(b.shape)) {
        expect(Math.round(x * 10) / 10).toBe(x)
        expect(Math.round(y * 10) / 10).toBe(y)
      }
    })
  }

  it('비율 유지 켬·끔 변 길이도 표시값 그대로', () => {
    const on = ok(editDim({ shape: { kind: 'polygon', points: penta } }, E(1), 47.3, true))
    expect(shown(edgeLengths(cornerRing(on.shape))[1]!)).toBe(47.3)
    const off = ok(editDim({ shape: { kind: 'polygon', points: penta } }, E(2), 44.4, false))
    expect(shown(edgeLengths(cornerRing(off.shape))[2]!)).toBe(44.4)
  })

  it('정N각형 예시를 비율 유지로: 넣은 값이 저장 뒤에도 그대로 보이고 정N각형으로 남는다(홀수 십분위도, 전체 점검 2026-11-30)', () => {
    // 꼭짓점을 좌우 대칭으로만 반올림하면 가로·세로가 0.2cm씩 뛰어 200.7이 200.6으로 보였습니다.
    for (const n of [5, 6, 7, 8, 9, 10, 11, 12]) {
      const template = { kind: 'ngon', n, sizeBy: 'diameter', size: 400 } as const
      const shape = shapeFromTemplate(template)
      for (const key of [W, H, E(0), E(1)]) {
        for (let v = 2001; v <= 2600; v += 7) {
          const value = v / 10
          const out = ok(editDim({ shape, template }, key, value, true))
          const name = `n=${n} ${JSON.stringify(key)} ${value}`
          expect(shown(dimValue(out.shape, key) as number), name).toBe(value)
          // 문서 검사(validate)가 정N각형으로 받아들이는 차이(0.1cm) 안
          expect(out.template?.kind, name).toBe('ngon')
          expect(shapesEqual(out.shape, shapeFromTemplate(out.template!)), name).toBe(true)
        }
      }
    }
  })

  it('작은 정N각형을 크게 키워도 넣은 값 그대로(처음 도형의 반올림 오차가 배율만큼 커지지 않음)', () => {
    for (const sizeBy of ['diameter', 'side'] as const) {
      const template = { kind: 'ngon', n: 5, sizeBy, size: 30 } as const
      const shape = shapeFromTemplate(template)
      for (const key of [W, H, E(2)]) {
        for (const value of [357.4, 361.1, 1387, 2500.3]) {
          const out = ok(editDim({ shape, template }, key, value, true))
          expect(shown(dimValue(out.shape, key) as number), `${sizeBy} ${JSON.stringify(key)} ${value}`).toBe(value)
          expect(out.template?.kind).toBe('ngon')
        }
      }
    }
  })

  it('모서리를 둥글린 정N각형도 넣은 값 그대로(잰 도형과 돌려주는 도형의 반지름 반올림이 같음)', () => {
    const template = { kind: 'ngon', n: 5, sizeBy: 'diameter', size: 60 } as const
    const shape = withRadii(shapeFromTemplate(template), [0, 25, 0, 25, 0])
    expect(shown(outlineSize(ok(editDim({ shape, template }, W, 87.3, true)).shape).w)).toBe(87.3)
  })

  it('둥근 모서리 바깥 상자는 원의 식으로 정확히(현 근사 오차 없음)', () => {
    const diamond: Shape = { kind: 'polygon', points: [[0, -50], [50, 0], [0, 50], [-50, 0]], radii: [0, 10, 0, 0] }
    expect(outlineSize(diamond).w).toBeCloseTo(50 + 50 - 10 * Math.SQRT2 + 10, 9)
  })
})

describe('구간 치수 고치기(소유자 요청 2026-10-16, 가운데 기준)', () => {
  const S = (axis: 'w' | 'h', index: number): DimKey => ({ kind: 'seg', axis, index })
  // 좌우 대칭 오각 지붕: 가로 구간 110 / 100 / 110, 세로 구간 60 / 100
  const roof: Pt[] = [
    [-160, 0],
    [-50, -60],
    [50, -60],
    [160, 0],
    [160, 100],
    [-160, 100],
  ]
  const ROOF: Shape = { kind: 'polygon', points: roof }
  const segs = (s: Shape, axis: 'w' | 'h') => {
    const stops = segmentStops(s, axis)
    return stops === null ? null : stops.slice(1).map((v, i) => Math.round((v - (stops[i] as number)) * 10) / 10)
  }

  it('구간 값: 꼭짓점 자리로 전체를 나눈 값, 자르는 자리가 없으면(사각형·원) 없음', () => {
    expect(segs(ROOF, 'w')).toEqual([110, 100, 110])
    expect(segs(ROOF, 'h')).toEqual([60, 100])
    expect([0, 1, 2].map((i) => dimValue(ROOF, S('w', i)))).toEqual([110, 100, 110])
    expect(dimValue(ROOF, S('w', 3))).toBeNull()
    expect(segmentStops({ kind: 'rect', w: 200, h: 60 }, 'w')).toBeNull()
    expect(segmentStops({ kind: 'circle', d: 80 }, 'w')).toBeNull()
    expect(dimValue({ kind: 'rect', w: 200, h: 60 }, S('w', 0))).toBeNull()
  })

  it('0.5cm 안으로 붙은 꼭짓점은 한 자리(같이 움직임)', () => {
    const near: Shape = { kind: 'polygon', points: [[-100, 0], [0, -50], [0.3, -50], [100, 0], [100, 50], [-100, 50]] }
    expect(segs(near, 'w')).toEqual([100, 100])
    const r = ok(editDim({ shape: near }, S('w', 1), 120, false))
    expect(cornerRing(r.shape).map((p) => p[0])).toEqual([-100, 0, 0.3, 120, 120, -100])
  })

  it('가운데를 지나는 구간: 양쪽이 반씩 벌어져 나머지 구간·대칭 그대로', () => {
    const r = ok(editDim({ shape: ROOF }, S('w', 1), 120, false))
    expect(cornerRing(r.shape)).toEqual([[-170, 0], [-60, -60], [60, -60], [170, 0], [170, 100], [-170, 100]])
    expect(segs(r.shape, 'w')).toEqual([110, 120, 110])
  })

  it('가운데 한쪽 구간: 가운데에서 먼 쪽 꼭짓점만 밀림(오른쪽 늘리기·왼쪽 줄이기)', () => {
    const right = ok(editDim({ shape: ROOF }, S('w', 2), 130, false))
    expect(cornerRing(right.shape)).toEqual([[-160, 0], [-50, -60], [50, -60], [180, 0], [180, 100], [-160, 100]])
    const left = ok(editDim({ shape: ROOF }, S('w', 0), 90, false))
    expect(cornerRing(left.shape)).toEqual([[-140, 0], [-50, -60], [50, -60], [160, 0], [160, 100], [-140, 100]])
    expect(segs(left.shape, 'w')).toEqual([90, 100, 110])
  })

  it('세로 구간: 위쪽 구간이면 위 꼭짓점이 밀리고 가로 자리는 그대로', () => {
    const r = ok(editDim({ shape: ROOF }, S('h', 0), 80, false))
    expect(cornerRing(r.shape)).toEqual([[-160, 0], [-50, -80], [50, -80], [160, 0], [160, 100], [-160, 100]])
    expect(segs(r.shape, 'h')).toEqual([80, 100])
  })

  it('대칭 「자동 맞춤」(같은 방향)이고 대칭이면 반대편 짝 구간도 같이', () => {
    const r = ok(editDim({ shape: ROOF }, S('w', 2), 130, false, 'x'))
    expect(segs(r.shape, 'w')).toEqual([130, 100, 130])
    // 다른 방향 맞춤이면 그 구간만
    expect(segs(ok(editDim({ shape: ROOF }, S('w', 2), 130, false, 'y')).shape, 'w')).toEqual([110, 100, 130])
    // 대칭이 아니면 그 구간만
    const lop: Shape = { kind: 'polygon', points: [[-160, 0], [-50, -60], [80, -60], [160, 0], [160, 100], [-160, 100]] }
    expect(segs(ok(editDim({ shape: lop }, S('w', 2), 100, false, 'x')).shape, 'w')).toEqual([110, 130, 100])
  })

  it('비율 유지는 쓰지 않고, 템플릿 도형은 자유 다각형이 됨(반지름은 그대로)', () => {
    const t = { kind: 'trapezoid' as const, front: 300, back: 200, depth: 100, offset: 0 }
    const spec: ShapeSpec = { shape: withRadii(shapeFromTemplate(t), [5, 5, 5, 5]), template: t }
    const before = segs(spec.shape, 'w')!
    const r = ok(editDim(spec, S('w', 1), (before[1] as number) + 20, true))
    expect(r.template).toBeUndefined()
    expect(r.shape.kind).toBe('polygon')
    expect(segs(r.shape, 'w')).toEqual([before[0], (before[1] as number) + 20, before[2]])
    expect(r.shape.kind === 'polygon' ? r.shape.radii : undefined).toEqual([5, 5, 5, 5])
  })

  it('반올림해도 입력한 값 그대로', () => {
    const r = ok(editDim({ shape: ROOF }, S('w', 2), 123.4, false))
    expect(segs(r.shape, 'w')).toEqual([110, 100, 123.4])
    for (const [x, y] of cornerRing(r.shape)) {
      expect(Math.round(x * 10) / 10).toBe(x)
      expect(Math.round(y * 10) / 10).toBe(y)
    }
  })

  it('범위 밖·없는 구간은 거부', () => {
    expect(editDim({ shape: ROOF }, S('w', 1), 0.5, false)).toEqual({ ok: false, reason: 'range' })
    expect(editDim({ shape: ROOF }, S('w', 3), 100, false)).toEqual({ ok: false, reason: 'invalid' })
    expect(editDim({ shape: { kind: 'rect', w: 200, h: 60 } }, S('w', 0), 100, false)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('끝 구간이 둥근 뾰족 꼭짓점(전실 끝·육각형 좌우)으로 끝나도 넣은 값이 그대로 보인다(전체 점검 2026-11-30)', () => {
    const roundTip = (shape: Shape, r: number, pick: (p: Pt) => boolean): Shape => withRadii(shape, cornerRing(shape).map((p) => (pick(p) ? r : 0)))
    const lastSeg = (s: Shape) => (segmentStops(s, 'w') as number[]).length - 2
    // 오각형(전실 오른쪽) 전실 끝 R10·30·60: 전실 구간을 ±20
    const penta = shapeFromTemplate({ kind: 'pentagon', w: 500, h: 300, tip: 100, dir: 'right' })
    const tipX = Math.max(...cornerRing(penta).map((p) => p[0]))
    for (const r of [10, 30, 60]) {
      const shape = roundTip(penta, r, (p) => p[0] === tipX)
      const key = S('w', lastSeg(shape))
      const cur = dimValue(shape, key) as number
      for (const value of [cur + 20, cur - 20]) {
        expect(dimValue(ok(editDim({ shape }, key, value, false)).shape, key)).toBeCloseTo(value, 1)
      }
    }
    // 육각형 좌우 R60, 대칭 자동 맞춤: 왼쪽 끝 구간(오른쪽 짝도 같이)
    const hexa = shapeFromTemplate({ kind: 'hexagon', w: 400, h: 346.4, edge: 200 })
    const xs = cornerRing(hexa).map((p) => p[0])
    const shape = roundTip(hexa, 60, (p) => p[0] === Math.min(...xs) || p[0] === Math.max(...xs))
    const out = ok(editDim({ shape }, S('w', 0), 111, false, 'x')).shape
    expect(dimValue(out, S('w', 0))).toBeCloseTo(111, 1)
    expect(dimValue(out, S('w', lastSeg(out)))).toBeCloseTo(111, 1)
  })
})

describe('끝이 둥근 육각형·오각형 예시: 가로·세로·전실 깊이는 보이는 윤곽 기준(전체 점검 2026-11-30)', () => {
  type Tip = Extract<ShapeTemplate, { kind: 'hexagon' | 'pentagon' }>
  const shown = (v: number) => Math.round(v * 10) / 10
  const HEX: Tip = { kind: 'hexagon', w: 400, h: 346.4, edge: 200 }
  const penta = (dir: 'front' | 'back' | 'left' | 'right'): Tip =>
    dir === 'left' || dir === 'right' ? { kind: 'pentagon', w: 500, h: 300, tip: 100, dir } : { kind: 'pentagon', w: 300, h: 500, tip: 100, dir }
  /** 뾰족한 끝 꼭짓점만 r로 둥글린 예시 */
  const rounded = (template: Tip, r: number): ShapeSpec => {
    const base = shapeFromTemplate(template)
    const ring = cornerRing(base)
    const along = template.kind === 'hexagon' || template.dir === 'left' || template.dir === 'right' ? 0 : 1
    const mid = ring.map((p) => Math.abs(p[1 - along]!) < 0.06)
    return { shape: withRadii(base, mid.map((m) => (m ? r : 0))), template }
  }
  /** 문서 검사가 예시 모양으로 받아들이는 도형(템플릿과 0.1cm 안)인지 보고, 보이는 크기를 돌려줌 */
  const seen = (spec: ShapeSpec) => {
    expect(shapesEqual(spec.shape, withRadii(shapeFromTemplate(spec.template!), radiiOf(spec.shape)))).toBe(true)
    const s = outlineSize(spec.shape)
    return { w: shown(s.w), h: shown(s.h) }
  }

  it('지금 치수: 둥근 만큼 짧은 값, 반지름이 없으면 템플릿 값 그대로', () => {
    expect(outlineDims(rounded(HEX, 0).shape, HEX)).toEqual({ w: 400, h: 346.4, tip: null })
    const hex = rounded(HEX, 40)
    expect(outlineDims(hex.shape, HEX).w).toBeCloseTo(outlineSize(hex.shape).w, 9)
    for (const dir of ['front', 'back', 'left', 'right'] as const) {
      const t = penta(dir)
      const cut = 500 - Math.max(outlineSize(rounded(t, 50).shape).w, outlineSize(rounded(t, 50).shape).h)
      expect(cut).toBeGreaterThan(5)
      expect(outlineDims(rounded(t, 50).shape, t).tip).toBeCloseTo(100 - cut, 6)
    }
  })

  it('비율 유지 끔: 그 축은 넣은 값, 다른 축은 보이던 값 그대로, 예시 모양 유지', () => {
    for (const [t, r] of [[HEX, 40], [HEX, 90], [penta('right'), 50], [penta('left'), 50], [penta('front'), 50], [penta('back'), 120]] as const) {
      const spec = rounded(t, r)
      const before = seen(spec)
      for (const value of [317.3, 380, 420, 555.5]) {
        const name = `${JSON.stringify(t)} R${r} ${value}`
        expect(seen(ok(editDim(spec, W, value, false))), name).toEqual({ w: value, h: before.h })
        expect(seen(ok(editDim(spec, H, value, false))), name).toEqual({ w: before.w, h: value })
      }
    }
  })

  it('비율 유지 켬: 넣은 값 그대로, 다른 축은 같은 배율', () => {
    for (const [t, r] of [[HEX, 40], [penta('right'), 50], [penta('front'), 120]] as const) {
      const spec = rounded(t, r)
      const before = outlineSize(spec.shape)
      for (const value of [317.3, 420, 901.7]) {
        const w = outlineSize(ok(editDim(spec, W, value, true)).shape)
        expect(shown(w.w)).toBe(value)
        expect(Math.abs(w.h - (before.h * value) / before.w)).toBeLessThan(0.3)
        expect(seen(ok(editDim(spec, H, value, true))).h).toBe(value)
      }
    }
  })

  it('길이가 홀수 십분위(341.7)인 오각형도 0.1cm 어긋나지 않음', () => {
    const t: Tip = { kind: 'pentagon', w: 213.3, h: 341.7, tip: 151.3, dir: 'front' }
    for (const r of [23.7, 60, 110]) {
      const spec = rounded(t, r)
      for (let value = 250.1; value < 700; value += 17.3) {
        const v = Math.round(value * 10) / 10
        expect(seen(ok(editDim(spec, H, v, false))), `R${r} ${v}`).toEqual({ w: 213.3, h: v })
        expect(seen(ok(editDim(spec, H, v, true))).h, `R${r} ${v} 비율`).toBe(v)
      }
    }
  })

  it('육각형 윗·아랫변만 바꾸면 보이는 가로는 그대로', () => {
    const spec = rounded(HEX, 40)
    const out = ok(editDim(spec, E(0), 260, false))
    expect(out.template).toMatchObject({ kind: 'hexagon', edge: 260, h: 346.4 })
    expect(seen(out)).toEqual(seen(spec))
  })

  it('전실 깊이: 보이는 깊이가 넣은 값이 되고 전체 가로·세로는 그대로', () => {
    for (const dir of ['front', 'back', 'left', 'right'] as const) {
      const spec = rounded(penta(dir), 50)
      for (const value of [80, 120, 163.7]) {
        const out = ok(editTip(spec, value))
        expect(shown(outlineDims(out.shape, out.template as Tip).tip!), `${dir} ${value}`).toBe(value)
        expect(seen(out), `${dir} ${value}`).toEqual(seen(spec))
      }
    }
    expect(ok(editTip(rounded(penta('right'), 0), 120)).template).toEqual({ ...penta('right'), tip: 120 })
    expect(editTip(rounded(penta('right'), 0), 500)).toEqual({ ok: false, reason: 'pentagon-tip' })
    expect(editTip(rounded(penta('right'), 0), 0.5)).toEqual({ ok: false, reason: 'range' })
    expect(editTip(rounded(HEX, 0), 50)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('그 반지름으로는 나올 수 없는 크기면 다른 값으로 바꾸지 않고 거부', () => {
    // 좌우 R200이면 세로 346.4·윗변 200에서 보이는 가로는 400이 한계
    expect(editDim(rounded(HEX, 200), W, 800, false)).toEqual({ ok: false, reason: 'round-tip' })
    // 오각형 세로 300의 끝이 R150이면 반원이라 전실 깊이 150이 한계
    expect(editTip(rounded(penta('right'), 150), 180)).toEqual({ ok: false, reason: 'round-tip' })
  })

  it('윗·아랫변·전실 깊이가 보이는 가로를 넘으면 그 이유로 거부(범위 문구가 아니라)', () => {
    const mat: Tip = { kind: 'hexagon', w: 190, h: 60, edge: 150 }
    for (const r of [0, 60]) {
      expect(editDim(rounded(mat, r), E(0), 217, false)).toEqual({ ok: false, reason: 'hexagon-edge' })
      expect(editDim(rounded(mat, r), W, 140, false)).toEqual({ ok: false, reason: 'hexagon-edge' })
    }
    expect(editDim(rounded(penta('right'), 0), W, 90, false)).toEqual({ ok: false, reason: 'pentagon-tip' })
    expect(editDim(rounded(penta('right'), 50), W, 60, false)).toEqual({ ok: false, reason: 'pentagon-tip' })
    // 끝이 10.1cm 깎인 만큼 보이는 가로는 꼭짓점 기준 전실 깊이(100)보다 짧아질 수 있음
    expect(seen(ok(editDim(rounded(penta('right'), 50), W, 95, false))).w).toBe(95)
  })
})
