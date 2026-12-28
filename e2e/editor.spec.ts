// PC(1440×900, 마우스) 편집기 흐름. playwright.config.ts의 desktop 프로젝트만 이 파일을 돌립니다.
import { chromium, expect, test, type Page } from '@playwright/test'
import { SCHEMA_VERSION, type Item } from '../src/core/model'
import { computeStats } from '../src/core/stats'
import { ROTATE_CURSOR, ROTATE_HINT_RADIUS_PX, rotateHintArrows } from '../src/view/canvas/rotateHint'
import { ANCHOR_SIZE_PX } from '../src/view/canvas/transformerConfig'
import {
  BOX_ITEM,
  createItem,
  darkestAround,
  dragBetween,
  dragItemTo,
  getDoc,
  getUi,
  nextFrames,
  openEditorWith,
  textInset,
  waitReady,
  statRowPattern,
  MAT_ITEM,
  setSnap,
  STOOL_ITEM,
  worldToClient,
  type ClientPt,
  type NewItemSpec,
} from './helpers'

/** 시험용 매트 이름(새 도형으로 만듦, 200×60) */
const MAT = MAT_ITEM.name

// 빈 앱 → 고르기 화면 → '터널 4인 예시' 카드 → 편집기(스펙 §4.7). 아래 좌표는 터널 4인(620×320)을 가정합니다.
test.beforeEach(async ({ page }) => {
  await openEditorWith(page)
})

const library = (page: Page) => page.getByRole('complementary', { name: '라이브러리' })
const properties = (page: Page) => page.getByTestId('properties-panel')
const areaSummary = (page: Page) => page.getByRole('region', { name: '면적 현황' })

/** 물건을 만들어 놓습니다(기본은 매트 200×60). 예시 프리셋을 뺀 뒤로는 「새 도형 만들기」를 씁니다. */
async function addMatFromLibrary(page: Page, spec: NewItemSpec = MAT_ITEM): Promise<Item> {
  return createItem(page, spec)
}

async function itemById(page: Page, id: string): Promise<Item | undefined> {
  return (await getDoc(page)).layout.items.find((i) => i.id === id)
}

/** 지금 문서로 계산한 이너 전체·전실 전체 점유율이 면적 현황에 보일 때까지 기다립니다. */
async function expectAreaSummaryMatchesDoc(page: Page): Promise<void> {
  const stats = computeStats((await getDoc(page)).layout)
  await expect(areaSummary(page)).toContainText(statRowPattern(stats.totalInner))
  await expect(areaSummary(page)).toContainText(statRowPattern(stats.totalFloor))
}

test('고르기 화면에서 텐트를 고르면 새 배치를 만들어 편집 화면으로 가고 그 텐트를 그린다', async ({ page }) => {
  const doc = await getDoc(page)
  expect(page.url()).toMatch(new RegExp(`#/edit/${doc.layout.id}$`))
  expect(doc.layout.tent.name).toBe('터널 4인 예시')
  expect(doc.layout.name).toBe('터널 4인 예시 배치')
  expect(doc.layout.items).toHaveLength(0)
  expect(doc.canUndo).toBe(false)

  // 터널 4인 예시: 외곽 rect 620×320 @원점 → 왼쪽 벽 x = −310, 위쪽 벽 y = −160
  expect(await darkestAround(page, await worldToClient(page, -310, 55))).toBeLessThan(120)
  expect(await darkestAround(page, await worldToClient(page, 205, -160))).toBeLessThan(120)
  // 위쪽 벽에서 55cm 바깥에는 텐트 선이 없다(밝은 격자뿐)
  expect(await darkestAround(page, await worldToClient(page, 205, -215))).toBeGreaterThan(160)
})

test('새 도형으로 만들면 물건이 추가·선택되고 속성 패널과 면적 현황이 따라 바뀐다', async ({ page }) => {
  const empty = computeStats((await getDoc(page)).layout)
  expect(empty.totalFloor.percent).toBe(0)
  await expectAreaSummaryMatchesDoc(page)

  const item = await addMatFromLibrary(page)
  expect(item.name).toBe(MAT)
  expect(item.shape).toEqual({ kind: 'rect', w: 200, h: 60 })
  expect((await getUi(page)).selection).toEqual([item.id])
  await expect(properties(page).getByLabel('이름', { exact: true })).toHaveValue(MAT)

  // 텐트 아래쪽 바깥에 놓여 아직 면적에 들어가지 않고 경고도 없음(소유자 요청 2026-12-28)
  await expect(page.getByText('텐트 밖에 둔 물건 1개')).toBeVisible()
  const waiting = computeStats((await getDoc(page)).layout)
  expect([waiting.totalFloor.percent, waiting.totalInner.percent, waiting.warningCount]).toEqual([0, 0, 0])
  await dragItemTo(page, item.id, 0, 0)
  await expect(page.getByText('텐트 밖에 둔 물건 1개')).toHaveCount(0)
  const added = computeStats((await getDoc(page)).layout)
  expect(added.totalFloor.percent).toBeGreaterThan(0)
  await expectAreaSummaryMatchesDoc(page)

  // 배치 모드는 이동·회전만(2026-10-15): 크기는 읽기 전용, 바꾸려면 [모양 편집]
  await expect(properties(page).getByTestId('item-size')).toHaveText('200×60 cm')
  await expect(properties(page).getByLabel('가로', { exact: true })).toHaveCount(0)
  await expectAreaSummaryMatchesDoc(page)
})

test('물건을 끌면 위치가 바뀌고 Ctrl+Z 한 번으로 제자리에 돌아온다', async ({ page }) => {
  const item = await addMatFromLibrary(page)
  await setSnap(page, false) // 끈 거리를 그대로 보려고 자석 맞춤은 끔
  const { zoom } = (await getUi(page)).view
  const from = await worldToClient(page, item.x, item.y)

  await dragBetween(page, from, { x: from.x + 80, y: from.y + 40 })
  await expect.poll(async () => (await itemById(page, item.id))?.x).not.toBe(item.x)
  const moved = await itemById(page, item.id)
  expect(Math.abs((moved?.x ?? 0) - item.x - 80 / zoom)).toBeLessThan(1)
  expect(Math.abs((moved?.y ?? 0) - item.y - 40 / zoom)).toBeLessThan(1)
  expect((await getDoc(page)).inGesture).toBe(false)

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => {
    const back = await itemById(page, item.id)
    return [back?.x, back?.y]
  }).toEqual([item.x, item.y])
  expect((await getDoc(page)).layout.items).toHaveLength(1)
})

