// 처음 온 사람에게 보이는 그림(소유자 요청 2026-12-22): 물건이 놓인 텐트를 위에서 본 모습과 옆에서 본 모습.
// 찍어 둔 그림 파일이 아니라 앱의 계산(텐트 형태·사람 모형·옆면 보기)으로 그려, 앱의 모양이 바뀌면 같이 바뀝니다.
import { useId, type JSX } from 'react'
import { getTentHeights } from '../../app/derived'
import { outerRing, ringBBox, transformRing, worldRing } from '../../core/geom'
import { createLayout, type Item, type Layout, type PersonPose, type Pt } from '../../core/model'
import { itemFromPreset, makeItem } from '../../core/ops/items'
import { settlePeople } from '../../core/ops/people'
import { PERSON_PRESETS, personDetail } from '../../core/person'
import { sideView } from '../../core/sideView'
import { tentFromForm } from '../../core/tentForm'
import { SideFigure } from '../sideView/SideView'
import { colorCss, THEME } from '../theme'

export const HERO_TEXT = '내 매트와 의자가 텐트에 들어가는지 미리 확인하세요'

/** 그림에 쓰는 배치: 돔텐트에 매트 둘과 의자, 매트에 누운 사람과 의자에 앉은 사람 */
function sampleLayout(): Layout {
  const tent = { name: '예시', inners: [], ...tentFromForm({ kind: 'dome', corners: 4, w: 280, d: 210, h: 140 }) }
  const layout = createLayout(tent, { name: '예시' })
  const mat = (x: number, color: 'green' | 'blue') => makeItem({ name: '매트', category: 'MAT', shape: { kind: 'rect', w: 60, h: 183, radii: [6, 6, 6, 6] }, color, countsArea: true, height: 9 }, [x, 0])
  const chair = makeItem({ name: '의자', category: 'CHAIR', shape: { kind: 'rect', w: 52, h: 50, radii: [8, 8, 8, 8] }, color: 'brown', countsArea: true, height: 65 }, [0, -20])
  const person = (pose: PersonPose, at: Pt) => itemFromPreset(PERSON_PRESETS.find((p) => p.person?.pose === pose)!, at)
  layout.items = [mat(-75, 'green'), mat(75, 'blue'), chair, person('lie', [-75, 0]), person('sit', [0, -6])]
  settlePeople(layout)
  return layout
}

const points = (ring: readonly Pt[]) => ring.map(([x, y]) => `${String(x)},${String(y)}`).join(' ')

function TopItem(p: { item: Item }): JSX.Element {
  const { item } = p
  const css = colorCss(item.color)
  const faces = item.person === undefined ? [{ ring: worldRing(item), filled: true }] : personDetail(item.person).map((f) => ({ ring: transformRing(f.ring, item.x, item.y, item.rotation), filled: f.filled }))
  return (
    <g stroke={css.stroke} strokeWidth={1.2} strokeLinejoin="round">
      {faces.map((f, i) => (
        <polygon key={i} points={points(f.ring)} fill={f.filled ? css.fill : 'none'} />
      ))}
    </g>
  )
}

function TopFigure(p: { layout: Layout }): JSX.Element {
  const outer = outerRing(p.layout.tent)
  const b = ringBBox(outer)
  const pad = 8
  return (
    <svg role="img" aria-label="위에서 본 모습" viewBox={`${String(b.minX - pad)} ${String(b.minY - pad)} ${String(b.maxX - b.minX + pad * 2)} ${String(b.maxY - b.minY + pad * 2)}`} preserveAspectRatio="xMidYMid meet">
      <polygon points={points(outer)} fill={THEME['vest-fill']} stroke={THEME['tent-outline']} strokeWidth={2.5} strokeLinejoin="round" />
      {p.layout.items.map((it) => (
        <TopItem key={it.id} item={it} />
      ))}
    </svg>
  )
}

let sample: Layout | null = null

export function HeroPicture(): JSX.Element {
  const captionId = useId()
  sample ??= sampleLayout()
  return (
    <figure className="tf-hero" aria-labelledby={captionId}>
      <figcaption id={captionId} className="tf-hero__text">
        {HERO_TEXT}
      </figcaption>
      <div className="tf-hero__views">
        <div className="tf-hero__view">
          <TopFigure layout={sample} />
          <span>위에서 본 모습</span>
        </div>
        <div className="tf-hero__view">
          <SideFigure v={sideView(sample, getTentHeights(sample), 'right')} plain />
          <span>옆에서 본 모습</span>
        </div>
      </div>
    </figure>
  )
}
