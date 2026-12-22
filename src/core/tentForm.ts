// 텐트 형태(소유자 요청 2026-12-22): 돔(모서리끼리 이어 가운데서 교차하는 폴대)·티피(기둥 하나)·터널(나란한 폴대 여러 개).
// 숫자 몇 개로 바닥 모양과 폴대를 함께 만듭니다. 형태는 저장하지 않고, 지금 텐트가 그 숫자 그대로인지 되읽습니다(tentFormOf).
// 그래서 실행 취소나 캔버스에서 고친 치수와 칸의 숫자가 늘 같습니다.
import { cornerRing, hasRadii, outlineBBox } from './geom'
import { newId, round1, type Pole, type Pt, type Shape, type ShapeTemplate, type Tent } from './model'
import { shapeFromTemplate } from './templates'

export const FORM_CORNERS = [4, 6, 8] as const
export type FormCorners = (typeof FORM_CORNERS)[number]
export const TUNNEL_POLES = [2, 3, 4, 5] as const

/** 크기는 모두 cm. w 가로, d 세로(터널은 길이), h 가장 높은 곳, slope 맨 끝 폴대에서 바닥 끝까지 */
export type TentForm =
  | { kind: 'dome'; corners: FormCorners; w: number; d: number; h: number }
  | { kind: 'tipi'; corners: FormCorners; w: number; d: number; h: number }
  | { kind: 'tunnel'; poles: number; w: number; d: number; h: number; slope: number }
export type TentFormKind = TentForm['kind']

export const DEFAULT_FORMS = {
  dome: { kind: 'dome', corners: 4, w: 220, d: 200, h: 120 },
  tipi: { kind: 'tipi', corners: 8, w: 360, d: 360, h: 200 },
  tunnel: { kind: 'tunnel', poles: 3, w: 240, d: 420, h: 150, slope: 60 },
} as const satisfies Record<TentFormKind, TentForm>

export type FormTent = Pick<Tent, 'outer' | 'outerTemplate'> & { poles: Pole[] }

/** 길이 d인 터널에 넣을 수 있는 가장 큰 앞뒤 경사(양 끝 폴대가 10cm는 떨어지게) */
export function maxSlope(d: number): number {
  return Math.max(0, Math.floor(d / 2) - 5)
}

/** 가로 w × 세로 d 바닥: 4각 = 사각형, 6각 = 육각형, 8각 = 정팔각형을 그 크기로 늘린 것 */
function floorOf(corners: FormCorners, w: number, d: number): Pick<Tent, 'outer' | 'outerTemplate'> {
  if (corners === 8) {
    const [x, y, k] = [w / 2, d / 2, Math.tan(Math.PI / 8)]
    const points: Pt[] = [[-x * k, -y], [x * k, -y], [x, -y * k], [x, y * k], [x * k, y], [-x * k, y], [-x, y * k], [-x, -y * k]]
    return { outer: { kind: 'polygon', points: points.map(([a, b]): Pt => [round1(a), round1(b)]) } }
  }
  const outerTemplate: ShapeTemplate = corners === 4 ? { kind: 'rect', w, h: d } : { kind: 'hexagon', w, h: d, edge: round1(w / 2) }
  return { outer: shapeFromTemplate(outerTemplate), outerTemplate }
}

function polesOf(f: TentForm, outer: Shape): Pole[] {
  if (f.kind === 'tipi') return [{ id: newId(), kind: 'post', at: [0, 0], h: f.h }]
  if (f.kind === 'dome') {
    const c = cornerRing(outer)
    const half = c.length / 2
    return Array.from({ length: half }, (_, i) => ({ id: newId(), kind: 'arch', a: c[i]!, b: c[i + half]!, h: f.h }))
  }
  // 0.1cm 정수로 셈합니다(소수 오차로 반올림 방향이 갈려 경사를 되읽을 때 0.1cm 어긋나지 않게)
  const [d10, slope10] = [Math.round(f.d * 10), Math.round(f.slope * 10)]
  const gap10 = (d10 - 2 * slope10) / (f.poles - 1)
  const x = f.w / 2
  return Array.from({ length: f.poles }, (_, i) => {
    const y = round1(Math.round(slope10 - d10 / 2 + gap10 * i) / 10)
    return { id: newId(), kind: 'arch', a: [round1(-x), y], b: [round1(x), y], h: f.h }
  })
}

export function tentFromForm(f: TentForm): FormTent {
  const floor = floorOf(f.kind === 'tunnel' ? 4 : f.corners, f.w, f.d)
  return { ...floor, poles: polesOf(f, floor.outer) }
}

/** 지금 텐트가 어떤 형태의 숫자 그대로면 그 숫자, 손으로 고쳐 달라졌으면 null */
export function tentFormOf(tent: Pick<Tent, 'outer' | 'poles'>): TentForm | null {
  const { outer, poles = [] } = tent
  const first = poles[0]
  const count = cornerRing(outer).length
  const corners = FORM_CORNERS.find((n) => n === count)
  if (first === undefined || corners === undefined || (outer.kind !== 'circle' && hasRadii(outer.radii))) return null
  const box = outlineBBox(outer)
  const [w, d, h] = [round1(box.maxX - box.minX), round1(box.maxY - box.minY), first.h]
  const guesses: TentForm[] = [{ kind: first.kind === 'post' ? 'tipi' : 'dome', corners, w, d, h }]
  if (first.kind === 'arch' && corners === 4 && poles.length >= 2) {
    // 폴대 자리는 0.1cm로 반올림돼 있어 경사 후보가 둘일 수 있습니다
    const at10 = Math.round(first.a[1] * 10) + Math.round(d * 10) / 2
    for (const slope10 of [Math.floor(at10), Math.ceil(at10)]) guesses.push({ kind: 'tunnel', poles: poles.length, w, d, h, slope: slope10 / 10 })
  }
  return guesses.find((f) => sameTent(tentFromForm(f), outer, poles)) ?? null
}

const near = (p: Pt, q: Pt) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01

function sameTent(made: FormTent, outer: Shape, poles: readonly Pole[]): boolean {
  const [a, b] = [cornerRing(made.outer), cornerRing(outer)]
  if (a.length !== b.length || !a.every((p, i) => near(p, b[i]!)) || made.poles.length !== poles.length) return false
  return made.poles.every((p, i) => {
    const q = poles[i]!
    if (p.kind === 'arch' && q.kind === 'arch') return p.h === q.h && (q.lean ?? 0) === 0 && near(p.a, q.a) && near(p.b, q.b)
    return p.kind === 'post' && q.kind === 'post' && p.h === q.h && near(p.at, q.at)
  })
}
