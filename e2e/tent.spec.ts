// PC(1440×900, 마우스) 텐트 흐름: 고르기·내 배치·만들기 화면(그리기 두 단계, Plan 4.1)·텐트 편집 모드·텐트 바꾸기·이너 없는 텐트.
// playwright.config.ts의 desktop 프로젝트가 editor.spec.ts와 함께 돌립니다.
import { expect, test, type Page } from '@playwright/test'
import type { Item, Pt } from '../src/core/model'
import { computeStats } from '../src/core/stats'
import { previewVertexDrag } from '../src/view/tentEdit'
import {
  createItem,
  dragBetween,
  dragItemTo,
  getAppLayouts,
  getDoc,
  getUi,
  MAKER_HOOK,
  MAT_ITEM,
  nextFrames,
  openEditorWith,
  statRowPattern,
  textInset,
  waitMakerReady,
  waitReady,
  worldToClient,
  setSnap,
} from './helpers'
import {
  LIVING_SHELL,
  TIPI,
  TUNNEL,
  browserBack,
  drawDoneButton,
  drawPoints,
  enterTentModeByUi,
  exitTentModeByUi,
  getTent,
  guideBar,
  guideButton,
  heroPicture,
  horizontalOverflowPx,
  innerNamed,
  makeCard,
  makerConfirm,
  makerField,
  makerNext,
  makerNextButton,
  makerPanel,
  makerStep,
  makerTools,
  mouseDragHolding,
  near,
  onMakerHistoryEntry,
  openPickScreen,
  openTentMaker,
  pickCard,
  pickExample,
  pickScreen,
  selectOuter,
  setPanelNumber,
  startMakerDrawing,
  swapDialog,
  tapWorld,
  tentEditStatus,
  tentEditor,
  tentMaker,
  toast,
  waitViewStable,
  vertexClient,
  vertexWorld,
} from './tentFlows'

const areaSummary = (page: Page) => page.getByRole('region', { name: '면적 현황' })

/** 매트(200×60)를 새 도형으로 만들어 놓고, 추가된 물건을 돌려줍니다. */
async function addMat(page: Page): Promise<Item> {
  return createItem(page, MAT_ITEM)
}