test('Delete로 지우고 Ctrl+Z로 되살린다', async ({ page }) => {
  const item = await addMatFromLibrary(page)
  const at = await worldToClient(page, item.x, item.y)
  // 캔버스에서 눌러 선택한다(입력칸에 남은 포커스도 이때 풀린다, 스펙 §4.2)
  await page.mouse.click(at.x, at.y)
  await expect.poll(async () => (await getUi(page)).selection).toEqual([item.id])

  await page.keyboard.press('Delete')
  await expect.poll(async () => (await getDoc(page)).layout.items.length).toBe(0)
  expect((await getUi(page)).selection).toEqual([])

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await getDoc(page)).layout.items.map((i) => i.id)).toEqual([item.id])
  expect(await itemById(page, item.id)).toEqual(item)
})

test('Ctrl+휠은 포인터 아래 점을 고정한 채 확대하고, 그냥 휠은 화면을 옮긴다', async ({ page }) => {
  const item = await addMatFromLibrary(page)
  const anchor = await worldToClient(page, item.x, item.y)
  const before = (await getUi(page)).view

  await page.mouse.move(anchor.x, anchor.y)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -200)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await getUi(page)).view.zoom).toBeGreaterThan(before.zoom)
  const after = await worldToClient(page, item.x, item.y)
  expect(Math.abs(after.x - anchor.x)).toBeLessThan(1)
  expect(Math.abs(after.y - anchor.y)).toBeLessThan(1)

  const zoomed = (await getUi(page)).view
  await page.mouse.wheel(0, 120)
  await expect.poll(async () => (await getUi(page)).view.panY).not.toBe(zoomed.panY)
  expect((await getUi(page)).view.zoom).toBe(zoomed.zoom)
  // 화면 조작은 문서를 바꾸지 않는다
  expect((await getDoc(page)).layout.items).toEqual([item])
})

// ── 최종 리뷰 회귀(2026-10-08) ────────────────────────────────────────────

/** at에서 Ctrl+휠로 배율이 maxZoom 이하가 될 때까지 줄이고, 줄인 배율을 돌려줍니다(at 아래 점은 고정). */
async function zoomOutTo(page: Page, at: ClientPt, maxZoom: number): Promise<number> {
  await page.mouse.move(at.x, at.y)
  for (let i = 0; i < 60 && (await getUi(page)).view.zoom > maxZoom; i++) {
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, 40)
    await page.keyboard.up('Control')
    await nextFrames(page, 1)
  }
  await nextFrames(page, 3)
  const { zoom } = (await getUi(page)).view
  expect(zoom).toBeLessThanOrEqual(maxZoom)
  return zoom
}

for (const spec of [BOX_ITEM, STOOL_ITEM]) {
  test(`리뷰 회귀: 축소해서 작아진 ${spec.name}도 몸통을 끌면 크기가 아니라 위치가 바뀐다`, async ({ page }) => {
    const item = await addMatFromLibrary(page, spec)
    await setSnap(page, false)
    // 배율 0.6이면 수납 박스 30×21px, 원형 스툴 지름 21px(핸들 잡는 영역 24px에 몸통이 덮이던 크기)
    const zoom = await zoomOutTo(page, await worldToClient(page, item.x, item.y), 0.6)
    const from = await worldToClient(page, item.x, item.y)
    await dragBetween(page, from, { x: from.x + 60, y: from.y })
    await expect.poll(async () => (await itemById(page, item.id))?.x).not.toBe(item.x)
    const moved = (await itemById(page, item.id))!
    expect(moved.shape).toEqual(item.shape)
    expect(Math.abs(moved.x - item.x - 60 / zoom)).toBeLessThan(1)
    expect(Math.abs(moved.y - item.y)).toBeLessThan(1)
  })
}

test('배치 모드는 이동·회전만(2026-10-15): 가장자리를 끌어도 크기는 그대로 옮겨지고, 두 번 누르면 모양 편집', async ({ page }) => {
  const item = await addMatFromLibrary(page)
  const right = await worldToClient(page, item.x + 95, item.y)
  await dragBetween(page, right, { x: right.x + 40, y: right.y })
  await expect.poll(async () => (await itemById(page, item.id))?.x).not.toBe(item.x)
  expect((await itemById(page, item.id))!.shape).toEqual(item.shape)
  const at = await worldToClient(page, (await itemById(page, item.id))!.x, item.y)
  await page.mouse.click(at.x, at.y)
  await page.mouse.click(at.x, at.y)
  await expect(page.getByTestId('tent-maker').getByRole('heading', { name: '모양 편집' })).toBeVisible()
})

test('회전 손잡이 안내(2026-11-13): 회전 점 양옆에 둥근 화살표가 선택 색으로 그려지고, 마우스를 올리면 회전 커서', async ({ page }) => {
  await addMatFromLibrary(page)
  await nextFrames(page)
  const arrows = rotateHintArrows(ANCHOR_SIZE_PX)
  const c = ANCHOR_SIZE_PX / 2
  const at = (angle: number): [number, number] => [c + ROTATE_HINT_RADIUS_PX * Math.cos(angle), c + ROTATE_HINT_RADIUS_PX * Math.sin(angle)]
  // 화살표 호의 가운데 자리 2곳 + 화살표 사이 빈자리 2곳(회전 점 로컬 좌표)마다 Transformer 층 캔버스 3×3에서 가장 파란 정도(파랑 − 빨강)
  const probe = await page.evaluate(
    ({ samples }) => {
      type Node = {
        getAbsoluteTransform(): { point(p: { x: number; y: number }): { x: number; y: number } }
        getLayer(): { getCanvas(): { getPixelRatio(): number; _canvas: HTMLCanvasElement } }
      }
      const stage = (window as unknown as { Konva: { stages: { findOne(s: string): Node | undefined; container(): HTMLElement }[] } }).Konva.stages[0]!
      const r = stage.findOne('.rotater')
      if (r === undefined) return null
      const canvas = r.getLayer().getCanvas()
      const ratio = canvas.getPixelRatio()
      const ctx = canvas._canvas.getContext('2d')!
      const center = r.getAbsoluteTransform().point({ x: 6, y: 6 })
      const blues = samples.map(([x, y]) => {
        const p = r.getAbsoluteTransform().point({ x, y })
        const d = ctx.getImageData(Math.round(p.x * ratio) - 1, Math.round(p.y * ratio) - 1, 3, 3).data
        let best = 0
        for (let i = 0; i < d.length; i += 4) if ((d[i + 3] as number) > 0) best = Math.max(best, (d[i + 2] as number) - (d[i] as number))
        return best
      })
      const rect = stage.container().getBoundingClientRect()
      return { blues, center: { x: rect.left + center.x, y: rect.top + center.y } }
    },
    { samples: [...arrows.map((a) => at((a.from + a.to) / 2)), ...arrows.map((a) => at(a.to + Math.PI / 4))] },
  )
  expect(probe).not.toBeNull()
  const [arrow1, arrow2, gap1, gap2] = probe!.blues
  expect(arrow1).toBeGreaterThan(100)
  expect(arrow2).toBeGreaterThan(100)
  expect(gap1).toBeLessThan(30)
  expect(gap2).toBeLessThan(30)
  await page.mouse.move(probe!.center.x, probe!.center.y)
  await expect
    .poll(() => page.evaluate(() => (document.querySelector('.konvajs-content') as HTMLElement).style.cursor))
    .toBe(ROTATE_CURSOR)
})

