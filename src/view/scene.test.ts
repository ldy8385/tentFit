import { describe, expect, it } from 'vitest'
import { itemFromPreset } from '../core/ops/items'
import { PERSON_PRESETS, personDetail } from '../core/person'
import { tentHeightsOf, type TentHeights } from '../core/innerHeight'
import { createLayout, type Inner, type Item, type Layout, type Pt, type Shape, type Tent } from '../core/model'
import { computeStats } from '../core/stats'
import { buildZones } from '../core/zones'
import { dimsText } from '../ui/panels/itemDims'
import { objColor, THEME } from '../ui/theme'
import {
  buildScene,
  GRID_MIN_SPACING_PX,
  gridLevels,
  gridLines,
  itemLabel,
  LABEL_MIN_SCREEN_PX,
  pieceLabel,
  type SceneInput,
} from './scene'
import type { View } from './viewport'

const NOW = '2026-10-08T00:00:00.000Z'

function inner(id: string, w: number, h: number, x: number, y: number): Inner {
  return { id, name: `이너 ${id}`, shape: { kind: 'rect', w, h }, x, y, rotation: 0 }
}

function item(id: string, shape: Shape, x: number, y: number, extra: Partial<Item> = {}): Item {
  return {
    id,
    name: extra.name ?? id,
    shape,
    x,
    y,
    rotation: 0,
    color: 'blue',
    category: 'MAT',
    countsArea: true,
    ...extra,
  }
}

/** 골든 공통 조건(스펙 §13.2): 외곽 600×300, 이너 300×300 @(150,0) */
function goldenTent(): Tent {
  return { name: '테스트 텐트', outer: { kind: 'rect', w: 600, h: 300 }, inners: [inner('1', 300, 300, 150, 0)] }
}

function layoutWith(tent: Tent, items: Item[]): Layout {
  const l = createLayout(tent, { name: '배치', id: 'L', now: NOW })
  l.items = items
  return l
}

/** 고리들의 넓이. 구멍은 반대 방향 고리라(캔버스 빗금도 같은 규칙으로 구멍을 비움) 부호 있는 넓이를 더합니다 */
function totalArea(rings: Pt[][]): number {
  const signed = (r: Pt[]) =>
    r.reduce((a, [x0, y0], i) => {
      const [x1, y1] = r[(i + 1) % r.length]!
      return a + x0 * y1 - x1 * y0
    }, 0) / 2
  return Math.abs(rings.reduce((a, r) => a + signed(r), 0))
}

function input(layout: Layout, over: Partial<SceneInput> = {}): SceneInput {
  const zones = buildZones(layout.tent)
  return {
    layout,
    zones,
    stats: computeStats(layout, zones),
    view: { zoom: 1, panX: 0, panY: 0 },
    mode: 'place',
    scopeGroupId: null,
    gridVisible: true,
    ...over,
  }
}

describe('gridLevels(격자 간격 = 가는 선, 10배 = 굵은 선, 소유자 요청 2026-10-15)', () => {
  const lv = (step: number, strong: boolean) => ({ step, strong })
  it('기본 10cm: 10cm 가는 선 + 100cm 굵은 선, 확대·축소와 무관한 간격', () => {
    expect(GRID_MIN_SPACING_PX).toBe(6)
    expect(gridLevels(1)).toEqual([lv(10, false), lv(100, true)])
    expect(gridLevels(0.6)).toEqual([lv(10, false), lv(100, true)])
  })

  it('화면 간격이 6px보다 좁으면 10배씩 올려 그림(맞춤 간격은 그대로)', () => {
    expect(gridLevels(0.59)).toEqual([lv(100, false), lv(1000, true)])
    expect(gridLevels(1, 1)).toEqual([lv(10, false), lv(100, true)])
    expect(gridLevels(10, 1)).toEqual([lv(1, false), lv(10, true)])
    expect(gridLevels(1, 1000)).toEqual([lv(1000, false), lv(10000, true)])
  })

  it('zoom이 0·음수·NaN·Infinity면 빈 배열, 간격이 잘못되면 10cm', () => {
    expect(gridLevels(0)).toEqual([])
    expect(gridLevels(-1)).toEqual([])
    expect(gridLevels(Number.NaN)).toEqual([])
    expect(gridLevels(Number.POSITIVE_INFINITY)).toEqual([])
    expect(gridLevels(1, 0)).toEqual([lv(10, false), lv(100, true)])
  })
})

