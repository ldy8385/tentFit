import { describe, expect, it } from 'vitest'
import { archProfile, BAND_LIE, BAND_SIT, canopyOf, heightAt, levelRing, silhouette, supportPoints, type P3 } from './canopy'
import { area, intersect, region, ringArea } from './geom'
import type { Pole, Pt, Tent } from './model'

const hexagon = (r: number): Pt[] => [...Array(6)].map((_, k): Pt => [r * Math.cos((Math.PI / 3) * k), r * Math.sin((Math.PI / 3) * k)])

/** 볼록 고리 안에서 x축 위 가장 오른쪽 자리(y=0 선과 만나는 큰 x) */
function maxXOnAxis(ring: Pt[]): number {
  let best = -Infinity
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i]!
    const [bx, by] = ring[(i + 1) % ring.length]!
    if ((ay <= 0 && by >= 0) || (ay >= 0 && by <= 0)) {
      const x = ay === by ? Math.max(ax, bx) : ax + ((bx - ax) * (0 - ay)) / (by - ay)
      best = Math.max(best, x)
    }
  }
  return best
}

/** (u, z) 꺾은선에서 u 자리의 z(선형 보간, 처음 만나는 구간) */
function zAt(line: Pt[], u: number): number {
  for (let i = 0; i + 1 < line.length; i++) {
    const [u0, z0] = line[i]!
    const [u1, z1] = line[i + 1]!
    if ((u0 - u) * (u1 - u) <= 0 && u0 !== u1) return z0 + ((z1 - z0) * (u - u0)) / (u1 - u0)
  }
  return NaN
}

describe('archProfile — 두 발과 높이로 휜 폴대(무게 없는 막대를 양 끝에서 민 모양)', () => {
  it('양 끝은 바닥, 가운데 꼭대기가 정확히 높이', () => {
    const p = archProfile(247, 105)
    expect(p[0]).toEqual([0, 0])
    expect(p.at(-1)![0]).toBeCloseTo(247, 6)
    expect(p.at(-1)![1]).toBeCloseTo(0, 6)
    expect(Math.max(...p.map(([, z]) => z))).toBeCloseTo(105, 6)
    expect(zAt(p, 123.5)).toBeCloseTo(105, 0)
  })

  it('원호보다 발 쪽이 덜 가파르다: 247cm·105cm 폴대는 발에서 30cm 안이 약 51cm(원호 63cm)', () => {
    const p = archProfile(247, 105, 64)
    expect(zAt(p, 30)).toBeGreaterThan(50)
    expect(zAt(p, 30)).toBeLessThan(53)
  })

  it('좌우 대칭', () => {
    const p = archProfile(300, 140, 32)
    expect(zAt(p, 60)).toBeCloseTo(zAt(p, 240), 6)
  })

  it('아주 낮거나 아주 높은 폴대도 양 끝·꼭대기를 지킨다', () => {
    for (const [d, h] of [
      [400, 5],
      [60, 300],
    ] as const) {
      const p = archProfile(d, h)
      expect(Math.max(...p.map(([, z]) => z))).toBeCloseTo(h, 6)
      expect(p.at(-1)![0]).toBeCloseTo(d, 6)
      expect(p.every(([, z]) => z >= -1e-9)).toBe(true)
    }
  })
})

