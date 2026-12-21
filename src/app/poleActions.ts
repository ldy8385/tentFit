// 폴대 찍기·고치기 동작(소유자 요청 2026-12-21). 문서 변경은 tryTentEdit(한 번 = 실행 취소 1번), 찍는 중 점은 화면 상태(ui.polePlacing).
import { DEFAULT_POLE_H } from '../core/canopy'
import { newId, type Pole, type Pt } from '../core/model'
import { addPole, deletePole, setPoleHeight, setPolePoint, type PoleEnd } from '../core/ops/poles'
import { snapPolePoint, type PoleSnap } from '../core/polygonEdit'
import { tentControlsEnabled, tryTentEdit, type EditResult } from './tentActions'
import type { Stores } from './stores'

export { snapPolePoint, type PoleSnap }

export const POLE_SAME_POINT_MESSAGE = '두 점이 같은 자리예요. 다른 자리를 눌러 주세요'

/** 찍기 시작(측정 중이면 무시) */
export function startPolePlacingAction(stores: Stores, kind: Pole['kind']): void {
  const ui = stores.ui.getState()
  if (!tentControlsEnabled(ui)) return
  ui.startPolePlacing(kind)
}

export function cancelPolePlacing(stores: Stores): void {
  stores.ui.getState().endPolePlacing()
}

/**
 * 찍는 중 탭 한 번: 맞춘 점을 더하고, 점이 다 모이면(꽂는 폴대 1, 나머지 2) 처음 높이로 폴대를 넣고 그 폴대를 고릅니다.
 * 두 번째 점이 첫 점과 같으면 알리고 넣지 않습니다. 점을 더했거나 폴대를 넣었으면 true.
 */
export function appendPolePoint(stores: Stores, rawWorld: Pt, snap: PoleSnap): boolean {
  const ui = stores.ui.getState()
  const placing = ui.polePlacing
  if (placing === null || !tentControlsEnabled(ui)) return false
  const p = snapPolePoint(stores.doc.getState().layout, rawWorld, snap)
  const first = placing.points[0]
  if (first !== undefined && first[0] === p[0] && first[1] === p[1]) {
    ui.showToast(POLE_SAME_POINT_MESSAGE)
    return false
  }
  const points = [...placing.points, p]
  const need = placing.kind === 'post' ? 1 : 2
  if (points.length < need) {
    ui.setPolePlacePoints(points)
    return true
  }
  const id = newId()
  const h = DEFAULT_POLE_H[placing.kind]
  const pole: Pole = placing.kind === 'post' ? { id, kind: 'post', at: p, h } : { id, kind: placing.kind, a: points[0]!, b: p, h }
  const r = tryTentEdit(stores, (d) => addPole(d, pole))
  if (!r.ok) return false
  ui.endPolePlacing()
  ui.selectPole(id)
  return true
}

export function setPolePointAction(stores: Stores, id: string, end: PoleEnd, world: Pt): EditResult {
  return tryTentEdit(stores, (d) => setPolePoint(d, id, end, world))
}

export function setPoleHeightAction(stores: Stores, id: string, h: number): EditResult {
  return tryTentEdit(stores, (d) => setPoleHeight(d, id, h))
}

export function deletePoleAction(stores: Stores, id: string): void {
  tryTentEdit(stores, (d) => deletePole(d, id))
}