test.describe('고르기 화면·내 배치', () => {
  test('카드를 고르면 새 배치(이름 「<텐트> 배치」, 실행 취소 없음)로 편집기, 뒤로 가기 = 고르기, 내 배치로 그 배치를 다시 연다', async ({
    page,
  }) => {
    await openPickScreen(page)
    // 배치가 0개면 '내 배치'가 없고 [취소]도 없습니다(R2·R3).
    await expect(pickScreen(page).getByRole('button', { name: '내 배치' })).toHaveCount(0)
    await expect(pickScreen(page).getByRole('button', { name: '취소', exact: true })).toHaveCount(0)
    expect(await horizontalOverflowPx(pickScreen(page))).toBeLessThanOrEqual(0)

    await pickCard(page, TUNNEL).click()
    await waitReady(page)
    const opened = await getDoc(page)
    expect(opened.layout.name).toBe(`${TUNNEL} 배치`)
    expect(opened.layout.sourcePresetId).toBe('generic/tunnel-4p')
    expect(opened.canUndo).toBe(false)
    expect((await getUi(page)).mode).toBe('place')
    const editUrl = page.url()

    // 편집기는 push로 열렸으므로 뒤로 가기 한 번이면 고르기 화면입니다(§4.7).
    await browserBack(page)
    await expect(page).toHaveURL(/#\/pick$/)
    await expect(pickScreen(page)).toBeVisible()
    expect(await getAppLayouts(page)).toHaveLength(1)

    await pickScreen(page).getByRole('button', { name: '내 배치' }).click()
    const dialog = page.getByTestId('my-layouts-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: `${TUNNEL} 배치`, exact: true }).click()
    await waitReady(page)
    expect(page.url()).toBe(editUrl)
    expect((await getDoc(page)).layout.id).toBe(opened.layout.id)
    expect(await getAppLayouts(page)).toHaveLength(1)
  })

  test('이름 찾기: 한글로 넣으면 찾은 텐트만, 고르면 그 텐트로 시작(소유자 요청 2026-12-28)', async ({ page }) => {
    await openPickScreen(page)
    await pickScreen(page).getByRole('searchbox', { name: '텐트 찾기' }).fill('빌리지 13')
    await expect(pickScreen(page).getByRole('status')).toHaveText('찾은 텐트 1개')
    await pickCard(page, 'Village 13').click()
    await waitReady(page)
    expect((await getDoc(page)).layout.sourcePresetId).toBe('naturehike/village-13')
  })
})

/** 만들기 화면 문서의 외곽 */
async function makerOuter(page: Page) {
  return (await getDoc(page, MAKER_HOOK)).layout.tent.outer
}

test.describe('텐트 만들기 화면(그리기 두 단계, Plan 4.1)', () => {
  test('점 4개로 외곽 → 변 620·620으로 정확한 620×320 → 사각형으로 → [다음] → 예시 이너 → 뒤 벽 → [이 텐트로 시작] → 편집기 → 물건 벽 밖 경고', async ({
    page,
  }) => {
    await openPickScreen(page)
    await openTentMaker(page)
    await waitMakerReady(page)
    expect(await makerStep(page)).toBe('1')
    // 처음에는 외곽이 없어 [다음]이 꺼져 있고, 단계 버튼·도구 줄·패널이 화면 안에 보입니다(4개 크기 규칙).
    await expect(makerNextButton(page)).toBeDisabled()
    await expect(makerNextButton(page)).toBeInViewport({ ratio: 1 })
    await expect(tentMaker(page).getByRole('button', { name: '취소', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(makerTools(page)).toBeInViewport({ ratio: 1 })
    await expect(makerField(page, '텐트 이름')).toBeInViewport({ ratio: 1 })

    // 자유 그리기: 탭 = 점(모든 점 10cm 격자 교차점), 그리는 동안 길이 배지 없음(모양을 닫은 뒤 치수 입력)
    await startMakerDrawing(page)
    await expect(page.getByRole('toolbar', { name: '그리기' })).toBeVisible()
    const pts: Pt[] = [
      [-300, -150],
      [300, -150],
      [300, 170],
      [-290, 170],
    ]
    await drawPoints(page, pts.slice(0, 3), MAKER_HOOK)
    const hover = await worldToClient(page, -290, 170, MAKER_HOOK)
    await page.mouse.move(hover.x, hover.y)
    await expect(page.getByTestId('draw-length-badge')).toHaveCount(0)
    await tapWorld(page, pts[3]!, MAKER_HOOK)
    expect((await getUi(page, MAKER_HOOK)).drawing?.points).toEqual(pts)
    expect((await getDoc(page, MAKER_HOOK)).canUndo).toBe(false) // 그리는 점은 기록 밖
    // 첫 점을 다시 누르면 닫힘 → 첫 외곽은 bbox 가운데가 월드 원점
    await tapWorld(page, pts[0]!, MAKER_HOOK)
    await expect.poll(async () => (await getUi(page, MAKER_HOOK)).drawing).toBeNull()
    expect(await makerOuter(page)).toEqual({ kind: 'polygon', points: [[-300, -160], [300, -160], [300, 160], [-290, 160]] })
    await expect(makerNextButton(page)).toBeEnabled()

    // cm로 정확히(비율 유지 끔, 변 길이 표): 변 1 = 620, 변 3 = 620(변 2 = 320 그대로) → 닫는 변이 흡수해 정확한 620×320
    await makerPanel(page).getByRole('switch', { name: '비율 유지' }).uncheck()
    await makerPanel(page).getByRole('button', { name: '변 길이 표' }).click()
    await expect(makerPanel(page).getByLabel('변 3', { exact: true })).toHaveValue('590')
    await setPanelNumber(makerPanel(page), '변 1', 620)
    await setPanelNumber(makerPanel(page), '변 3', 620)
    await expect.poll(() => makerOuter(page)).toEqual({ kind: 'polygon', points: [[-300, -160], [320, -160], [320, 160], [-300, 160]] })
    await expect(makerPanel(page).getByLabel('변 4', { exact: true })).toHaveValue('320')

    // 벽에 붙이기는 외곽 템플릿이 사각형·사다리꼴일 때(설계 §2.4) → 모양 바꾸기로 사각형(bbox 620×320 이어받음)
    await makerPanel(page).getByRole('button', { name: '모양 바꾸기', exact: true }).click()
    await makerPanel(page).getByRole('menuitem', { name: '사각형', exact: true }).click()
    await expect.poll(() => makerOuter(page)).toEqual({ kind: 'rect', w: 620, h: 320 })

    await makerNext(page)
    await pickExample(page, '사각형')
    await expect.poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.inners.length).toBe(1)
    await makerPanel(page).getByRole('group', { name: '벽에 붙이기' }).getByRole('button', { name: '뒤', exact: true }).click()
    await expect
      .poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.inners[0])
      .toMatchObject({ x: 0, y: -65, rotation: 0, shape: { kind: 'rect', w: 190, h: 190 } })
    expect(await getAppLayouts(page)).toHaveLength(0) // 만들기 화면은 보관소 밖

    await makerConfirm(page).click()
    await waitReady(page)
    await expect(tentMaker(page)).toHaveCount(0)
    const doc = await getDoc(page)
    expect(doc.layout.name).toBe('내 텐트 배치')
    expect(doc.layout.sourcePresetId).toBeUndefined()
    expect(doc.canUndo).toBe(false) // 새 배치는 빈 기록
    expect(doc.layout.tent.outer).toEqual({ kind: 'rect', w: 620, h: 320 })
    expect(doc.layout.tent.inners).toHaveLength(1)
    expect(doc.layout.tent.inners[0]).toMatchObject({ x: 0, y: -65, rotation: 0, shape: { kind: 'rect', w: 190, h: 190 } })
    expect((await getUi(page)).mode).toBe('place')
    expect(await getAppLayouts(page)).toHaveLength(1)
    expect(await onMakerHistoryEntry(page)).toBe(false)

    // 물건 추가 → 오른쪽 벽(x = 310)에 걸치게 끌기 → 텐트 밖으로 나감 경고(§13.4)
    const item = await addMat(page)
    expect(computeStats((await getDoc(page)).layout).warnings[item.id]?.outside ?? false).toBe(false)
    const from = await worldToClient(page, item.x, item.y)
    const to = await worldToClient(page, 310, 100)
    await dragBetween(page, from, to)
    await expect
      .poll(async () => computeStats((await getDoc(page)).layout).warnings[item.id]?.outside ?? false)
      .toBe(true)
    const stats = computeStats((await getDoc(page)).layout)
    expect(stats.warnings[item.id]?.straddles).toEqual([]) // 이너(y −160~30, x −95~95)와는 떨어져 있음
    await areaSummary(page).getByRole('button', { name: `경고 ${stats.warningCount}건 보기` }).click()
    await expect(page.getByRole('region', { name: '경고 목록' }).getByText('텐트 밖으로 나감')).toBeVisible()

    // 편집기에서 뒤로 가기 한 번이면 고르기 화면 항목입니다(만들기 화면 항목이 남아 있으면 헛돎).
    await browserBack(page)
    await expect(page).toHaveURL(/#\/pick$/)
    await expect(pickScreen(page)).toBeVisible()
    await expect(tentMaker(page)).toHaveCount(0)
    expect(await onMakerHistoryEntry(page)).toBe(false)
  })

  test('업체 도면대로: 외곽 [육각형] 가로 260·세로 225·윗·아랫변 130 → [다음] → 이너 [사다리꼴] 윗변 123·아랫변 243·세로 103 → 뒤 벽 → 이탈 없음 → 시작', async ({
    page,
  }) => {
    await openPickScreen(page)
    await openTentMaker(page)
    await pickExample(page, '육각형')
    // 도면 숫자를 하나씩 넣으므로 비율 유지를 끕니다(켜 두면 가로를 바꿀 때 세로·윗변도 같이 바뀜).
    await makerPanel(page).getByRole('switch', { name: '비율 유지' }).uncheck()
    await setPanelNumber(makerPanel(page), '가로', 260)
    await setPanelNumber(makerPanel(page), '세로', 225)
    await setPanelNumber(makerPanel(page), '윗·아랫변', 130)
    await expect
      .poll(() => makerOuter(page))
      .toEqual({ kind: 'polygon', points: [[-65, -112.5], [65, -112.5], [130, 0], [65, 112.5], [-65, 112.5], [-130, 0]] })

    await makerNext(page)
    await pickExample(page, '사다리꼴')
    await setPanelNumber(makerPanel(page), '윗변(뒤)', 123)
    await setPanelNumber(makerPanel(page), '아랫변(앞)', 243)
    await setPanelNumber(makerPanel(page), '세로', 103)
    await makerPanel(page).getByRole('group', { name: '벽에 붙이기' }).getByRole('button', { name: '뒤', exact: true }).click()
    await expect.poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.inners[0]).toMatchObject({ x: 0, y: -61, rotation: 0 })
    const made = (await getDoc(page, MAKER_HOOK)).layout
    expect(made.tent.inners[0]?.template).toEqual({ kind: 'trapezoid', front: 243, back: 123, depth: 103, offset: 0 })
    expect(computeStats(made).innerEscapes).toEqual([]) // 도면처럼 육각형 위쪽 절반 안에 들어감

    await makerConfirm(page).click()
    await waitReady(page)
    const tent = (await getDoc(page)).layout.tent
    expect(tent.outerTemplate).toEqual({ kind: 'hexagon', w: 260, h: 225, edge: 130 })
    expect(tent.inners[0]).toMatchObject({ x: 0, y: -61 })
  })

  test('[취소]·‹(단계 ①)·브라우저 뒤로 가기(단계 ②에서도)는 배치를 만들지 않고 항목을 남기지 않는다. 단계 ②의 ‹는 단계 ①로', async ({
    page,
  }) => {
    await openPickScreen(page)

    await openTentMaker(page)
    await pickExample(page, '사각형')
    await tentMaker(page).getByRole('button', { name: '취소', exact: true }).click()
    await expect(tentMaker(page)).toHaveCount(0)
    await expect(page).toHaveURL(/#\/pick$/)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    expect(await getAppLayouts(page)).toHaveLength(0)

    await openTentMaker(page)
    await pickExample(page, '원')
    await makerNext(page)
    await pickExample(page, '사각형')
    await tentMaker(page).getByRole('button', { name: '외곽으로', exact: true }).click()
    expect(await makerStep(page)).toBe('1')
    expect((await getDoc(page, MAKER_HOOK)).layout.tent.inners).toHaveLength(1) // 이너 유지
    expect(await onMakerHistoryEntry(page)).toBe(true) // 단계 이동은 history를 건드리지 않음
    await tentMaker(page).getByRole('button', { name: '뒤로', exact: true }).click()
    await expect(tentMaker(page)).toHaveCount(0)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    expect(await getAppLayouts(page)).toHaveLength(0)

    await openTentMaker(page)
    await pickExample(page, '사다리꼴')
    await makerNext(page)
    await browserBack(page)
    await expect(tentMaker(page)).toHaveCount(0)
    await expect(page).toHaveURL(/#\/pick$/)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    expect(await getAppLayouts(page)).toHaveLength(0)
    await expect(pickScreen(page).getByRole('button', { name: '내 배치' })).toHaveCount(0)

    // 세 번 열고 닫은 뒤에도 카드 → 편집기 → 뒤로 가기 한 번 = 고르기 화면
    await pickCard(page, TUNNEL).click()
    await waitReady(page)
    await browserBack(page)
    await expect(page).toHaveURL(/#\/pick$/)
    await expect(makeCard(page)).toBeVisible()
  })
})

test.describe('텐트 편집 모드', () => {
  test.beforeEach(async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await expect(tentEditor(page)).toBeVisible()
  })

  test('모드 토글로 들어가고 나온다. 바닥을 누르면 외곽, 이너를 누르면 그 이너가 대상', async ({ page }) => {
    expect((await getUi(page)).tentTarget).toBeNull()
    await expect(tentEditor(page).getByText('편집할 곳을 고르세요')).toBeVisible()
    await selectOuter(page)
    await expect(tentEditor(page).getByRole('button', { name: /^외곽/ })).toHaveAttribute('aria-pressed', 'true')

    const inner = await innerNamed(page, '이너 1')
    await page.mouse.click(...xy(await worldToClient(page, inner.x, inner.y)))
    await expect.poll(async () => (await getUi(page)).tentTarget).toEqual({ innerId: inner.id })

    await exitTentModeByUi(page)
    const ui = await getUi(page)
    expect(ui.tentTarget).toBeNull()
    expect(ui.vertexIndex).toBeNull()
    await expect(tentEditor(page)).toHaveCount(0)
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('외곽 꼭짓점 끌기 = 기록 1칸(끄는 중에는 제스처 중), Ctrl+Z 한 번에 원래 사각형', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    const { zoom } = (await getUi(page)).view
    const from = await vertexClient(page, 'outer', 1) // 오른쪽 위 (310, −160)
    await mouseDragHolding(page, from, { x: from.x + 40, y: from.y - 30 }, async () => {
      expect((await getDoc(page)).inGesture).toBe(true)
      await expect(tentEditStatus(page)).toHaveText('')
      // 끄는 동안 문서는 그대로(미리보기는 문서 밖, §8)
      expect((await getTent(page)).outer).toEqual(original.outer)
    })

    await expect.poll(async () => (await getDoc(page)).canUndo).toBe(true)
    const doc = await getDoc(page)
    expect(doc.inGesture).toBe(false)
    expect(doc.layout.tent.outer.kind).toBe('polygon') // 꼭짓점을 끌면 자유 다각형(§4.4-6)
    expect(doc.layout.tent.outerTemplate).toBeUndefined()
    // 놓은 자리는 10cm 격자 교차점(원점 = 외곽 왼쪽 위 (−310, −160), 소유자 요청 2026-10-15)
    expect(await vertexWorld(page, 'outer', 1)).toEqual([310 + Math.round(40 / zoom / 10) * 10, -160 - Math.round(30 / zoom / 10) * 10])
    expect((await getUi(page)).vertexIndex).toBe(1)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).outer).toEqual(original.outer)
    expect((await getTent(page)).outerTemplate).toEqual(original.outerTemplate)
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('꼭짓점을 끄는 도중 창이 좁아져 셸이 바뀌어도 「제스처 중」·「캔버스 누름」이 남지 않는다(단축키·실행 취소가 막히지 않음, 전체 점검 2026-11-30)', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    const from = await vertexClient(page, 'outer', 1)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y - 30, { steps: 8 })
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
    const size = page.viewportSize()!
    await page.setViewportSize({ width: 700, height: size.height }) // PC 셸 → 휴대폰 셸(Board 다시 마운트)
    await expect(page.locator('header.shell-mtopbar')).toBeVisible()
    await page.mouse.up()
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(false)
    expect((await getUi(page)).canvasPressed).toBe(false)
    expect((await getTent(page)).outer).toEqual(original.outer) // 끊긴 끌기는 커밋하지 않음
    await page.setViewportSize(size)
  })

  test('꼭짓점 정렬(2026-10-15): 다른 꼭짓점과 가로 줄이 맞으면 반투명 점선·그 줄에 붙음, 자석 맞춤을 끄면 붙지 않음', async ({ page }) => {
    // 이너 1 오른쪽 위 꼭짓점 = (−90, −150). 외곽 오른쪽 위 꼭짓점(310, −160)을 (330, −152) 쪽으로 끌면 y가 −150에 붙음
    await selectOuter(page)
    const from = await vertexClient(page, 'outer', 1)
    const to = await worldToClient(page, 330, -152)
    await mouseDragHolding(page, from, to, async () => {
      const guides = await page.evaluate(() => (window as unknown as { Konva: { stages: { find(s: string): unknown[] }[] } }).Konva.stages[0]!.find('.align-guide').length)
      expect(guides).toBeGreaterThan(0)
    })
    await expect.poll(async () => (await vertexWorld(page, 'outer', 1))[1]).toBe(-150)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).outer.kind).toBe('rect')
    await setSnap(page, false)
    await selectOuter(page)
    await mouseDragHolding(page, await vertexClient(page, 'outer', 1), await worldToClient(page, 330, -152), async () => undefined)
    await expect.poll(async () => (await getDoc(page)).canUndo).toBe(true)
    const y = (await vertexWorld(page, 'outer', 1))[1]
    expect(y).not.toBe(-150)
    expect(Math.abs(y + 152)).toBeLessThan(1.5)
  })

  test('대칭 맞춤 안내(좌우, 2026-10-15): 대칭이 아니면 반대편 꼭짓점의 대칭 자리 가까이 끌 때 붙고 짝 선이 보임', async ({ page }) => {
    // 먼저 자석 맞춤을 끄고 오른쪽 위 꼭짓점을 (280, −160)으로 밀어 비대칭으로(대칭 맞춤은 기본 끄기, 상자 가운데는 그대로 x=0)
    await selectOuter(page)
    await setSnap(page, false)
    await mouseDragHolding(page, await vertexClient(page, 'outer', 1), await worldToClient(page, 280, -160), async () => undefined)
    await expect.poll(async () => (await vertexWorld(page, 'outer', 1))[0]).toBeLessThan(285)
    await setSnap(page, true)
    await page.getByRole('radiogroup', { name: '대칭 맞춤', exact: true }).getByRole('radio', { name: '좌우' }).click()
    await expect(page.getByText(/좌우 대칭이 아니라 반대편 자리만 보여요/)).toBeVisible()
    // 왼쪽 위(−310, −160)의 대칭 자리 (310, −160) 가까이
    await mouseDragHolding(page, await vertexClient(page, 'outer', 1), await worldToClient(page, 307, -158), async () => {
      const pair = await page.evaluate(() => (window as unknown as { Konva: { stages: { find(s: string): unknown[] }[] } }).Konva.stages[0]!.find('.symmetry-pair').length)
      expect(pair).toBe(1)
    })
    await expect.poll(async () => await vertexWorld(page, 'outer', 1)).toEqual([310, -160])
    await expect(page.getByText(/좌우 대칭이에요/)).toBeVisible()
  })

  test('대칭 맞춤 자동 맞춤(좌우, 2026-10-15): 대칭인 도형은 꼭짓점을 끌면 반대편 짝이 같이 움직임', async ({ page }) => {
    await selectOuter(page)
    await setSnap(page, false)
    await page.getByRole('radiogroup', { name: '대칭 맞춤', exact: true }).getByRole('radio', { name: '좌우' }).click()
    await expect(page.getByText('좌우 대칭이에요 · 반대편 꼭짓점이 같이 움직여요')).toBeVisible()
    await mouseDragHolding(page, await vertexClient(page, 'outer', 1), await worldToClient(page, 340, -180), async () => undefined)
    await expect.poll(async () => (await vertexWorld(page, 'outer', 1))[0]).toBeGreaterThan(335)
    const right = await vertexWorld(page, 'outer', 1)
    expect(await vertexWorld(page, 'outer', 0)).toEqual([-right[0], right[1]])
    await expect(page.getByText(/^좌우 대칭이에요/)).toBeVisible()
  })

  test('변 끌기(2026-10-16): 고른 외곽의 변을 끌면 그 변만 수직으로 평행 이동(기록 1칸), 자동 맞춤이면 반대편 변도, Ctrl+Z로 원래', async ({ page }) => {
    await selectOuter(page)
    // 오른쪽 변(x=310) 위 (310, 80)을 잡아 비스듬히 (340, 120)로: 가로 성분만, 격자 10cm
    await mouseDragHolding(page, await worldToClient(page, 310, 80), await worldToClient(page, 341, 120), async () => {
      expect((await getDoc(page)).inGesture).toBe(true)
    })
    await expect.poll(async () => (await getTent(page)).outer).toEqual({
      kind: 'polygon',
      points: [[-310, -160], [340, -160], [340, 160], [-310, 160]],
    })
    expect((await getDoc(page)).inGesture).toBe(false)
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).outer.kind).toBe('rect')
    await page.getByRole('radiogroup', { name: '대칭 맞춤', exact: true }).getByRole('radio', { name: '좌우' }).click()
    await mouseDragHolding(page, await worldToClient(page, 310, 80), await worldToClient(page, 341, 80), async () => undefined)
    await expect.poll(async () => (await getTent(page)).outer).toEqual({
      kind: 'polygon',
      points: [[-340, -160], [340, -160], [340, 160], [-340, 160]],
    })
  })

  test('비스듬한 변 끌기(2026-10-19): 사다리꼴 옆 변을 가로로 끌면 끝점이 윗·아랫변을 따라 가로로(윗·아랫변 수평 그대로)', async ({ page }) => {
    await selectOuter(page)
    // 오른쪽 위 꼭짓점(310, −160)을 (250, −160)으로 → 오른쪽 변 = (250, −160)→(310, 160) 빗변
    await mouseDragHolding(page, await vertexClient(page, 'outer', 1), await worldToClient(page, 250, -160), async () => undefined)
    await expect.poll(async () => await vertexWorld(page, 'outer', 1)).toEqual([250, -160])
    // 빗변 위 (295, 80)(가운데 + 자리 밖)을 잡아 가로로 (326, 80)까지: 가로 31 → 격자 10cm로 30
    await mouseDragHolding(page, await worldToClient(page, 295, 80), await worldToClient(page, 326, 80), async () => undefined)
    await expect.poll(async () => (await getTent(page)).outer).toEqual({
      kind: 'polygon',
      points: [[-310, -160], [280, -160], [340, 160], [-310, 160]],
    })
  })

  test('「+」을 누르면 그 변 가운데에 꼭짓점이 생기고 새 꼭짓점이 선택된다', async ({ page }) => {
    await selectOuter(page)
    // 1번 변(오른쪽 위 → 오른쪽 아래)의 가운데 (310, 0)
    await page.mouse.click(...xy(await worldToClient(page, 310, 0)))
    await expect.poll(async () => (await getTent(page)).outer.kind).toBe('polygon')
    const tent = await getTent(page)
    expect(tent.outer.kind === 'polygon' ? tent.outer.points : []).toHaveLength(5)
    expect(await vertexWorld(page, 'outer', 2)).toEqual([310, 0])
    expect((await getUi(page)).vertexIndex).toBe(2)
    expect((await getDoc(page)).canUndo).toBe(true)
  })

  test('「+」로 넣은 꼭짓점을 바로 끌 수 있고, 다각형이 된 뒤 세로 변 「+」도 변 길이 창 대신 꼭짓점을 넣는다(전체 점검 2026-11-30)', async ({ page }) => {
    await selectOuter(page)
    await page.mouse.click(...xy(await worldToClient(page, 310, 0)))
    await expect.poll(async () => (await getUi(page)).vertexIndex).toBe(2)
    const { zoom } = (await getUi(page)).view
    // 새 꼭짓점(일직선 위)을 오른쪽으로 끔: 모서리 포인트가 그 자리를 덮으면 끌리지 않음
    const from = await worldToClient(page, 310, 0)
    await dragBetween(page, from, { x: from.x + 40, y: from.y })
    await expect.poll(async () => (await vertexWorld(page, 'outer', 2))[0]).toBe(310 + Math.round(40 / zoom / 10) * 10)
    await expect(page.locator('.tf-dimedit')).toHaveCount(0)
    // 왼쪽 세로 변(꼭짓점 4 → 0)의 「+」: 변 숫자 「320」 단추가 덮으면 「변 5 고치기」가 열림
    await page.mouse.click(...xy(await worldToClient(page, -310, 0)))
    await expect.poll(async () => { const t = await getTent(page); return t.outer.kind === 'polygon' ? t.outer.points.length : 0 }).toBe(6)
    expect(await vertexWorld(page, 'outer', 5)).toEqual([-310, 0])
    await expect(page.locator('.tf-dimedit')).toHaveCount(0)
  })

  test('구간 치수(2026-10-16): [보기]에서 켜면 전체 가로를 꼭짓점 자리로 나눈 숫자가 보이고, 끄면 사라짐', async ({ page }) => {
    await selectOuter(page)
    // 위 변 가운데 (0, −160)에 꼭짓점 → 가로 620이 310 / 310으로
    await page.mouse.click(...xy(await worldToClient(page, 0, -160)))
    await expect.poll(async () => (await getTent(page)).outer.kind).toBe('polygon')
    const segs = page.getByTestId('dim-overlay').locator('[data-seg]')
    await expect(segs).toHaveCount(0)
    await page.getByRole('button', { name: '보기', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: '구간 치수' }).click()
    await expect(segs).toHaveText(['310', '310'])
    await expect(page.getByRole('button', { name: '가로 620cm 고치기' })).toBeVisible()
    await page.getByRole('button', { name: '보기', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: '구간 치수' }).click()
    await expect(segs).toHaveCount(0)
  })

  test('구간 치수를 눌러 고치면 그 구간만 바뀌고(가운데 기준) 전체가 그만큼 늘어남', async ({ page }) => {
    await selectOuter(page)
    await page.mouse.click(...xy(await worldToClient(page, 0, -160)))
    await expect.poll(async () => (await getTent(page)).outer.kind).toBe('polygon')
    await page.getByRole('button', { name: '보기', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: '구간 치수' }).click()
    await page.keyboard.press('Escape')
    const segs = page.getByTestId('dim-overlay').locator('[data-seg]')
    await expect(segs).toHaveText(['310', '310'])
    // 오른쪽 구간(가운데 0 ~ 310)은 가운데 한쪽이라 오른쪽 꼭짓점만 밀림
    await page.getByRole('button', { name: '가로 구간 2 310cm 고치기' }).click()
    const input = page.getByRole('textbox', { name: '가로 구간 2' })
    await input.fill('330')
    await input.press('Enter')
    await expect(segs).toHaveText(['310', '330'])
    await expect(page.getByRole('button', { name: '가로 640cm 고치기' })).toBeVisible()
    const tent = await getTent(page)
    const xs = tent.outer.kind === 'polygon' ? tent.outer.points.map((p) => p[0]) : []
    expect(Math.min(...xs)).toBe(-310)
    expect(Math.max(...xs)).toBe(330)
    expect((await getDoc(page)).canUndo).toBe(true)
  })

  test('자기교차가 되게 끄는 동안 「놓으면 취소돼요」, 놓으면 그대로·기록 없음', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    // 왼쪽 위 꼭짓점(0번)을 아래 변 너머 (0, 220)으로: 0번 변이 아래 변과 엇갈려 자기교차
    const drop: [number, number] = [0, 220]
    expect(previewVertexDrag((await getDoc(page)).layout, 'outer', 0, drop).issues.length).toBeGreaterThan(0)
    const from = await vertexClient(page, 'outer', 0)
    const to = await worldToClient(page, drop[0], drop[1])
    await mouseDragHolding(page, from, to, async () => {
      await expect(tentEditStatus(page)).toHaveText('놓으면 취소돼요')
      expect((await getDoc(page)).inGesture).toBe(true)
    })

    await expect(tentEditStatus(page)).toHaveText('')
    const doc = await getDoc(page)
    expect(doc.inGesture).toBe(false)
    expect(doc.canUndo).toBe(false)
    expect(doc.layout.tent).toEqual(original)
  })

  test('이너를 눌러 끌면 끈 만큼 옮겨지고(기록 1칸) Ctrl+Z로 제자리', async ({ page }) => {
    const inner = await innerNamed(page, '이너 1')
    const { zoom } = (await getUi(page)).view
    const from = await worldToClient(page, inner.x, inner.y)
    await dragBetween(page, from, { x: from.x + 60, y: from.y + 30 })
    await expect.poll(async () => (await innerNamed(page, '이너 1')).x).not.toBe(inner.x)
    const moved = await innerNamed(page, '이너 1')
    expect(near([moved.x, moved.y], [inner.x + 60 / zoom, inner.y + 30 / zoom])).toBe(true)
    expect(moved.shape).toEqual(inner.shape)
    expect((await getUi(page)).tentTarget).toEqual({ innerId: inner.id })

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => {
      const back = await innerNamed(page, '이너 1')
      return [back.x, back.y]
    }).toEqual([inner.x, inner.y])
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('Delete로 선택한 꼭짓점을 지우고, 3개면 지우지 않고 알린다. Ctrl+Z로 원래 외곽', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    await page.mouse.click(...xy(await vertexClient(page, 'outer', 3))) // 왼쪽 아래 (−310, 160)
    await expect.poll(async () => (await getUi(page)).vertexIndex).toBe(3)

    await page.keyboard.press('Delete')
    await expect.poll(async () => {
      const t = await getTent(page)
      return t.outer.kind === 'polygon' ? t.outer.points.length : 4
    }).toBe(3)
    expect((await getUi(page)).vertexIndex).toBeNull()
    expect((await getUi(page)).tentTarget).toBe('outer')

    // 남은 꼭짓점이 3개면 지우지 않습니다(§6.9).
    await page.mouse.click(...xy(await vertexClient(page, 'outer', 0)))
    await expect.poll(async () => (await getUi(page)).vertexIndex).toBe(0)
    const triangle = await getTent(page)
    await page.keyboard.press('Delete')
    await expect(toast(page)).toHaveText('꼭짓점이 3개면 지울 수 없어요')
    expect(await getTent(page)).toEqual(triangle)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).outer).toEqual(original.outer)
    expect((await getDoc(page)).canUndo).toBe(false)
  })
})

