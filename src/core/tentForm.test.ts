import { describe, expect, it } from 'vitest'
import { canopyOf } from './canopy'
import { cornerRing, outlineBBox } from './geom'
import { TentSchema, type Pole, type Tent } from './model'
import { tentIssues } from './ops/tent'
import { DEFAULT_FORMS, FORM_CORNERS, maxSlope, tentFormOf, tentFromForm, TUNNEL_POLES, type TentForm } from './tentForm'

const tentOf = (f: TentForm): Tent => ({ name: '시험', inners: [], ...tentFromForm(f) })
const arches = (t: { poles: Pole[] }) => t.poles.map((p) => (p.kind === 'arch' ? [p.a, p.b, p.h] : null))

describe('텐트 형태(돔·티피·터널, 소유자 요청 2026-12-22)', () => {
  it('돔 4각: 마주 보는 모서리끼리 이은 폴대 2개가 가운데서 교차', () => {
    const t = tentFromForm({ kind: 'dome', corners: 4, w: 220, d: 200, h: 120 })
    expect(t.outer).toEqual({ kind: 'rect', w: 220, h: 200 })
    expect(t.outerTemplate).toEqual({ kind: 'rect', w: 220, h: 200 })
    expect(arches(t)).toEqual([
      [[-110, -100], [110, 100], 120],
      [[110, -100], [-110, 100], 120],
    ])
  })

  it.each(FORM_CORNERS)('돔 %i각: 폴대 수는 모서리 수의 절반이고 발은 모두 모서리 위', (corners) => {
    const t = tentFromForm({ kind: 'dome', corners, w: 300, d: 260, h: 150 })
    const ring = cornerRing(t.outer)
    expect(ring).toHaveLength(corners)
    expect(t.poles).toHaveLength(corners / 2)
    const feet = t.poles.flatMap((p) => (p.kind === 'arch' ? [p.a, p.b] : []))
    expect(new Set(feet.map(String))).toEqual(new Set(ring.map(String)))
    const b = outlineBBox(t.outer)
    expect([b.maxX - b.minX, b.maxY - b.minY]).toEqual([300, 260])
  })

  it('티피: 가운데 기둥 하나', () => {
    const t = tentFromForm(DEFAULT_FORMS.tipi)
    expect(t.poles).toMatchObject([{ kind: 'post', at: [0, 0], h: 200 }])
    expect(cornerRing(t.outer)).toHaveLength(8)
  })

  it('터널: 나란한 폴대를 같은 간격으로, 맨 끝 폴대는 바닥 끝에서 앞뒤 경사만큼 안쪽', () => {
    const t = tentFromForm({ kind: 'tunnel', poles: 3, w: 240, d: 420, h: 150, slope: 60 })
    expect(arches(t)).toEqual([
      [[-120, -150], [120, -150], 150],
      [[-120, 0], [120, 0], 150],
      [[-120, 150], [120, 150], 150],
    ])
  })

  it('앞뒤 경사는 양 끝 폴대가 10cm는 떨어지게까지', () => {
    expect(maxSlope(420)).toBe(205)
    expect(maxSlope(20)).toBe(5)
  })

  it('만든 텐트는 저장 형식에 맞고 문제가 없으며, 가장 높은 곳이 넣은 높이와 같음', () => {
    const forms: TentForm[] = [
      ...FORM_CORNERS.flatMap((corners): TentForm[] => [
        { ...DEFAULT_FORMS.dome, corners },
        { ...DEFAULT_FORMS.tipi, corners },
      ]),
      ...TUNNEL_POLES.map((poles): TentForm => ({ ...DEFAULT_FORMS.tunnel, poles })),
    ]
    for (const f of forms) {
      const t = tentOf(f)
      expect(TentSchema.safeParse(t).success).toBe(true)
      expect(tentIssues(t)).toEqual([])
      expect(canopyOf(t)!.peak).toBeCloseTo(f.h, 0)
    }
  })
})

describe('지금 텐트에서 형태 숫자 되읽기', () => {
  it('소수가 섞인 크기도 넣은 숫자 그대로 되읽음(경사 0.1cm 어긋남 없음)', () => {
    let seed = 7
    const rnd = (a: number, b: number) => {
      seed = (seed * 16807) % 2147483647
      return Math.round((a + (seed / 2147483647) * (b - a)) * 10) / 10
    }
    for (let i = 0; i < 1200; i++) {
      const [w, d, h] = [rnd(80, 600), rnd(80, 600), rnd(60, 300)]
      const corners = FORM_CORNERS[i % 3]!
      const forms: TentForm[] = [
        { kind: 'dome', corners, w, d, h },
        { kind: 'tipi', corners, w, d, h },
        { kind: 'tunnel', poles: TUNNEL_POLES[i % 4]!, w, d, h, slope: rnd(0, maxSlope(d)) },
      ]
      for (const f of forms) expect(tentFormOf(tentOf(f))).toEqual(f)
    }
  })

  it('폴대가 없거나, 하나라도 손으로 고쳤거나, 바닥 모양이 다르면 null', () => {
    const dome = tentOf(DEFAULT_FORMS.dome)
    expect(tentFormOf({ ...dome, poles: [] })).toBeNull()
    expect(tentFormOf({ outer: dome.outer })).toBeNull()
    const [a, b] = dome.poles!
    expect(tentFormOf({ ...dome, poles: [{ ...a!, h: 90 }, b!] })).toBeNull()
    expect(tentFormOf({ ...dome, poles: [{ ...a!, lean: 10 } as Pole, b!] })).toBeNull()
    expect(tentFormOf({ ...dome, poles: [a!] })).toBeNull()
    expect(tentFormOf({ ...dome, outer: { kind: 'circle', d: 300 } })).toBeNull()
    expect(tentFormOf({ ...dome, outer: { kind: 'rect', w: 220, h: 200, radii: [10, 10, 10, 10] } })).toBeNull()
  })
})
