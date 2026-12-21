// 폴대와 높이 띠 그리기(소유자 요청 2026-12-21). 입력은 받지 않습니다(누름 판정은 Board의 poleGesture).
// 높이 띠: 높이 보기를 켜면 40cm 이상(누울 수 있는 곳)·90cm 이상(앉을 수 있는 곳)을 옅은·진한 초록으로 바닥에 깝니다.
// 폴대: 위에서 본 모습(가로지르는 폴대·릿지폴 = 선, 꽂는 폴대 = 점)과 높이 숫자. 텐트 모드에서 고른 폴대는 끌 수 있는 손잡이를 보입니다.
import type { JSX } from 'react'
import { Circle, Line, Text } from 'react-konva'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import { getCanopy, useCanopy } from '../../app/derived'
import { useDoc, useUi } from '../../app/stores'
import { regionRings } from '../../core/geom'
import type { Pole, Pt } from '../../core/model'
import { polePoints, type PoleEnd } from '../../core/ops/poles'
import { drawGridOrigin, snapPolePoint } from '../../core/polygonEdit'
import { THEME } from '../../ui/theme'
import { VERTEX_GRAB_PX } from '../tentEdit'
import { screenToWorld } from '../viewport'
import { FONT_FAMILY, LABEL_FONT_PX } from './nodes'

/** 높이 띠 색(초록 계열, 이너 파랑·전실 모래색과 겹치지 않게) */
export const BAND_COLORS = { lie: '#36704A24', sit: '#36704A4D', edge: '#36704A99' } as const
const POLE_COLOR = '#5B4A2F'

type PoleOverlay = {
  polePreview: { poleId: string; end: PoleEnd; at: Pt } | null
  drawPointer: { screen: Pt; pointer: 'mouse' | 'pen' | 'touch'; right: boolean } | null
}

function flat(ring: readonly Pt[]): number[] {
  return ring.flatMap(([x, y]) => [x, y])
}

/** 높이 보기를 켰고 폴대가 있으면 높이 띠 */
export function HeightBands(): JSX.Element | null {
  const on = useUi((s) => s.heightView)
  const canopy = useCanopy()
  const zoom = useUi((s) => s.view.zoom)
  if (!on || canopy === null) return null
  return (
    <>
      {regionRings(canopy.lie).map((r, i) => (
        <Line key={`lie${i}`} name="height-lie" points={flat(r)} closed fill={BAND_COLORS.lie} stroke={BAND_COLORS.edge} strokeWidth={1 / zoom} dash={[4 / zoom, 4 / zoom]} listening={false} />
      ))}
      {regionRings(canopy.sit).map((r, i) => (
        <Line key={`sit${i}`} name="height-sit" points={flat(r)} closed fill={BAND_COLORS.sit} stroke={BAND_COLORS.edge} strokeWidth={1 / zoom} listening={false} />
      ))}
    </>
  )
}

function Label(props: { text: string; at: Pt; zoom: number; color: string; dy: number }): JSX.Element {
  const k = 1 / props.zoom
  const width = Math.max(32, [...props.text].length * 9)
  return (
    <Text
      x={props.at[0]}
      y={props.at[1]}
      scaleX={k}
      scaleY={k}
      width={width}
      offsetX={width / 2}
      offsetY={LABEL_FONT_PX / 2 - props.dy}
      text={props.text}
      fontSize={LABEL_FONT_PX}
      fontFamily={FONT_FAMILY}
      fontStyle="bold"
      fill={props.color}
      stroke={THEME['canvas-bg']}
      strokeWidth={3}
      fillAfterStrokeEnabled
      lineJoin="round"
      align="center"
      wrap="none"
      listening={false}
      perfectDrawEnabled={false}
    />
  )
}

function withPreview(pole: Pole, preview: PoleOverlay['polePreview']): Pole {
  if (preview === null || preview.poleId !== pole.id) return pole
  if (pole.kind === 'post') return preview.end === 'at' ? { ...pole, at: preview.at } : pole
  if (preview.end === 'at') return pole
  return { ...pole, [preview.end]: preview.at }
}