test.describe('텐트 편집 모드 — 자유 그리기·모양 바꾸기(Plan 4.1)', () => {
  test.beforeEach(async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await expect(tentEditor(page)).toBeVisible()
  })

  test('[+ 이너 ▾] → 자유 그리기: 그리는 중 끌기는 화면 이동(점 없음)·실행 취소 꺼짐, 점 4개 + [그리기 완료] = 새 이너 1칸, 원으로 바꾸기 1칸, Ctrl+Z 두 번이면 원래', async ({
    page,
  }) => {
    const original = await getTent(page)
    await tentEditor(page).getByRole('button', { name: '+ 이너', exact: true }).click()
    await tentEditor(page).getByRole('menuitem', { name: '자유 그리기', exact: true }).click()
    expect((await getUi(page)).drawing).toEqual({ goal: 'newInner', points: [] })
    const bar = page.getByRole('toolbar', { name: '그리기' })
    await expect(bar).toBeVisible()
    await expect(page.getByTestId('top-bar').getByRole('button', { name: '실행 취소' })).toBeDisabled()
    // 최종 리뷰: 막대 버튼 글자가 쪼개지지 않고 안내가 잘리지 않으며, 모드 칩과 겹치지 않음(그리는 중 숨김)
    for (const name of ['점 되돌리기', '그리기 완료', '그리기 취소']) {
      expect(await bar.getByRole('button', { name, exact: true }).locator('span').evaluate((el) => el.getClientRects().length)).toBe(1)
    }
    expect(await bar.locator('.tf-drawbar__hint').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(page.getByText('텐트 편집 · 물건은 잠겨 있어요')).toHaveCount(0)

    // 끌기 = 화면 이동, 점은 찍히지 않음
    const pan0 = (await getUi(page)).view.panX
    const a = await worldToClient(page, 150, 100)
    await dragBetween(page, a, { x: a.x + 80, y: a.y + 40 })
    expect((await getUi(page)).drawing?.points).toEqual([])
    expect((await getUi(page)).view.panX).not.toBe(pan0)

    const pts: Pt[] = [
      [100, -100],
      [250, -100],
      [250, 100],
      [100, 100],
    ]
    await drawPoints(page, pts)
    expect((await getUi(page)).drawing?.points).toEqual(pts)
    await drawDoneButton(page).click()
    await expect.poll(async () => (await getTent(page)).inners.length).toBe(2)
    const added = (await getTent(page)).inners[1]!
    expect(added).toMatchObject({ x: 175, y: 0, rotation: 0, shape: { kind: 'polygon', points: [[-75, -100], [75, -100], [75, 100], [-75, 100]] } })
    expect((await getUi(page)).tentTarget).toEqual({ innerId: added.id })
    await expect(page.getByRole('toolbar', { name: '그리기' })).toHaveCount(0)

    // 모양 바꾸기 → 원(지름 = 짧은 변 150, 가운데 그대로)
    await tentEditor(page).getByRole('button', { name: '모양 바꾸기', exact: true }).click()
    await tentEditor(page).getByRole('menuitem', { name: '원', exact: true }).click()
    await expect.poll(async () => (await getTent(page)).inners[1]?.shape).toEqual({ kind: 'circle', d: 150 })
    expect((await getTent(page)).inners[1]).toMatchObject({ x: 175, y: 0 })

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).inners[1]?.shape.kind).toBe('polygon')
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).inners.length).toBe(1)
    expect(await getTent(page)).toEqual(original)
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('그리는 중 선 길이(2026-10-16): 찍은 변과 지금 긋는 선(포인터까지)에 cm 숫자', async ({ page }) => {
    await tentEditor(page).getByRole('button', { name: '+ 이너', exact: true }).click()
    await tentEditor(page).getByRole('menuitem', { name: '자유 그리기', exact: true }).click()
    await drawPoints(page, [
      [100, -100],
      [250, -100],
    ])
    const to = await worldToClient(page, 250, 100)
    await page.mouse.move(to.x, to.y)
    const texts = () =>
      page.evaluate(() =>
        (window as unknown as { Konva: { stages: { find(s: string): { findOne(s: string): { text(): string } }[] }[] } }).Konva.stages[0]!
          .find('.draw-length')
          .map((g) => g.findOne('Text').text()),
      )
    await expect.poll(texts).toEqual(['150', '200'])
    // 안내(2026-10-16): (250,100)은 (250,−100)과 세로 줄이 맞고, 직전 변과 직각
    const count = (name: string) =>
      page.evaluate((n) => (window as unknown as { Konva: { stages: { find(s: string): unknown[] }[] } }).Konva.stages[0]!.find(n).length, name)
    await expect.poll(() => count('.draw-right-angle')).toBe(1)
    expect(await count('.draw-guide')).toBeGreaterThan(0)
    // 정렬 안내선을 끄면 안내는 없고 길이는 그대로
    await page.getByRole('button', { name: '보기', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: '정렬 안내선' }).click()
    await page.mouse.move(to.x + 5, to.y)
    await page.mouse.move(to.x, to.y)
    await expect.poll(texts).toEqual(['150', '200'])
    expect(await count('.draw-right-angle')).toBe(0)
    expect(await count('.draw-guide')).toBe(0)
  })

  test('그리는 중 Ctrl+Z는 점 하나만, Esc는 그리기 취소(문서 그대로)', async ({ page }) => {
    await tentEditor(page).getByRole('button', { name: '+ 이너', exact: true }).click()
    await tentEditor(page).getByRole('menuitem', { name: '자유 그리기', exact: true }).click()
    await drawPoints(page, [
      [100, -100],
      [250, -100],
    ])
    await page.keyboard.press('ControlOrMeta+z')
    expect((await getUi(page)).drawing?.points).toEqual([[100, -100]])
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await getUi(page)).drawing).toBeNull()
    expect((await getDoc(page)).canUndo).toBe(false)
  })
})

