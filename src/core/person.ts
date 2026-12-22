// 사람 모형(소유자 요청 2026-12-22): 누운 사람·앉은 사람(가부좌)·일어선 사람. 키(cm) 하나로 바닥 모양과 부위별 높이를 만듭니다.
// 상자 하나로 보면 낮은 무릎까지 앉은키로 재어 벽에 닿는다고 잘못 나오므로, 부위(머리·목·몸통·팔·다리·발)마다 바닥 모양과 높이를 따로 둡니다.
// 비율(키 = 1):
// - 사이즈코리아 표준 인체 치수(남 160·170·180, 여 150·160·170의 평균): 앉은키 0.544, 앉은어깨높이 0.353, 앉은넙다리높이 0.093,
//   어깨높이 0.811, 주먹높이 0.449, 위팔사이너비 0.270, 가슴두께 0.13~0.14, 엉덩이두께 0.154, 엉덩이너비 0.203.
// - 가부좌 무릎 너비 0.484(775/1600)·깊이 0.316(505/1600): Luthra, Indian Anthropometric Dimension(IJRESM 1-10, 2018), 120명 평균.
// - 머리(너비 0.094·길이 0.109·높이 0.135)와 발(길이 0.147)은 표준 체형 어림값. 어른 비율이라 어린이는 실제보다 머리가 작게 나옵니다.
// - 의자에 앉은 다리: 앉은 무릎 높이 0.297, 오금 높이 0.241, 엉덩이 뒤~무릎 앞 0.327(동아시아 성인 인체 치수 비교의 한국인 남녀 평균).
// 방향: 누우면 머리가 위(y−), 앉거나 서면 앞이 아래(y+).
import { EMPTY_REGION, inflate, labelPoint, pieces, pointInRing, region, regionOf, regionRings, ringArea, ringBBox, subtract, transformRing, unionAll } from './geom'
import { round1, type Item, type ItemPreset, type Person, type PersonPose, type Pt, type Shape } from './model'

export type PersonPartKind = 'foot' | 'leg' | 'arm' | 'torso' | 'neck' | 'head'
/** 굽은 다리 마디(의자에 앉은 허벅지·정강이): 두 관절 자리(바닥 좌표와 높이)와 굵기(반지름) */
export type Bone = { ends: [Pt, Pt]; z: [number, number]; r: [number, number] }
/** ring = 바닥 모양(물건 좌표, cm), z0~z1 = 높이 범위(cm). crossed = 가부좌로 엇갈린 다리(위로 온 쪽·아래로 간 쪽). bone = 옆에서 보면 비스듬한 부위 */
export type PersonPart = { kind: PersonPartKind; ring: Pt[]; z0: number; z1: number; crossed?: 'over' | 'under'; bone?: Bone }

/** 위에서 보이는 면 하나. filled가 아니면 다른 면이 이미 칠한 자리 안(몸통 위에 온 머리)이라 선만 그립니다 */
export type PersonFace = { ring: Pt[]; filled: boolean }

const OVAL_POINTS = 24
/** 이보다 작은 면(키² 대비)은 부스러기라 그리지 않습니다(키 170이면 3cm²) */
const MIN_FACE = 0.0001

function oval(cx: number, cy: number, rx: number, ry: number): Pt[] {
  return Array.from({ length: OVAL_POINTS }, (_, i): Pt => {
    const t = (2 * Math.PI * i) / OVAL_POINTS
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]
  })
}

/** 모서리를 깎아 둥글게(두 번). 같은 x·y로 나란한 두 점 사이 변은 남으므로 끝 치수가 줄지 않습니다. */
function smooth(ring: readonly Pt[]): Pt[] {
  let out = [...ring]
  for (let k = 0; k < 2; k++) {
    out = out.flatMap(([x0, y0], i): Pt[] => {
      const [x1, y1] = out[(i + 1) % out.length]!
      return [
        [0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1],
        [0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1],
      ]
    })
  }
  return out
}

