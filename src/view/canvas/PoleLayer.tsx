// 폴대와 높이 띠 그리기(소유자 요청 2026-12-21). 입력은 받지 않습니다(누름 판정은 Board의 poleGesture).
// 높이 띠: 높이 보기를 켜면 40cm 이상(누울 수 있는 곳)·90cm 이상(앉을 수 있는 곳)을 옅은·진한 초록으로 바닥에 깝니다.
// 띠와 실시간 높이는 이너 바닥이면 이너 높이로 봅니다(2026-12-21, core/innerHeight).
// 폴대: 위에서 본 모습(가로지르는 폴대·릿지폴 = 선, 꽂는 폴대 = 점)과 높이 숫자. 텐트 모드에서 고른 폴대는 끌 수 있는 손잡이를 보입니다.
// 배치 모드에서는 꽂는 폴대 자리(PostMarks)만 늘 보이고, 나머지 폴대는 높이 보기를 켰을 때 보입니다.
// 가로지르는 폴대의 가운데 손잡이를 옆으로 끌면 기울고, 위에서 본 선이 휩니다(2026-12-22).
import type { JSX } from 'react'
import { Circle, Group, Label as KonvaLabel, Line, Tag, Text } from 'react-konva'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import { getTentHeights, useTentHeights } from '../../app/derived'
import { useDoc, useUi } from '../../app/stores'
import { poleTrace } from '../../core/canopy'
import { heightAtTent } from '../../core/innerHeight'
import { regionRings } from '../../core/geom'
import type { Pole, Pt } from '../../core/model'
import { leanAt, poleHandles, polePoints, poleTop, withLean, type PoleEnd } from '../../core/ops/poles'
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

/** 폴대가 있으면 켠 높이 띠만(누울 수 있는 곳·앉을 수 있는 곳을 따로 켜고 끔, 소유자 요청 2026-12-21) */
export function HeightBands(): JSX.Element | null {
  const lie = useUi((s) => s.heightLie)
  const sit = useUi((s) => s.heightSit)
  const heights = useTentHeights()
  const zoom = useUi((s) => s.view.zoom)
  if ((!lie && !sit) || heights === null) return null
  return (
    <>
      {(lie ? regionRings(heights.lie) : []).map((r, i) => (
        <Line key={`lie${i}`} name="height-lie" points={flat(r)} closed fill={BAND_COLORS.lie} stroke={BAND_COLORS.edge} strokeWidth={1 / zoom} dash={[4 / zoom, 4 / zoom]} listening={false} />
      ))}
      {(sit ? regionRings(heights.sit) : []).map((r, i) => (
        <Line key={`sit${i}`} name="height-sit" points={flat(r)} closed fill={BAND_COLORS.sit} stroke={BAND_COLORS.edge} strokeWidth={1 / zoom} listening={false} />
      ))}
    </>
  )
}

/** 높이 숫자(화면 크기 고정, 배경색 테두리) */
export function Label(props: { text: string; at: Pt; zoom: number; color: string; dy: number }): JSX.Element {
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
  if (preview.end === 'mid') return pole.kind === 'arch' ? withLean(pole, leanAt(pole, preview.at)) : pole
  if (preview.end === 'at') return pole
  return { ...pole, [preview.end]: preview.at }
}

/** 꽂는 폴대 = 위에서 본 점 하나(화면 크기 고정) */
function PostDot(props: { name: string; at: Pt; zoom: number; color: string }): JSX.Element {
  const k = 1 / props.zoom
  return <Circle name={props.name} x={props.at[0]} y={props.at[1]} radius={6 * k} fill={props.color} stroke={THEME['canvas-bg']} strokeWidth={2 * k} listening={false} />
}

/** 배치 화면의 꽂는 폴대 자리(소유자 요청 2026-12-22): 높이 보기와 상관없이 늘, 물건에 가리지 않게 물건 위에 그립니다 */
export function PostMarks(): JSX.Element {
  const poles = useDoc((s) => s.layout.tent.poles)
  const zoom = useUi((s) => s.view.zoom)
  return <>{(poles ?? []).map((p) => (p.kind === 'post' ? <PostDot key={p.id} name="post-mark" at={p.at} zoom={zoom} color={POLE_COLOR} /> : null))}</>
}

