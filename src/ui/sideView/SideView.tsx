// 옆면 보기(소유자 요청 2026-12-21, 배치 모드): 텐트 둘레 화살표로 면을 고르면 그쪽에 서서 본 모습을 그립니다.
// PC는 오른쪽 패널 맨 위, 휴대폰은 「옆면」 시트. 텐트 윤곽(폴대로 계산)·땅·물건 상자(가까울수록 진하게)·40/90cm 점선,
// 물건마다 바로 위 텐트 높이 선(천장선), 물건이 벽 밖으로 나간 자리는 그 선만 빨갛게(상자 테두리는 원래 색, 2026-12-21). 폴대가 없으면 바닥 폭만 그리고 안내합니다.
// 사람 모형(2026-12-22)은 상자 대신 몸 윤곽, 빨간 선은 벽에 닿은 부위에만.
// 이너 윤곽은 파란 점선(이너 바닥 위 물건의 천장선·벽 판단은 이너 높이, 2026-12-21).
import { Fragment, useId, useMemo, type CSSProperties, type JSX } from 'react'
import { useTentHeights } from '../../app/derived'
import { closeSideView, pickSideFace } from '../../app/sideViewActions'
import { useDoc, useStores, useUi } from '../../app/stores'
import { BAND_LIE, BAND_SIT } from '../../core/canopy'
import { sideView, SIDE_FACE_LABELS, SIDE_FACES, type SideFace, type SideViewModel } from '../../core/sideView'
import type { Pt } from '../../core/model'
import { DIM_LINE_GAP_PX } from '../../view/dimLabels'
import { tentScreenBox } from '../shell/tentScreenBox'
import { colorCss, THEME } from '../theme'
import './sideView.css'

export const NO_POLES_NOTE = '폴대를 넣으면 텐트 모양이 나와요'
const CLASH_STROKE = '#C62F23' // --danger
const CEILING_STROKE = '#36704A' // 텐트 윤곽과 같은 색

function round(v: number): string {
  return String(Math.round(v))
}

export function sideViewLabel(v: SideViewModel): string {
  const base = `${SIDE_FACE_LABELS[v.face]}에서 본 모습 · 바닥 폭 ${round(v.floor[1] - v.floor[0])}cm`
  return v.peak === null ? base : `${base} · 가장 높은 곳 ${round(v.peak)}cm`
}