test.describe('텐트 바꾸기', () => {
  test('상단 바 [텐트 바꾸기](2026-12-28) → 카드: 물건은 그대로·자동 이름은 새 텐트로·기록 1칸, Ctrl+Z 한 번에 원래 텐트', async ({ page }) => {
    await openEditorWith(page)
    const item = await addMat(page)
    const original = await getTent(page)

    await page.getByTestId('top-bar').getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await expect(swapDialog(page)).toBeVisible()
    await expect(swapDialog(page).getByRole('button', { name: LIVING_SHELL, exact: true })).toBeVisible({ timeout: 15_000 })
    await swapDialog(page).getByRole('button', { name: LIVING_SHELL, exact: true }).click()
    await expect(swapDialog(page)).toHaveCount(0)

    const doc = await getDoc(page)
    expect(doc.layout.tent.name).toBe(LIVING_SHELL)
    expect(doc.layout.sourcePresetId).toBe('generic/living-shell')
    expect(doc.layout.items).toEqual([item]) // 물건 좌표 그대로(§4.7-8)
    const ui = await getUi(page)
    expect(ui.mode).toBe('place')
    await expect(page.getByLabel('배치 이름')).toHaveValue(`${LIVING_SHELL} 배치`)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).name).toBe(TUNNEL)
    await expect(page.getByLabel('배치 이름')).toHaveValue(`${TUNNEL} 배치`)
    const back = await getDoc(page)
    expect(back.layout.tent).toEqual(original)
    expect(back.layout.items).toEqual([item]) // 한 번 되돌림 = 바꾸기만(물건 추가는 그대로)
    expect(back.canUndo).toBe(true)
  })

  test('텐트 편집 중에 바꿔도 배치 모드로 돌아와 새 텐트가 화면에 맞는다(2026-12-28)', async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await selectOuter(page)
    await tentEditor(page).getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await swapDialog(page).getByRole('button', { name: LIVING_SHELL, exact: true }).click()
    await expect.poll(async () => (await getUi(page)).mode).toBe('place')
    const ui = await getUi(page)
    expect(ui.tentTarget).toBeNull()
    expect(ui.vertexIndex).toBeNull()
    await expect(page.getByTestId('properties-panel')).toBeVisible()
  })

  test('[텐트 바꾸기] → [직접 만들기]에서 외곽을 그려 [이 텐트로 바꾸기]도 기록 1칸, 편집기 문서·훅은 그대로, 만들기 화면 항목은 남지 않는다', async ({
    page,
  }) => {
    await openEditorWith(page)
    const original = await getTent(page)
    const editUrl = page.url()
    await enterTentModeByUi(page)
    await tentEditor(page).getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await swapDialog(page).getByTestId('make-tent-card').click()
    await expect(swapDialog(page)).toHaveCount(0)
    await expect(tentMaker(page)).toBeVisible()
    await waitMakerReady(page)

    // 편집기 캔버스가 뒤에 있어도 만들기 화면 캔버스에 그려집니다(캔버스 두 개, 훅 두 개).
    await startMakerDrawing(page)
    await drawPoints(
      page,
      [
        [-250, -150],
        [250, -150],
        [250, 150],
      ],
      MAKER_HOOK,
    )
    await tentMaker(page).getByRole('toolbar', { name: '그리기' }).getByRole('button', { name: '그리기 완료' }).click()
    await expect.poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.outer.kind).toBe('polygon')
    expect(await getTent(page)).toEqual(original) // 편집기 문서는 그대로
    await makerNext(page)
    await expect(makerConfirm(page, '이 텐트로 바꾸기')).toBeInViewport({ ratio: 1 })

    await makerConfirm(page, '이 텐트로 바꾸기').click()
    await expect(tentMaker(page)).toHaveCount(0)
    await expect.poll(async () => (await getTent(page)).name).toBe('내 텐트')
    expect((await getTent(page)).outer).toEqual({ kind: 'polygon', points: [[-250, -150], [250, -150], [250, 150]] })
    expect(page.url()).toBe(editUrl)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    const doc = await getDoc(page)
    expect(doc.layout.sourcePresetId).toBeUndefined()
    expect(doc.canUndo).toBe(true)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).name).toBe(TUNNEL)
    expect(await getTent(page)).toEqual(original)
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('[직접 만들기]에서 그리는 중 창이 좁아져 휴대폰 화면이 되어도 찍은 점이 남아 이어 그리고, 뒤로 가기 한 번이면 편집기(전체 점검 2026-11-30)', async ({ page }) => {
    await openEditorWith(page)
    const original = await getTent(page)
    const editUrl = page.url()
    await enterTentModeByUi(page)
    await tentEditor(page).getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await swapDialog(page).getByTestId('make-tent-card').click()
    await waitMakerReady(page)
    await startMakerDrawing(page)
    await drawPoints(page, [[-150, -100], [150, -100]], MAKER_HOOK)

    const size = page.viewportSize()!
    await page.setViewportSize({ width: 700, height: size.height })
    await expect(tentMaker(page)).toHaveAttribute('data-layout', 'mobile')
    await waitViewStable(page, MAKER_HOOK)
    expect((await getUi(page, MAKER_HOOK)).drawing?.points).toEqual([[-150, -100], [150, -100]])
    await drawPoints(page, [[150, 100]], MAKER_HOOK)
    await drawDoneButton(page).click()
    await expect.poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.outer).toEqual({ kind: 'polygon', points: [[-150, -100], [150, -100], [150, 100]] })

    await page.setViewportSize(size)
    await expect(tentMaker(page)).toHaveAttribute('data-layout', 'desktop')
    expect((await getDoc(page, MAKER_HOOK)).layout.tent.outer.kind).toBe('polygon')
    await browserBack(page)
    await expect(tentMaker(page)).toHaveCount(0)
    expect(page.url()).toBe(editUrl)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    expect(await getTent(page)).toEqual(original)
  })

  test('만들기 화면을 연 채 PC→휴대폰→PC: 그때마다 그림이 보이는 자리에 맞고 확대 단추·축척도 제자리(2026-12-17)', async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await tentEditor(page).getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await swapDialog(page).getByTestId('make-tent-card').click()
    await waitMakerReady(page)
    await pickExample(page, '육각형')
    await waitViewStable(page, MAKER_HOOK)
    const size = page.viewportSize()!
    const zoomIn = tentMaker(page).getByRole('button', { name: '확대', exact: true })
    // 모양을 고르면 안내 줄이 사라져 캔버스가 커지므로, 지금 크기에 맞춘 보기를 기준으로 삼음
    await tentMaker(page).getByRole('button', { name: '맞춤 보기', exact: true }).click()
    const pc = { view: (await getUi(page, MAKER_HOOK)).view, zoomBox: await zoomIn.boundingBox() }

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(tentMaker(page)).toHaveAttribute('data-layout', 'mobile')
    await waitViewStable(page, MAKER_HOOK)
    // 400×346.4 육각형의 네 끝이 캔버스 안, 시트 위에 보임
    const canvas = (await page.getByTestId('maker-canvas-host').boundingBox())!
    const sheet = (await page.getByTestId('maker-sheet-host').boundingBox())!
    for (const [x, y] of [[-200, 0], [200, 0], [0, -173], [0, 173]] as const) {
      const at = await worldToClient(page, x, y, MAKER_HOOK)
      expect(at.x).toBeGreaterThanOrEqual(canvas.x)
      expect(at.x).toBeLessThanOrEqual(canvas.x + canvas.width)
      expect(at.y).toBeGreaterThanOrEqual(canvas.y)
      expect(at.y).toBeLessThanOrEqual(sheet.y)
    }

    await page.setViewportSize(size)
    await expect(tentMaker(page)).toHaveAttribute('data-layout', 'desktop')
    await waitViewStable(page, MAKER_HOOK)
    expect((await getUi(page, MAKER_HOOK)).insets.bottom).toBe(0)
    expect((await getUi(page, MAKER_HOOK)).view).toEqual(pc.view)
    expect(await zoomIn.boundingBox()).toEqual(pc.zoomBox)
  })

  test('PC 패널의 모서리 둥글기 칸이 패널 밖으로 잘리지 않는다(편집기·만들기 화면, 2026-12-17)', async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await selectOuter(page)
    const inside = async (scope: ReturnType<typeof tentEditor>) => {
      const box = (await scope.boundingBox())!
      const inputs = scope.locator('.tf-radius input')
      expect(await inputs.count()).toBeGreaterThan(4)
      for (const input of await inputs.all()) {
        const b = (await input.boundingBox())!
        expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width)
      }
    }
    await inside(tentEditor(page))
    await tentEditor(page).getByRole('button', { name: '텐트 바꾸기', exact: true }).click()
    await swapDialog(page).getByTestId('make-tent-card').click()
    await waitMakerReady(page)
    await pickExample(page, '육각형')
    await inside(makerPanel(page))
  })

  test('물건이 없는 배치 모드에도 「아직 놓은 물건이 없어요」 안내 창이 없다(소유자 요청 2026-12-21)', async ({ page }) => {
    await openEditorWith(page)
    expect((await getDoc(page)).layout.items).toHaveLength(0)
    await expect(page.getByTestId('canvas-overlay')).toBeVisible()
    await expect(page.getByText('아직 놓은 물건이 없어요')).toHaveCount(0)
    await expect(page.getByTestId('empty-card')).toHaveCount(0)
  })
})

