// 텐트 편집 패널의 「폴대」 칸(소유자 요청 2026-12-21): 폴대를 찍어 넣고, 높이를 고치고, 지웁니다.
// 폴대와 외곽 꼭짓점(팩 지점)으로 텐트 높이를 계산합니다(core/canopy). 고른 폴대는 캔버스에서 점을 끌어 옮깁니다.
import { useEffect, useRef, type JSX } from 'react'
import { cancelPolePlacing, deletePoleAction, setPoleHeightAction, startPolePlacingAction } from '../../app/poleActions'
import { useDoc, useStores, useUi } from '../../app/stores'
import { LIMITS, type Pole } from '../../core/model'
import type { PolePlacing } from '../../store/ui'
import { NumberField } from '../fields/NumberField'
import { PoleViews } from './PoleViews'

export const POLE_KIND_LABEL: Record<Pole['kind'], string> = { arch: '가로지르는 폴대', post: '꽂는 폴대', ridge: '릿지폴' }

/** 찍는 중 안내 */
export function placingHint(p: PolePlacing): string {
  if (p.kind === 'post') return '꽂는 폴대(기둥) 자리를 누르세요'
  const n = p.points.length
  if (p.kind === 'arch') return n === 0 ? '가로지르는 폴대의 한쪽 발 자리를 누르세요(외곽 꼭짓점·선에 붙어요)' : '반대쪽 발 자리를 누르세요'
  return n === 0 ? '릿지폴 한쪽 끝 자리를 누르세요' : '반대쪽 끝 자리를 누르세요'
}

/** 종류별 번호를 붙인 이름(가로지르는 폴대 1, 꽂는 폴대 1, …) */
export function poleNames(poles: readonly Pole[]): Map<string, string> {
  const count: Record<string, number> = {}
  const out = new Map<string, string>()
  for (const p of poles) {
    count[p.kind] = (count[p.kind] ?? 0) + 1
    out.set(p.id, `${POLE_KIND_LABEL[p.kind]} ${String(count[p.kind])}`)
  }
  return out
}

export function PoleSection(p: { enabled: boolean }): JSX.Element {
  const stores = useStores()
  const tent = useDoc((s) => s.layout.tent)
  const poleId = useUi((s) => s.poleId)
  const placing = useUi((s) => s.polePlacing)
  const ref = useRef<HTMLDivElement>(null)
  // 찍기를 시작하거나 폴대를 고르면 이 칸을 보이게(휴대폰 시트에서는 칸이 아래에 있어 안내·높이 칸이 가려짐)
  const placingKind = placing?.kind ?? null
  useEffect(() => {
    if (placingKind !== null || poleId !== null) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [placingKind, poleId])
  const poles = tent.poles ?? []
  const names = poleNames(poles)
  const selected = poles.find((q) => q.id === poleId)
  return (
    <div ref={ref} className="tf-tent__target tf-poles" role="group" aria-label="폴대">
      <h3 className="tf-tent__target-title">
        폴대 <span className="tf-tent__meta">높이 계산용 · 넣지 않아도 돼요</span>
      </h3>
      {placing !== null ? (
        <div className="tf-poles__placing">
          <p className="tf-poles__hint" role="status">
            {placingHint(placing)}
          </p>
          <button type="button" className="tf-btn" onClick={() => cancelPolePlacing(stores)}>
            취소
          </button>
        </div>
      ) : (
        <div className="tf-poles__add">
          {(['arch', 'post', 'ridge'] as const).map((kind) => (
            <button key={kind} type="button" className="tf-btn" disabled={!p.enabled} onClick={() => startPolePlacingAction(stores, kind)}>
              {`+ ${POLE_KIND_LABEL[kind]}`}
            </button>
          ))}
        </div>
      )}
      {poles.length > 0 && (
        <ul className="tf-tent__list" aria-label="폴대 목록">
          {poles.map((q) => (
            <li key={q.id}>
              <button type="button" className="tf-tent__row" aria-pressed={q.id === poleId} disabled={!p.enabled} onClick={() => stores.ui.getState().selectPole(q.id)}>
                <span className={`tf-poles__icon tf-poles__icon--${q.kind}`} aria-hidden="true" />
                <span className="tf-tent__name">{names.get(q.id)}</span>
                <span className="tf-tent__meta">{`${String(q.h)}cm`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected !== undefined && (
        <div className="tf-poles__edit">
          <NumberField
            label={selected.kind === 'ridge' ? '끝 높이' : '높이'}
            unit="cm"
            value={selected.h}
            targetId={`pole-h:${selected.id}`}
            min={LIMITS.length[0]}
            max={LIMITS.length[1]}
            disabled={!p.enabled}
            onCommit={(_id, v) => {
              const r = setPoleHeightAction(stores, selected.id, v)
              return r.ok ? undefined : r.error
            }}
          />
          <p className="tf-poles__hint">{selected.kind === 'arch' ? '캔버스에서 양 끝 점을 끌면 옮기고, 가운데 점을 끌면 기울일 수 있어요' : '캔버스에서 폴대의 점을 끌어 옮길 수 있어요'}</p>
          <button type="button" className="tf-btn tf-btn--danger" disabled={!p.enabled} onClick={() => deletePoleAction(stores, selected.id)}>
            폴대 지우기
          </button>
        </div>
      )}
      <PoleViews />
    </div>
  )
}