function OnePole(props: { pole: Pole; zoom: number; selected: boolean; handles: boolean }): JSX.Element {
  const { pole, zoom, selected } = props
  const color = selected ? THEME['select'] : POLE_COLOR
  const px = (v: number) => v / zoom
  const label = `${String(pole.h)}`
  if (pole.kind === 'post') {
    return (
      <>
        <Circle name="pole" x={pole.at[0]} y={pole.at[1]} radius={px(6)} fill={color} stroke={THEME['canvas-bg']} strokeWidth={px(2)} listening={false} />
        {props.handles && <Circle name="pole-handle" x={pole.at[0]} y={pole.at[1]} radius={px(9)} stroke={THEME['select']} strokeWidth={px(2)} listening={false} />}
        <Label text={label} at={pole.at} zoom={zoom} color={color} dy={-16} />
      </>
    )
  }
  // 숫자는 가운데가 아니라 한쪽으로 치우친 자리(X자로 만나는 폴대·릿지폴 숫자가 가운데에서 겹치지 않게)
  const t = pole.kind === 'arch' ? 0.3 : 0.85
  const mid: Pt = [pole.a[0] + (pole.b[0] - pole.a[0]) * t, pole.a[1] + (pole.b[1] - pole.a[1]) * t]
  return (
    <>
      <Line
        name="pole"
        points={[pole.a[0], pole.a[1], pole.b[0], pole.b[1]]}
        stroke={color}
        strokeWidth={px(pole.kind === 'ridge' ? 4 : 3)}
        dash={pole.kind === 'ridge' ? [px(10), px(5)] : undefined}
        lineCap="round"
        listening={false}
      />
      {polePoints(pole).map((q) => (
        <Circle key={q.end} x={q.at[0]} y={q.at[1]} radius={px(props.handles ? 7 : 3.5)} fill={props.handles ? THEME['bg-surface'] : color} stroke={props.handles ? THEME['select'] : undefined} strokeWidth={px(2)} listening={false} name={props.handles ? 'pole-handle' : undefined} />
      ))}
      <Label text={label} at={mid} zoom={zoom} color={color} dy={-12} />
    </>
  )
}

/** 폴대(위에서 본 모습). editing이면 고른 폴대 손잡이·끌기 미리보기·찍는 중 점과 고무줄 */
export function PoleMarks(props: { overlay: StoreApi<PoleOverlay>; editing: boolean }): JSX.Element | null {
  const layout = useDoc((s) => s.layout)
  const zoom = useUi((s) => s.view.zoom)
  const view = useUi((s) => s.view)
  const poleId = useUi((s) => s.poleId)
  const placing = useUi((s) => s.polePlacing)
  const snapEnabled = useUi((s) => s.snapEnabled)
  const gridStep = useUi((s) => s.gridStep)
  const outerPending = useUi((s) => s.outerPending)
  const preview = useStore(props.overlay, (s) => s.polePreview)
  const ptr = useStore(props.overlay, (s) => s.drawPointer)
  const poles = layout.tent.poles ?? []
  // 계산을 미리 데워 둡니다(같은 폴대면 메모를 씀)
  getCanopy(layout.tent)
  if (poles.length === 0 && (!props.editing || placing === null)) return null
  const ghost =
    props.editing && placing !== null && ptr !== null && zoom > 0
      ? snapPolePoint(layout, screenToWorld(view, ptr.screen), {
          tol: VERTEX_GRAB_PX[ptr.pointer] / zoom,
          grid: snapEnabled ? { origin: drawGridOrigin(layout.tent, outerPending), step: gridStep } : null,
        })
      : null
  const first = placing?.points[0]
  return (
    <>
      {poles.map((p) => (
        <OnePole key={p.id} pole={withPreview(p, props.editing ? preview : null)} zoom={zoom} selected={props.editing && p.id === poleId} handles={props.editing && p.id === poleId} />
      ))}
      {props.editing && placing !== null && (
        <>
          {first !== undefined && ghost !== null && (
            <Line name="pole-rubber" points={[first[0], first[1], ghost[0], ghost[1]]} stroke={THEME['select']} strokeWidth={3 / zoom} dash={[8 / zoom, 5 / zoom]} lineCap="round" listening={false} />
          )}
          {placing.points.map((q, i) => (
            <Circle key={i} name="pole-placed" x={q[0]} y={q[1]} radius={6 / zoom} fill={THEME['select']} listening={false} />
          ))}
          {ghost !== null && <Circle name="pole-ghost" x={ghost[0]} y={ghost[1]} radius={6 / zoom} stroke={THEME['select']} strokeWidth={2 / zoom} listening={false} />}
        </>
      )}
    </>
  )
}