test('이너 0개 텐트(티피): 면적 현황은 「이너 전체 —」·「바닥 전체」이고, 물건·텐트 모드에서도 깨지지 않는다', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openEditorWith(page, TIPI)
  const empty = await getDoc(page)
  expect(empty.layout.tent.inners).toEqual([])
  const stats = computeStats(empty.layout)
  expect(stats.totalInner.percent).toBeNull()
  expect(stats.totalFloor.name).toBe('바닥 전체')
  await expect(areaSummary(page)).toHaveText(statRowPattern(stats.totalInner))
  await expect(areaSummary(page)).toHaveText(statRowPattern(stats.totalFloor))

  await addMat(page)
  await dragItemTo(page, (await getDoc(page)).layout.items[0]!.id, 0, 0)
  const added = computeStats((await getDoc(page)).layout)
  expect(added.totalFloor.percent).toBeGreaterThan(0)
  await expect(areaSummary(page)).toHaveText(statRowPattern(added.totalFloor))

  await enterTentModeByUi(page)
  await selectOuter(page, [0, 0])
  await expect(tentEditor(page).getByRole('list', { name: '텐트 구성' }).getByRole('button')).toHaveText([/^외곽/, '+ 이너'])
  expect(errors).toEqual([])
})

test('화면 크기: 고르기 화면 가로 스크롤 없음, 만들기 화면 단계 버튼·도구 줄·패널·주 버튼이 보인다(1440×900)', async ({ page }) => {
  await openPickScreen(page)
  expect(await horizontalOverflowPx(pickScreen(page))).toBeLessThanOrEqual(0)
  await expect(pickScreen(page)).toHaveAttribute('data-layout', 'desktop')
  await openTentMaker(page)
  await expect(tentMaker(page)).toHaveAttribute('data-layout', 'desktop')
  await expect(tentMaker(page).getByRole('list', { name: '단계' })).toBeInViewport({ ratio: 1 })
  await expect(makerTools(page)).toBeInViewport({ ratio: 1 })
  await expect(makerPanel(page)).toBeInViewport()
  await expect(makerNextButton(page)).toBeInViewport({ ratio: 1 })
  expect(await horizontalOverflowPx(tentMaker(page))).toBeLessThanOrEqual(0)
  await pickExample(page, '정N각형')
  await makerNext(page)
  await expect(makerConfirm(page)).toBeInViewport({ ratio: 1 })
  expect(await horizontalOverflowPx(tentMaker(page))).toBeLessThanOrEqual(0)
})