/** 오른쪽 절반(위 → 아래)을 왼쪽으로 뒤집어 이은 고리 */
function mirrored(right: readonly Pt[]): Pt[] {
  return [...right, ...[...right].reverse().map(([x, y]): Pt => [-x, y])]
}

const flipX = (ring: readonly Pt[]): Pt[] => ring.map(([x, y]): Pt => [-x, y])

/** 좌우 한 쌍 */
function pair(kind: PersonPartKind, ring: Pt[], z0: number, z1: number): PersonPart[] {
  return [
    { kind, ring, z0, z1 },
    { kind, ring: flipX(ring), z0, z1 },
  ]
}

/** 두 원을 감싼 모양(허벅지·정강이·발). 한 원이 다른 원 안에 들면 큰 원 */
export function limb([x0, y0]: Pt, r0: number, [x1, y1]: Pt, r1: number): Pt[] {
  const half = OVAL_POINTS / 2
  if (Math.hypot(x1 - x0, y1 - y0) <= Math.abs(r0 - r1)) return r0 > r1 ? oval(x0, y0, r0, r0) : oval(x1, y1, r1, r1)
  const dir = Math.atan2(y1 - y0, x1 - x0)
  const open = Math.acos((r0 - r1) / Math.hypot(x1 - x0, y1 - y0))
  const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
    Array.from({ length: half + 1 }, (_, i): Pt => {
      const t = from + ((to - from) * i) / half
      return [cx + r * Math.cos(t), cy + r * Math.sin(t)]
    })
  return [...arc(x1, y1, r1, dir - open, dir + open), ...arc(x0, y0, r0, dir + open, dir + 2 * Math.PI - open)]
}

/** 가부좌한 다리 하나(무릎이 x+): 허벅지는 비스듬히 앞으로, 정강이는 앞에서 가운데를 지나 반대쪽으로, 발은 반대쪽 무릎 앞에 */
const CROSSED_LEG: readonly PersonPart[] = [
  { kind: 'leg', ring: limb([0.058, 0], 0.06, [0.194, 0.118], 0.048), z0: 0, z1: 0.12 },
  { kind: 'leg', ring: limb([0.194, 0.124], 0.046, [-0.036, 0.196], 0.021), z0: 0, z1: 0.12 },
  { kind: 'foot', ring: limb([-0.036, 0.2], 0.023, [-0.127, 0.209], 0.032), z0: 0, z1: 0.07 },
]

