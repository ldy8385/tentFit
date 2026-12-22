import { describe, expect, it } from 'vitest'
import { heightAt } from './canopy'
import { area } from './geom'
import { heightAtTent, INNER_GAP_DEFAULT, INNER_WALL, innerGap, levelRegionTent, linkToLocal, linkToWorld, tentHeightsOf } from './innerHeight'
import type { Inner, Pt, Tent } from './model'
import { buildZones } from './zones'

// 200×200 피라미드(가운데 꽂는 폴대 100cm): 높이 = 100 − max(|x|,|y|), 기울기 1
const inner = (extra: Partial<Inner> = {}): Inner => ({ id: 'i', name: '이너', shape: { kind: 'rect', w: 100, h: 100 }, x: 0, y: 0, rotation: 0, ...extra })
const pyramid = (inners: Inner[]): Tent => ({ name: '피라미드', outer: { kind: 'rect', w: 200, h: 200 }, inners, poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }] })
const heightsOf = (tent: Tent) => tentHeightsOf(tent, buildZones(tent))!
const SLANT = 10 * Math.SQRT2 // 기울기 1인 면을 10cm 안쪽으로 밀면 세로로 14.1cm 내려감

describe('이너 높이(소유자 요청 2026-12-21)', () => {
  it('간격 기본 10cm, 연결점 좌표는 이너 기준(이너 자리·회전을 따름)', () => {
    expect(INNER_GAP_DEFAULT).toBe(10)
    expect(innerGap(inner())).toBe(10)
    expect(innerGap(inner({ gap: 0 }))).toBe(0)
    const turned = inner({ x: 20, y: -5, rotation: 90 })
    const w = linkToWorld(turned, [10, 0])
    expect(w[0]).toBeCloseTo(20, 6)
    expect(w[1]).toBeCloseTo(5, 6)
    const back = linkToLocal(turned, w)
    expect(back[0]).toBeCloseTo(10, 6)
    expect(back[1]).toBeCloseTo(0, 6)
  })

  it('연결점이 없으면 자동: 플라이를 사방으로 간격만큼 안쪽으로 민 면(꼭대기는 기울기 면에 수직으로 10cm)', () => {
    const h = heightsOf(pyramid([inner()]))
    const it = h.inners[0]!
    expect(it.mode).toBe('auto')
    expect(it.peak).toBeCloseTo(100 - SLANT, 0)
    // 이너 가운데에서 25cm: 플라이 75 → 이너 75 − 14.1
    expect(heightAt(it, [25, 0])!).toBeCloseTo(75 - SLANT, 0)
    // 앞 칸 쪽 벽(이너 바닥 끝, 텐트 가운데쪽)은 수직: 끝 바로 안쪽도 그 자리 높이
    expect(heightAt(it, [49.5, 0])!).toBeCloseTo(50.5 - SLANT, 0)
    // 40cm 이상 넓이: max(|x|,|y|) ≤ 100 − 14.1 − 40 = 45.9 → 91.7² ≈ 8410cm²
    expect(it.lieArea).toBeGreaterThan(8200)
    expect(it.lieArea).toBeLessThan(8600)
    expect(it.sitArea).toBe(0)
  })

  it('간격 0이면 자동 모양 = 플라이', () => {
    const it = heightsOf(pyramid([inner({ gap: 0 })])).inners[0]!
    expect(it.peak).toBeCloseTo(100, 0)
    expect(heightAt(it, [25, 10])!).toBeCloseTo(75, 0)
  })

  it('연결점이 있으면 이너 바닥 둘레(0) + 연결점(그 자리 플라이 높이 − 간격)을 팽팽하게 감싼 면', () => {
    const it = heightsOf(pyramid([inner({ links: [[0, 0]] })])).inners[0]!
    expect(it.mode).toBe('links')
    expect(it.links).toHaveLength(1)
    expect(it.links[0]![2]).toBeCloseTo(90, 0)
    expect(it.peak).toBeCloseTo(90, 0)
    expect(heightAt(it, [25, 0])!).toBeCloseTo(45, 0)
    // 이너를 옮기고 돌려도 연결점은 이너를 따라감: 이너 (20,0) 90° 회전, 연결점 이너 기준 (0,−10) → 월드 (30,0)
    const moved = heightsOf(pyramid([inner({ x: 20, rotation: 90, links: [[0, -10]], gap: 5 })])).inners[0]!
    expect(moved.links[0]![0]).toBeCloseTo(30, 6)
    expect(moved.links[0]![1]).toBeCloseTo(0, 6)
    expect(moved.links[0]![2]).toBeCloseTo(65, 0)
  })

  it('이너 바닥 밖 연결점은 빼고, 다 빠지면 자동', () => {
    const it = heightsOf(pyramid([inner({ links: [[80, 0]] })])).inners[0]!
    expect(it.links).toEqual([])
    expect(it.mode).toBe('auto')
  })

  it('같은 이너·같은 플라이면 같은 결과(메모)', () => {
    const tent = pyramid([inner()])
    const a = heightsOf(tent)
    const b = tentHeightsOf(tent, buildZones(tent), a.fly)!
    expect(b.inners[0]).toBe(a.inners[0])
  })

  it('폴대가 없으면 높이 없음', () => {
    const flat: Tent = { name: '평', outer: { kind: 'rect', w: 200, h: 200 }, inners: [inner()] }
    expect(tentHeightsOf(flat, buildZones(flat))).toBeNull()
  })

  it('텐트 높이: 이너 안은 이너 높이, 밖은 플라이 높이, 텐트 밖은 없음', () => {
    const h = heightsOf(pyramid([inner({ links: [[0, 0]] })]))
    expect(heightAtTent(h, [25, 0])!).toBeCloseTo(45, 0)
    expect(heightAtTent(h, [75, 0])!).toBeCloseTo(25, 0)
    expect(heightAtTent(h, [150, 0])).toBeNull()
  })

  it('높이 띠: 이너 바닥은 이너 높이, 나머지는 플라이 높이로 넓이를 셈', () => {
    const h = heightsOf(pyramid([inner()]))
    // 플라이 40cm 이상 = 120² = 14400, 그중 이너 바닥(100²) 밖 = 4400, 이너 안 ≈ 8410 → 약 12810
    expect(h.lieArea).toBeGreaterThan(12600)
    expect(h.lieArea).toBeLessThan(13000)
    expect(area(levelRegionTent(h, 40))).toBeCloseTo(h.lieArea, 6)
    // 플라이 90cm 이상(20²)은 모두 이너 바닥 안이고 이너 꼭대기는 85.9cm → 0
    expect(h.sitArea).toBe(0)
    // 이너 없는 텐트는 플라이 그대로
    const bare = heightsOf(pyramid([]))
    expect(bare.lieArea).toBeCloseTo(bare.fly.lieArea, 6)
    expect(bare.inners).toEqual([])
  })

  it('이너 둘레는 높이 10cm까지 수직 벽(바닥 천이 서 있음, 소유자 요청 2026-12-22): 10cm보다 낮던 끝부분만 10cm로 봄', () => {
    expect(INNER_WALL).toBe(10)
    // 이너 끝(x=90)의 플라이는 10cm라 안쪽으로 밀면 0
    const floor = { shape: { kind: 'rect', w: 180, h: 180 } } as const
    for (const links of [[], [[0, 0]]] as Pt[][]) {
      const h = heightsOf(pyramid([inner({ ...floor, links })]))
      for (const p of [[89.9, 0], [89.9, 89.9], [-89.9, 40]] as Pt[]) expect(heightAtTent(h, p)).toBe(10)
      // 10cm보다 높은 자리와 누울·앉을 바닥은 그대로
      expect(heightAtTent(h, [40, 0])).toBe(heightAt(h.inners[0]!, [40, 0]))
      expect(area(levelRegionTent(h, 40))).toBeCloseTo(h.inners[0]!.lieArea, 6)
      // 높이 10cm까지는 이너 바닥 전체, 그 위는 벽 없이 계산한 모양
      expect(area(levelRegionTent(h, 10))).toBeGreaterThan(180 * 180 - 1)
      expect(area(levelRegionTent(h, 11))).toBeLessThan(175 * 175)
    }
    // 전실은 벽이 없음
    expect(heightAtTent(heightsOf(pyramid([inner()])), [97, 0])!).toBeCloseTo(3, 0)
  })

  it('계산이 빠름: 큰 이너(180×130) 자동 모양 100ms 안(끝없이 내려가는 다듬기 막음)', () => {
    const big: Tent = { ...pyramid([inner({ shape: { kind: 'rect', w: 180, h: 130 } })]) }
    const t0 = performance.now()
    const h = heightsOf(big)
    for (const p of [[0, 0], [30, 20], [-60, 40]] as Pt[]) heightAtTent(h, p)
    expect(performance.now() - t0).toBeLessThan(100)
  })
})
