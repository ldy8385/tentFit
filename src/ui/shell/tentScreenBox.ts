// 텐트 외곽 상자의 화면 자리(캔버스 컨테이너 기준 px). 옆면 보기 화살표가 텐트 둘레에 붙을 때 씁니다.
// 순수 함수만 둡니다(React·DOM 없음).
import { outerRing, ringBBox } from '../../core/geom'
import type { Tent } from '../../core/model'
import { worldToScreen, type View } from '../../view/viewport'

export type ScreenBox = { left: number; top: number; right: number; bottom: number }

export function tentScreenBox(tent: Tent, view: View): ScreenBox {
  const b = ringBBox(outerRing(tent))
  const [left, top] = worldToScreen(view, [b.minX, b.minY])
  const [right, bottom] = worldToScreen(view, [b.maxX, b.maxY])
  return { left, top, right, bottom }
}
