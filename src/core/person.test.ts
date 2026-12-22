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
    for (let stature = 50; stature <= 250; stature += 3) for (const seat of [1, 16.5, 22.5, 30, 45, 100]) check({ pose: 'sit', stature, seat })
    for (const seat of [22.5, 30, 45]) for (const stature of [92, 110, 130]) check({ pose: 'sit', stature, seat })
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

  describe('매트·의자 위(소유자 요청 2026-12-22)', () => {
    it('매트 위: 모양은 그대로, 모든 부위와 높이가 매트 두께만큼 올라감', () => {
      for (const pose of POSES) {
        const [floor, up] = [{ pose, stature: 170 }, { pose, stature: 170, lift: 9 }]
        expect(personShape(up)).toEqual(personShape(floor))
        expect(personHeight(up)).toBeCloseTo(personHeight(floor) + 9, 5)
        personParts(up).forEach((p, i) => {
          const q = personParts(floor)[i]!
          expect([p.z0, p.z1]).toEqual([q.z0 + 9, q.z1 + 9])
        })
      }
    })

    const seated = (seat: number, stature = 170) => personParts({ pose: 'sit', stature, seat })
    const box = (p: { ring: [number, number][] }) => ringBBox(p.ring)

    it('의자에 앉으면: 머리끝 = 앉는 면 + 앉은키, 엉덩이가 원점(의자 위에서 돌려도 자리가 그대로)', () => {
      expect(personHeight({ pose: 'sit', stature: 170, seat: 22.5 })).toBeCloseTo(115, 1)
      const parts = seated(22.5)
      const torso = parts.find((p) => p.kind === 'torso')!
      expect(torso.z0).toBeCloseTo(22.5, 5)
      const b = box(torso)
      expect([(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2].map((v) => Math.abs(Math.round(v * 10) / 10))).toEqual([0, 0])
    })

    it('의자에 앉으면: 다리는 앞으로 뻗어 발이 바닥에, 무릎 앞까지는 키의 0.327(엉덩이 뒤에서)', () => {
      for (const seat of [16.5, 22.5, 30, 41]) {
        const parts = seated(seat)
        expect(parts.filter((p) => p.kind === 'leg')).toHaveLength(4)
        const feet = parts.filter((p) => p.kind === 'foot')
        expect(feet).toHaveLength(2)
        for (const f of feet) expect(f.z0).toBeCloseTo(0, 0)
        const back = box(parts.find((p) => p.kind === 'torso')!).minY
        const thighs = parts.filter((p) => p.kind === 'leg' && box(p).minY < 0)
        expect(thighs).toHaveLength(2)
        const knee = Math.max(...thighs.map((p) => box(p).maxY)) - back
        expect(knee / 170).toBeGreaterThan(0.29)
        expect(knee / 170).toBeLessThan(0.335)
        for (const p of thighs) expect(p.z1).toBeLessThan(seat + 40) // 무릎은 머리보다 한참 낮음
      }
      // 앉은 무릎 높이 0.297(정강이를 세우는 보통 의자)
      expect(Math.max(...seated(41).filter((p) => p.kind === 'leg').map((p) => p.z1)) / 170).toBeCloseTo(0.3, 1)
    })

    it('높은 의자·작은 사람은 발이 바닥에 닿지 않고 매달림', () => {
      for (const parts of [seated(80), seated(45, 100)]) {
        const foot = parts.find((p) => p.kind === 'foot')!
        expect(foot.z0).toBeGreaterThan(5)
        for (const p of parts) expect(p.z1).toBeGreaterThan(p.z0)
      }
    })

    it('의자에 앉은 윤곽도 고리 하나, 보이는 면은 겹치지 않음', () => {
      for (const stature of [50, 110, 170, 250]) {
        for (const seat of [1, 16.5, 22.5, 45, 100]) {
          const person = { pose: 'sit' as const, stature, seat }
          const shape = personShape(person)
          expect(shape.kind === 'polygon' && ringIssue(shape.points)).toBeNull()
          const outline = region(shapeRing(shape))
          const parts = unionAll(personParts(person).map((p) => region(p.ring)))
          expect(area(subtract(parts, outline))).toBeLessThan(0.02 * area(outline))
          const faces = personDetail(person).filter((f) => f.filled)
          const sum = faces.reduce((a, f) => a + area(region(f.ring)), 0)
          expect(Math.abs(sum - area(unionAll(faces.map((f) => region(f.ring)))))).toBeLessThan(0.01 * sum)
        }
      }
    })

    it('같은 사람이라도 받침이 다르면 따로', () => {
      expect(personParts({ pose: 'sit', stature: 170, lift: 9 })).not.toBe(personParts({ pose: 'sit', stature: 170 }))
      expect(personParts({ pose: 'sit', stature: 170, seat: 20 })).toBe(personParts({ pose: 'sit', stature: 170, seat: 20 }))
    })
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
