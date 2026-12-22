import { describe, expect, it } from 'vitest'
import { area, intersect, pointInRing, region, ringBBox, shapeRing, subtract, unionAll } from './geom'
import { ItemPresetSchema, type PersonPose } from './model'
import { personDetail, personHeight, personParts, PERSON_PRESETS, personShape } from './person'
import { ringIssue } from './validate'

const POSES: PersonPose[] = ['lie', 'sit', 'stand']
const size = (pose: PersonPose, stature: number) => {
  const b = ringBBox(shapeRing(personShape({ pose, stature })))
  return { w: b.maxX - b.minX, h: b.maxY - b.minY, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2 }
}

describe('사람 모형(소유자 요청 2026-12-22)', () => {
  it('누운 사람: 세로 = 키(머리 위쪽), 가로 = 어깨 폭, 높이는 가슴·발끝', () => {
    const s = size('lie', 170)
    expect(s.h).toBeCloseTo(170, 0)
    expect(s.w).toBeCloseTo(46, 0) // 위팔사이너비 0.270
    expect(personHeight({ pose: 'lie', stature: 170 })).toBeCloseTo(24, 0)
    const parts = personParts({ pose: 'lie', stature: 170 })
    expect(parts.filter((p) => p.kind === 'arm')).toHaveLength(2)
    const head = parts.find((p) => p.kind === 'head')!
    expect(Math.min(...head.ring.map(([, y]) => y))).toBeCloseTo(-85, 0)
  })

  it('앉은 사람(가부좌): 무릎 너비 0.484, 깊이 0.316, 높이 = 앉은키 0.544', () => {
    const s = size('sit', 170)
    expect(s.w).toBeCloseTo(82, 0)
    expect(s.h).toBeCloseTo(54, 0)
    expect(personHeight({ pose: 'sit', stature: 170 })).toBeCloseTo(92.5, 1)
  })

  it('가부좌 다리(소유자 요청 2026-12-22): 허벅지는 무릎까지 벌어지고, 정강이는 앞에서 엇갈려 반대쪽으로, 발은 반대쪽 무릎 앞', () => {
    const parts = personParts({ pose: 'sit', stature: 170 })
    const box = (p: (typeof parts)[number]) => ringBBox(p.ring)
    const legs = parts.filter((p) => p.kind === 'leg')
    const feet = parts.filter((p) => p.kind === 'foot')
    expect([legs.length, feet.length]).toEqual([4, 2]) // 허벅지·정강이 한 쌍씩, 두 발
    const shins = legs.filter((p) => box(p).minX < -5 && box(p).maxX > 5)
    expect(shins).toHaveLength(2)
    expect(area(intersect(region(shins[0]!.ring), region(shins[1]!.ring)))).toBeGreaterThan(50)
    const thighs = legs.filter((p) => !shins.includes(p))
    expect(thighs.map((p) => Math.round(Math.max(-box(p).minX, box(p).maxX))).sort()).toEqual([41, 41]) // 무릎 너비 0.484의 절반
    for (const f of feet) {
      const b = box(f)
      const width = b.maxX - b.minX
      expect(width).toBeGreaterThan(18)
      expect(width).toBeLessThan(26) // 발 길이 0.147 = 25
      expect(b.maxY).toBeGreaterThan(Math.max(...thighs.map((p) => box(p).maxY))) // 무릎보다 앞
    }
    // 엉덩이는 몸통 뒤로 튀어나오지 않음
    const torso = parts.find((p) => p.kind === 'torso')!
    for (const p of thighs) expect(box(p).minY).toBeGreaterThan(box(torso).minY)
    // 윤곽: 앞쪽 모서리(무릎 앞)는 비어 있음(덩어리가 아님)
    const s = ringBBox(shapeRing(personShape({ pose: 'sit', stature: 170 })))
    const outline = shapeRing(personShape({ pose: 'sit', stature: 170 }))
    for (const sx of [-1, 1]) expect(pointInRing([sx * 0.8 * s.maxX, 0.85 * s.maxY], outline)).toBe(false)
  })

  it('위에서 보이는 면만, 겹치지 않게(소유자 요청 2026-12-22): 어느 자리도 두 번 칠하지 않고, 가려진 부위 선은 비치지 않음', () => {
    for (const pose of POSES) {
      for (const stature of [50, 170, 250]) {
        const faces = personDetail({ pose, stature })
        const filled = faces.filter((f) => f.filled).map((f) => region(f.ring))
        filled.forEach((a, i) => {
          for (const b of filled.slice(i + 1)) expect(area(intersect(a, b))).toBeLessThan(1)
        })
        // 칠한 면을 모으면 부위를 모두 합친 것과 같음(빠진 곳 없음)
        const parts = unionAll(personParts({ pose, stature }).map((p) => region(p.ring)))
        expect(area(subtract(parts, unionAll(filled)))).toBeLessThan(0.01 * area(parts))
        // 눈에 거슬리는 부스러기 면 없음
        for (const f of faces) expect(area(region(f.ring))).toBeGreaterThan(0.0001 * stature * stature)
      }
    }
    // 몸통 위에 온 머리는 이미 칠한 자리라 선만. 누우면 머리도 따로 칠함
    const lines = (pose: PersonPose) => personDetail({ pose, stature: 170 }).filter((f) => !f.filled)
    expect([lines('sit').length, lines('stand').length, lines('lie').length]).toEqual([1, 1, 0])
    // 앉은 사람: 머리·몸통·위 다리·그 발·아래 다리가 보이는 두 조각. 일어선 사람: 머리·몸통·두 발
    expect(personDetail({ pose: 'sit', stature: 170 })).toHaveLength(6)
    expect(personDetail({ pose: 'stand', stature: 170 })).toHaveLength(4)
  })

  it('일어선 사람: 가로 = 어깨 폭, 높이 = 키', () => {
    expect(size('stand', 170).w).toBeCloseTo(46, 0)
    expect(personHeight({ pose: 'stand', stature: 170 })).toBe(170)
  })

  it('키에 비례', () => {
    for (const pose of POSES) {
      const [a, b] = [size(pose, 100), size(pose, 200)]
      expect(b.w / a.w).toBeCloseTo(2, 1)
      expect(b.h / a.h).toBeCloseTo(2, 1)
      expect(personHeight({ pose, stature: 200 })).toBeCloseTo(2 * personHeight({ pose, stature: 100 }), 0)
    }
  })

  it('윤곽은 고리 하나(구멍·자기교차 없음), 가운데가 원점, 부위를 모두 감쌈', () => {
    for (const pose of POSES) {
      for (const stature of [50, 170, 250]) {
        const person = { pose, stature }
        const shape = personShape(person)
        expect(shape.kind).toBe('polygon')
        expect(shape.kind === 'polygon' && ringIssue(shape.points)).toBeNull()
        const s = size(pose, stature)
        expect(Math.abs(s.cx)).toBeLessThan(0.2)
        expect(Math.abs(s.cy)).toBeLessThan(0.2)
        const parts = unionAll(personParts(person).map((p) => region(p.ring)))
        const outline = region(shapeRing(shape))
        // 앉으면 허벅지와 정강이 사이에 갇힌 틈이 있음(윤곽은 틈을 메움)
        const gap = pose === 'sit' ? 0.12 : 0.02
        expect(area(subtract(parts, outline))).toBeLessThan(0.02 * area(outline))
        expect(area(subtract(outline, parts))).toBeLessThan(gap * area(outline))
      }
    }
  })

  it('어떤 키에서도 윤곽이 꼬이지 않음(0.1cm로 반올림한 가까운 점들): 꼬이면 다시 열 때 읽지 못함', () => {
    const bad: string[] = []
    const check = (person: Parameters<typeof personShape>[0]) => {
      const shape = personShape(person)
      if (shape.kind !== 'polygon' || ringIssue(shape.points) !== null) bad.push(JSON.stringify(person))
    }
    for (const stature of [50.5, 50.6, 50.7, 51.6, 52.6, 53.7, 54.8, 55.7, 56.9, 57.9]) check({ pose: 'lie', stature })
    expect(bad).toEqual([])
  })

  it('부위 높이: 앉으면 무릎은 낮고 머리만 앉은키까지, 부위가 아래에서 위로 이어짐', () => {
    const parts = personParts({ pose: 'sit', stature: 170 })
    const by = (k: string) => parts.find((p) => p.kind === k)!
    expect(by('leg').z1).toBeLessThan(25)
    expect(by('torso').z1).toBeCloseTo(60, 0) // 앉은어깨높이 0.353
    expect(by('head').z1).toBeCloseTo(92.5, 1)
    expect(by('neck').z0).toBeLessThan(by('torso').z1)
    expect(by('neck').z1).toBeGreaterThan(by('head').z0)
    for (const pose of POSES) for (const p of personParts({ pose, stature: 170 })) expect(p.z1).toBeGreaterThan(p.z0)
  })

  it('같은 사람이면 같은 배열(다시 그리지 않게)', () => {
    const d = personDetail({ pose: 'sit', stature: 170 })
    expect(personDetail({ pose: 'sit', stature: 170 })).toBe(d)
    expect(personParts({ pose: 'sit', stature: 170 })).toBe(personParts({ pose: 'sit', stature: 170 }))
  })

  it('라이브러리 프리셋: 누운·앉은·일어선 사람, 키 170, 점유 면적에는 넣지 않음', () => {
    expect(PERSON_PRESETS.map((p) => [p.name, p.person?.pose, p.person?.stature])).toEqual([
      ['누운 사람', 'lie', 170],
      ['앉은 사람', 'sit', 170],
      ['일어선 사람', 'stand', 170],
    ])
    for (const p of PERSON_PRESETS) {
      expect(p).toMatchObject({ category: 'PERSON', countsArea: false })
      expect(p.height).toBe(personHeight(p.person!))
      expect(ItemPresetSchema.safeParse(p).success).toBe(true)
    }
  })
})