test('리뷰 회귀: 새 도형 폼의 입력칸·스위치·select에서 Enter를 눌러도 물건이 생기지 않고, 입력칸은 다음 칸으로 간다', async ({ page }) => {
  await library(page).getByRole('button', { name: '+ 새 도형' }).click()
  const form = page.getByRole('form', { name: '새 도형 만들기' })
  await form.getByLabel('이름').fill('접이식 테이블')
  await form.getByLabel('이름').press('Enter')
  await expect(form.getByLabel('가로')).toBeFocused()
  await form.getByLabel('세로').press('Enter')
  await expect(form.getByLabel('세로')).not.toBeFocused()
  // 재검증: 스위치·select에 포커스가 있을 때의 Enter도 제출하지 않습니다.
  await form.getByRole('switch', { name: '점유 면적에 포함' }).press('Enter')
  await form.getByLabel('카테고리').press('Enter')
  await nextFrames(page)
  expect((await getDoc(page)).layout.items).toEqual([])
  await expect(form).toBeVisible()
})

// ── 도형 위 치수·모서리·물건 그리기·배경 이미지·프리셋 저장(소유자 요청 2026-10-14) ──────────────

type ExtraUi = { keepRatio: boolean; backdrop: { x: number; y: number; w: number; opacity: number; adjusting: boolean } | null }

