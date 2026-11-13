// 회전 손잡이 안내(소유자 요청 2026-11-13): 회전 점 양옆의 둥근 화살표 두 개와 PC 회전 커서. 순수 계산 + 그리기 함수만 둡니다.
// Board가 Transformer의 anchorStyleFunc에서 회전 점(rotater)의 sceneFunc를 drawRotater로 바꾸고, rotateAnchorCursor에 ROTATE_CURSOR를 넘깁니다.
import type Konva from 'konva'
import type { Pt } from '../../core/model'
import { THEME } from '../../ui/theme'

/** 화살표 호의 반지름(px): 회전 점(지름 12px) 테두리와 1.5px 띄우고, 화살촉까지 마우스 잡는 영역(24px) 안 */
export const ROTATE_HINT_RADIUS_PX = 9
/** 화살표 선 굵기(px), 선택 테두리와 같음 */
export const ROTATE_HINT_STROKE_PX = 1.5
/** 화살촉 길이(호 끝에서 앞으로)·반폭(호에서 안팎으로), px */
const HEAD_LEN_PX = 3
const HEAD_HALF_PX = 2.5
/** 첫 화살표 호(왼쪽 → 왼쪽 위, 화면 각도 = y 아래 기준 시계 방향), 둘째는 180° 반대편 */
const FIRST_FROM = (160 * Math.PI) / 180
const SWEEP = Math.PI / 2

/** 둥근 화살표 하나: 호 각도(라디안, 시계 방향으로 from → to)와 화살촉 삼각형 [끝, 밑변 바깥, 밑변 안쪽](로컬 px) */
export type RotateHintArrow = { from: number; to: number; head: [Pt, Pt, Pt] }

/** 한 변 size인 회전 점(가운데 = size/2)을 감싸는 둥근 화살표 두 개. 화살촉은 시계 방향 끝에 */
export function rotateHintArrows(size: number): RotateHintArrow[] {
  const c = size / 2
  return [FIRST_FROM, FIRST_FROM + Math.PI].map((from) => {
    const to = from + SWEEP
    const n: Pt = [Math.cos(to), Math.sin(to)]
    const t: Pt = [-n[1], n[0]]
    const end: Pt = [c + ROTATE_HINT_RADIUS_PX * n[0], c + ROTATE_HINT_RADIUS_PX * n[1]]
    return {
      from,
      to,
      head: [
        [end[0] + t[0] * HEAD_LEN_PX, end[1] + t[1] * HEAD_LEN_PX],
        [end[0] + n[0] * HEAD_HALF_PX, end[1] + n[1] * HEAD_HALF_PX],
        [end[0] - n[0] * HEAD_HALF_PX, end[1] - n[1] * HEAD_HALF_PX],
      ],
    }
  })
}

/** 회전 점 sceneFunc: 도형 스타일(흰 채움·선택 색 테두리)의 원 + 둥근 화살표 두 개(color). 잡는 영역은 hitFunc가 따로 정합니다. */
export function drawRotater(ctx: Konva.Context, shape: Konva.Shape, color: string): void {
  const size = shape.width()
  const c = size / 2
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStrokeShape(shape)
  ctx.save()
  ctx.setAttr('strokeStyle', color)
  ctx.setAttr('fillStyle', color)
  ctx.setAttr('lineWidth', ROTATE_HINT_STROKE_PX)
  ctx.setAttr('lineCap', 'round')
  for (const a of rotateHintArrows(size)) {
    ctx.beginPath()
    ctx.arc(c, c, ROTATE_HINT_RADIUS_PX, a.from, a.to)
    ctx.stroke()
    const [tip, outer, inner] = a.head
    ctx.beginPath()
    ctx.moveTo(tip[0], tip[1])
    ctx.lineTo(outer[0], outer[1])
    ctx.lineTo(inner[0], inner[1])
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

const f = (v: number) => v.toFixed(2)

/** 24px 커서 SVG: 같은 화살표를 흰 테두리 위에 선택 색으로 */
function cursorSvg(color: string): string {
  const size = 24
  const c = size / 2
  const r = ROTATE_HINT_RADIUS_PX
  const layer = (stroke: string, width: number, headStroke: string) =>
    rotateHintArrows(size)
      .map((a) => {
        const s: Pt = [c + r * Math.cos(a.from), c + r * Math.sin(a.from)]
        const e: Pt = [c + r * Math.cos(a.to), c + r * Math.sin(a.to)]
        const head = a.head.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')
        return (
          `<path d="M ${f(s[0])} ${f(s[1])} A ${r} ${r} 0 0 1 ${f(e[0])} ${f(e[1])}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>` +
          `<polygon points="${head}" fill="${color}" stroke="${headStroke}" stroke-width="${width - ROTATE_HINT_STROKE_PX}" stroke-linejoin="round"/>`
        )
      })
      .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${layer('#FFFFFF', 4, '#FFFFFF')}${layer(color, ROTATE_HINT_STROKE_PX + 0.5, color)}</svg>`
}

/** PC 회전 점 커서: 둥근 화살표(가운데가 기준점), SVG 커서를 못 쓰면 grab */
export const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg(THEME['select'] as string))}") 12 12, grab`