function xy(p: { x: number; y: number }): [number, number] {
  return [p.x, p.y]
}

test.describe('상하좌우로만 이동(Shift, 소유자 요청)', () => {
  test('Shift를 누른 채 비스듬히 끌면 물건은 가로로만, 이너는 세로로만 움직이고(각 1칸), 그리기 점은 0·90°로 맞춘다', async ({ page }) => {
    await openEditorWith(page)
    const item = await addMat(page)
    const from = await worldToClient(page, item.x, item.y)
    await page.keyboard.down('Shift')
    await dragBetween(page, from, { x: from.x + 80, y: from.y + 25 })
    await page.keyboard.up('Shift')
    await expect.poll(async () => (await getDoc(page)).layout.items.find((i) => i.id === item.id)?.x).not.toBe(item.x)
    const moved = (await getDoc(page)).layout.items.find((i) => i.id === item.id)!
    expect(moved.y).toBe(item.y)
    expect(moved.x).toBeGreaterThan(item.x)

    await enterTentModeByUi(page)
    const inner = await innerNamed(page, '이너 1')
    const at = await worldToClient(page, inner.x, inner.y)
    await page.keyboard.down('Shift')
    await dragBetween(page, at, { x: at.x + 12, y: at.y + 50 })
    await page.keyboard.up('Shift')
    await expect.poll(async () => (await innerNamed(page, '이너 1')).y).not.toBe(inner.y)
    expect((await innerNamed(page, '이너 1')).x).toBe(inner.x)

    await tentEditor(page).getByRole('button', { name: '+ 이너', exact: true }).click()
    await tentEditor(page).getByRole('menuitem', { name: '자유 그리기', exact: true }).click()
    await drawPoints(page, [[100, -100]])
    const p2 = await worldToClient(page, 200, -70)
    await page.keyboard.down('Shift')
    await page.mouse.click(p2.x, p2.y)
    await page.keyboard.up('Shift')
    await nextFrames(page)
    expect((await getUi(page)).drawing?.points).toEqual([
      [100, -100],
      [200, -100],
    ])
  })
})

test('로컬 [텐트 프리셋으로 저장]: 제조사·모델로 presets/tents.json에 보내고 텐트 고르기 「브랜드」에 바로 보임(2026-10-15)', async ({ page }) => {
  let sent: { slug?: string; entry: { id: string; brand: string; model: string } } | null = null
  await page.route('**/__tentfit/tent-presets', async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({ json: { ok: true, file: 'presets/tents.json' } })
  })
  await openEditorWith(page)
  await enterTentModeByUi(page)
  const form = page.getByTestId('save-tent-preset')
  await form.getByLabel('제조사').fill('Snow Peak')
  await form.getByLabel('모델명').fill('Land Lock')
  await form.getByRole('button', { name: '텐트 프리셋으로 저장' }).click()
  await expect.poll(() => sent?.entry.id).toBe('snow-peak/land-lock')
  expect(sent!.slug).toBeUndefined() // 파일 이름 칸 없음(파일 하나)
  await expect(form.getByLabel('파일 이름(영문)')).toHaveCount(0)
  await expect(page.getByText(/텐트 프리셋에 넣었어요/)).toBeVisible()
  // 저장하면 배치가 그 프리셋에 연결: [프리셋 고치기]는 같은 id, 모델명을 바꾼 [새 프리셋으로 저장]은 새 id(2026-10-16)
  await expect(form.getByText('고칠 프리셋: snow-peak/land-lock')).toBeVisible()
  sent = null
  await form.getByRole('button', { name: '프리셋 고치기' }).click()
  await expect.poll(() => sent?.entry.id).toBe('snow-peak/land-lock')
  sent = null
  await form.getByLabel('모델명').fill('Land Lock Pro')
  await form.getByRole('button', { name: '새 프리셋으로 저장' }).click()
  await expect.poll(() => sent?.entry.id).toBe('snow-peak/land-lock-pro')
  await expect(form.getByText('고칠 프리셋: snow-peak/land-lock-pro')).toBeVisible()
  // 새로 고치지 않고(메모리 목록) 고르기 화면으로
  await page.evaluate(() => {
    window.location.hash = '#/pick'
  })
  // 브랜드마다 구역(제목 = 브랜드 이름): 「Snow Peak」 구역에 새 카드
  const section = page.getByRole('region', { name: 'Snow Peak' })
  await expect(section).toBeVisible()
  await expect(section.locator('[data-preset-id="snow-peak/land-lock"]')).toBeVisible()
  await expect(section.locator('[data-preset-id="snow-peak/land-lock-pro"]')).toBeVisible()
})