test.describe('도형 도구(2026-10-14)', () => {
  test('[모양 편집] 화면 캔버스 숫자: 가로를 눌러 고치면 비율 유지로 전체 배율, 모서리 둥글기 → R 숫자, 끄면 그 축만, 적용하면 물건에', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM)
    await expect(page.getByTestId('dim-overlay')).toHaveCount(0) // 배치 모드에는 없음
    await page.getByTestId('properties-panel').getByRole('button', { name: '모양 편집' }).click()
    const maker = page.getByTestId('tent-maker')
    const dims = maker.getByTestId('dim-overlay')
    await dims.getByRole('button', { name: /^가로 200cm/ }).click()
    await dims.getByRole('textbox', { name: '가로', exact: true }).fill('300')
    await page.keyboard.press('Enter')
    await expect(dims.getByRole('button', { name: /^세로 90cm/ })).toBeVisible()

    const props = maker.getByTestId('tent-editor')
    await props.getByLabel('모서리 둥글기', { exact: true }).fill('5')
    await props.getByLabel('모서리 둥글기', { exact: true }).press('Enter')
    await expect(dims.locator('[data-kind="radius"]')).toHaveCount(4)

    await dims.getByRole('button', { name: /^세로 90cm/ }).click()
    await dims.getByRole('switch', { name: '비율 유지' }).uncheck()
    await dims.getByRole('textbox', { name: '세로', exact: true }).fill('120')
    await page.keyboard.press('Enter')
    await expect(dims.getByRole('button', { name: /^세로 120cm/ })).toBeVisible()
    await maker.getByRole('button', { name: '이 모양으로 적용' }).click()
    await expect(maker).toHaveCount(0)
    await expect
      .poll(async () => (await getDoc(page)).layout.items.find((it) => it.id === item.id)?.shape)
      .toEqual({ kind: 'rect', w: 300, h: 120, radii: [5, 5, 5, 5] })
  })

  test('[그려서 만들기] → 예시 사각형(190×60) → [캔버스에 추가] = 새 매트, [모양 편집]으로 다시 열기·높이 고치기', async ({ page }) => {
    const before = (await getDoc(page)).layout.items.length
    await page.getByRole('button', { name: '그려서 만들기' }).click()
    const maker = page.getByTestId('tent-maker')
    await expect(maker.getByRole('heading', { name: '물건 그리기' })).toBeVisible()
    await maker.getByTestId('maker-shape-tools').getByRole('button', { name: '사각형', exact: true }).click()
    await maker.getByRole('button', { name: '캔버스에 추가' }).click()
    await expect(maker).toHaveCount(0)
    await expect.poll(async () => (await getDoc(page)).layout.items.length).toBe(before + 1)
    const made = (await getDoc(page)).layout.items.at(-1)!
    expect(made).toMatchObject({ name: '새 매트', category: 'MAT', shape: { kind: 'rect', w: 190, h: 60 } })
    expect((await getUi(page)).selection).toEqual([made.id])

    await page.getByTestId('properties-panel').getByRole('button', { name: '모양 편집' }).click()
    await expect(page.getByTestId('tent-maker').getByRole('heading', { name: '모양 편집' })).toBeVisible()
    await page.getByTestId('tent-maker').getByRole('button', { name: '취소', exact: true }).click()
    await expect(page.getByTestId('tent-maker')).toHaveCount(0)

    // 높이(옆면 보기, 2026-12-21): 매트 기본 9, 모양 편집 화면과 배치 화면 속성 칸(소유자 요청 2026-12-21) 둘 다에서 고침
    const props = page.getByTestId('properties-panel')
    const propHeight = props.getByLabel('높이', { exact: true })
    await expect(propHeight).toHaveValue('9')
    await props.getByRole('button', { name: '모양 편집' }).click()
    const edit = page.getByTestId('tent-maker')
    const heightField = edit.getByLabel('높이', { exact: true })
    await expect(heightField).toHaveValue('9')
    await heightField.fill('35')
    await heightField.press('Enter')
    await edit.getByRole('button', { name: '이 모양으로 적용' }).click()
    await expect(edit).toHaveCount(0)
    await expect(propHeight).toHaveValue('35')
    expect((await getDoc(page)).layout.items.find((it) => it.id === made.id)?.height).toBe(35)
    await propHeight.fill('48')
    await propHeight.press('Enter')
    await expect.poll(async () => (await getDoc(page)).layout.items.find((it) => it.id === made.id)?.height).toBe(48)
  })

  test('사람 모형(소유자 요청 2026-12-22): 라이브러리 「사람」에서 놓고, 키를 넣으면 크기·높이가 바뀌고, 다시 열어도 그대로', async ({ page }) => {
    await library(page).getByRole('group', { name: '카테고리' }).getByRole('button', { name: '사람', exact: true }).click()
    await expect(library(page).getByRole('list').getByRole('button')).toHaveText([/누운 사람.*키 170cm/s, /앉은 사람.*키 170cm/s, /일어선 사람.*키 170cm/s])
    await library(page).getByRole('button', { name: '앉은 사람 추가' }).click()
    const made = (await getDoc(page)).layout.items.at(-1)!
    expect(made).toMatchObject({ name: '앉은 사람', category: 'PERSON', person: { pose: 'sit', stature: 170 }, countsArea: false })

    const props = properties(page)
    await expect(props.getByTestId('item-size')).toHaveText('82.2×53.7 cm · 높이 92.5 cm')
    await expect(props.getByRole('button', { name: '모양 편집' })).toHaveCount(0)
    const stature = props.getByLabel('키', { exact: true })
    await stature.fill('185')
    await stature.press('Enter')
    await expect(props.getByTestId('item-size')).toHaveText(/높이 100\.6 cm/)
    const saved = async () => (await getDoc(page)).layout.items.find((it) => it.id === made.id)
    expect(await saved()).toMatchObject({ x: made.x, y: made.y, person: { pose: 'sit', stature: 185 }, height: 100.6 })

    // 두 번 눌러도 모양 편집 화면은 열리지 않음(키로만 바꿈)
    const at = await worldToClient(page, made.x, made.y)
    await page.mouse.dblclick(at.x, at.y)
    await nextFrames(page)
    await expect(page.getByTestId('tent-maker')).toHaveCount(0)
    expect((await getUi(page)).selection).toEqual([made.id])

    // 옆면 보기에는 상자 대신 몸 윤곽(텐트에 넣은 뒤)
    await dragItemTo(page, made.id, 0, 0)
    await page.getByRole('button', { name: '옆면 보기', exact: true }).click()
    await page.getByRole('button', { name: '앞에서 보기' }).click()
    await expect(page.getByTestId('side-view-panel').locator(`path[data-part="item"][data-id="${made.id}"]`)).toHaveCount(1)

    await page.waitForTimeout(1300) // 배치 자동 저장
    await page.reload()
    await expect.poll(async () => (await saved())?.person).toEqual({ pose: 'sit', stature: 185 })
  })

  test('라이브러리 구분 「야전침대」·「난로」(소유자 요청 2026-12-22): 그 물건만 보이고, 야전침대 위 사람은 침대 높이만큼 올라감', async ({ page }) => {
    await setSnap(page, false)
    const chips = library(page).getByRole('group', { name: '카테고리' })
    const rows = library(page).getByRole('list').getByRole('button')
    await chips.getByRole('button', { name: '난로', exact: true }).click()
    await expect(rows.first()).toHaveText(/(Toyotomi|Paseco|Shinil) · /)
    for (const text of await rows.allTextContents()) expect(text).toMatch(/(Toyotomi|Paseco|Shinil) · /)
    await rows.filter({ hasText: 'KS-67H' }).click()
    await expect(properties(page).getByLabel('카테고리')).toHaveValue('STOVE')

    await chips.getByRole('button', { name: '야전침대', exact: true }).click()
    await expect(rows.first()).toHaveText(/Cot .*Helinox · /s)
    await rows.filter({ hasText: 'High Cot One Home' }).click()
    const cot = (await getDoc(page)).layout.items.at(-1)!
    await dragBetween(page, await worldToClient(page, cot.x, cot.y), await worldToClient(page, -150, 0))
    await chips.getByRole('button', { name: '사람', exact: true }).click()
    await rows.filter({ hasText: '누운 사람' }).click()
    const lying = (await getDoc(page)).layout.items.at(-1)!
    await dragBetween(page, await worldToClient(page, lying.x, lying.y), await worldToClient(page, -150, 5))
    await expect(properties(page).getByTestId('item-rest')).toHaveText('야전침대 위 +38 cm')
  })

  test('사람을 매트·의자 위에(소유자 요청 2026-12-22): 끌어 놓으면 매트 두께만큼 올라가고 의자에는 앉으며, 돌려도 앉은 자리 그대로, 실행 취소로 돌아옴', async ({ page }) => {
    await setSnap(page, false)
    const add = async (category: string, name: string): Promise<Item> => {
      await library(page).getByRole('group', { name: '카테고리' }).getByRole('button', { name: category, exact: true }).click()
      await library(page).getByRole('button', { name: `${name} 추가`, exact: true }).click()
      return (await getDoc(page)).layout.items.at(-1)!
    }
    const dragTo = async (it: Item, x: number, y: number) => {
      const now = (await itemById(page, it.id))!
      await dragBetween(page, await worldToClient(page, now.x, now.y), await worldToClient(page, x, y))
      await nextFrames(page)
    }
    const props = properties(page)
    const mat = await add('매트', 'Eclipse All-Season Regular')
    await dragTo(mat, -150, 0)
    const lying = await add('사람', '누운 사람')
    await expect(props.getByTestId('item-rest')).toHaveCount(0)
    await dragTo(lying, -150, 5)
    await expect(props.getByTestId('item-rest')).toHaveText('매트 위 +10.2 cm')
    await expect(props.getByTestId('item-size')).toHaveText(/높이 34 cm/)
    await page.getByRole('button', { name: '실행 취소' }).click()
    expect((await itemById(page, lying.id))!.person).toEqual({ pose: 'lie', stature: 170 })

    const chair = await add('의자', 'Chair One')
    await expect(props.getByLabel('앉는 면 높이')).toHaveValue('22.5')
    await dragTo(chair, 120, 0)
    const sitting = await add('사람', '앉은 사람')
    await dragTo(sitting, 120, 10)
    await expect(props.getByTestId('item-rest')).toHaveText('의자에 앉음 · 앉는 면 22.5 cm')
    await expect(props.getByTestId('item-size')).toHaveText(/높이 115 cm/)
    const seated = (await itemById(page, sitting.id))!
    // 회전 손잡이로 반 바퀴: 앉은 자리(원점 = 엉덩이)가 움직이지 않고 계속 앉아 있음
    const from = await page.evaluate((size) => {
      type N = { getAbsoluteTransform(): { point(p: { x: number; y: number }): { x: number; y: number } } }
      const stage = (window as unknown as { Konva: { stages: { findOne(s: string): N | undefined; container(): HTMLElement }[] } }).Konva.stages[0]!
      const rect = stage.container().getBoundingClientRect()
      const h = stage.findOne('.rotater')!.getAbsoluteTransform().point({ x: size / 2, y: size / 2 })
      return { x: rect.left + h.x, y: rect.top + h.y }
    }, ANCHOR_SIZE_PX)
    const hip = await worldToClient(page, seated.x, seated.y)
    const radius = Math.hypot(from.x - hip.x, from.y - hip.y)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let i = 1; i <= 40; i++) {
      const a = (Math.PI * Math.min(i, 36)) / 36
      await page.mouse.move(hip.x + radius * Math.sin(a) + (i % 2) * 0.5, hip.y - radius * Math.cos(a))
    }
    await page.mouse.up()
    await nextFrames(page)
    const turned = (await itemById(page, sitting.id))!
    expect(Math.abs(turned.rotation - 180)).toBeLessThan(4)
    expect(turned).toMatchObject({ x: seated.x, y: seated.y, person: { pose: 'sit', stature: 170, seat: 22.5 } })

    // 의자를 옮기면 사람은 남아 다시 가부좌
    const corner = await worldToClient(page, 143, 22) // 몸에 가리지 않은 의자 모서리
    await dragBetween(page, corner, await worldToClient(page, 143, 110))
    await expect.poll(async () => (await itemById(page, sitting.id))!.person).toEqual({ pose: 'sit', stature: 170 })
  })

  test('배경 이미지: 깔고 투명도·맞추기(끌기 = 이미지 이동, 화면은 그대로)·빼기', async ({ page }) => {
    // 2×1 PNG
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mNk+M9QzwAEjDAGACCDAv8cI7IoAAAAAElFTkSuQmCC', 'base64')
    await page.getByTestId('backdrop-file').setInputFiles({ name: 'mat.png', mimeType: 'image/png', buffer: png })
    await expect.poll(async () => ((await getUi(page)) as unknown as ExtraUi).backdrop?.opacity).toBe(0.5)
    await page.getByRole('slider', { name: '투명도' }).fill('30')
    await page.getByRole('button', { name: '위치·크기 맞추기' }).click()
    const ui0 = (await getUi(page)) as unknown as ExtraUi & { view: unknown }
    const a = await worldToClient(page, 0, 0)
    await dragBetween(page, a, { x: a.x + 50, y: a.y })
    const ui1 = (await getUi(page)) as unknown as ExtraUi & { view: unknown }
    expect(ui1.view).toEqual(ui0.view)
    expect(ui1.backdrop!.x).toBeGreaterThan(ui0.backdrop!.x + 10)
    expect(ui1.backdrop!.opacity).toBe(0.3)
    await page.getByRole('button', { name: '완료' }).click()
    await page.getByRole('button', { name: '빼기' }).click()
    await expect.poll(async () => ((await getUi(page)) as unknown as ExtraUi).backdrop).toBeNull()
  })

  test('로컬 [프리셋으로 저장]: 제조사·이름으로 보내고 라이브러리·제조사 필터에 바로 보임', async ({ page }) => {
    let sent: unknown = null
    await page.route('**/__tentfit/item-presets', async (route) => {
      sent = route.request().postDataJSON()
      await route.fulfill({ json: { ok: true } })
    })
    await createItem(page, MAT_ITEM)
    const form = page.getByTestId('save-preset')
    await form.getByLabel('제조사').fill('써머레스트')
    await form.getByLabel('프리셋 이름').fill('네오에어 R')
    await form.getByRole('button', { name: '프리셋으로 저장' }).click()
    await expect.poll(() => sent).toMatchObject({ preset: { name: '네오에어 R', brand: '써머레스트', shape: { kind: 'rect', w: 200, h: 60 } } })
    const firstId = (sent as { preset: { id: string } }).preset.id
    // 저장한 프리셋에서 온 물건: [프리셋 고치기]는 같은 id, [새 프리셋으로 저장]은 새 id
    await form.getByRole('button', { name: '프리셋 고치기' }).click()
    await expect.poll(() => (sent as { preset: { id: string } }).preset.id).toBe(firstId)
    sent = null
    await form.getByLabel('프리셋 이름').fill('네오에어 R 라지')
    await form.getByRole('button', { name: '새 프리셋으로 저장' }).click()
    await expect.poll(() => (sent as { preset: { id: string } } | null)?.preset.id ?? firstId).not.toBe(firstId)
    const lib = page.getByRole('complementary', { name: '라이브러리' })
    await expect(lib.getByText('네오에어 R', { exact: true })).toBeVisible()
    await expect(lib.getByText('네오에어 R 라지', { exact: true })).toBeVisible()
    await expect(lib.getByLabel('제조사')).toBeVisible()
  })
})