/** 키가 1일 때의 부위. 위에서 볼 때 위에 있는 것부터(personDetail이 이 차례로 가림) */
const UNIT_PARTS: Readonly<Record<PersonPose, PersonPart[]>> = {
  lie: [
    { kind: 'head', ring: oval(0, -0.4325, 0.047, 0.0675), z0: 0, z1: 0.109 },
    { kind: 'torso', ring: smooth(mirrored([[0.05, -0.325], [0.098, -0.311], [0.106, -0.25], [0.09, -0.13], [0.1, -0.02], [0.092, 0.03]])), z0: 0, z1: 0.14 },
    // 발끝이 위로(발 길이 0.147, 조금 벌어져 낮아짐)
    ...pair('foot', smooth([[0.012, 0.435], [0.07, 0.435], [0.085, 0.47], [0.085, 0.5], [0.02, 0.5], [0.012, 0.48]]), 0, 0.14),
    ...pair('leg', smooth([[0.002, -0.03], [0.1, -0.03], [0.1, 0.06], [0.085, 0.24], [0.066, 0.44], [0.066, 0.475], [0.014, 0.475], [0.014, 0.44], [0.004, 0.06]]), 0, 0.093),
    // 몸 옆에 붙인 팔: 어깨(0.811)에서 주먹(0.449)까지, 두 팔 바깥이 위팔사이너비
    ...pair('arm', smooth([[0.08, -0.312], [0.118, -0.306], [0.135, -0.26], [0.135, -0.1], [0.13, 0.02], [0.126, 0.051], [0.106, 0.051], [0.102, -0.02], [0.098, -0.2]]), 0, 0.09),
    { kind: 'neck', ring: smooth(mirrored([[0.036, -0.4], [0.036, -0.27]])), z0: 0, z1: 0.08 },
  ],
  sit: [
    { kind: 'head', ring: oval(0, 0.012, 0.047, 0.0545), z0: 0.409, z1: 0.544 },
    { kind: 'torso', ring: oval(0, 0, 0.135, 0.075), z0: 0, z1: 0.353 },
    ...CROSSED_LEG.map((p): PersonPart => ({ ...p, crossed: 'over' })),
    ...CROSSED_LEG.map((p): PersonPart => ({ ...p, ring: flipX(p.ring), crossed: 'under' })),
    { kind: 'neck', ring: oval(0, 0, 0.036, 0.036), z0: 0.34, z1: 0.43 },
  ],
  stand: [
    { kind: 'head', ring: oval(0, 0.012, 0.047, 0.0545), z0: 0.865, z1: 1 },
    { kind: 'torso', ring: oval(0, 0, 0.135, 0.072), z0: 0.449, z1: 0.811 },
    ...pair('leg', oval(0.05, 0, 0.048, 0.05), 0, 0.5),
    ...pair('foot', smooth([[0.02, -0.05], [0.07, -0.05], [0.085, 0.04], [0.085, 0.097], [0.03, 0.097], [0.02, 0.03]]), 0, 0.04),
    { kind: 'neck', ring: oval(0, 0, 0.036, 0.036), z0: 0.79, z1: 0.89 },
  ],
}

/** 의자에 앉은 다리(키 = 1): 무릎까지 앞으로, 발은 무릎보다 조금 앞. 관절 자리는 엉덩이(몸통 가운데) 기준 */
const SEATED = { hipR: 0.05, kneeR: 0.03, ankleR: 0.021, thigh: 0.222, kneeZ: 0.271, ankleZ: 0.035, hipX: 0.05, kneeX: 0.075, maxLean: (20 * Math.PI) / 180 }

function segment(a: Pt, za: number, ra: number, b: Pt, zb: number, rb: number): PersonPart {
  return { kind: 'leg', ring: limb(a, ra, b, rb), z0: Math.max(0, Math.min(za - ra, zb - rb)), z1: Math.max(za + ra, zb + rb), bone: { ends: [a, b], z: [za, zb], r: [ra, rb] } }
}

/**
 * 의자에 앉은 사람(키 = 1, 앉는 면 높이 seat). 낮은 의자는 무릎이 엉덩이보다 올라오고 정강이가 앞으로 기울며(20°까지),
 * 높은 의자는 정강이가 곧게 서고 발이 바닥에 닿지 않습니다. 허리는 세운 자세라 등받이에 기대면 실제 머리는 조금 낮습니다.
 */
function seatedParts(seat: number): PersonPart[] {
  const g = SEATED
  const hipZ = seat + g.hipR
  // 허벅지 밑면이 앉는 면과 나란할 때의 무릎 높이. 정강이를 세운 무릎(오금 0.241)보다 높으면 발이 뜸
  const level = seat + g.kneeR
  const lean = Math.acos(Math.min(1, Math.max(Math.cos(g.maxLean), level / g.kneeZ)))
  const kneeZ = Math.max(level, g.kneeZ * Math.cos(lean))
  const kneeY = Math.sqrt(g.thigh ** 2 - (kneeZ - hipZ) ** 2)
  const ankleY = kneeY + (g.kneeZ - g.ankleZ) * Math.sin(lean)
  const floor = Math.max(0, level - g.kneeZ)
  const above = (p: PersonPart): PersonPart => ({ ...p, z0: p.z0 + seat, z1: p.z1 + seat })
  const upper = UNIT_PARTS.sit.filter((p) => p.kind !== 'leg' && p.kind !== 'foot').map(above)
  const legs = [-1, 1].flatMap((side): PersonPart[] => {
    const at = (x: number, y: number): Pt => [side * x, y]
    return [
      segment(at(g.hipX, 0), hipZ, g.hipR, at(g.kneeX, kneeY), kneeZ, g.kneeR),
      segment(at(g.kneeX, kneeY), kneeZ, g.kneeR, at(g.kneeX, ankleY), floor + g.ankleZ, g.ankleR),
      { kind: 'foot', ring: limb(at(g.kneeX, ankleY - 0.012), 0.023, at(g.kneeX + 0.008, ankleY + 0.08), 0.032), z0: floor, z1: floor + 0.05 },
    ]
  })
  return [...upper, ...legs]
}