describe('gridLines', () => {
  it('원점(외곽 bbox 왼쪽 위)에서 level의 정수배 자리에만 세로선·가로선을 긋는다', () => {
    const lines = gridLines({ minX: -320, minY: -160, maxX: 20, maxY: 0 }, [-300, -150], 100)
    expect(lines).toEqual([
      [-300, -160, -300, 0],
      [-200, -160, -200, 0],
      [-100, -160, -100, 0],
      [0, -160, 0, 0],
      [-320, -150, 20, -150],
      [-320, -50, 20, -50],
    ])
  })

  it('원점이 소수여도 원점에 맞춘다(원점 −287.5에서 50cm 간격)', () => {
    const lines = gridLines({ minX: -300, minY: 0, maxX: -150, maxY: 0 }, [-287.5, 0], 50)
    const xs = lines.filter((l) => l[0] === l[2]).map((l) => l[0])
    expect(xs).toEqual([-287.5, -237.5, -187.5])
  })

  it('bbox 경계에 정확히 걸린 선도 넣고, -0을 만들지 않는다', () => {
    const lines = gridLines({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, [0, 0], 10)
    expect(lines).toHaveLength(4)
    for (const l of lines) for (const v of l) expect(Object.is(v, -0)).toBe(false)
  })

  it('뒤집힌 bbox나 유한하지 않은 값이면 빈 배열', () => {
    expect(gridLines({ minX: 10, minY: 0, maxX: 0, maxY: 10 }, [0, 0], 10)).toEqual([])
    expect(gridLines({ minX: 0, minY: 0, maxX: Number.NaN, maxY: 10 }, [0, 0], 10)).toEqual([])
  })
})

describe('itemLabel·pieceLabel', () => {
  it('사각형은 이름 가로×세로, 원은 이름 ⌀지름, 다각형은 bbox 가로×세로', () => {
    expect(itemLabel(item('a', { kind: 'rect', w: 200, h: 60 }, 0, 0, { name: '매트' }))).toBe('매트 200×60')
    expect(itemLabel(item('b', { kind: 'circle', d: 35 }, 0, 0, { name: '스툴' }))).toBe('스툴 ⌀35')
    const tri: Shape = { kind: 'polygon', points: [[-40, -20], [45.5, -20], [0, 30]] }
    expect(itemLabel(item('c', tri, 0, 0, { name: '삼각' }))).toBe('삼각 85.5×50')
    expect(itemLabel(item('d', { kind: 'rect', w: 90.25, h: 60 }, 0, 0, { name: '롤테이블' }))).toBe('롤테이블 90.3×60')
  })

  it('둥근 모서리가 있는 물건 이름표의 크기는 속성·라이브러리와 같은 보이는 윤곽 기준(2026-12-17)', () => {
    const rounded: Shape = { kind: 'polygon', points: [[-251.6, -120.3], [109.3, -120.3], [251.7, 0], [109.3, 120.3], [-251.6, 120.3]], radii: [0, 0, 40.1, 0, 0] }
    expect(itemLabel(item('r', rounded, 0, 0, { name: '둥근 매트' }))).toBe(`둥근 매트 ${dimsText(rounded)}`)
    expect(itemLabel(item('r', rounded, 0, 0, { name: '둥근 매트' }))).toBe('둥근 매트 481.3×240.6')
  })

  it('전실 라벨은 m² 소수 첫째 자리', () => {
    expect(pieceLabel('전실 1', 132_400)).toBe('전실 1 · 13.2m²')
    expect(pieceLabel('전실 2', 4_400)).toBe('전실 2 · 0.4m²')
    expect(pieceLabel('바닥 1', 180_000)).toBe('바닥 1 · 18.0m²')
    expect(pieceLabel('전실 1', 0)).toBe('전실 1 · 0.0m²')
    expect(pieceLabel('전실 1', Number.NaN)).toBe('전실 1 · 0.0m²')
  })
})

describe('buildScene — 물건', () => {
  it('색은 theme의 obj-<키>, 기본은 1.5px 실선', () => {
    const l = layoutWith(goldenTent(), [item('m', { kind: 'rect', w: 200, h: 60 }, -150, 0, { color: 'teal' })])
    const [m] = buildScene(input(l)).items
    expect(m).toMatchObject({ id: 'm', x: -150, y: 0, rotation: 0, dash: null, strokeWidth: 1.5, warn: 'none', dimmed: false })
    expect(m?.stroke).toBe(objColor('teal').stroke)
    expect(m?.fill).toBe(objColor('teal').fill)
    expect(m?.label).toBe('m 200×60')
  })

  it('countsArea=false 물건은 자기 색 1.5px 긴 대시(6-4)', () => {
    const rug = item('r', { kind: 'rect', w: 100, h: 50 }, -150, -80, { countsArea: false, category: 'RUG', color: 'brown' })
    const [n] = buildScene(input(layoutWith(goldenTent(), [rug]))).items
    expect(n?.dash).toEqual([6, 4])
    expect(n?.strokeWidth).toBe(1.5)
    expect(n?.stroke).toBe(objColor('brown').stroke)
  })

  it('라벨은 화면에서 짧은 쪽이 40px 이상일 때만 보인다(경계 포함)', () => {
    expect(LABEL_MIN_SCREEN_PX).toBe(40)
    const l = layoutWith(goldenTent(), [
      item('r', { kind: 'rect', w: 200, h: 40 }, -150, 0),
      item('c', { kind: 'circle', d: 40 }, -200, 80),
    ])
    const at = (zoom: number) => buildScene(input(l, { view: { zoom, panX: 0, panY: 0 } })).items.map((n) => n.labelVisible)
    expect(at(1)).toEqual([true, true])
    expect(at(0.99)).toEqual([false, false])
    expect(at(2)).toEqual([true, true])
  })

  it('경고: 나감과 걸침이 함께면 outside가 우선, 걸침만이면 straddle', () => {
    const l = layoutWith(goldenTent(), [
      item('both', { kind: 'rect', w: 200, h: 60 }, 0, 150), // 아래 벽 밖으로 30cm + 이너 벽(x=0) 걸침
      item('straddle', { kind: 'rect', w: 200, h: 60 }, 0, 0), // G2
      item('out', { kind: 'rect', w: 200, h: 60 }, -300, 0), // 왼쪽 벽 밖으로
      item('ok', { kind: 'rect', w: 200, h: 60 }, -150, -80),
    ])
    const s = input(l)
    expect(s.stats.warnings['both']).toMatchObject({ outside: true })
    expect(s.stats.warnings['both']?.straddles).toEqual(['1'])
    expect(buildScene(s).items.map((n) => [n.id, n.warn])).toEqual([
      ['both', 'outside'],
      ['straddle', 'straddle'],
      ['out', 'outside'],
      ['ok', 'none'],
    ])
  })

  it('나간 부분(소유자 요청 2026-12-21): 텐트 밖으로 나간 물건은 외곽 밖 부분만', () => {
    const l = layoutWith(goldenTent(), [
      item('out', { kind: 'rect', w: 200, h: 60 }, -300, 0), // x -400..-200, 외곽은 x ≥ -300
      item('ok', { kind: 'rect', w: 200, h: 60 }, -150, -80),
    ])
    const [out, ok] = buildScene(input(l)).items
    expect(totalArea(out!.outParts)).toBeCloseTo(100 * 60, 0)
    expect(Math.max(...out!.outParts.flat().map(([x]) => x))).toBeCloseTo(-300, 5)
    expect(ok!.outParts).toEqual([])
  })

  it('텐트에 닿지 않은 물건은 빗금도 경고도 없다(소유자 요청 2026-12-28)', () => {
    const l = layoutWith(goldenTent(), [item('away', { kind: 'rect', w: 200, h: 60 }, -200, 200)])
    const [away] = buildScene(input(l)).items
    expect(away).toMatchObject({ warn: 'none', outParts: [], dimmed: false })
  })

  it('나간 부분: 폴대 텐트에서 그 자리 텐트가 물건보다 낮은 바닥 부분(벽을 뚫음)', () => {
    // 200×200 피라미드(가운데 꽂는 폴대 100cm): 높이 = 100 × (1 − max(|x|,|y|)/100), 30cm 이상 = max(|x|,|y|) ≤ 70
    const tent: Tent = { name: '피라미드', outer: { kind: 'rect', w: 200, h: 200 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }] }
    const l = layoutWith(tent, [
      item('wall', { kind: 'rect', w: 40, h: 40 }, 60, 0, { category: 'TABLE' }), // x 40..80 → 70.5..80 이 낮음
      item('mid', { kind: 'rect', w: 40, h: 40 }, 0, 0, { category: 'TABLE' }),
      item('both', { kind: 'rect', w: 20, h: 20 }, 95, 0, { category: 'TABLE' }), // x 85..105: 밖 100..105 + 낮음 85..100
      item('rug', { kind: 'rect', w: 40, h: 40 }, 75, 0, { category: 'RUG', countsArea: false }), // 높이 1cm, x 55..95
    ])
    const at = (heights: TentHeights | null) => new Map(buildScene(input(l, { heights })).items.map((n) => [n.id, n.outParts]))
    const parts = at(tentHeightsOf(tent, buildZones(tent)))
    expect(totalArea(parts.get('wall')!)).toBeCloseTo(9.5 * 40, -1)
    expect(Math.min(...parts.get('wall')!.flat().map(([x]) => x))).toBeCloseTo(70.5, 0)
    expect(parts.get('mid')).toEqual([])
    expect(totalArea(parts.get('both')!)).toBeCloseTo(20 * 20, 0)
    expect(parts.get('rug')).toEqual([]) // 1cm 깔개는 벽 끝(0.5cm 안)이 아니면 안 뚫음
    // 폴대가 없으면(높이 없음) 벽 뚫음은 없음
    const none = at(null)
    expect(none.get('wall')).toEqual([])
    expect(totalArea(none.get('both')!)).toBeCloseTo(5 * 20, 0)
  })

  it('나간 부분: 이너 바닥은 이너 높이로(소유자 요청 2026-12-21)', () => {
    // 200×200 피라미드 + 가운데 100×100 이너(자동, 간격 10): 이너 높이 = 플라이 − 10√2
    // 70cm 물건(가운데 40×40): 플라이로는 69.5cm 이상(max(|x|,|y|) ≤ 30.5)이라 안 뚫지만, 이너로는 max ≤ 16.4 바깥이 낮음
    const tent: Tent = {
      name: '피라미드',
      outer: { kind: 'rect', w: 200, h: 200 },
      inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 100, h: 100 }, x: 0, y: 0, rotation: 0 }],
      poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
    }
    const l = layoutWith(tent, [
      item('tall', { kind: 'rect', w: 40, h: 40 }, 0, 0, { height: 70 }),
      item('chair', { kind: 'rect', w: 40, h: 40 }, 0, 0, { category: 'CHAIR' }),
    ])
    const parts = new Map(buildScene(input(l, { heights: tentHeightsOf(tent, buildZones(tent)) })).items.map((n) => [n.id, n.outParts]))
    const inner = 100 - 69.5 - 10 * Math.SQRT2
    expect(parts.get('tall')!.length).toBe(2) // 테두리만(가운데는 구멍)
    expect(totalArea(parts.get('tall')!)).toBeGreaterThan(40 * 40 - (2 * inner) ** 2 - 60)
    expect(totalArea(parts.get('tall')!)).toBeLessThan(40 * 40 - (2 * inner) ** 2 + 60)
    expect(parts.get('chair')).toEqual([]) // 50cm: 이너로도 max ≤ 36.4 안
  })

  it('나간 부분: 이너 끝까지 붙인 매트는 칠하지 않고, 10cm 벽보다 높은 물건만 칠함(소유자 요청 2026-12-22)', () => {
    const tent: Tent = {
      name: '뿔',
      outer: { kind: 'rect', w: 200, h: 200 },
      inners: [{ id: 'in', name: '이너', shape: { kind: 'rect', w: 180, h: 180 }, x: 0, y: 0, rotation: 0 }],
      poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 100 }],
    }
    const l = layoutWith(tent, [
      item('mat', { kind: 'rect', w: 60, h: 180 }, 60, 0, { height: 10.2 }),
      item('box', { kind: 'rect', w: 40, h: 40 }, 70, 70, { height: 20 }),
    ])
    const parts = new Map(buildScene(input(l, { heights: tentHeightsOf(tent, buildZones(tent)) })).items.map((n) => [n.id, n.outParts]))
    expect(parts.get('mat')).toEqual([])
    expect(totalArea(parts.get('box')!)).toBeGreaterThan(50)
  })

  it('꽂는 폴대 점과 겹치는 바닥·이너 이름표는 점 아래로 비켜남(소유자 요청 2026-12-22): 안 겹치면 제자리', () => {
    const at = (post: Pt | null, zoom: number, inners: Tent['inners'] = []) => {
      const tent: Tent = { name: 't', outer: { kind: 'rect', w: 320, h: 320 }, inners, ...(post === null ? {} : { poles: [{ id: 'p', kind: 'post' as const, at: post, h: 200 }] }) }
      const scene = buildScene(input(layoutWith(tent, []), { view: { zoom, panX: 0, panY: 0 } }))
      return (inners.length > 0 ? scene.inners[0]! : scene.pieces[0]!).label
    }
    const plain = at(null, 2)
    expect([plain.x, plain.y]).toEqual([0, 0])
    expect(at([0, 0], 2)).toMatchObject({ x: 0, y: 9, visible: true }) // 화면 18px 아래
    expect(at([20, 3], 2)).toMatchObject({ x: 0, y: 12 }) // 글자 옆쪽과 겹쳐도
    expect(at([0, 0], 1)).toMatchObject({ x: 0, y: 18 })
    expect(at([0, 60], 2)).toMatchObject({ x: 0, y: 0 })
    expect(at([-160, -160], 2)).toMatchObject({ x: 0, y: 0 })
    const inner = { id: 'in', name: '이너', shape: { kind: 'rect' as const, w: 200, h: 200 }, x: 0, y: 0, rotation: 0 }
    expect(at([0, 0], 2, [inner])).toMatchObject({ x: 0, y: 9 })
  })

  it('사람 모형(소유자 요청 2026-12-22): 이름표는 키, 안쪽은 위에서 보이는 면, 벽 뚫음은 부위마다', () => {
    // 400×400, 가운데 기둥 150: 높이 = 150 × (1 − max(|x|,|y|)/200). 앉은키 92.5 이상 = max ≤ 76.7
    const tent: Tent = { name: '넓은 뿔', outer: { kind: 'rect', w: 400, h: 400 }, inners: [], poles: [{ id: 'p', kind: 'post', at: [0, 0], h: 150 }] }
    const sit = PERSON_PRESETS.find((p) => p.person?.pose === 'sit')!
    const l = layoutWith(tent, [
      { ...itemFromPreset(sit, [50, 0]), id: 'ok' },
      { ...itemFromPreset(sit, [80, 0]), id: 'head' },
      item('box', { kind: 'rect', w: 82, h: 54 }, 50, 0, { height: 92.5 }),
    ])
    const nodes = new Map(buildScene(input(l, { heights: tentHeightsOf(tent, buildZones(tent)) })).items.map((n) => [n.id, n]))
    expect(nodes.get('ok')!.outParts).toEqual([])
    expect(nodes.get('box')!.outParts.length).toBeGreaterThan(0)
    const head = nodes.get('head')!.outParts
    expect(totalArea(head)).toBeGreaterThan(50)
    expect(totalArea(head)).toBeLessThan(16 * 19) // 머리 자리보다 넓지 않음
    expect(nodes.get('ok')!.label).toBe('앉은 사람 170cm')
    expect(nodes.get('ok')!.detail).toBe(personDetail({ pose: 'sit', stature: 170 }))
    expect(nodes.get('box')!.detail).toBeNull()
    // 점유 면적에서 뺀 물건은 긴 대시지만(6-4) 사람 윤곽은 늘 실선(점선이면 사람으로 알아보기 어려움)
    expect(l.items[0]!.countsArea).toBe(false)
    expect(nodes.get('ok')!.dash).toBeNull()
  })

  it('텐트 편집 모드면 모든 물건이 흐려진다', () => {
    const l = layoutWith(goldenTent(), [item('a', { kind: 'rect', w: 50, h: 50 }, -150, 0)])
    expect(buildScene(input(l, { mode: 'tent' })).items[0]?.dimmed).toBe(true)
    expect(buildScene(input(l, { mode: 'place' })).items[0]?.dimmed).toBe(false)
  })

  it('그룹 안 편집이면 그 그룹 밖 물건만 흐려진다', () => {
    const l = layoutWith(goldenTent(), [
      item('a', { kind: 'rect', w: 50, h: 50 }, -200, 0, { groupId: 'g1' }),
      item('b', { kind: 'rect', w: 50, h: 50 }, -100, 0, { groupId: 'g1' }),
      item('c', { kind: 'rect', w: 50, h: 50 }, -150, 100),
    ])
    l.groups = [{ id: 'g1' }]
    const dimmed = buildScene(input(l, { scopeGroupId: 'g1' })).items.map((n) => n.dimmed)
    expect(dimmed).toEqual([false, false, true])
  })

  it('물건 순서와 도형 참조는 문서 그대로', () => {
    const items = [item('a', { kind: 'circle', d: 35 }, 0, 0), item('b', { kind: 'rect', w: 10, h: 10 }, 5, 5)]
    const l = layoutWith(goldenTent(), items)
    const nodes = buildScene(input(l)).items
    expect(nodes.map((n) => n.id)).toEqual(['a', 'b'])
    expect(nodes[0]?.shape).toBe(l.items[0]?.shape)
  })
})