// ── 브라우저 저장(Plan 7, 2026-10-15) ──────────────────────────────

test.describe('브라우저 저장', () => {
  test('배치는 자동 저장돼 새로고침해도 그대로 열리고, 내 텐트는 고르기 화면에 남음', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM)
    const layoutId = (await getDoc(page)).layout.id
    await page.getByRole('radio', { name: '텐트 편집', exact: true }).click()
    await page.getByRole('button', { name: '내 텐트로 저장' }).click()
    await page.waitForTimeout(1300) // 1초 뒤 저장
    await page.reload()
    await expect.poll(async () => (await getDoc(page)).layout.id).toBe(layoutId)
    expect((await getDoc(page)).layout.items.map((it) => it.id)).toEqual([item.id])
    await page.goto('/#/pick')
    const mine = page.locator('[data-section="mine"]')
    await expect(mine.getByRole('heading', { name: '내 텐트' })).toBeVisible()
    await expect(mine.getByRole('button', { name: /지우기$/ })).toHaveCount(1)
  })

  test('탭 두 개에서 각각 [내 텐트로 저장]해도 둘 다 남는다(먼저 저장한 탭 것을 덮지 않음, 전체 점검 2026-11-30)', async ({ page, context }) => {
    await page.waitForTimeout(1300) // 배치 자동 저장 → 두 번째 탭이 같은 배치를 엶
    const page2 = await context.newPage()
    await page2.goto(page.url())
    await waitReady(page2)
    // 두 탭 모두 내 텐트가 비어 있을 때 연 상태에서 차례로 저장
    for (const p of [page, page2]) {
      await p.getByRole('radio', { name: '텐트 편집', exact: true }).click()
      await p.getByRole('button', { name: '내 텐트로 저장' }).click()
      await expect(p.getByText(/내 텐트에 「.+」로 저장했어요/)).toBeVisible()
    }
    await page2.close()
    await page.goto('/#/pick')
    await page.reload()
    await expect(page.locator('[data-section="mine"]').getByRole('button', { name: /지우기$/ })).toHaveCount(2)
  })

  test('더 새 버전이 저장한 배치는 지우지 않고 알리며, 읽을 수 있게 되면 다시 열린다(전체 점검 2026-11-30)', async ({ page }) => {
    await page.waitForTimeout(1300) // 배치 자동 저장
    const { id, name } = (await getDoc(page)).layout
    /** 저장소에 있는 그 배치의 schemaVersion을 바꾸고(null이면 그대로) 지금 저장소의 키를 돌려줌 */
    const setVersion = (version: number | null) =>
      page.evaluate(
        async ([key, v]) => {
          const req = <T,>(r: IDBRequest<T>) =>
            new Promise<T>((res, rej) => {
              r.onsuccess = () => res(r.result)
              r.onerror = () => rej(r.error)
            })
          const db = await req(indexedDB.open('tentfit', 1))
          const store = db.transaction('kv', 'readwrite').objectStore('kv')
          if (v !== null) await req(store.put({ ...(await req(store.get(key))), schemaVersion: v }, key))
          const keys = (await req(store.getAllKeys())).map(String)
          db.close()
          return keys
        },
        [`layout:${id}`, version] as [string, number | null],
      )
    await setVersion(SCHEMA_VERSION + 1)
    await page.reload()
    const notice = page.getByText(/열 수 없는 배치 1개가 있어요/)
    await expect(page.getByTestId('pick-screen')).toBeVisible()
    await expect(notice).toBeVisible()
    await expect(page.getByRole('button', { name: /내 배치/ })).toHaveCount(0)
    const keys = await setVersion(SCHEMA_VERSION)
    expect(keys).toContain(`layout:${id}`)
    expect(keys.filter((k) => k.startsWith('corrupt:'))).toEqual([])
    await page.goto('/')
    await page.reload()
    await expect.poll(async () => (await getDoc(page)).layout.name).toBe(name)
    await expect(notice).toHaveCount(0)
  })

  test('전체 백업 내려받기 → 파일 불러오기: 배치가 「(가져옴)」으로 하나 더', async ({ page }) => {
    await createItem(page, MAT_ITEM)
    const name = (await getDoc(page)).layout.name
    await page.getByRole('button', { name: '파일' }).click()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: '전체 백업(파일로 내려받기)' }).click()])
    expect(download.suggestedFilename()).toMatch(/^tentfit-backup-\d{8}\.json$/)
    const path = await download.path()
    await page.getByRole('button', { name: '파일' }).click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: '파일 불러오기' }).click()])
    await chooser.setFiles(path!)
    await expect(page.getByText(/불러왔어요: 배치 1개/)).toBeVisible()
    await page.goto('/#/pick')
    await page.getByRole('button', { name: /내 배치/ }).click()
    await expect(page.getByText(`${name} (가져옴)`)).toBeVisible()
  })
})