/** 한 덩어리로 보이는 부위끼리 같은 이름: 허벅지와 정강이, 아래로 간 다리와 그 발(발목이 위 다리에 가림) */
const layerOf = (p: PersonPart): string => (p.crossed === 'under' ? 'under' : p.kind)

/** 위에서 볼 때 실제로 보이는 면들(소유자 요청 2026-12-22): 위에 있는 부위가 아래를 가려, 겹쳐 칠하거나 가려진 선이 비치지 않습니다 */
function visibleFaces(parts: readonly PersonPart[], stature: number): PersonFace[] {
  const rings: Pt[][] = []
  let covered = EMPTY_REGION
  for (const name of new Set(parts.map(layerOf))) {
    const layer = regionOf(parts.filter((p) => layerOf(p) === name).map((p) => p.ring))
    for (const piece of pieces(subtract(layer, covered))) {
      if (piece.area >= MIN_FACE * stature * stature) rings.push(regionRings(piece.region)[0]!)
    }
    covered = unionAll([covered, layer])
  }
  // 고리는 구멍을 메운 바깥 윤곽이라, 구멍 자리에 온 면(몸통 안 머리)은 이미 칠해져 있음
  return rings.map((ring): PersonFace => {
    const at = labelPoint(region(ring))
    return { ring, filled: !rings.some((o) => o !== ring && ringArea(o) > ringArea(ring) && pointInRing(at, o)) }
  })
}

/** 이보다 가까운 이웃 점(cm)은 하나로 하고, 이 두 배보다 좁은 틈(팔과 몸통 사이)은 메움: 0.1cm로 반올림하면 선이 꼬일 수 있음 */
const MIN_STEP = 0.4
const CLOSE_GAP = 0.2

/** 저장하는 윤곽: 0.1cm로 반올림하고 가까운 점을 솎음 */
function tidyRing(ring: readonly Pt[]): Pt[] {
  const out: Pt[] = []
  const far = (a: Pt, b: Pt | undefined) => b === undefined || Math.hypot(a[0] - b[0], a[1] - b[1]) >= MIN_STEP
  for (const [x, y] of ring) {
    const p: Pt = [round1(x), round1(y)]
    if (far(p, out.at(-1))) out.push(p)
  }
  while (out.length > 3 && !far(out[0]!, out.at(-1))) out.pop()
  return out
}

type Built = { parts: PersonPart[]; detail: PersonFace[]; shape: Shape; height: number; hip: Pt }

