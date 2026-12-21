// 문서에서 계산하는 값의 메모(스펙 §6.8). immer는 바뀌지 않은 부분의 참조를 그대로 두므로,
// 같은 참조면 같은 결과 객체를 돌려줍니다(React 구독이 같은 값을 받아 다시 그리지 않음).
import { canopyOf, type Canopy } from '../core/canopy'
import { tentHeightsOf, type TentHeights } from '../core/innerHeight'
import type { Item, Layout, Pole, Shape, Tent } from '../core/model'
import { computeStats, type Stats } from '../core/stats'
import { buildZones, type Zones } from '../core/zones'
import { useDoc } from './stores'

const zonesByTent = new WeakMap<Tent, Zones>()
// 통계는 tent와 items에만 의존합니다(computeStats). 이름·updatedAt만 바뀐 배치에서는 다시 계산하지 않도록
// items 배열 → tent 순서의 두 단계 WeakMap에 둡니다.
const statsByItems = new WeakMap<Item[], WeakMap<Tent, Stats>>()

/** layout.tent 참조가 같으면 같은 Zones 객체 */
export function getZones(layout: Layout): Zones {
  let z = zonesByTent.get(layout.tent)
  if (z === undefined) {
    z = buildZones(layout.tent)
    zonesByTent.set(layout.tent, z)
  }
  return z
}

/** layout.items와 layout.tent 참조가 같으면 같은 Stats 객체. 구역은 getZones를 씁니다. */
export function getStats(layout: Layout): Stats {
  let byTent = statsByItems.get(layout.items)
  if (byTent === undefined) {
    byTent = new WeakMap()
    statsByItems.set(layout.items, byTent)
  }
  let s = byTent.get(layout.tent)
  if (s === undefined) {
    s = computeStats(layout, getZones(layout))
    byTent.set(layout.tent, s)
  }
  return s
}

// 높이 계산은 폴대와 외곽에만 의존합니다(이너·색·이름이 바뀌어도 다시 계산하지 않음). 폴대 배열 → 외곽 도형 두 단계.
const canopyByPoles = new WeakMap<Pole[], WeakMap<Shape, Canopy | null>>()

/** 폴대로 계산한 높이(폴대가 없으면 null). 같은 폴대 배열·외곽 도형이면 같은 결과 객체 */
export function getCanopy(tent: Tent): Canopy | null {
  const poles = tent.poles
  if (poles === undefined || poles.length === 0) return null
  let byOuter = canopyByPoles.get(poles)
  if (byOuter === undefined) {
    byOuter = new WeakMap()
    canopyByPoles.set(poles, byOuter)
  }
  let c = byOuter.get(tent.outer)
  if (c === undefined) {
    c = canopyOf(tent)
    byOuter.set(tent.outer, c)
  }
  return c
}

export function useCanopy(): Canopy | null {
  return useDoc((s) => getCanopy(s.layout.tent))
}

// 텐트 높이(플라이 + 이너, 2026-12-21)는 구역(텐트 참조마다)과 플라이 결과에 의존합니다. 이너 하나하나는 core/innerHeight가 메모합니다.
const heightsByZones = new WeakMap<Zones, WeakMap<Canopy, TentHeights | null>>()

/** 이너 바닥은 이너 높이, 나머지는 플라이 높이(폴대가 없으면 null). 같은 텐트 참조면 같은 결과 객체 */
export function getTentHeights(layout: Layout): TentHeights | null {
  const fly = getCanopy(layout.tent)
  if (fly === null) return null
  const zones = getZones(layout)
  let byFly = heightsByZones.get(zones)
  if (byFly === undefined) {
    byFly = new WeakMap()
    heightsByZones.set(zones, byFly)
  }
  let h = byFly.get(fly)
  if (h === undefined) {
    h = tentHeightsOf(layout.tent, zones, fly)
    byFly.set(fly, h)
  }
  return h
}

export function useTentHeights(): TentHeights | null {
  return useDoc((s) => getTentHeights(s.layout))
}

export function useZones(): Zones {
  return useDoc((s) => getZones(s.layout))
}

export function useStats(): Stats {
  return useDoc((s) => getStats(s.layout))
}