/** 옆면 그림. plain = 처음 화면 예시 그림(뜻을 아직 모르는 40·90 기준선과 천장선을 뺌) */
export function SideFigure(p: { v: SideViewModel; plain?: boolean }): JSX.Element {
  const { v, plain = false } = p
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const us = [v.floor[0], v.floor[1], ...v.items.flatMap((it) => [it.u0, it.u1])]
  const minU = Math.min(...us)
  const maxU = Math.max(...us)
  const width = Math.max(1, maxU - minU)
  const top = Math.max(v.peak ?? 0, BAND_SIT, ...v.items.map((it) => it.h))
  const pad = Math.max(8, width * 0.04)
  const fs = Math.max(8, width / 22)
  const pts = (ps: readonly Pt[]) => ps.map(([u, z]) => `${String(u)},${String(-z)}`).join(' ')
  return (
    <svg
      role="img"
      aria-label={sideViewLabel(v)}
      viewBox={`${String(minU - pad)} ${String(-(top + pad * 2.2))} ${String(width + pad * 2)} ${String(top + pad * 3.2)}`}
      preserveAspectRatio="xMidYMid meet"
    >
      {v.skin !== null && (
        <polygon data-part="skin" points={pts(v.skin)} fill="#36704A1F" stroke="#36704A" strokeWidth={fs / 6} strokeLinejoin="round" />
      )}
      {v.inners.map((it) => (
        <polyline
          key={it.id}
          data-part="inner-skin"
          data-id={it.id}
          points={pts(it.skin)}
          fill="none"
          stroke={THEME['inner-stroke']}
          strokeWidth={fs / 8}
          strokeDasharray={`${String(fs / 2.5)} ${String(fs / 4)}`}
          strokeLinejoin="round"
        />
      ))}
      {(plain ? [] : [BAND_LIE, BAND_SIT]).map((z) => (
        <g key={z}>
          <line x1={minU} x2={maxU} y1={-z} y2={-z} stroke="#8E9389" strokeWidth={fs / 10} strokeDasharray={`${String(fs / 2)} ${String(fs / 3)}`} />
          <text x={maxU + pad * 0.2} y={-z} fontSize={fs * 0.8} fill="#5C6159" dominantBaseline="middle" textAnchor="end">
            {z}
          </text>
        </g>
      ))}
      {v.items.map((it, i) => {
        const c = colorCss(it.color)
        const w = Math.max(0.1, it.u1 - it.u0)
        const paint = {
          'data-part': 'item',
          'data-id': it.id,
          'data-clash': it.clash ? 'true' : 'false',
          fill: c.fill,
          stroke: c.stroke,
          strokeWidth: fs / 10,
          strokeDasharray: it.countsArea || it.body !== null ? undefined : `${String(fs / 2)} ${String(fs / 3)}`,
        }
        return (
          <g key={it.id} opacity={it.clash ? 1 : 0.45 + 0.55 * it.near}>
            {it.body === null ? (
              <rect {...paint} x={it.u0} y={-it.h} width={w} height={it.h}>
                <title>{`${it.name} · 높이 ${round(it.h)}cm`}</title>
              </rect>
            ) : (
              <path {...paint} d={it.body.map((r) => `M${pts(r)}Z`).join('')} fillRule="evenodd" strokeLinejoin="round">
                <title>{`${it.name} · 키 ${String(it.stature)}cm · 높이 ${round(it.h)}cm`}</title>
              </path>
            )}
            {/* 천장선(2026-12-21): 이 물건 바로 위 텐트 높이. 윤곽은 깊이 전체 최댓값이라 대각 벽 옆 물건은 이 선으로 닿는 걸 보입니다 */}
            {!plain && it.ceiling.length >= 2 && (
              <polyline data-part="ceiling" data-id={it.id} points={pts(it.ceiling)} fill="none" stroke={CEILING_STROKE} strokeWidth={fs / 8} />
            )}
            {it.overs
              .filter((o) => o.line.length >= 2)
              .map((o, k) => {
                const clipId = `${uid}-clip-${String(i)}-${String(k)}`
                return (
                  <Fragment key={clipId}>
                    <clipPath id={clipId}>
                      <rect x={o.u0} y={-o.h} width={Math.max(0.1, o.u1 - o.u0)} height={o.h} />
                    </clipPath>
                    <polyline data-part="ceiling-over" data-id={it.id} points={pts(o.line)} fill="none" stroke={CLASH_STROKE} strokeWidth={fs / 5} clipPath={`url(#${clipId})`} />
                  </Fragment>
                )
              })}
          </g>
        )
      })}
      <line x1={minU - pad} x2={maxU + pad} y1={0} y2={0} stroke="#8E9389" strokeWidth={fs / 10} />
      <line data-part="floor" x1={v.floor[0]} x2={v.floor[1]} y1={0} y2={0} stroke="#23261F" strokeWidth={fs / 5} />
      {v.peak !== null && (
        <text x={(v.floor[0] + v.floor[1]) / 2} y={-v.peak - pad * 0.5} fontSize={fs} fill="#1B1E1A" textAnchor="middle">
          {`${round(v.peak)}cm`}
        </text>
      )}
    </svg>
  )
}

/** 패널(PC 오른쪽)·시트(휴대폰) 내용. 면 버튼으로도 바꿀 수 있습니다(휴대폰은 시트가 앞 화살표를 가릴 수 있음). */
export function SideViewPanel(p: { variant: 'panel' | 'sheet' }): JSX.Element | null {
  const stores = useStores()
  const face = useUi((s) => s.sideView?.face ?? null)
  const layout = useDoc((s) => s.layout)
  const heights = useTentHeights()
  const v = useMemo(() => (face === null ? null : sideView(layout, heights, face)), [layout, heights, face])
  if (face === null || v === null) return null
  const clash = v.items.some((it) => it.clash)
  const body = (
    <>
      <div className="tf-sideview__faces" role="group" aria-label="보는 면">
        {SIDE_FACES.map((f) => (
          <button key={f} type="button" className="tf-btn tf-sideview__face" aria-pressed={f === face} onClick={() => pickSideFace(stores, f, p.variant === 'sheet' ? 'mobile' : 'desktop')}>
            {SIDE_FACE_LABELS[f]}
          </button>
        ))}
      </div>
      <figure className="tf-sideview__view">
        <SideFigure v={v} />
      </figure>
      <p className="tf-sideview__hint">
        {v.skin === null
          ? NO_POLES_NOTE
          : `점선은 높이 40cm(누울 수 있음)·90cm(앉을 수 있음)${v.inners.length > 0 ? ' · 파란 점선 윤곽은 이너' : ''}${v.items.length > 0 ? ' · 물건 위 선은 그 물건 바로 위 텐트 높이' : ''}${clash ? ' · 빨간 선은 물건이 텐트 벽 밖으로 나간 자리' : ''}`}
      </p>
    </>
  )
  if (p.variant === 'sheet') return <div className="tf-sideview">{body}</div>
  return (
    <section className="tf-panel tf-sideview" aria-label="옆면 보기" data-testid="side-view-panel">
      <div className="tf-sideview__head">
        <h2 className="tf-panel__title">옆면 보기</h2>
        <button type="button" className="tf-btn" onClick={() => closeSideView(stores)}>
          닫기
        </button>
      </div>
      {body}
    </section>
  )
}

