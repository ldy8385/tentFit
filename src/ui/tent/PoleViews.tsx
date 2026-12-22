// 앞·옆 모습(소유자 요청 2026-12-21): 폴대와 팩 지점을 팽팽하게 감싼 모양을 앞(가로 폭이 보임)과 옆(세로 깊이가 보임)에서 본 윤곽.
// 폴대(가로지르는 폴대의 휜 곡선·릿지폴·기둥)를 그 위에 겹쳐 그리고, 누울(40cm)·앉을(90cm) 높이 기준선을 점선으로 둡니다.
import type { JSX } from 'react'
import { useCanopy } from '../../app/derived'
import { BAND_LIE, BAND_SIT, poleCurve, silhouette, type Canopy } from '../../core/canopy'
import type { Pole, Pt } from '../../core/model'
import { useDoc } from '../../app/stores'

const POLE_COLOR = '#5B4A2F'

function poleLine(pole: Pole, poles: readonly Pole[], axis: 'x' | 'y'): Pt[] {
  const u = (p: Pt) => (axis === 'x' ? p[0] : p[1])
  if (pole.kind === 'post') return [[u(pole.at), 0], [u(pole.at), pole.h]]
  return poleCurve(pole, poles).map(([x, y, z]): Pt => [axis === 'x' ? x : y, z])
}

function OneView(p: { canopy: Canopy; poles: readonly Pole[]; axis: 'x' | 'y'; title: string }): JSX.Element {
  const line = silhouette(p.canopy.points, p.axis)
  const us = line.map(([u]) => u)
  const minU = Math.min(...us)
  const maxU = Math.max(...us)
  const width = maxU - minU
  const peak = p.canopy.peak
  const pad = Math.max(8, width * 0.04)
  const top = Math.max(peak, BAND_SIT) + pad * 2.2
  const fs = Math.max(8, width / 22)
  const pts = (ps: readonly Pt[]) => ps.map(([u, z]) => `${String(u)},${String(-z)}`).join(' ')
  const label = `${p.title} · ${p.axis === 'x' ? '가로' : '세로'} ${String(Math.round(width))}cm · 가장 높은 곳 ${String(Math.round(peak))}cm`
  return (
    <figure className="tf-poleviews__view">
      <svg
        role="img"
        aria-label={label}
        viewBox={`${String(minU - pad)} ${String(-top)} ${String(width + pad * 2)} ${String(top + pad)}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <polygon data-part="skin" points={pts(line)} fill="#36704A1F" stroke="#36704A" strokeWidth={fs / 6} strokeLinejoin="round" />
        {[BAND_LIE, BAND_SIT].map((z) => (
          <g key={z}>
            <line x1={minU} x2={maxU} y1={-z} y2={-z} stroke="#8E9389" strokeWidth={fs / 10} strokeDasharray={`${String(fs / 2)} ${String(fs / 3)}`} />
            <text x={maxU + pad * 0.2} y={-z} fontSize={fs * 0.8} fill="#5C6159" dominantBaseline="middle" textAnchor="end">
              {z}
            </text>
          </g>
        ))}
        {p.poles.map((pole) => (
          <polyline key={pole.id} data-part="pole" points={pts(poleLine(pole, p.poles, p.axis))} fill="none" stroke={POLE_COLOR} strokeWidth={fs / 5} strokeDasharray={pole.kind === 'ridge' ? `${String(fs / 2)} ${String(fs / 4)}` : undefined} />
        ))}
        <line x1={minU - pad} x2={maxU + pad} y1={0} y2={0} stroke="#23261F" strokeWidth={fs / 6} />
        <text x={(minU + maxU) / 2} y={-peak - pad * 0.5} fontSize={fs} fill="#1B1E1A" textAnchor="middle">
          {`${String(Math.round(peak))}cm`}
        </text>
      </svg>
      <figcaption className="tf-poleviews__caption">{`${p.title} · ${p.axis === 'x' ? '가로' : '세로'} ${String(Math.round(width))}cm`}</figcaption>
    </figure>
  )
}

export function PoleViews(): JSX.Element | null {
  const canopy = useCanopy()
  const poles = useDoc((s) => s.layout.tent.poles)
  if (canopy === null || poles === undefined) return null
  return (
    <div className="tf-poleviews">
      <OneView canopy={canopy} poles={poles} axis="x" title="앞에서 본 모습" />
      <OneView canopy={canopy} poles={poles} axis="y" title="옆에서 본 모습" />
      <p className="tf-poles__hint">점선은 높이 40cm(누울 수 있음)·90cm(앉을 수 있음)</p>
    </div>
  )
}