function build(person: Person): Built {
  const k = person.stature
  const seated = person.pose === 'sit' && person.seat !== undefined
  const unit = seated ? seatedParts(person.seat! / k) : UNIT_PARTS[person.pose]
  const box = ringBBox(unit.flatMap((p) => p.ring))
  // 원점: 바닥 모양의 가운데. 의자에 앉으면 엉덩이(의자 위에서 돌려도 앉은 자리가 그대로)
  const [cx, cy] = seated ? [0, 0] : [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]
  const at = ([x, y]: Pt): Pt => [(x - cx) * k, (y - cy) * k]
  const up = (z: number) => z * k + (person.lift ?? 0)
  const parts = unit.map((p): PersonPart => {
    const placed: PersonPart = { ...p, ring: p.ring.map(at), z0: up(p.z0), z1: up(p.z1) }
    if (p.bone !== undefined) placed.bone = { ends: [at(p.bone.ends[0]), at(p.bone.ends[1])], z: [up(p.bone.z[0]), up(p.bone.z[1])], r: [p.bone.r[0] * k, p.bone.r[1] * k] }
    return placed
  })
  // 부위가 모두 겹쳐 이어지므로 합친 윤곽은 고리 하나(두 다리·발 사이, 가부좌한 허벅지와 정강이 사이에 갇힌 틈은 버림)
  const outline = regionRings(inflate(inflate(regionOf(parts.map((p) => p.ring)), CLOSE_GAP), -CLOSE_GAP)).reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a))
  return {
    parts,
    detail: visibleFaces(parts, k),
    shape: { kind: 'polygon', points: tidyRing(outline) },
    height: round1(Math.max(...parts.map((p) => p.z1))),
    hip: at([0, 0]),
  }
}

// 화면이 다시 그릴 때마다 만들지 않게(배치에 있는 사람 수만큼만 쓰임)
const CACHE_MAX = 200
const cache = new Map<string, Built>()

function built(person: Person): Built {
  const key = [person.pose, person.stature, person.lift, person.seat].join(':')
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  if (cache.size >= CACHE_MAX) cache.clear()
  const made = build(person)
  cache.set(key, made)
  return made
}

/** 부위들(물건 좌표). 같은 자세·키면 같은 배열 */
export function personParts(person: Person): PersonPart[] {
  return built(person).parts
}

/** 위에서 볼 때 윤곽 안쪽에 그릴 면들. 같은 자세·키면 같은 배열 */
export function personDetail(person: Person): PersonFace[] {
  return built(person).detail
}

/** 바닥 모양(부위를 모두 합친 윤곽, 가운데가 원점) */
export function personShape(person: Person): Shape {
  return built(person).shape
}

/** 가장 높은 곳(바닥에서 cm): 누우면 가슴·발끝, 앉으면 앉은키, 서면 키. 매트·의자 위면 그만큼 더 높음 */
export function personHeight(person: Person): number {
  return built(person).height
}

/** 놓인 자리의 부위들(월드 좌표) */
export function worldParts(it: Pick<Item, 'x' | 'y' | 'rotation'>, person: Person): PersonPart[] {
  const place = (ring: Pt[]) => transformRing(ring, it.x, it.y, it.rotation)
  return personParts(person).map((p) => ({ ...p, ring: place(p.ring), ...(p.bone === undefined ? {} : { bone: { ...p.bone, ends: place(p.bone.ends) as [Pt, Pt] } }) }))
}

/** 앉거나 선 사람의 엉덩이(몸통 가운데) 자리(월드 좌표) */
export function personHip(it: Pick<Item, 'x' | 'y' | 'rotation' | 'person'>): Pt {
  return it.person === undefined ? [it.x, it.y] : transformRing([built(it.person).hip], it.x, it.y, it.rotation)[0]!
}

/** 처음 키(cm) */
export const DEFAULT_STATURE = 170

const NAMES: ReadonlyArray<[PersonPose, string]> = [
  ['lie', '누운 사람'],
  ['sit', '앉은 사람'],
  ['stand', '일어선 사람'],
]

/** 라이브러리의 사람 모형. 사람은 짐이 아니라서 점유 면적에는 넣지 않습니다(물건 속성에서 켤 수 있음). */
export const PERSON_PRESETS: readonly ItemPreset[] = NAMES.map(([pose, name]): ItemPreset => {
  const person: Person = { pose, stature: DEFAULT_STATURE }
  return { id: `person/${pose}`, name, category: 'PERSON', shape: personShape(person), color: 'purple', countsArea: false, height: personHeight(person), person }
})
