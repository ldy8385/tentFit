import { describe, expect, it } from 'vitest'
import { area, region, ringBBox, shapeRing, subtract, unionAll } from './geom'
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
        expect(area(subtract(parts, outline))).toBeLessThan(0.02 * area(outline))
        expect(area(subtract(outline, parts))).toBeLessThan(0.02 * area(outline))
      }
    }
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

  it('위에서 본 안쪽 선은 몸통·머리, 같은 사람이면 같은 배열(다시 그리지 않게)', () => {
    const d = personDetail({ pose: 'sit', stature: 170 })
    expect(d).toHaveLength(2)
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