describe('buildScene — 텐트', () => {
  it('외곽 도형과 전실 조각·라벨(polylabel 위치, m² 소수 첫째 자리)', () => {
    const l = layoutWith(goldenTent(), [])
    const s = input(l)
    const scene = buildScene(s)
    expect(scene.outer).toBe(l.tent.outer)
    expect(scene.pieces).toHaveLength(1)
    const piece = scene.pieces[0]
    expect(piece?.key).toBe(s.zones.pieces[0]?.key)
    expect(piece?.label.text).toBe('전실 1 · 9.0m²')
    expect(piece?.label.x).toBe(s.zones.pieces[0]?.label[0])
    expect(piece?.label.y).toBe(s.zones.pieces[0]?.label[1])
    expect(piece?.label.visible).toBe(true)
    expect(piece?.rings.length).toBeGreaterThan(0)
  })

  it('전실 라벨 상자(글자 수×7px × 16px)가 조각 bbox를 넘으면 숨긴다', () => {
    const l = layoutWith(goldenTent(), [])
    // '전실 1 · 9.0m²' = 12글자 → 84px. 조각은 300×300cm
    expect(buildScene(input(l, { view: { zoom: 0.25, panX: 0, panY: 0 } })).pieces[0]?.label.visible).toBe(false)
    expect(buildScene(input(l, { view: { zoom: 0.5, panX: 0, panY: 0 } })).pieces[0]?.label.visible).toBe(true)
  })

  it('이너 0개 텐트는 바닥 조각 하나에 「바닥 1」 라벨', () => {
    const tent: Tent = { name: '티피', outer: { kind: 'rect', w: 600, h: 300 }, inners: [] }
    const scene = buildScene(input(layoutWith(tent, [])))
    expect(scene.inners).toEqual([])
    expect(scene.pieces).toHaveLength(1)
    expect(scene.pieces[0]?.label.text).toBe('바닥 1 · 18.0m²')
    expect(scene.pieces[0]?.label.visible).toBe(true)
  })

  it('이너 노드: 도형·위치 그대로, 라벨은 이름이고 구역 bbox에 안 들어가면 숨김', () => {
    const tent: Tent = { name: 't', outer: { kind: 'rect', w: 600, h: 300 }, inners: [inner('s', 50, 50, 0, 0)] }
    const l = layoutWith(tent, [])
    const at = (zoom: number) => buildScene(input(l, { view: { zoom, panX: 0, panY: 0 } })).inners[0]
    // '이너 s' = 4글자 → 28px. 구역은 50×50cm
    expect(at(1)).toMatchObject({ id: 's', name: '이너 s', x: 0, y: 0, rotation: 0, escape: false })
    expect(at(1)?.shape).toBe(l.tent.inners[0]?.shape)
    expect(at(1)?.label).toMatchObject({ text: '이너 s', visible: true })
    expect(at(0.5)?.label.visible).toBe(false)
  })

  it('외곽 밖으로 나간 이너는 escape, 구역이 없으면 라벨은 자기 bbox 가운데', () => {
    const tent: Tent = {
      name: 't',
      outer: { kind: 'rect', w: 600, h: 300 },
      inners: [inner('a', 300, 300, 200, 0), inner('far', 100, 100, 1000, 0)],
    }
    const scene = buildScene(input(layoutWith(tent, [])))
    expect(scene.inners.map((n) => n.escape)).toEqual([true, true])
    expect(scene.inners[1]?.label).toMatchObject({ x: 1000, y: 0 })
  })
})

