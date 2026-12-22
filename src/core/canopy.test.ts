import { describe, expect, it } from 'vitest'
import { archProfile, BAND_LIE, BAND_SIT, canopyOf, heightAt, levelRing, poleCurve, silhouette, supportPoints, type P3 } from './canopy'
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

describe('기둥 위에서 시작하는 가로지르는 폴대(셸터, 소유자 요청 2026-12-22)', () => {
  // 320 셸터: 네 모서리 기둥(벽) 139cm, X자 폴대 꼭대기 227cm
  const corners: Pt[] = [
    [-160, -160],
    [160, -160],
    [160, 160],
    [-160, 160],
  ]
  const span = Math.hypot(320, 320)
  const cross: Pole[] = [
    { id: 'x1', kind: 'arch', a: [-160, -160], b: [160, 160], h: 227 },
    { id: 'x2', kind: 'arch', a: [160, -160], b: [-160, 160], h: 227 },
  ]
  const posts = (h: number): Pole[] => corners.map((at, i) => ({ id: `p${String(i)}`, kind: 'post', at, h }))
  const shelter: Tent = { name: '셸터', outer: { kind: 'rect', w: 320, h: 320 }, inners: [], poles: [...cross, ...posts(139)] }
  const heights = (pole: Pole, all: Pole[]) => poleCurve(pole, all).map(([, , z]) => z)

  it('두 끝이 기둥 자리면 기둥 꼭대기에서 시작해 가운데가 폴대 높이', () => {
    const curve = poleCurve(cross[0]!, shelter.poles!)
    expect(curve[0]).toEqual([-160, -160, 139])
    expect(curve.at(-1)).toEqual([160, 160, 139])
    const want = archProfile(span, 227 - 139)
    curve.forEach(([, , z], i) => expect(z).toBeCloseTo(139 + want[i]![1], 6))
    expect(Math.max(...curve.map(([, , z]) => z))).toBeCloseTo(227, 6)
  })

  it('한쪽 끝만 기둥 위면 그쪽만 올라가고, 가장 높은 곳은 그대로 폴대 높이', () => {
    const z = heights(cross[0]!, [...cross, { id: 'p', kind: 'post', at: [160, 160], h: 139 }])
    expect(z[0]).toBe(0)
    expect(z.at(-1)).toBe(139)
    expect(Math.max(...z)).toBeCloseTo(227, 6)
  })

  it('같은 자리는 1cm까지, 더 떨어진 기둥은 상관없음', () => {
    const near = heights(cross[0]!, [{ id: 'p', kind: 'post', at: [-159.4, -159.4], h: 139 }])
    expect(near[0]).toBe(139)
    const far = heights(cross[0]!, [{ id: 'p', kind: 'post', at: [-155, -160], h: 139 }])
    expect(far[0]).toBe(0)
  })

  it('폴대보다 높은 기둥 위에는 걸치지 않고 전처럼 바닥에서 시작', () => {
    expect(heights(cross[0]!, posts(240))).toEqual(heights(cross[0]!, []))
  })

  it('기둥과 높이가 같으면 두 기둥을 잇는 곧은 폴대', () => {
    for (const z of heights(cross[0]!, posts(227))) expect(z).toBeCloseTo(227, 6)
  })

  it('셸터 높이: 벽은 수직, 지붕은 벽 위에서 둥글게(벽에서 80cm 안 약 203cm)', () => {
    const c = canopyOf(shelter)!
    expect(c.peak).toBeCloseTo(227, 6)
    expect(heightAt(c, [159, 0])!).toBeGreaterThan(138)
    expect(Math.abs(heightAt(c, [80, 0])! - 203)).toBeLessThan(1)
    expect(c.sitArea).toBeCloseTo(320 * 320, 0)
  })
})

describe('기운 폴대(井자 돔, 소유자 요청 2026-12-22): 꼭대기가 두 발을 잇는 선에서 lean(cm)만큼 옆으로', () => {
  // 팔각 300×300, 가운데에서 71cm 떨어진 폴대 넷, 높이 150
  const octagon: Pt[] = [
    [-71, -150],
    [71, -150],
    [150, -71],
    [150, 71],
    [71, 150],
    [-71, 150],
    [-150, 71],
    [-150, -71],
  ]
  // 두 발 a→b를 볼 때 오른쪽(화면 좌표, y 아래)이 +가 되게: 방향 (−dy, dx)
  const grid = (lean: number): Pole[] => [
    { id: '1', kind: 'arch', a: [-71, -150], b: [-71, 150], h: 150, lean: -lean },
    { id: '2', kind: 'arch', a: [71, -150], b: [71, 150], h: 150, lean },
    { id: '3', kind: 'arch', a: [-150, -71], b: [150, -71], h: 150, lean },
    { id: '4', kind: 'arch', a: [-150, 71], b: [150, 71], h: 150, lean: -lean },
  ]
  const tent = (poles: Pole[]): Tent => ({ name: '井', outer: { kind: 'polygon', points: octagon }, inners: [], poles })

  it('두 발은 그대로, 꼭대기는 옆으로 25cm·높이는 그대로 150', () => {
    const curve = poleCurve(grid(25)[0]!, [])
    expect(curve[0]).toEqual([-71, -150, 0])
    expect(curve.at(-1)).toEqual([-71, 150, 0])
    const top = curve[12]!
    expect(top[0]).toBeCloseTo(-46, 6)
    expect(top[1]).toBeCloseTo(0, 6)
    expect(top[2]).toBeCloseTo(150, 6)
  })

  it('기운 평면 위에 놓인다: 옆으로 간 거리와 높이의 비가 어디서나 같음', () => {
    for (const [x, , z] of poleCurve(grid(25)[0]!, [])) expect(x + 71).toBeCloseTo((z * 25) / 150, 6)
  })

  it('기울기 0은 없는 것과 같다', () => {
    const { lean: _drop, ...plain } = grid(0)[1] as Extract<Pole, { kind: 'arch' }>
    expect(poleCurve(grid(0)[1]!, [])).toEqual(poleCurve(plain, []))
  })

  it('안쪽으로 25cm 기울면 어깨(가운데에서 71cm)가 150 → 약 128cm로 낮아지고 앉을 수 있는 바닥이 줄어든다', () => {
    const straight = canopyOf(tent(grid(0)))!
    const leaned = canopyOf(tent(grid(25)))!
    expect(heightAt(straight, [71, 0])!).toBeGreaterThan(149)
    expect(Math.abs(heightAt(leaned, [71, 0])! - 128)).toBeLessThan(1.5)
    expect(leaned.peak).toBeCloseTo(150, 6)
    expect(leaned.sitArea).toBeLessThan(straight.sitArea)
  })

  it('기둥 위에서 시작하는 폴대도 기운다', () => {
    const posts: Pole[] = [
      { id: 'p1', kind: 'post', at: [-71, -150], h: 100 },
      { id: 'p2', kind: 'post', at: [-71, 150], h: 100 },
    ]
    const curve = poleCurve(grid(25)[0]!, posts)
    expect(curve[0]).toEqual([-71, -150, 100])
    expect(curve[12]![0]).toBeCloseTo(-46, 6)
    expect(curve[12]![2]).toBeCloseTo(150, 6)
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
