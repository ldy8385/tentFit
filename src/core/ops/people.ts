// 사람이 무엇 위에 있는지 정하기(소유자 요청 2026-12-22): 매트·야전침대 위면 그 높이만큼 올라가고, 앉은 사람은 의자 위에서 의자에 앉은 모습이 됩니다.
// 문서가 바뀔 때마다(store/doc의 commit·load) 다시 정하므로 매트·의자를 옮기거나 지우거나 높이를 고쳐도 늘 맞습니다.
// 그리는 차례는 보지 않습니다(매트를 나중에 놓아도 사람이 위). 사람이 받침을 따라 움직이지는 않습니다.
import { area, intersect, pointInRing, region, unionAll, worldRing, EMPTY_REGION, type Region } from '../geom'
import { BED_CATEGORIES, itemHeight, seatHeightOf, type Item, type Layout, type Person, type Pt } from '../model'
import { personHeight, personHip, personShape, worldParts } from '../person'
import { clampCoord, clampLen, normalizeShape } from './util'

type Mat = { region: Region; h: number; cot: boolean }

/** 몸통 절반 이상을 받치는 매트나 야전침대. 높이가 다른 것에 걸치면 높은 것부터 더해 절반이 되는 것(겹친 매트를 더하지는 않음) */
function matUnder(it: Item, person: Person, thickFirst: readonly Mat[]): Mat | undefined {
  const body = unionAll(
    worldParts(it, person)
      .filter((p) => p.kind === 'torso')
      .map((p) => region(p.ring)),
  )
  const half = area(body) / 2
  let held = EMPTY_REGION
  for (const m of thickFirst) {
    held = unionAll([held, intersect(body, m.region)])
    if (area(held) >= half) return m
  }
  return undefined
}

/** 자세·받침에 맞게 모양·높이를 다시 만들고, 모양이 바뀌어도 엉덩이 자리는 그대로 둡니다 */
function wear(it: Item, person: Person): void {
  const [hx, hy] = personHip(it)
  const reshaped = person.seat !== it.person?.seat
  it.person = person
  it.height = clampLen(personHeight(person))
  if (!reshaped) return
  it.shape = normalizeShape(personShape(person))
  const [nx, ny] = personHip(it)
  it.x = clampCoord(it.x + hx - nx)
  it.y = clampCoord(it.y + hy - ny)
}

export function settlePeople(d: Layout): void {
  const people = d.items.filter((it) => it.person !== undefined)
  if (people.length === 0) return
  const mats = d.items
    .filter((it) => BED_CATEGORIES.includes(it.category))
    .map((it): Mat => ({ region: region(worldRing(it)), h: itemHeight(it), cot: it.category === 'COT' }))
    .sort((a, b) => b.h - a.h)
  const chairs = d.items.filter((it) => it.category === 'CHAIR').map((it): { ring: Pt[]; seat: number } => ({ ring: worldRing(it), seat: seatHeightOf(it) }))
  for (const it of people) {
    const now = it.person!
    const hip = personHip(it)
    // 의자가 겹쳐 있으면 위에 그려진 것
    const seat = now.pose === 'sit' ? chairs.findLast((c) => pointInRing(hip, c.ring))?.seat : undefined
    const under = seat === undefined ? matUnder(it, now, mats) : undefined
    const lift = under?.h
    const cot = under?.cot === true ? true : undefined
    if (seat === now.seat && lift === now.lift && cot === now.cot) continue
    wear(it, { pose: now.pose, stature: now.stature, ...(lift === undefined ? {} : { lift }), ...(cot === undefined ? {} : { cot }), ...(seat === undefined ? {} : { seat }) })
  }
}
