// 텐트 편집 패널의 「이너텐트 연결점」 칸(소유자 요청 2026-12-21): 폴대가 있는 텐트에서 고른 이너의 높이를 정합니다.
// 연결점이 없으면 플라이를 「천과 간격」만큼 안쪽으로 민 모양(자동), 있으면 이너 바닥 둘레와 연결점(그 자리 플라이 높이 − 간격)으로
// 계산합니다(core/innerHeight). 찍기는 누를 때마다 하나씩 이어지고 [완료]·Esc로 끝, 고른 점은 캔버스에서 끌어 옮깁니다.
import { useEffect, useRef, type JSX } from 'react'
import { getCanopy } from '../../app/derived'
import { deleteLinkAction, endLinkPlacingAction, setInnerGapAction, startLinkPlacingAction } from '../../app/innerLinkActions'
import { useDoc, useStores, useUi } from '../../app/stores'
import { heightAt } from '../../core/canopy'
import { worldRing } from '../../core/geom'
import { innerGap, linkToWorld, onInnerFloor } from '../../core/innerHeight'
import { LIMITS } from '../../core/model'
import { NumberField } from '../fields/NumberField'

export const LINK_AUTO_NOTE = '연결점이 없으면 플라이에서 「천과 간격」만큼 안쪽으로 자동 계산해요'
export const LINK_PLACING_HINT = '이너 바닥 위 연결점 자리를 누르세요(여러 개 찍을 수 있어요)'

export function InnerLinkSection(p: { innerId: string; enabled: boolean }): JSX.Element | null {
  const stores = useStores()
  const tent = useDoc((s) => s.layout.tent)
  const placing = useUi((s) => s.linkPlacing)
  const linkIndex = useUi((s) => s.linkIndex)
  const ref = useRef<HTMLDivElement>(null)
  // 찍기를 시작하거나 점을 고르면 이 칸을 보이게(휴대폰 시트에서는 칸이 아래에 있음)
  useEffect(() => {
    if (placing || linkIndex !== null) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [placing, linkIndex])
  const inner = tent.inners.find((it) => it.id === p.innerId)
  const fly = getCanopy(tent)
  if (inner === undefined || fly === null) return null
  const gap = innerGap(inner)
  const floor = worldRing(inner)
  const links = inner.links ?? []
  const heightText = (local: [number, number]): string => {
    const w = linkToWorld(inner, local)
    const h = onInnerFloor(floor, w) ? heightAt(fly, w) : null
    return h === null ? '바닥 밖 · 계산에서 빠짐' : `높이 ${String(Math.round(Math.max(0, h - gap)))}cm`
  }
  return (
    <div ref={ref} className="tf-tent__target tf-poles" role="group" aria-label="이너텐트 연결점">
      <h3 className="tf-tent__target-title">
        이너텐트 연결점 <span className="tf-tent__meta">이너 높이 계산용</span>
      </h3>
      {links.length === 0 && !placing && <p className="tf-poles__hint">{LINK_AUTO_NOTE}</p>}
      {placing ? (
        <div className="tf-poles__placing">
          <p className="tf-poles__hint" role="status">
            {LINK_PLACING_HINT}
          </p>
          <button type="button" className="tf-btn" onClick={() => endLinkPlacingAction(stores)}>
            완료
          </button>
        </div>
      ) : (
        <div className="tf-poles__add">
          <button type="button" className="tf-btn" disabled={!p.enabled} onClick={() => startLinkPlacingAction(stores)}>
            + 연결점
          </button>
        </div>
      )}
      {links.length > 0 && (
        <ul className="tf-tent__list" aria-label="연결점 목록">
          {links.map((q, i) => (
            <li key={i}>
              <button type="button" className="tf-tent__row" aria-pressed={i === linkIndex} disabled={!p.enabled} onClick={() => stores.ui.getState().selectLink(i)}>
                <span className="tf-tent__name">{`연결점 ${String(i + 1)}`}</span>
                <span className="tf-tent__meta">{heightText(q)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {linkIndex !== null && linkIndex < links.length && (
        <div className="tf-poles__edit">
          <p className="tf-poles__hint">캔버스에서 점을 끌어 옮길 수 있어요</p>
          <button type="button" className="tf-btn tf-btn--danger" disabled={!p.enabled} onClick={() => deleteLinkAction(stores, inner.id, linkIndex)}>
            연결점 지우기
          </button>
        </div>
      )}
      <NumberField
        label="천과 간격"
        unit="cm"
        value={gap}
        targetId={`inner-gap:${inner.id}`}
        min={LIMITS.innerGap[0]}
        max={LIMITS.innerGap[1]}
        disabled={!p.enabled}
        onCommit={(_id, v) => {
          const r = setInnerGapAction(stores, inner.id, v)
          return r.ok ? undefined : r.error
        }}
      />
    </div>
  )
}
