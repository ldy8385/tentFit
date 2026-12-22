// 폴대 문서 조작(소유자 요청 2026-12-21). 점은 텐트 좌표(= 월드, 외곽은 원점·회전 0) cm, 0.1cm로 다듬습니다.
import { sideOf } from '../canopy'
import type { Layout, Pole, Pt } from '../model'
import { clampCoord, clampLen, roundPt, rotateAround } from './util'

/** 폴대의 점 이름: 가로지르는 폴대·릿지폴 = 두 끝 a·b, 꽂는 폴대 = at, 가로지르는 폴대의 가운데(끌면 기울기) = mid */
export type PoleEnd = 'a' | 'b' | 'at' | 'mid'

export function polePoints(pole: Pole): Array<{ end: PoleEnd; at: Pt }> {
  if (pole.kind === 'post') return [{ end: 'at', at: pole.at }]
  return [
    { end: 'a', at: pole.a },
    { end: 'b', at: pole.b },
  ]
}

/** 위에서 본 가로지르는 폴대의 꼭대기 자리: 두 발의 가운데에서 기울기만큼 옆 */
export function poleTop(pole: Extract<Pole, { kind: 'arch' }>, lean = pole.lean ?? 0): Pt {
  const [nx, ny] = sideOf(pole.a, pole.b)
  return [(pole.a[0] + pole.b[0]) / 2 + nx * lean, (pole.a[1] + pole.b[1]) / 2 + ny * lean]
}

/** 자리 p를 꼭대기로 볼 때의 기울기(cm, 다듬지 않음). 두 발을 잇는 선을 따라 움직인 만큼은 버립니다 */
export function leanAt(pole: Extract<Pole, { kind: 'arch' }>, p: Pt): number {
  const [nx, ny] = sideOf(pole.a, pole.b)
  const [mx, my] = poleTop(pole, 0)
  return (p[0] - mx) * nx + (p[1] - my) * ny
}

/** 고른 폴대에서 끌 수 있는 점: 폴대의 점 + 가로지르는 폴대는 가운데(기울기, 소유자 요청 2026-12-22) */
export function poleHandles(pole: Pole): Array<{ end: PoleEnd; at: Pt }> {
  return pole.kind === 'arch' ? [...polePoints(pole), { end: 'mid', at: poleTop(pole) }] : polePoints(pole)
}

/** 기울기를 넣은 폴대. 0이면 칸을 없앱니다 */
export function withLean(pole: Extract<Pole, { kind: 'arch' }>, lean: number): Extract<Pole, { kind: 'arch' }> {
  const v = clampCoord(lean)
  const { lean: _old, ...rest } = pole
  return v === 0 ? rest : { ...rest, lean: v }
}

function tidy(pole: Pole): Pole {
  if (pole.kind === 'post') return { id: pole.id, kind: 'post', at: roundPt(pole.at), h: clampLen(pole.h) }
  const made = { id: pole.id, a: roundPt(pole.a), b: roundPt(pole.b), h: clampLen(pole.h) }
  return pole.kind === 'ridge' ? { ...made, kind: 'ridge' } : withLean({ ...made, kind: 'arch' }, pole.lean ?? 0)
}

function findPole(d: Layout, id: string): Pole | undefined {
  return d.tent.poles?.find((p) => p.id === id)
}

/** 폴대를 끝에 붙입니다(점·높이 다듬음). */
export function addPole(d: Layout, pole: Pole): void {
  const made = tidy(pole)
  if (d.tent.poles === undefined) d.tent.poles = [made]
  else d.tent.poles.push(made)
}

/** 폴대 한 점을 옮깁니다(가운데 점 mid는 기울기만 바꿈). 없는 폴대·그 폴대에 없는 점·같은 자리면 아무것도 쓰지 않습니다. */
export function setPolePoint(d: Layout, id: string, end: PoleEnd, p: Pt): void {
  const pole = findPole(d, id)
  if (pole === undefined) return
  if (end === 'mid') {
    if (pole.kind !== 'arch') return
    const lean = clampCoord(leanAt(pole, p))
    if (lean === (pole.lean ?? 0)) return
    if (lean === 0) delete pole.lean
    else pole.lean = lean
    return
  }
  const next = roundPt(p)
  if (pole.kind === 'post') {
    if (end !== 'at' || (pole.at[0] === next[0] && pole.at[1] === next[1])) return
    pole.at = next
    return
  }
  if (end === 'at') return
  const cur = pole[end]
  if (cur[0] === next[0] && cur[1] === next[1]) return
  pole[end] = next
}

/** 높이를 바꿉니다(길이 범위·0.1cm). 같으면 쓰지 않습니다. */
export function setPoleHeight(d: Layout, id: string, h: number): void {
  const pole = findPole(d, id)
  if (pole === undefined) return
  const next = clampLen(h)
  if (pole.h !== next) pole.h = next
}

/** 폴대를 지웁니다. 마지막 폴대면 poles 칸도 없앱니다. */
export function deletePole(d: Layout, id: string): void {
  const poles = d.tent.poles
  if (poles === undefined) return
  const i = poles.findIndex((p) => p.id === id)
  if (i < 0) return
  poles.splice(i, 1)
  if (poles.length === 0) delete d.tent.poles
}

/** 꼭짓점과 같은 자리로 볼 거리(cm). 붙여 찍은 점은 0.1cm로 다듬어 저장하므로 그 반올림 차이까지 */
const ON_VERTEX_CM = 0.1

/**
 * 외곽 꼭짓점을 고친 뒤(소유자 결정 2026-12-21): 꼭짓점 수가 같으면, 고치기 전 i번 꼭짓점 자리에 있던 폴대 점을 고친 뒤 i번 꼭짓점으로 옮깁니다.
 * 수가 바뀌었거나(넣기·지우기·모양 바꾸기) 꼭짓점 자리에 없던 점은 제자리입니다.
 */
export function followOuterVertices(d: Layout, before: readonly Pt[], after: readonly Pt[]): void {
  const poles = d.tent.poles
  if (poles === undefined || before.length !== after.length) return
  const move = (p: Pt): Pt | null => {
    for (let i = 0; i < before.length; i++) {
      const v = before[i]!
      if (Math.abs(v[0] - p[0]) <= ON_VERTEX_CM && Math.abs(v[1] - p[1]) <= ON_VERTEX_CM) {
        const w = after[i]!
        return w[0] === v[0] && w[1] === v[1] ? null : roundPt(w)
      }
    }
    return null
  }
  for (const pole of poles) {
    if (pole.kind === 'post') {
      const m = move(pole.at)
      if (m) pole.at = m
    } else {
      const ma = move(pole.a)
      const mb = move(pole.b)
      if (ma) pole.a = ma
      if (mb) pole.b = mb
    }
  }
}

/** 텐트 전체 회전 때 모든 폴대 점을 pivot 기준으로 deg(시계 방향 양수)만큼 돌립니다. */
export function rotatePoles(d: Layout, pivot: Pt, deg: number): void {
  for (const pole of d.tent.poles ?? []) {
    if (pole.kind === 'post') pole.at = roundPt(rotateAround(pole.at, pivot, deg))
    else {
      pole.a = roundPt(rotateAround(pole.a, pivot, deg))
      pole.b = roundPt(rotateAround(pole.b, pivot, deg))
    }
  }
}