test.describe('폴대(소유자 요청 2026-12-21)', () => {
  test.beforeEach(async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
    await expect(tentEditor(page)).toBeVisible()
  })

  /** 첫 폴대의 b 끝(가로지르는 폴대·릿지폴) */
  const firstPoleB = async (page: Page) => {
    const p = (await getTent(page)).poles?.[0]
    return p !== undefined && p.kind !== 'post' ? p.b : null
  }

  test('가로지르는 폴대: 두 꼭짓점 근처를 누르면 꼭짓점에 붙어 들어가고, 발을 끌어 옮기고, 높이 칸으로 바꾼다(각 1칸 기록)', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 가로지르는 폴대' }).click()
    await expect(poles.getByText(/한쪽 발 자리를 누르세요/)).toBeVisible()
    await page.mouse.click(...xy(await worldToClient(page, -308, -158)))
    await expect(poles.getByText(/반대쪽 발 자리를 누르세요/)).toBeVisible()
    expect((await getTent(page)).poles).toBeUndefined()
    await page.mouse.click(...xy(await worldToClient(page, 308, 158)))
    await expect.poll(async () => (await getTent(page)).poles?.length).toBe(1)
    const pole = (await getTent(page)).poles![0]!
    expect(pole).toMatchObject({ kind: 'arch', a: [-310, -160], b: [310, 160], h: 100 })
    expect((await getUi(page)).poleId).toBe(pole.id)

    // 고른 폴대의 발(오른쪽 아래)을 끌어 (250, 100)으로: 10cm 격자 교차점
    await dragBetween(page, await worldToClient(page, 310, 160), await worldToClient(page, 250, 100))
    await expect.poll(() => firstPoleB(page)).toEqual([250, 100])
    expect((await getDoc(page)).inGesture).toBe(false)

    await setPanelNumber(poles, '높이', 130)
    await expect.poll(async () => (await getTent(page)).poles?.[0]?.h).toBe(130)
    await poles.getByLabel('높이').blur() // 입력칸 안의 Ctrl+Z는 글자 되돌리기
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).poles?.[0]?.h).toBe(100)
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => firstPoleB(page)).toEqual([310, 160])
  })

  test('가로지르는 폴대 기울이기(2026-12-22): 가운데 점을 옆으로 끌면 그만큼 기울고(1칸 기록), 되돌리면 똑바로, 곧은 선 가까이 놓아도 똑바로', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 가로지르는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, -100, -160)))
    await page.mouse.click(...xy(await worldToClient(page, -100, 160)))
    await expect.poll(async () => (await getTent(page)).poles?.length).toBe(1)
    await expect(poles.getByText('가운데 점을 끌면 기울일 수 있어요', { exact: false })).toBeVisible()
    const lean = async () => {
      const p = (await getTent(page)).poles?.[0]
      return p?.kind === 'arch' ? (p.lean ?? 0) : null
    }
    const top = async (x: number) => worldToClient(page, x, 0)
    await dragBetween(page, await top(-100), await top(-60))
    await expect.poll(async () => Math.abs((await lean()) ?? 0)).toBeCloseTo(40, 0)
    expect((await getTent(page)).poles?.[0]).toMatchObject({ a: [-100, -160], b: [-100, 160] })
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(lean).toBe(0)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect.poll(async () => Math.abs((await lean()) ?? 0)).toBeCloseTo(40, 0)
    // 휜 선의 꼭대기를 다시 잡아 곧은 선 자리로
    await dragBetween(page, await top(-60), await top(-100))
    await expect.poll(lean).toBe(0)
  })

  test('높이: 폴대가 생기면 [높이], 누르면 창에서 띠를 따로 켜고(기억) 면적 현황에 높이 줄·폴대 기준 안내, 패널에 앞·옆 모습', async ({ page }) => {
    const chip = page.getByRole('button', { name: '높이', exact: true })
    await expect(chip).toHaveCount(0)
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await setPanelNumber(poles, '높이', 180)
    await expect(poles.getByRole('img', { name: /앞에서 본 모습 · 가로 620cm · 가장 높은 곳 180cm/ })).toBeVisible()
    await expect(poles.getByRole('img', { name: /옆에서 본 모습 · 세로 320cm/ })).toBeVisible()
    const rows = page.getByRole('group', { name: '높이(폴대 기준)' })
    await expect(rows).toContainText('가장 높은 곳180cm')
    await expect(page.getByText('높이는 폴대와 팩 지점으로 계산한 근사치입니다.', { exact: false })).toBeVisible()
    await expect(chip).toHaveAttribute('aria-expanded', 'false')
    await chip.click()
    const panel = page.getByRole('group', { name: '높이 보기 설정' })
    const lie = panel.getByRole('button', { name: '누울 수 있는 곳(40cm 이상)' })
    await lie.click()
    await expect(lie).toHaveAttribute('aria-pressed', 'true')
    await expect(panel.getByRole('button', { name: '앉을 수 있는 곳(90cm 이상)' })).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => localStorage.getItem('tentfit.heightLie'))).toBe('true')
    await panel.getByRole('button', { name: '닫기' }).click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    // 배치 모드에서도 띠(그리고 폴대)를 보입니다
    await exitTentModeByUi(page)
    expect((await getUi(page)).heightLie).toBe(true)
  })

  test('배치 화면에 꽂는 폴대 자리를 점으로(소유자 요청 2026-12-22): 높이 보기를 켜지 않아도 보이고, 물건에 가리지 않으며, 누르면 물건이 잡힌다', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    const posts = () =>
      page.evaluate(() => {
        type N = { x(): number; y(): number; isVisible(): boolean; getLayer(): { index: number } }
        const stage = (window as unknown as { Konva: { stages: { find(s: string): N[]; getLayers(): N[] }[] } }).Konva.stages[0]!
        return stage.find('.post-mark').map((n) => ({ at: [n.x(), n.y()], layer: n.getLayer().index }))
      })
    await poles.getByRole('button', { name: '+ 가로지르는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, -308, -158)))
    await page.mouse.click(...xy(await worldToClient(page, 308, 158)))
    await exitTentModeByUi(page)
    expect(await posts()).toEqual([]) // 가로지르는 폴대는 표시하지 않음
    await enterTentModeByUi(page)
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(async () => (await getTent(page)).poles?.length).toBe(2)
    await exitTentModeByUi(page)
    expect((await getUi(page)).heightLie).toBe(false)
    const [mark] = await posts()
    expect(mark!.at).toEqual([0, 0])
    const item = await createItem(page)
    await dragItemTo(page, item.id, 0, 0)
    expect(mark!.layer).toBeGreaterThan(await page.evaluate((id) => (window as unknown as { Konva: { stages: { findOne(s: string): { getLayer(): { index: number } } }[] } }).Konva.stages[0]!.findOne(`#${id}`).getLayer().index, item.id))
    await page.keyboard.press('Escape')
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(async () => (await getUi(page)).selection).toEqual([item.id])
  })

  test('실시간 높이 보기: 마우스를 올린 자리 높이·텐트 밖, 캔버스를 누르면 꺼지고 고르기로 이어지지 않으며, 바깥 누름·Esc로도 꺼진다', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await setPanelNumber(poles, '높이', 180)
    await poles.getByLabel('높이', { exact: true }).blur()
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await getUi(page)).poleId).toBeNull()
    const probeText = () =>
      page.evaluate(
        () =>
          (window as unknown as { Konva: { stages: { findOne(s: string): { text(): string } | undefined }[] } }).Konva.stages[0]!.findOne('.height-probe-text')?.text() ??
          null,
      )
    const start = async () => {
      await page.getByRole('button', { name: '높이', exact: true }).click()
      await page.getByRole('group', { name: '높이 보기 설정' }).getByRole('button', { name: '실시간 높이 보기' }).click()
      await expect.poll(async () => (await getUi(page)).heightProbe).toBe(true)
    }
    await start()
    await expect(page.getByText('캔버스에 마우스를 올리면 그 자리 높이가 나와요. 다른 곳을 누르면 꺼져요')).toBeVisible()
    await page.mouse.move(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(probeText).toBe('높이 180cm')
    // 620×320 외곽 가운데 180cm 기둥: (155, 0)은 높이 90
    await page.mouse.move(...xy(await worldToClient(page, 155, 0)))
    await expect.poll(probeText).toBe('높이 90cm')
    await page.mouse.move(...xy(await worldToClient(page, 0, 210)))
    await expect.poll(probeText).toBe('텐트 밖')
    const view = (await getUi(page)).view
    // 캔버스를 누르면(기둥 위) 꺼지고 기둥을 고르지 않음
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(async () => (await getUi(page)).heightProbe).toBe(false)
    expect((await getUi(page)).poleId).toBeNull()
    expect((await getUi(page)).view).toEqual(view)
    await expect.poll(probeText).toBeNull()
    // 캔버스 밖(격자 칩)을 누르면 꺼짐
    await start()
    await page.getByRole('button', { name: /^격자 \d+cm$/ }).click()
    await expect.poll(async () => (await getUi(page)).heightProbe).toBe(false)
    // Esc
    await start()
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await getUi(page)).heightProbe).toBe(false)
  })
  test('옆면 보기(2026-12-21): [옆에서]를 누르면 바로 앞면(오른쪽 패널, 2026-12-28), 텐트 둘레 화살표로 다른 면, 벽 밖으로 나간 자리는 단면 선만 빨갛게, [닫기]', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await setPanelNumber(poles, '높이', 180)
    await poles.getByLabel('높이', { exact: true }).blur()
    await page.keyboard.press('Escape')
    await exitTentModeByUi(page)
    // 높이 200cm 물건(180cm 기둥보다 높음): 높이는 모양 편집 화면에서
    const tall = await createItem(page, { name: '키 큰 장', shape: { kind: 'rect', w: 50, h: 35 } })
    await page.getByTestId('properties-panel').getByRole('button', { name: '모양 편집' }).click()
    const maker = page.getByTestId('tent-maker')
    await setPanelNumber(maker, '높이', 200)
    await maker.getByRole('button', { name: '이 모양으로 적용' }).click()
    await expect(maker).toHaveCount(0)
    await expect.poll(async () => (await getDoc(page)).layout.items.find((it) => it.id === tall.id)?.height).toBe(200)
    await dragItemTo(page, tall.id, 0, 0)

    const chip = page.getByRole('button', { name: '옆에서', exact: true })
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('side-view-panel').getByRole('img', { name: /^앞에서 본 모습/ })).toBeVisible()
    // 앞 화살표는 텐트(620×320) 아래 끝보다 아래
    const front = page.getByRole('button', { name: '앞에서 보기' })
    const bottom = (await worldToClient(page, 0, 160)).y
    expect((await front.boundingBox())!.y).toBeGreaterThan(bottom)
    await page.getByRole('button', { name: '오른쪽에서 보기' }).click()
    const panel = page.getByTestId('side-view-panel')
    await expect(panel.getByRole('img', { name: '오른쪽에서 본 모습 · 바닥 폭 320cm · 가장 높은 곳 180cm' })).toBeVisible()
    await expect(panel.locator(`[data-part="item"][data-id="${tall.id}"]`)).toHaveAttribute('data-clash', 'true')
    // 천장선: 그 물건 바로 위 텐트 높이, 상자 안으로 들어온 부분은 빨갛게
    await expect(panel.locator(`[data-part="ceiling"][data-id="${tall.id}"]`)).toHaveCount(1)
    await expect(panel.locator(`[data-part="ceiling-over"][data-id="${tall.id}"]`)).toHaveCount(1)
    await expect(panel.getByText(/빨간 선은 물건이 텐트 벽 밖으로 나간 자리/)).toBeVisible()
    await panel.getByRole('group', { name: '보는 면' }).getByRole('button', { name: '앞' }).click()
    await expect(panel.getByRole('img', { name: '앞에서 본 모습 · 바닥 폭 620cm · 가장 높은 곳 180cm' })).toBeVisible()
    await expect(front).toHaveAttribute('aria-pressed', 'true')
    // 속성 패널은 그 아래 그대로
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    await panel.getByRole('button', { name: '닫기' }).click()
    await expect(panel).toHaveCount(0)
    await expect(front).toHaveCount(0)
    expect((await getUi(page)).sideView).toBeNull()
  })

  test('이너텐트 연결점(2026-12-21): 이너를 고르고 [+ 연결점]으로 여러 개 찍고(바닥 밖은 알림), 끌어 옮기고, 「천과 간격」을 고치고, Delete로 지운다', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(async () => (await getTent(page)).poles?.length).toBe(1)
    // 이너 1(가운데 (−200, 0), 220×300)을 고르면 칸이 생김. 연결점이 없으면 자동
    await tentEditor(page).getByRole('list', { name: '텐트 구성' }).getByRole('button', { name: /이너 1/ }).click()
    const links = tentEditor(page).getByRole('group', { name: '이너텐트 연결점' })
    await expect(links.getByText(/자동 계산해요/)).toBeVisible()
    await links.getByRole('button', { name: '+ 연결점' }).click()
    await expect(links.getByRole('status')).toHaveText(/이너 바닥 위 연결점 자리를 누르세요/)
    await page.mouse.click(...xy(await worldToClient(page, -200, 0)))
    await page.mouse.click(...xy(await worldToClient(page, -160, 0)))
    await expect.poll(async () => (await getTent(page)).inners[0]!.links).toEqual([
      [0, 0],
      [40, 0],
    ])
    await page.mouse.click(...xy(await worldToClient(page, 100, 0))) // 전실
    await expect(page.getByText('이너텐트 연결점은 이너 바닥 안에 찍어 주세요')).toBeVisible()
    await links.getByRole('button', { name: '완료' }).click()
    const rows = links.getByRole('list', { name: '연결점 목록' }).getByRole('button')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toHaveText(/연결점 1높이 \d+cm/)

    // 두 번째 점을 끌어 (−160, 30)으로(고르기도 됨)
    await dragBetween(page, await worldToClient(page, -160, 0), await worldToClient(page, -160, 30))
    await expect.poll(async () => (await getTent(page)).inners[0]!.links?.[1]).toEqual([40, 30])
    await expect(links.getByRole('button', { name: /연결점 2/ })).toHaveAttribute('aria-pressed', 'true')
    expect((await getDoc(page)).inGesture).toBe(false)

    await setPanelNumber(links, '천과 간격', 20)
    await expect.poll(async () => (await getTent(page)).inners[0]!.gap).toBe(20)
    await links.getByLabel('천과 간격').blur()
    await page.keyboard.press('Delete')
    await expect.poll(async () => (await getTent(page)).inners[0]!.links).toEqual([[0, 0]])
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(async () => (await getTent(page)).inners[0]!.links?.length).toBe(2)
  })

  test('꽂는 폴대: 한 번 누르면 들어가고, 빈 곳을 누르면 고르기가 풀리며, 폴대를 누르면 다시 고르고 Delete로 지운다', async ({ page }) => {
    const poles = tentEditor(page).getByRole('group', { name: '폴대' })
    await poles.getByRole('button', { name: '+ 꽂는 폴대' }).click()
    await page.mouse.click(...xy(await worldToClient(page, 0, 0)))
    await expect.poll(async () => (await getTent(page)).poles?.[0]).toMatchObject({ kind: 'post', at: [0, 0], h: 120 })
    await expect(poles.getByRole('button', { name: /꽂는 폴대 1/ })).toHaveAttribute('aria-pressed', 'true')
    // 빈 곳(텐트 밖)
    await page.mouse.click(...xy(await worldToClient(page, 0, 260)))
    await expect.poll(async () => (await getUi(page)).poleId).toBeNull()
    await page.mouse.click(...xy(await worldToClient(page, 1, 1)))
    await expect.poll(async () => (await getUi(page)).poleId).not.toBeNull()
    await page.keyboard.press('Delete')
    await expect.poll(async () => (await getTent(page)).poles).toBeUndefined()
  })
})