// ── 자석 맞춤·거리 재기(Plan 5, 2026-10-15) ─────────────────────────────

test.describe('자석 맞춤·거리 재기', () => {
  test('벽 가까이 끌어 놓으면 벽에 딱 붙고, Alt를 누른 채면 붙지 않음', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM) // 200×60, 터널 외곽 오른쪽 벽 x = 310
    const { zoom } = (await getUi(page)).view
    const from = await worldToClient(page, item.x, item.y)
    // 오른쪽 변(item.x+100)이 벽에서 화면 4px 안쪽에 오도록
    const target = 310 - 100 - 4 / zoom
    await dragBetween(page, from, { x: from.x + (target - item.x) * zoom, y: from.y })
    await expect.poll(async () => (await itemById(page, item.id))!.x + 100).toBeCloseTo(310, 1)

    // Alt를 누른 채: 30px 떨어뜨렸다가 벽 4px 앞까지 → 붙지 않고 그 자리
    await page.keyboard.down('Alt')
    const at = await worldToClient(page, (await itemById(page, item.id))!.x, item.y)
    await dragBetween(page, at, { x: at.x - 30, y: at.y })
    const at2 = await worldToClient(page, (await itemById(page, item.id))!.x, item.y)
    await dragBetween(page, at2, { x: at2.x + 26, y: at2.y })
    await page.keyboard.up('Alt')
    await expect.poll(async () => (await itemById(page, item.id))!.x + 100).toBeLessThan(309.5)
  })

  test('끌기가 취소되면(pointercancel) 자석 안내선도 함께 사라진다(전체 점검 2026-11-30)', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM) // 200×60, 터널 외곽 오른쪽 벽 x = 310
    const { zoom } = (await getUi(page)).view
    const from = await worldToClient(page, item.x, item.y)
    const target = 310 - 100 - 4 / zoom
    const guides = (): Promise<number> => page.evaluate(
        () => (window as unknown as { Konva: { stages: { find(s: string): unknown[] }[] } }).Konva.stages[0]!.find('.snap-guide').length,
      )
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + (target - item.x) * zoom, from.y, { steps: 12 })
    await expect.poll(guides).toBeGreaterThan(0)
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })))
    await expect.poll(guides).toBe(0)
    await page.mouse.up()
    expect((await itemById(page, item.id))!.x).toBeCloseTo(item.x, 5)
    await expect.poll(guides).toBe(0)
  })

  test('물건을 끄는 중 떼기를 놓치면(버튼을 뗀 채 움직임) 그 자리에서 끝나고 더는 커서를 따라오지 않는다(전체 점검 2026-11-30)', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM)
    await setSnap(page, false)
    const { zoom } = (await getUi(page)).view
    const from = await worldToClient(page, item.x, item.y)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x - 40, from.y, { steps: 8 })
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
    // ⌘/Alt+Tab 등으로 mouseup을 놓친 뒤 버튼 없이 돌아와 움직임
    await page.evaluate(
      ({ x, y }) => {
        const init = { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0, clientX: x, clientY: y, bubbles: true }
        document.querySelector('.konvajs-content canvas')!.dispatchEvent(new PointerEvent('pointermove', init))
      },
      { x: from.x - 40, y: from.y },
    )
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(false)
    const placed = (await itemById(page, item.id))!.x
    expect(placed).toBeCloseTo(item.x - 40 / zoom, 0)
    // 더 움직여도(버튼은 이미 뗀 것으로 봄) 따라오지 않음
    await page.mouse.move(from.x - 120, from.y, { steps: 6 })
    await page.mouse.up()
    expect((await itemById(page, item.id))!.x).toBeCloseTo(placed, 5)
  })

  test('여러 개를 함께 끄는 동안 따라오는 물건도 리드와 같은 만큼만 움직인다(Shift로 상하좌우, 전체 점검 2026-11-30)', async ({ page }) => {
    const a = await createItem(page, MAT_ITEM)
    const b0 = await createItem(page, BOX_ITEM) // 같은 자리에 생기고 위에 그려짐 → 아래로 옮김
    const { zoom } = (await getUi(page)).view
    const c = await worldToClient(page, b0.x, b0.y)
    await dragBetween(page, c, { x: c.x, y: c.y + 120 })
    await expect.poll(async () => (await itemById(page, b0.id))!.y).not.toBe(b0.y)
    const b = (await itemById(page, b0.id))!
    await setSnap(page, false)
    const at = await worldToClient(page, a.x, a.y)
    await page.mouse.click(at.x, at.y)
    const bt = await worldToClient(page, b.x, b.y)
    await page.keyboard.down('Shift')
    await page.mouse.click(bt.x, bt.y)
    await page.keyboard.up('Shift')
    await expect.poll(async () => (await getUi(page)).selection.length).toBe(2)

    const nodeAt = (id: string) =>
      page.evaluate((nid) => {
        const n = (window as unknown as { Konva: { stages: { findOne(s: string): { x(): number; y(): number } }[] } }).Konva.stages[0]!.findOne(`#${nid}`)
        return [n.x(), n.y()] as const
      }, id)
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await page.keyboard.down('Shift')
    try {
      await page.mouse.move(at.x + 80, at.y + 14, { steps: 10 })
      await nextFrames(page)
      const [ax, ay] = await nodeAt(a.id)
      const [bx, by] = await nodeAt(b.id)
      expect(ay).toBeCloseTo(a.y, 1) // 리드는 가로로만
      expect(by).toBeCloseTo(b.y, 1) // 따라오는 물건은 리드 줄로 붙지 않고 제 줄에
      expect(bx - b.x).toBeCloseTo(ax - a.x, 1)
    } finally {
      await page.mouse.up()
      await page.keyboard.up('Shift')
    }
    await expect.poll(async () => (await itemById(page, a.id))!.x).not.toBe(a.x)
    const a2 = (await itemById(page, a.id))!
    const b2 = (await itemById(page, b.id))!
    expect(a2.x - a.x).toBeCloseTo(80 / zoom, 0)
    expect([a2.y, b2.y]).toEqual([a.y, b.y])
    expect(b2.x - b.x).toBeCloseTo(a2.x - a.x, 6)
  })

  test('회전 손잡이의 15° 맞춤도 Alt를 누르는 동안 반대로 동작한다(스펙 §6.6, 전체 점검 2026-11-30)', async ({ page }) => {
    const item = await createItem(page, MAT_ITEM)
    const at = await worldToClient(page, item.x, item.y)
    await page.mouse.click(at.x, at.y)
    await nextFrames(page)
    /** 회전 점을 지금 각도에서 target°까지 원호를 따라 돌리고 놓은 뒤 문서의 각도 */
    const rotateTo = async (target: number): Promise<number> => {
      const g = await page.evaluate((size) => {
        type N = { getAbsoluteTransform(): { point(p: { x: number; y: number }): { x: number; y: number } }; width(): number; height(): number }
        const stage = (window as unknown as { Konva: { stages: { findOne(s: string): N | undefined; container(): HTMLElement }[] } }).Konva.stages[0]!
        const tr = stage.findOne('Transformer')!
        const r = stage.findOne('.rotater')!
        const rect = stage.container().getBoundingClientRect()
        const c = tr.getAbsoluteTransform().point({ x: tr.width() / 2, y: tr.height() / 2 })
        const h = r.getAbsoluteTransform().point({ x: size / 2, y: size / 2 })
        return { cx: rect.left + c.x, cy: rect.top + c.y, hx: rect.left + h.x, hy: rect.top + h.y }
      }, ANCHOR_SIZE_PX)
      const radius = Math.hypot(g.hx - g.cx, g.hy - g.cy)
      const from = (Math.atan2(g.hx - g.cx, -(g.hy - g.cy)) * 180) / Math.PI
      const pt = (deg: number): ClientPt => ({ x: g.cx + radius * Math.sin((deg * Math.PI) / 180), y: g.cy - radius * Math.cos((deg * Math.PI) / 180) })
      await page.mouse.move(g.hx, g.hy)
      await page.mouse.down()
      for (let i = 1; i <= 10; i++) {
        const p = pt(from + ((target - from) * i) / 10)
        await page.mouse.move(p.x, p.y)
      }
      await page.mouse.up()
      return (await itemById(page, item.id))!.rotation
    }
    // 자석 켬: Alt 없이 44° → 45°, Alt를 누른 채 → 44° 근처 그대로
    expect(await rotateTo(44)).toBeCloseTo(45, 5)
    await page.keyboard.down('Alt')
    expect(Math.abs((await rotateTo(89)) - 89)).toBeLessThan(0.6)
    await page.keyboard.up('Alt')
    // 자석 끔: Alt 없이 → 그대로, Alt를 누른 채 → 15° 단위로 붙음
    await setSnap(page, false)
    expect(Math.abs((await rotateTo(134)) - 134)).toBeLessThan(0.6)
    await page.keyboard.down('Alt')
    expect(await rotateTo(179)).toBeCloseTo(180, 5)
    await page.keyboard.up('Alt')
  })

  test('[측정] → 매트·오른쪽 벽 → 거리, Esc로 끝내면 지워지고 문서는 그대로', async ({ page }) => {
    const id = (await createItem(page, MAT_ITEM)).id
    await dragItemTo(page, id, 0, 0)
    const item = (await itemById(page, id))!
    const before = (await getDoc(page)).layout
    await page.getByRole('button', { name: '측정' }).click()
    await expect(page.getByTestId('measure-panel')).toBeVisible()
    const m = await worldToClient(page, item.x, item.y)
    await page.mouse.click(m.x, m.y)
    const wall = await worldToClient(page, 309, item.y)
    await page.mouse.click(wall.x, wall.y)
    const panel = page.getByTestId('measure-panel')
    await expect(panel.getByRole('heading', { name: '측정 1개' })).toBeVisible()
    await expect(panel.getByText(`${(310 - item.x - 100).toFixed(1)}cm`)).toBeVisible()
    await expect(panel.getByText(`${MAT_ITEM.name} → 외곽 변 2`)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('measure-panel')).toHaveCount(0)
    expect((await getDoc(page)).layout).toEqual(before)
  })
})

