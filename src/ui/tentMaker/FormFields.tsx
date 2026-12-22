// 텐트 형태의 숫자 칸(소유자 요청 2026-12-22): 모서리·폴대 수와 크기 몇 개만 넣으면 바닥과 폴대가 함께 바뀝니다.
// 더 자세한 편집은 [자세히 고치기](외곽을 고른 편집 칸)로 엽니다.
import { useEffect, useMemo, useRef, type JSX, type RefObject } from 'react'
import { useDoc, useStores, useUi } from '../../app/stores'
import { setMakerForm, showMakerForm } from '../../app/tentActions'
import { LIMITS } from '../../core/model'
import { FORM_CORNERS, maxSlope, tentFormOf, TUNNEL_POLES, type TentForm, type TentFormKind } from '../../core/tentForm'
import { NumberField } from '../fields/NumberField'
import { PoleViews } from '../tent/PoleViews'

export const FORM_TITLES: Readonly<Record<TentFormKind, string>> = { dome: '돔텐트', tipi: '티피텐트', tunnel: '터널텐트' }
const FORM_NOTES: Readonly<Record<TentFormKind, string>> = {
  dome: '마주 보는 모서리끼리 폴대를 이어 가운데서 교차해요',
  tipi: '가운데 기둥 하나로 세워요',
  tunnel: '나란한 폴대를 같은 간격으로 세워요',
}
/** 칸에 넣을 수 있는 가장 작은 크기·길이(cm) */
const SIZE_MIN = 10
const DEPTH_MIN = 20

/** 만들고 있는 텐트가 텐트 형태의 숫자 그대로면 그 숫자, 아니면(외곽이 아직 없거나 손으로 고침) null */
export function useMakerForm(): TentForm | null {
  const tent = useDoc((s) => s.layout.tent)
  const pending = useUi((s) => s.outerPending)
  return useMemo(() => (pending ? null : tentFormOf(tent)), [pending, tent])
}

/** 칸이 바뀌면(숫자 칸 ↔ 편집 칸, 다른 형태) 맨 위부터 보이게. 아래쪽 버튼을 누른 자리에 스크롤이 남지 않게 합니다. */
function useRevealTop<T extends HTMLElement>(key: string): RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [key])
  return ref
}

function Options<T extends number>(p: { label: string; unit: string; options: readonly T[]; value: number; onPick(n: T): void }): JSX.Element {
  return (
    <div className="tf-form__choice" role="group" aria-label={p.label}>
      <span className="tf-form__label" aria-hidden="true">
        {p.label}
      </span>
      <div className="tf-form__options">
        {p.options.map((n) => (
          <button key={n} type="button" aria-pressed={n === p.value} onClick={() => p.onPick(n)}>
            {`${String(n)}${p.unit}`}
          </button>
        ))}
      </div>
    </div>
  )
}

export function FormFields(p: { variant: 'panel' | 'sheet'; form: TentForm }): JSX.Element {
  const stores = useStores()
  const { form } = p
  const titleRef = useRevealTop<HTMLHeadingElement>(form.kind)
  const set = (f: TentForm) => setMakerForm(stores, f)
  const size = (label: string, value: number, onCommit: (v: number) => void, min = SIZE_MIN, max: number = LIMITS.length[1]) => (
    <NumberField label={label} unit="cm" value={value} targetId={`form-${form.kind}-${label}`} min={min} max={max} onCommit={(_id, v) => onCommit(v)} />
  )
  return (
    <section className="tf-form" data-variant={p.variant} aria-label={FORM_TITLES[form.kind]}>
      <h2 ref={titleRef} className="tf-form__title">{FORM_TITLES[form.kind]}</h2>
      <p className="tf-form__note">{FORM_NOTES[form.kind]}</p>
      {form.kind === 'tunnel' ? (
        <Options label="폴대 수" unit="개" options={TUNNEL_POLES} value={form.poles} onPick={(poles) => set({ ...form, poles })} />
      ) : (
        <Options label="모서리 수" unit="각" options={FORM_CORNERS} value={form.corners} onPick={(corners) => set({ ...form, corners })} />
      )}
      {form.kind === 'dome' && <p className="tf-form__note">{`폴대 ${String(form.corners / 2)}개`}</p>}
      <div className="tf-form__grid">
        {size('가로', form.w, (w) => set({ ...form, w }))}
        {form.kind === 'tunnel'
          ? size('길이', form.d, (d) => set({ ...form, d, slope: Math.min(form.slope, maxSlope(d)) }), DEPTH_MIN)
          : size('세로', form.d, (d) => set({ ...form, d }))}
        {size('높이', form.h, (h) => set({ ...form, h }))}
        {form.kind === 'tunnel' && size('앞뒤 경사', form.slope, (slope) => set({ ...form, slope }), 0, maxSlope(form.d))}
      </div>
      {form.kind === 'tunnel' && <p className="tf-form__note">앞뒤 경사는 맨 끝 폴대에서 바닥 끝까지의 거리예요. 0이면 앞뒤가 곧게 서요.</p>}
      <PoleViews />
      <button type="button" className="tf-btn" onClick={() => stores.ui.getState().selectTentTarget('outer')}>
        자세히 고치기
      </button>
    </section>
  )
}

/** 편집 칸 위의 돌아가는 버튼(텐트가 아직 형태의 숫자 그대로일 때만) */
export function FormReturn(p: { variant: 'panel' | 'sheet'; kind: TentFormKind }): JSX.Element {
  const stores = useStores()
  const ref = useRevealTop<HTMLDivElement>(p.kind)
  return (
    <div ref={ref} className="tf-form tf-form--return" data-variant={p.variant}>
      <button type="button" className="tf-btn" onClick={() => showMakerForm(stores)}>
        {`${FORM_TITLES[p.kind]} 숫자로 고치기`}
      </button>
    </div>
  )
}