describe('supportPoints — 팩 지점(외곽 윤곽, 높이 0)과 폴대', () => {
  const ring: Pt[] = [
    [-100, -50],
    [100, -50],
    [100, 50],
    [-100, 50],
  ]

  it('꽂는 폴대는 한 점, 릿지폴은 두 끝, 가로지르는 폴대는 휜 곡선', () => {
    const poles: Pole[] = [
      { id: 'a', kind: 'post', at: [0, 0], h: 120 },
      { id: 'b', kind: 'ridge', a: [-30, 0], b: [30, 0], h: 90 },
      { id: 'c', kind: 'arch', a: [-100, -50], b: [100, 50], h: 100 },
    ]
    const pts = supportPoints(ring, poles)
    expect(pts.slice(0, 4)).toEqual(ring.map(([x, y]) => [x, y, 0]))
    expect(pts).toContainEqual([0, 0, 120])
    expect(pts).toContainEqual([-30, 0, 90])
    expect(pts).toContainEqual([30, 0, 90])
    // 가로지르는 폴대: 두 발(외곽 꼭짓점과 같은 자리)·가운데 꼭대기 100
    expect(pts.some(([x, y, z]) => Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6 && Math.abs(z - 100) < 1e-6)).toBe(true)
  })

  it('두 발이 거의 같은 자리인 가로지르는 폴대는 그 자리의 기둥처럼', () => {
    const pts = supportPoints(ring, [{ id: 'c', kind: 'arch', a: [10, 10], b: [10.2, 10], h: 80 }])
    expect(pts).toContainEqual([10.1, 10, 80])
  })
})

describe('levelRing — 그 높이 이상인 바닥(감싼 면을 그 높이에서 자른 볼록 다각형)', () => {
  const R = 200
  const hex = hexagon(R)
  const tipi: P3[] = [[0, 0, 180], ...hex.map(([x, y]): P3 => [x, y, 0])]

  it('육각 티피: 꼭짓점 쪽으로는 높이가 곧게 줄어든다(x=143.2에서 51.1cm, 정답)', () => {
    expect(maxXOnAxis(levelRing(tipi, 51.1))).toBeCloseTo(143.2, 1)
    expect(maxXOnAxis(levelRing(tipi, 90))).toBeCloseTo(100, 6)
  })

  it('육각 티피: 높이 c 이상의 넓이 = 육각형 넓이 × (1 − c/180)²', () => {
    const full = (3 * Math.sqrt(3) * R * R) / 2
    for (const c of [40, 90, 150]) expect(ringArea(levelRing(tipi, c))).toBeCloseTo(full * (1 - c / 180) ** 2, -1)
  })

  it('가장 높은 곳보다 높으면 빈 고리, 0이면 바닥 전체', () => {
    expect(levelRing(tipi, 181)).toEqual([])
    expect(ringArea(levelRing(tipi, 0))).toBeCloseTo((3 * Math.sqrt(3) * R * R) / 2, -1)
  })
})

describe('silhouette — 앞·옆에서 본 윤곽(감싼 모양을 한 방향으로 본 위쪽 선)', () => {
  it('육각 티피를 앞에서 보면 꼭대기 180cm의 삼각형', () => {
    const tipi: P3[] = [[0, 0, 180], ...hexagon(200).map(([x, y]): P3 => [x, y, 0])]
    const front = silhouette(tipi, 'x')
    expect(front[0]![0]).toBeCloseTo(-200, 6)
    expect(front.at(-1)![0]).toBeCloseTo(200, 6)
    expect(front.map(([, z]) => Math.round(z))).toEqual([0, 180, 0])
    const side = silhouette(tipi, 'y')
    expect(side[0]![0]).toBeCloseTo(-173.2, 1)
    expect(Math.max(...side.map(([, z]) => z))).toBe(180)
  })
})