describe('buildScene — 격자', () => {
  const view: View = { zoom: 1, panX: 400, panY: 300 }
  const size = { width: 800, height: 600 }

  it('보이는 영역 전체에 깔고, 선은 외곽 bbox 왼쪽 위(−300,−150)에 맞춘다', () => {
    const scene = buildScene(input(layoutWith(goldenTent(), []), { view, size }))
    expect(scene.grid.map((g) => [g.step, g.strong])).toEqual([
      [10, false],
      [100, true],
    ])
    const meter = scene.grid.find((g) => g.step === 100)?.lines ?? []
    const xs = meter.filter((l) => l[0] === l[2]).map((l) => l[0])
    const ys = meter.filter((l) => l[1] === l[3]).map((l) => l[1])
    expect(xs).toEqual([-400, -300, -200, -100, 0, 100, 200, 300, 400])
    expect(ys).toEqual([-250, -150, -50, 50, 150, 250])
    // 세로선은 보이는 높이 전체(월드 −300..300)
    expect(meter[0]).toEqual([-400, -300, -400, 300])
  })

  it('격자 간격(gridStep)을 따르고, 화면에서 너무 촘촘하면 10배로 그린다', () => {
    const fine = buildScene(input(layoutWith(goldenTent(), []), { view, size, gridStep: 50 }))
    expect(fine.grid.map((g) => g.step)).toEqual([50, 500])
    const far = buildScene(input(layoutWith(goldenTent(), []), { view: { zoom: 0.3, panX: 0, panY: 0 }, size }))
    expect(far.grid.map((g) => g.step)).toEqual([100, 1000])
  })

  it('크기가 없거나 0이면 외곽 bbox 안에만 깐다', () => {
    const noSize = buildScene(input(layoutWith(goldenTent(), []), { view }))
    const zero = buildScene(input(layoutWith(goldenTent(), []), { view, size: { width: 0, height: 0 } }))
    for (const scene of [noSize, zero]) {
      const meter = scene.grid.find((g) => g.step === 100)?.lines ?? []
      expect(meter.filter((l) => l[0] === l[2]).map((l) => l[0])).toEqual([-300, -200, -100, 0, 100, 200, 300])
    }
  })

  it('격자 끄면 빈 배열', () => {
    expect(buildScene(input(layoutWith(goldenTent(), []), { gridVisible: false, view, size })).grid).toEqual([])
  })

  it('zoom이 0이어도 NaN 없이 격자·라벨이 비어 있다', () => {
    const l = layoutWith(goldenTent(), [item('a', { kind: 'rect', w: 200, h: 60 }, 0, 0)])
    const scene = buildScene(input(l, { view: { zoom: 0, panX: 0, panY: 0 }, size }))
    expect(scene.grid).toEqual([])
    expect(scene.items[0]?.labelVisible).toBe(false)
    expect(scene.pieces[0]?.label.visible).toBe(false)
  })
})

