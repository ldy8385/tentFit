// 이너텐트 연결점 그리기(소유자 요청 2026-12-21, 텐트 편집 모드). 입력은 받지 않습니다(누름 판정은 Board의 linkGesture).
// 모든 이너의 연결점을 작은 점으로, 고른 이너의 점은 크게(고른 점은 선택색)·높이 숫자와 함께, 끄는 중이면 미리보기 자리, 찍는 중이면 맞춘 자리 미리보기.
import { Fragment, type JSX } from 'react'
import { Circle } from 'react-konva'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import { getCanopy } from '../../app/derived'
import { useDoc, useUi } from '../../app/stores'
import { heightAt } from '../../core/canopy'
import { worldRing } from '../../core/geom'
import { innerGap, linkToWorld, onInnerFloor } from '../../core/innerHeight'
import type { Pt } from '../../core/model'
import { snapLinkPoint } from '../../core/ops/innerLinks'
import { drawGridOrigin } from '../../core/polygonEdit'
import type { PointerKind } from '../../store/ui'
import { THEME } from '../../ui/theme'
import { VERTEX_GRAB_PX } from '../tentEdit'
import { screenToWorld } from '../viewport'
import { Label } from './PoleLayer'

export type LinkPreview = { innerId: string; index: number; at: Pt }

type LinkOverlay = {
  linkPreview: LinkPreview | null
  drawPointer: { screen: Pt; pointer: PointerKind; right: boolean } | null
}

const LINK_COLOR = THEME['inner-stroke'] ?? '#2E6E8E'

export function InnerLinkMarks(props: { overlay: StoreApi<LinkOverlay> }): JSX.Element | null {
  const tent = useDoc((s) => s.layout.tent)
  const view = useUi((s) => s.view)
  const target = useUi((s) => s.tentTarget)
  const linkIndex = useUi((s) => s.linkIndex)
  const placing = useUi((s) => s.linkPlacing)
  const snapEnabled = useUi((s) => s.snapEnabled)
  const gridStep = useUi((s) => s.gridStep)
  const preview = useStore(props.overlay, (s) => s.linkPreview)
  const ptr = useStore(props.overlay, (s) => s.drawPointer)
  const fly = getCanopy(tent)
  const zoom = view.zoom
  if (fly === null || zoom <= 0) return null
  const selectedId = target !== null && target !== 'outer' ? target.innerId : null
  const px = (v: number) => v / zoom
  const selectedInner = tent.inners.find((it) => it.id === selectedId)
  const ghost =
    placing && selectedInner !== undefined && ptr !== null
      ? snapLinkPoint(selectedInner, screenToWorld(view, ptr.screen), {
          tol: VERTEX_GRAB_PX[ptr.pointer] / zoom,
          grid: snapEnabled ? { origin: drawGridOrigin(tent, false), step: gridStep } : null,
        })
      : null
  return (
    <>
      {tent.inners.flatMap((inner) => {
        const mine = inner.id === selectedId
        const floor = worldRing(inner)
        const gap = innerGap(inner)
        return (inner.links ?? []).map((local, i) => {
          const at = preview !== null && preview.innerId === inner.id && preview.index === i ? preview.at : linkToWorld(inner, local)
          const picked = mine && i === linkIndex
          const color = picked ? THEME['select'] : LINK_COLOR
          const h = mine && onInnerFloor(floor, at) ? heightAt(fly, at) : null
          return (
            <Fragment key={`${inner.id}:${String(i)}`}>
              <Circle name="inner-link" x={at[0]} y={at[1]} radius={px(mine ? 6 : 3.5)} fill={color} stroke={THEME['canvas-bg']} strokeWidth={px(2)} opacity={mine ? 1 : 0.7} listening={false} />
              {h !== null && <Label text={String(Math.round(Math.max(0, h - gap)))} at={at} zoom={zoom} color={color} dy={-14} />}
            </Fragment>
          )
        })
      })}
      {ghost !== null && <Circle name="inner-link-ghost" x={ghost[0]} y={ghost[1]} radius={px(6)} stroke={THEME['select']} strokeWidth={px(2)} listening={false} />}
    </>
  )
}