/** 화살표 자리(화면 px): 텐트 상자 바깥 GAP. 앞·오른쪽은 치수선(DIM_LINE_GAP_PX) 너머로(치수 숫자를 가리지 않게) */
const GAP = 10
const GAP_PAST_DIM = DIM_LINE_GAP_PX + 16
/** 버튼 반폭·반높이 어림값(13px 글자). 버튼 전체가 화면 안에 들게 가운데를 이만큼 안쪽으로 */
const HALF_W: Readonly<Record<SideFace, number>> = { front: 28, back: 28, left: 36, right: 42 }
const HALF_H = 16
const EDGE = 8
/** 위쪽 칩 자리(PC 모드 칩·오른쪽 위 칩, 휴대폰 요약 칩) — DimOverlay와 같은 값 */
const TOP_CHIPS_PX: Readonly<Record<'desktop' | 'mobile', number>> = { desktop: 56, mobile: 104 }
const ARROWS: Readonly<Record<SideFace, string>> = { front: '▲', back: '▼', left: '▶', right: '◀' }

/** 텐트 둘레 네 면 화살표(캔버스 위 버튼). 화살표는 텐트 쪽을 가리킵니다. */
export function SideArrows(p: { variant: 'desktop' | 'mobile' }): JSX.Element | null {
  const stores = useStores()
  const on = useUi((s) => s.sideView !== null && s.mode === 'place' && !s.measuring)
  const face = useUi((s) => s.sideView?.face ?? null)
  const view = useUi((s) => s.view)
  const size = useUi((s) => s.size)
  const insets = useUi((s) => s.insets)
  const tent = useDoc((s) => s.layout.tent)
  if (!on) return null
  const box = tentScreenBox(tent, view)
  const cx = (box.left + box.right) / 2
  const cy = (box.top + box.bottom) / 2
  const want: Record<SideFace, Pt> = {
    front: [cx, box.bottom + GAP_PAST_DIM + HALF_H],
    back: [cx, box.top - GAP - HALF_H],
    left: [box.left - GAP - HALF_W.left, cy],
    right: [box.right + GAP_PAST_DIM + HALF_W.right, cy],
  }
  const minY = insets.top + TOP_CHIPS_PX[p.variant] + HALF_H
  const maxY = size.height - insets.bottom - EDGE - HALF_H
  if (maxY - minY < HALF_H * 2) return null // 시트에 가려 앞·뒤가 겹침. 시트의 면 버튼으로 바꿈
  const place = (f: SideFace): CSSProperties => {
    const [x, y] = want[f]
    return {
      left: Math.min(size.width - EDGE - HALF_W[f], Math.max(EDGE + HALF_W[f], x)),
      top: Math.min(maxY, Math.max(minY, y)),
      transform: 'translate(-50%, -50%)',
    }
  }
  return (
    <div className="tf-sidearrows" data-canvas-ui="">
      {SIDE_FACES.map((f) => (
        <button
          key={f}
          type="button"
          className="tf-sidearrows__btn"
          style={place(f)}
          aria-label={`${SIDE_FACE_LABELS[f]}에서 보기`}
          aria-pressed={f === face}
          onClick={() => pickSideFace(stores, f, p.variant)}
        >
          {f === 'left' ? `${SIDE_FACE_LABELS[f]} ${ARROWS[f]}` : `${ARROWS[f]} ${SIDE_FACE_LABELS[f]}`}
        </button>
      ))}
    </div>
  )
}