test('[파일 → PNG로 저장]: 미리보기(긴 변 2048px)와 내려받기 파일 이름(2026-10-15)', async ({ page }) => {
  await createItem(page, MAT_ITEM)
  const name = (await getDoc(page)).layout.name
  await page.getByRole('button', { name: '파일' }).click()
  await page.getByRole('menuitem', { name: 'PNG로 저장' }).click()
  const dialog = page.getByTestId('png-dialog')
  const img = dialog.getByRole('img', { name: '배치 그림 미리보기' })
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(2048)
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('link', { name: '내려받기' }).click()])
  expect(download.suggestedFilename()).toMatch(new RegExp(`^tentfit-${name.replace(/\s+/g, '-')}-\\d{8}\\.png$`))
})

test('내 도형: 물건을 저장하면 라이브러리 「내 도형」에 생기고 새로고침해도 남으며, ×로 지움(2026-10-15)', async ({ page }) => {
  await createItem(page, BOX_ITEM)
  await properties(page).getByRole('button', { name: '내 도형으로 저장' }).click()
  const lib = page.getByRole('complementary', { name: '라이브러리' }).last()
  await lib.getByRole('button', { name: '내 도형', exact: true }).click()
  await expect(lib.getByRole('button', { name: `${BOX_ITEM.name} 추가` })).toBeVisible()
  await page.waitForTimeout(1200)
  await page.reload()
  const lib2 = page.getByRole('complementary', { name: '라이브러리' }).last()
  await lib2.getByRole('button', { name: '내 도형', exact: true }).click()
  page.once('dialog', (d) => void d.accept())
  await lib2.getByRole('button', { name: `${BOX_ITEM.name} 내 도형에서 지우기` }).click()
  await expect(lib2.getByRole('button', { name: `${BOX_ITEM.name} 추가` })).toHaveCount(0)
})

