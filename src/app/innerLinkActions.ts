// 이너텐트 연결점 찍기·고치기 동작(소유자 요청 2026-12-21). 문서 변경은 tryTentEdit(한 번 = 실행 취소 1번),
// 찍는 중·고른 연결점은 화면 상태(ui.linkPlacing·linkIndex). 연결점은 고른 이너(tentTarget)에만 찍습니다.
import { addInnerLink, deleteInnerLink, setInnerGap, setInnerLink, snapLinkPoint, type LinkSnap } from '../core/ops/innerLinks'
import { onInnerFloor } from '../core/innerHeight'
import { worldRing } from '../core/geom'
import type { Pt } from '../core/model'
import { tentControlsEnabled, tryTentEdit, type EditResult } from './tentActions'
import type { Stores } from './stores'

export { snapLinkPoint, type LinkSnap }

export const LINK_OUTSIDE_MESSAGE = '이너텐트 연결점은 이너 바닥 안에 찍어 주세요'

/** 찍기 시작(이너를 골랐을 때만, 측정 중이면 무시) */
export function startLinkPlacingAction(stores: Stores): void {
  const ui = stores.ui.getState()
  if (!tentControlsEnabled(ui)) return
  ui.startLinkPlacing()
}

export function endLinkPlacingAction(stores: Stores): void {
  stores.ui.getState().endLinkPlacing()
}

function placingInnerId(stores: Stores): string | null {
  const ui = stores.ui.getState()
  const t = ui.tentTarget
  return ui.linkPlacing && t !== null && t !== 'outer' ? t.innerId : null
}

/** 찍는 중 탭 한 번: 맞춘 자리에 연결점을 하나 넣습니다(찍기는 이어짐). 바닥 밖이면 알리고 false */
export function appendLinkPoint(stores: Stores, rawWorld: Pt, snap: LinkSnap): boolean {
  const ui = stores.ui.getState()
  const innerId = placingInnerId(stores)
  if (innerId === null || !tentControlsEnabled(ui)) return false
  const inner = stores.doc.getState().layout.tent.inners.find((it) => it.id === innerId)
  if (inner === undefined) return false
  const p = snapLinkPoint(inner, rawWorld, snap)
  if (p === null) {
    ui.showToast(LINK_OUTSIDE_MESSAGE)
    return false
  }
  return tryTentEdit(stores, (d) => {
    addInnerLink(d, innerId, p)
  }).ok
}

/** 연결점을 월드 자리로 옮깁니다. 이너 바닥 밖이면 알리고 그대로 둡니다 */
export function moveLinkAction(stores: Stores, innerId: string, index: number, world: Pt): EditResult {
  const inner = stores.doc.getState().layout.tent.inners.find((it) => it.id === innerId)
  if (inner !== undefined && !onInnerFloor(worldRing(inner), world)) {
    stores.ui.getState().showToast(LINK_OUTSIDE_MESSAGE)
    return { ok: false, error: LINK_OUTSIDE_MESSAGE }
  }
  return tryTentEdit(stores, (d) => setInnerLink(d, innerId, index, world))
}

export function deleteLinkAction(stores: Stores, innerId: string, index: number): void {
  const r = tryTentEdit(stores, (d) => deleteInnerLink(d, innerId, index))
  if (r.ok) stores.ui.getState().selectLink(null)
}

export function setInnerGapAction(stores: Stores, innerId: string, gap: number): EditResult {
  return tryTentEdit(stores, (d) => setInnerGap(d, innerId, gap))
}