describe('canopyOf — 텐트 하나의 높이 결과', () => {
  const dome = (extra: Pole[] = []): Tent => ({
    name: '돔',
    outer: { kind: 'rect', w: 210, h: 130 },
    inners: [],
    poles: [
      { id: 'p1', kind: 'arch', a: [-105, -65], b: [105, 65], h: 105 },
      { id: 'p2', kind: 'arch', a: [105, -65], b: [-105, 65], h: 105 },
      ...extra,
    ],
  })

  it('폴대가 없으면 null', () => {
    expect(canopyOf({ name: '빈', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] })).toBeNull()
    expect(canopyOf({ name: '빈', outer: { kind: 'rect', w: 200, h: 100 }, inners: [], poles: [] })).toBeNull()
  })

  it('X자 돔(210×130, 105cm): 가장 높은 곳 105, 긴 벽 가운데에서 30cm 안 약 80cm', () => {
    const c = canopyOf(dome())!
    expect(c.peak).toBe(105)
    // 긴 벽(y=±65) 가운데에서 30cm 안(y=35)의 높이: 그 높이 띠가 y=35를 지나는지로 확인
    const at = (z: number) => Math.max(...levelRing(c.points, z).map(([, y]) => y))
    expect(at(78)).toBeGreaterThan(35)
    expect(at(82)).toBeLessThan(35)
  })

  it('넓이는 외곽 안만 세고, 누울 수 있는 바닥 ⊇ 앉을 수 있는 바닥', () => {
    const c = canopyOf(dome())!
    const floor = area(region([
      [-105, -65],
      [105, -65],
      [105, 65],
      [-105, 65],
    ]))
    expect(c.lieArea).toBeGreaterThan(c.sitArea)
    expect(c.lieArea).toBeLessThan(floor)
    expect(c.sitArea).toBeGreaterThan(0)
    expect(area(intersect(c.lie, c.sit))).toBeCloseTo(c.sitArea, 0)
    expect(BAND_LIE).toBe(40)
    expect(BAND_SIT).toBe(90)
  })

  it('릿지폴을 얹으면 앉을 수 있는 바닥이 넓어진다', () => {
    const base = canopyOf(dome())!
    const ridged = canopyOf(dome([{ id: 'r', kind: 'ridge', a: [-70, 0], b: [70, 0], h: 90 }]))!
    expect(ridged.sitArea).toBeGreaterThan(base.sitArea)
    expect(ridged.peak).toBe(105)
  })

  it('외곽 밖으로 나간 지지점이 있어도 넓이는 외곽 안까지만', () => {
    const t: Tent = { name: '기둥', outer: { kind: 'rect', w: 100, h: 100 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [80, 0], h: 200 }] }
    const c = canopyOf(t)!
    expect(c.lieArea).toBeLessThanOrEqual(100 * 100)
  })
})

describe('heightAt — 한 점의 높이(실시간 높이 보기, 소유자 요청 2026-12-21)', () => {
  // 360×360 정사각 외곽 가운데에 180cm 기둥 = 사각뿔: 높이 = 180 × (1 − max(|x|, |y|)/180)
  const pyramid: Tent = { name: '뿔', outer: { kind: 'rect', w: 360, h: 360 }, inners: [], poles: [{ id: 'q', kind: 'post', at: [0, 0], h: 180 }] }

  it('사각뿔의 정답과 0.5cm 안, 꼭대기는 기둥 높이', () => {
    const c = canopyOf(pyramid)!
    for (const [x, y] of [
      [90, 0],
      [90, 45],
      [-30, 150],
      [0, 0],
      [179, -179],
    ] as Pt[]) {
      const want = 180 * (1 - Math.max(Math.abs(x), Math.abs(y)) / 180)
      expect(Math.abs(heightAt(c, [x, y])! - want)).toBeLessThan(0.5)
    }
  })

  it('외곽 밖이면 null(오목한 외곽의 파인 곳도 밖)', () => {
    expect(heightAt(canopyOf(pyramid)!, [200, 0])).toBeNull()
    const ell: Tent = {
      name: 'L',
      outer: { kind: 'polygon', points: [[-100, -100], [100, -100], [100, 0], [0, 0], [0, 100], [-100, 100]] },
      inners: [],
      poles: [{ id: 'q', kind: 'post', at: [-50, -50], h: 100 }],
    }
    const c = canopyOf(ell)!
    expect(heightAt(c, [50, 50])).toBeNull()
    expect(heightAt(c, [-50, -50])).toBeGreaterThan(99.5)
  })
})