test('내 배치에서 ×로 지우면 목록에서 빠짐(2026-10-15)', async ({ page }) => {
  const name = (await getDoc(page)).layout.name
  await page.goto('/#/pick')
  await page.getByRole('button', { name: /내 배치/ }).click()
  const dialog = page.getByTestId('my-layouts-dialog')
  page.once('dialog', (d) => void d.accept())
  await dialog.getByRole('button', { name: `${name} 지우기` }).click()
  await expect(dialog.getByRole('button', { name: `${name} 지우기` })).toHaveCount(0)
})

test('내 배치 [전체 지우기]: 확인하면 모두 지워져 「내 배치」가 사라지고 새로고침해도 돌아오지 않음(2026-10-16)', async ({ page }) => {
  await page.waitForTimeout(1200) // 자동 저장(1초 뒤)이 IndexedDB에 쓰이게
  await page.goto('/#/pick')
  await page.getByRole('button', { name: /내 배치/ }).click()
  const dialog = page.getByTestId('my-layouts-dialog')
  page.once('dialog', (d) => void d.accept())
  await dialog.getByRole('button', { name: '전체 지우기' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /내 배치/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('pick-screen')).toBeVisible()
  await expect(page.getByRole('button', { name: /내 배치/ })).toHaveCount(0)
})

test('로고 tentFit = 처음 화면(텐트 고르기), [취소]로 보던 배치에 돌아옴', async ({ page }) => {
  const editUrl = page.url()
  await page.getByRole('button', { name: '처음 화면으로' }).click()
  await expect(page).toHaveURL(/#\/pick$/)
  const pick = page.getByTestId('pick-screen')
  await expect(pick).toBeVisible()
  await pick.getByRole('button', { name: '취소', exact: true }).click()
  await expect(page).toHaveURL(editUrl)
  await waitReady(page)
})

test.describe('정렬 검수(소유자 요청 2026-12-22)', () => {
  test('모드 전환 두 칸은 폭이 같고 글자가 칸 밖으로 나가지 않는다', async ({ page }) => {
    const radios = page.getByRole('radiogroup', { name: '모드' }).getByRole('radio')
    const [a, b] = [(await radios.nth(0).boundingBox())!, (await radios.nth(1).boundingBox())!]
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1)
    for (const i of [0, 1]) {
      const inset = await textInset(radios.nth(i))
      expect(inset.left).toBeGreaterThanOrEqual(10)
      expect(inset.right).toBeGreaterThanOrEqual(10)
    }
  })

  test('위쪽 메뉴 항목은 한 줄이고 글자 왼쪽 선이 같다. 켜고 끄는 항목이 없는 메뉴는 체크 자리를 비우지 않는다', async ({ page }) => {
    for (const name of ['파일', '보기']) {
      await page.getByRole('button', { name, exact: true }).click()
      const items = page.getByRole('menu').locator('.shell-menu__label')
      const n = await items.count()
      expect(n).toBeGreaterThan(2)
      const lefts: number[] = []
      for (let i = 0; i < n; i++) {
        expect((await textInset(items.nth(i))).lines, await items.nth(i).innerText()).toBe(1)
        lefts.push((await items.nth(i).boundingBox())!.x)
      }
      expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(0.5)
      if (name === '파일') expect(lefts[0]! - (await page.getByRole('menu').boundingBox())!.x).toBeLessThanOrEqual(20)
      await page.keyboard.press('Escape')
    }
  })

  test('스크롤 막대가 늘 보이는 컴퓨터에서도 목록·오른쪽 패널의 폭이 줄지 않는다', async ({ baseURL }) => {
    // 시험 브라우저는 스크롤 막대를 숨기므로 막대가 보이는 창을 따로 엽니다.
    const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, baseURL })
      await openEditorWith(page)
      await createItem(page, MAT_ITEM)
      const right = async (selector: string) => (await page.locator(selector).first().boundingBox())!.x + (await page.locator(selector).first().boundingBox())!.width
      const bar = (selector: string) => page.locator(selector).evaluate((el) => (el as HTMLElement).offsetWidth - el.clientWidth)
      expect(await bar('.tf-lib__list')).toBeGreaterThan(5)
      expect(Math.abs((await right('.tf-lib__row')) - (await right('.tf-lib-brand__select')))).toBeLessThanOrEqual(1)
      expect(await bar('.shell-desktop__panel')).toBeGreaterThan(5)
      expect(Math.abs((await right('.shell-desktop__panel > *')) - (await right('.shell-desktop__area > *')))).toBeLessThanOrEqual(1)
    } finally {
      await browser.close()
    }
  })
})