function OnePole(props: { pole: Pole; poles: readonly Pole[]; zoom: number; selected: boolean; handles: boolean }): JSX.Element {
  const { pole, zoom, selected } = props
  const color = selected ? THEME['select'] : POLE_COLOR
  const px = (v: number) => v / zoom
  const label = `${String(pole.h)}`
  if (pole.kind === 'post') {
    return (
      <>
        <PostDot name="pole" at={pole.at} zoom={zoom} color={color} />
        {props.handles && <Circle name="pole-handle" x={pole.at[0]} y={pole.at[1]} radius={px(9)} stroke={THEME['select']} strokeWidth={px(2)} listening={false} />}
        <Label text={label} at={pole.at} zoom={zoom} color={color} dy={-16} />
      </>
    )
  }
  // 숫자는 가운데가 아니라 한쪽으로 치우친 자리(X자로 만나는 폴대·릿지폴 숫자가 가운데에서 겹치지 않게)
  const t = pole.kind === 'arch' ? 0.3 : 0.85
  const trace = poleTrace(pole, props.poles)
  const mid: Pt =
    trace.length > 2 ? trace[Math.round((trace.length - 1) * t)]! : [pole.a[0] + (pole.b[0] - pole.a[0]) * t, pole.a[1] + (pole.b[1] - pole.a[1]) * t]
  const lean = pole.kind === 'arch' ? (pole.lean ?? 0) : 0
  return (
    <>
      <Line
        name="pole"
        points={flat(trace)}
        stroke={color}
        strokeWidth={px(pole.kind === 'ridge' ? 4 : 3)}
        dash={pole.kind === 'ridge' ? [px(10), px(5)] : undefined}
        lineCap="round"
        listening={false}
      />
      {(props.handles ? poleHandles(pole) : polePoints(pole)).map((q) => (
        <Circle key={q.end} x={q.at[0]} y={q.at[1]} radius={px(props.handles ? 7 : 3.5)} fill={props.handles ? THEME['bg-surface'] : color} stroke={props.handles ? THEME['select'] : undefined} strokeWidth={px(2)} listening={false} name={props.handles ? 'pole-handle' : undefined} />
      ))}
      <Label text={label} at={mid} zoom={zoom} color={color} dy={-12} />
      {props.handles && lean !== 0 && pole.kind === 'arch' && <Label text={`기울기 ${String(Math.abs(lean))}cm`} at={poleTop(pole)} zoom={zoom} color={color} dy={20} />}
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
  getTentHeights(layout)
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
        <OnePole key={p.id} pole={withPreview(p, props.editing ? preview : null)} poles={poles} zoom={zoom} selected={props.editing && p.id === poleId} handles={props.editing && p.id === poleId} />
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

/** 실시간 높이 보기의 가리킨 자리(화면 px — 휠로 확대해도 포인터에 붙게). 마우스는 커서 오른쪽 아래, 손가락·펜은 손가락 위에 글자 */
export type HeightProbe = { screen: Pt; pointer: 'mouse' | 'pen' | 'touch' }

/** 글자 자리(화면 px, 가리킨 점 기준) */
const PROBE_OFFSET = { mouse: [14, 14], pen: [0, -64], touch: [0, -72] } as const

/** 실시간 높이 보기(소유자 요청 2026-12-21): 가리킨 자리의 점과 「높이 112cm」(외곽 밖이면 「텐트 밖」) */
export function HeightProbeMark(props: { overlay: StoreApi<{ probe: HeightProbe | null }> }): JSX.Element | null {
  const on = useUi((s) => s.heightProbe)
  const view = useUi((s) => s.view)
  const heights = useTentHeights()
  const probe = useStore(props.overlay, (s) => s.probe)
  if (!on || probe === null || heights === null) return null
  const at = screenToWorld(view, probe.screen)
  const h = heightAtTent(heights, at)
  const text = h === null ? '텐트 밖' : `높이 ${String(Math.round(h))}cm`
  const k = 1 / view.zoom
  const [dx, dy] = PROBE_OFFSET[probe.pointer]
  const centered = probe.pointer !== 'mouse'
  return (
    <Group listening={false} name="height-probe">
      <Circle x={at[0]} y={at[1]} radius={4 * k} fill={THEME.select} stroke="#FFFFFF" strokeWidth={1.5 * k} />
      <KonvaLabel x={at[0] + dx * k} y={at[1] + dy * k} scaleX={k} scaleY={k}>
        <Tag fill="#1B1E1A" opacity={0.88} cornerRadius={6} pointerDirection={centered ? 'down' : 'none'} pointerWidth={10} pointerHeight={6} />
        <Text name="height-probe-text" text={text} fontFamily={FONT_FAMILY} fontSize={14} fontStyle="bold" padding={7} fill="#FFFFFF" />
      </KonvaLabel>
    </Group>
  )
}