test('텐트 형태(소유자 요청 2026-12-22): 돔 6각 → 되돌리기 → 캔버스에서 폴대를 누르면 편집 칸 → 터널로 바꿔 시작하면 폴대 셋이 그대로 편집기에', async ({ page }) => {
  await openPickScreen(page)
  await openTentMaker(page)
  const tool = (name: string) => makerTools(page).getByRole('button', { name, exact: true })
  const maker = tentMaker(page)
  await tool('돔텐트').click()
  await waitMakerReady(page)
  await maker.getByRole('button', { name: '6각', exact: true }).click()
  expect((await getDoc(page, MAKER_HOOK)).layout.tent.poles).toHaveLength(3)
  await maker.getByRole('button', { name: '실행 취소' }).click()
  await expect(maker.getByRole('button', { name: '4각', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await waitViewStable(page, MAKER_HOOK)
  await page.mouse.click(...xy(await worldToClient(page, -55, -50, MAKER_HOOK)))
  await expect(makerPanel(page)).toBeVisible()
  await maker.getByRole('button', { name: '돔텐트 숫자로 고치기' }).click()
  await expect(maker.getByRole('region', { name: '돔텐트' })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 640 })
  // 맨 아래 [자세히 고치기]를 눌러도 편집 칸은 맨 위부터, 거기서 다른 형태를 골라도 숫자 칸은 맨 위부터 보임
  await maker.getByRole('button', { name: '자세히 고치기' }).click()
  await expect(maker.getByRole('button', { name: '돔텐트 숫자로 고치기' })).toBeInViewport({ ratio: 1 })
  await maker.getByRole('group', { name: '폴대' }).scrollIntoViewIfNeeded()
  await tool('터널텐트').click()
  await expect(maker.getByRole('heading', { name: '터널텐트' })).toBeInViewport({ ratio: 1 })
  await expect(tool('터널텐트')).toHaveAttribute('aria-pressed', 'true')
  await makerNext(page)
  await makerConfirm(page).click()
  await waitReady(page)
  expect((await getDoc(page)).layout.tent.poles).toHaveLength(3)
})

test.describe('정렬 검수(소유자 요청 2026-12-22)', () => {
  test('[직접 만들기] 카드 내용은 카드 가운데에 있다', async ({ page }) => {
    await openPickScreen(page)
    expect(Math.abs((await textInset(makeCard(page).locator('.tf-makecard__sub'))).dy)).toBeLessThanOrEqual(2)
    const card = (await makeCard(page).boundingBox())!
    const plus = (await makeCard(page).locator('.tf-makecard__plus').boundingBox())!
    const sub = (await makeCard(page).locator('.tf-makecard__sub').boundingBox())!
    expect(Math.abs(plus.y - card.y - (card.y + card.height - (sub.y + sub.height)))).toBeLessThanOrEqual(2)
  })

  test('만들기 화면 오른쪽 패널은 이름 칸과 아래 내용의 왼쪽 선이 같다', async ({ page }) => {
    await openPickScreen(page)
    await openTentMaker(page)
    const name = (await tentMaker(page).getByText('텐트 이름', { exact: true }).boundingBox())!
    const heading = (await makerPanel(page).getByRole('heading').first().boundingBox())!
    expect(Math.abs(name.x - heading.x)).toBeLessThanOrEqual(1)
  })

  test('좁은 창(1024px)에서도 모드 표시와 오른쪽 위 칩이 겹치지 않고, 높이 창이 캔버스 밖으로 나가지 않는다(2026-12-28)', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 700 })
    await openPickScreen(page)
    await page.getByRole('searchbox', { name: '텐트 찾기' }).fill('빌리지 13')
    await pickCard(page, 'Village 13').click()
    await waitReady(page)
    const mode = (await page.locator('.shell-modechip').boundingBox())!
    const corner = (await page.locator('.tf-corner').boundingBox())!
    expect(mode.y).toBeGreaterThanOrEqual(corner.y + corner.height)
    await page.getByRole('button', { name: '높이', exact: true }).click()
    const canvas = (await page.getByTestId('canvas-host').boundingBox())!
    const panel = (await page.getByRole('group', { name: '높이 보기 설정' }).boundingBox())!
    expect(panel.x).toBeGreaterThanOrEqual(canvas.x)
    expect(panel.x + panel.width).toBeLessThanOrEqual(canvas.x + canvas.width)
    // PC 화면의 가장 좁은 폭: 칩은 두 줄로 나뉘고 상단 바 글자는 한 줄
    await page.setViewportSize({ width: 768, height: 700 })
    await waitViewStable(page)
    const host = (await page.getByTestId('canvas-host').boundingBox())!
    for (const name of ['위에서', '높이', '배경 이미지']) {
      const box = (await page.locator('.tf-corner').getByRole('button', { name, exact: true }).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(host.x)
      expect(box.x + box.width).toBeLessThanOrEqual(host.x + host.width)
      expect(box.height).toBeLessThanOrEqual(36)
    }
    const chips = (await page.locator('.tf-corner').boundingBox())!
    expect((await page.locator('.shell-modechip').boundingBox())!.y).toBeGreaterThanOrEqual(chips.y + chips.height)
    const bar = page.getByTestId('top-bar')
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    expect(await bar.getByRole('button', { name: '텐트 바꾸기' }).evaluate((el) => el.getClientRects().length && el.firstElementChild!.getBoundingClientRect().height)).toBeLessThan(30)
  })

  test('물건 그리기 화면의 위쪽 버튼은 오른쪽 끝에 있고, 이름 칸과 높이 칸이 붙지 않는다', async ({ page }) => {
    await openEditorWith(page)
    await page.getByRole('button', { name: '그려서 만들기' }).click()
    const actions = (await page.locator('.tf-maker__actions').boundingBox())!
    expect(1440 - (actions.x + actions.width)).toBeLessThanOrEqual(16)
    const name = (await page.locator('.tf-maker__name input').first().boundingBox())!
    const heightLabel = (await page.locator('.tf-maker__name').getByText('높이', { exact: true }).boundingBox())!
    expect(heightLabel.y - (name.y + name.height)).toBeGreaterThanOrEqual(8)
  })
})

test('처음 온 사람 안내(소유자 요청 2026-12-22): 그림 → 텐트 만들기 → 놓기·옮기기·사람 올리기·빗금·옆면을 해내면 넘어가고, 끝내면 다시 안 뜨며 「사용법」에서 다시 시작', async ({ page }) => {
  await openPickScreen(page, { newcomer: true })
  await expect(heroPicture(page)).toBeInViewport({ ratio: 1 })
  // PC는 그림이 제목 옆이라 텐트 찾기와 [직접 만들기]가 아래로 밀리지 않음
  expect((await pickScreen(page).getByRole('searchbox', { name: '텐트 찾기' }).boundingBox())!.y).toBeLessThan(330)
  expect((await makeCard(page).boundingBox())!.y).toBeLessThan(400)
  await openTentMaker(page)
  await page.getByTestId('tent-maker').getByRole('button', { name: '돔텐트', exact: true }).click()
  await makerNext(page)
  await makerConfirm(page).click()
  await waitReady(page)

  const bar = guideBar(page)
  await expect(bar).toContainText('1/5')
  // 캔버스를 가리지 않음: 안내 줄 아래에서 캔버스가 시작
  const barBox = (await bar.boundingBox())!
  expect((await page.getByTestId('canvas-host').boundingBox())!.y).toBeGreaterThanOrEqual(barBox.y + barBox.height)

  await page.getByRole('button', { name: 'Eclipse All-Season Regular 추가', exact: true }).click()
  await expect(bar).toContainText('2/5')
  const item = (await getDoc(page)).layout.items[0]!
  await dragBetween(page, await worldToClient(page, item.x, item.y), await worldToClient(page, item.x + 60, item.y))
  await expect(bar).toContainText('3/5')
  await expect(bar).toContainText('[사람]')
  await page.getByRole('button', { name: '누운 사람 추가' }).click()
  await expect(bar).toContainText('사람을 끌어')
  const person = (await getDoc(page)).layout.items[1]!
  await dragBetween(page, await worldToClient(page, person.x, person.y), await worldToClient(page, item.x + 60, item.y))
  await expect(bar).toContainText('4/5')
  await guideButton(page, '다음').click()
  await expect(bar).toContainText('5/5')
  await page.getByRole('button', { name: '옆에서', exact: true }).click()
  await expect(bar).toContainText('자동으로 저장돼요')
  await guideButton(page, '끝내기').click()
  await expect(bar).toHaveCount(0)

  await page.waitForTimeout(1300) // 1초 뒤 저장
  await page.reload()
  await waitReady(page)
  await expect(bar).toHaveCount(0)
  await page.getByRole('button', { name: '파일', exact: true }).click()
  await page.getByRole('menuitem', { name: '사용법' }).click()
  await page.getByRole('dialog', { name: '사용법' }).getByRole('button', { name: '따라 하기 시작' }).click()
  await expect(bar).toContainText('1/5')
})