describe('buildScene — 외곽 없음(만들기 화면 단계 ① 처음, Plan 4.1 판단 Q1)', () => {
  it('텐트를 그리지 않고(외곽·이너·전실 없음), 격자 원점은 월드 원점', () => {
    const layout = layoutWith({ name: '자리표시', outer: { kind: 'rect', w: 400, h: 200 }, inners: [inner('1', 100, 100, 0, 0)] }, [])
    const scene = buildScene(input(layout, { outerPending: true, view: { zoom: 1, panX: 0, panY: 0 } }))
    expect(scene.tentVisible).toBe(false)
    expect(scene.inners).toEqual([])
    expect(scene.pieces).toEqual([])
    const coarse = scene.grid.find((g) => g.step === 100)
    expect(coarse?.lines.some((l) => l[0] === 0 && l[2] === 0)).toBe(true)
    expect(coarse?.lines[0]).toEqual([-300, -300, -300, 300])
  })

  it('외곽이 있으면 tentVisible', () => {
    expect(buildScene(input(layoutWith(goldenTent(), []))).tentVisible).toBe(true)
  })
})

describe('buildScene — 텐트 색(2026-10-15)', () => {
  it('이너 면·선, 전실 색: 없으면 기본, 고르면 그 색', () => {
    const base = goldenTent()
    const plain = buildScene(input(layoutWith(base, [])))
    expect(plain.vest).toEqual({ fill: THEME['vest-fill'], stroke: THEME['vest-stroke'] })
    expect(plain.inners[0]).toMatchObject({ fill: THEME['inner-fill'], stroke: THEME['inner-stroke'] })
    const colored = { ...base, color: '#d0c090', inners: base.inners.map((i) => ({ ...i, color: '#336699' })) }
    const scene = buildScene(input(layoutWith(colored, [])))
    expect(scene.vest).toEqual({ fill: '#d0c09026', stroke: '#d0c09099' })
    expect(scene.inners[0]).toMatchObject({ fill: '#3366991f', stroke: '#336699' })
  })
})
