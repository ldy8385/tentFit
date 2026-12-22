// 처음 쓰는 사람용 따라 하기 안내(소유자 요청 2026-12-22). 설명 창 대신, 물건을 직접 놓고 옮겨 보면 다음 단계로 넘어갑니다.
// 저장된 배치가 없는 브라우저에서 첫 배치를 만들 때 한 번만 저절로 시작하고, 「사용법」에서 언제든 다시 시작합니다.
// 화면 상태(ui.guide)와 이 브라우저의 기억값만 쓰고 배치 문서·저장 형식은 건드리지 않습니다.
import type { Layout } from '../core/model'
import type { GuideStep } from '../store/ui'
import type { Stores } from './stores'

const KEY = 'tentfit.guide'
/** 끝까지 봤거나 [그만 보기]를 누름 */
const SEEN = 'seen'
const STEPS: readonly GuideStep[] = ['add', 'move', 'person', 'check', 'side', 'end']

function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    // 저장이 막힌 브라우저는 봤는지 기억할 수 없어, 볼 때마다 뜨지 않게 본 것으로 칩니다.
    return SEEN
  }
}

function write(value: string): void {
  try {
    localStorage.setItem(KEY, value)
  } catch {
    // 이번 화면에서만 씁니다.
  }
}

/** 이 브라우저에서 안내를 시작한 적도 닫은 적도 없음 */
export function guideUnseen(): boolean {
  return read() === null
}

/** 이어서 보일 단계(없으면 null) */
export function loadGuide(): GuideStep | null {
  const v = read()
  return STEPS.find((s) => s === v) ?? null
}

/** 다음에 여는 편집기에서 첫 단계부터 시작하게 둡니다(이미 본 브라우저면 그대로) */
export function armGuide(): void {
  if (guideUnseen()) write('add')
}

function setGuide(stores: Stores, step: GuideStep | null): void {
  write(step ?? SEEN)
  stores.ui.getState().patch({ guide: step })
}

export function startGuide(stores: Stores): void {
  setGuide(stores, 'add')
}

export function endGuide(stores: Stores): void {
  setGuide(stores, null)
}

/** 이 텐트에서 보일 단계(끝 인사 빼고). 폴대가 없으면 옆면에 텐트 모양이 나오지 않아 옆면 단계를 뺍니다. */
export function guideSteps(layout: Layout): GuideStep[] {
  const hasPoles = (layout.tent.poles?.length ?? 0) > 0
  return STEPS.filter((s) => s !== 'end' && (s !== 'side' || hasPoles))
}

/** 매트나 의자 위에 올라간 사람이 있음(core/ops/people) */
function someoneUp(layout: Layout): boolean {
  return layout.items.some((it) => it.person?.lift !== undefined || it.person?.seat !== undefined)
}

export function nextGuideStep(stores: Stores): void {
  const now = stores.ui.getState().guide
  if (now === null) return
  const { layout } = stores.doc.getState()
  const steps = guideSteps(layout)
  const lookingAtSide = (stores.ui.getState().sideView?.face ?? null) !== null
  // 이미 해낸 단계는 건너뜀
  const left = now === 'end' ? [] : steps.slice(steps.indexOf(now) + 1)
  setGuide(stores, left.find((s) => !(s === 'side' && lookingAtSide) && !(s === 'person' && someoneUp(layout))) ?? 'end')
}

function placesOf(layout: Layout): Map<string, string> {
  return new Map(layout.items.map((it) => [it.id, `${String(it.x)},${String(it.y)},${String(it.rotation)}`]))
}

/** 사용자가 실제로 해내면 다음 단계로 넘깁니다(편집기가 열려 있는 동안). 반환 = 그만 지켜보기 */
export function watchGuide(stores: Stores): () => void {
  let places = placesOf(stores.doc.getState().layout)
  const offUi = stores.ui.subscribe((s, prev) => {
    if (s.guide !== prev.guide) places = placesOf(stores.doc.getState().layout)
    if (s.guide === 'side' && (s.sideView?.face ?? null) !== null) nextGuideStep(stores)
  })
  const offDoc = stores.doc.subscribe((s, prev) => {
    const step = stores.ui.getState().guide
    if (step === 'add' && s.layout.items.length > prev.layout.items.length) nextGuideStep(stores)
    if (step === 'person' && someoneUp(s.layout)) nextGuideStep(stores)
    if (step !== 'move' || s.inGesture) return
    const now = placesOf(s.layout)
    if (now.size === 0 && prev.layout.items.length > 0) startGuide(stores)
    else if ([...now].some(([id, at]) => places.has(id) && places.get(id) !== at)) nextGuideStep(stores)
    else places = now // 이 단계에서 새로 놓은 물건도 옮기면 알아보게
  })
  return () => {
    offUi()
    offDoc()
  }
}
