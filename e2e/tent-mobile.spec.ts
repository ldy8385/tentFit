// 휴대폰(390×844, 터치) 텐트 흐름. playwright.config.ts의 mobile 프로젝트가 mobile.spec.ts와 함께 돌립니다.
// 캔버스 터치는 CDP(helpers.ts의 Fingers)로, 버튼은 locator.tap()으로 누릅니다.
import { expect, test, type Page } from '@playwright/test'
import type { Pt } from '../src/core/model'
import {
  Fingers,
  fitView,
  getAppLayouts,
  getDoc,
  getUi,
  isCanvasAt,
  MAKER_HOOK,
  nextFrames,
  openEditorWith,
  pickOpenPoint,
  touchDrag,
  touchSecondFinger,
  waitMakerReady,
  waitReady,
  worldToClient,
  type ClientPt,
} from './helpers'
import {
  MIN_CANVAS_ABOVE_SHEET_PX,
  DOME,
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
  makerConfirm,
  makerNext,
  makerNextButton,
  makerPanel,
  makerSheet,
  makerTools,
  onMakerHistoryEntry,
  openPickScreen,
  openTentMaker,
  pickCard,
  pickExample,
  pickScreen,
  selectOuter,
  swapDialog,
  startMakerDrawing,
  tapCanvas,
  tentMaker,
  tentSheet,
  toast,
  toolbar,
  vertexClient,
} from './tentFlows'
import { finishAdding } from './mobileFlows'

/** 휴대폰 툴바 [+이너 ▾] → 메뉴 항목 */
async function toolbarInner(page: Page, item: '사각형' | '사다리꼴' | '정N각형' | '원' | '자유 그리기'): Promise<void> {
  await toolbar(page).getByRole('button', { name: '+이너', exact: true }).tap()
  await toolbar(page).getByRole('menuitem', { name: item, exact: true }).tap()
  await nextFrames(page)
}

/** 텐트 시트가 열리고 셸이 시트 높이를 insets.bottom에 넣은 뒤, 시트 위 영역에 맞춤 보기를 합니다. */
async function frameAboveTentSheet(page: Page): Promise<void> {
  await expect(tentSheet(page)).toBeVisible()
  await expect.poll(async () => (await getUi(page)).insets.bottom).toBeGreaterThan(0)
  await fitView(page)
}

test.describe('고르기·만들기 화면(390×844)', () => {
  test('이름 찾기: 휴대폰은 한 줄짜리 목록이고, 한글로 찾아 [×]로 지운다(소유자 요청 2026-12-28)', async ({ page }) => {
    await openPickScreen(page)
    const card = pickCard(page, TUNNEL)
    expect((await card.boundingBox())!.height).toBeLessThan(100)
    const search = pickScreen(page).getByRole('searchbox', { name: '텐트 찾기' })
    await search.fill('몽가')
    await expect(pickScreen(page).getByRole('status')).toHaveText('찾은 텐트 1개')
    await expect(pickCard(page, 'Mongar 2')).toBeInViewport({ ratio: 1 })
    expect(await horizontalOverflowPx(pickScreen(page))).toBeLessThanOrEqual(0)
    await pickScreen(page).getByRole('button', { name: '검색어 지우기' }).tap()
    await expect(card).toBeVisible()
  })

  test('만들기 화면: ‹·단계·도구 줄·시트·[다음]이 보이고, 탭 = 점(끌기·두 손가락은 화면만), 변 길이 칸에 포커스해도 그 칸과 [다음]이 보인다', async ({
    page,
  }) => {
    await openPickScreen(page)
    await expect(pickScreen(page)).toHaveAttribute('data-layout', 'mobile')
    expect(await horizontalOverflowPx(pickScreen(page))).toBeLessThanOrEqual(0)

    await openTentMaker(page)
    await waitMakerReady(page)
    await expect(tentMaker(page)).toHaveAttribute('data-layout', 'mobile')
    // 휴대폰은 [취소] 없이 ‹와 주 버튼. 도구 줄은 가로 스크롤(설계 §1.2)이라 그 안은 보지 않습니다.
    await expect(tentMaker(page).getByRole('button', { name: '뒤로', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(makerNextButton(page)).toBeInViewport({ ratio: 1 })
    await expect(tentMaker(page).getByRole('button', { name: '취소', exact: true })).toHaveCount(0)
    await expect(makerTools(page)).toBeInViewport()
    // 최종 리뷰: 도구 다섯 개가 스크롤 없이 모두 보임([자유 그리기] 포함)
    for (const name of ['사각형', '사다리꼴', '오각형(전실)', '육각형', '정N각형', '원', '자유 그리기']) {
      await expect(makerTools(page).getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    }
    await expect(makerSheet(page)).toBeVisible()
    expect(await horizontalOverflowPx(tentMaker(page), '.tf-maker__tools')).toBeLessThanOrEqual(0)

    await startMakerDrawing(page)
    await expect(makerSheet(page)).toHaveCount(0) // 그리는 중에는 시트를 숨김
    const pts: Pt[] = [
      [-150, -100],
      [150, -100],
      [150, 100],
    ]
    await drawPoints(page, pts.slice(0, 2), MAKER_HOOK)

    // 한 손가락 끌기 = 화면 이동, 점 없음
    const view0 = (await getUi(page, MAKER_HOOK)).view
    const a = await worldToClient(page, 0, 0, MAKER_HOOK)
    await touchDrag(page, a, { x: a.x + 40, y: a.y + 30 }, 10)
    await nextFrames(page)
    expect((await getUi(page, MAKER_HOOK)).drawing?.points).toEqual(pts.slice(0, 2))
    expect((await getUi(page, MAKER_HOOK)).view).not.toEqual(view0)

    // 두 손가락 = 확대, 점 없음
    const zoom0 = (await getUi(page, MAKER_HOOK)).view.zoom
    const c = await worldToClient(page, 0, 0, MAKER_HOOK)
    const fingers = await Fingers.open(page)
    try {
      await fingers.down(1, { x: c.x - 40, y: c.y })
      await fingers.down(2, { x: c.x + 40, y: c.y })
      await fingers.move({ 1: { x: c.x - 80, y: c.y }, 2: { x: c.x + 80, y: c.y } }, 8)
      await fingers.up(2)
      await fingers.up(1)
    } finally {
      await fingers.detach()
    }
    await nextFrames(page)
    expect((await getUi(page, MAKER_HOOK)).view.zoom).toBeGreaterThan(zoom0)
    expect((await getUi(page, MAKER_HOOK)).drawing?.points).toEqual(pts.slice(0, 2))

    // 확대로 다음 점이 화면 밖에 있을 수 있어 맞춤 보기로 되돌린 뒤 찍습니다(보기는 기록 밖).
    await fitView(page, MAKER_HOOK)
    await drawPoints(page, pts.slice(2), MAKER_HOOK)
    await drawDoneButton(page).tap()
    await expect.poll(async () => (await getDoc(page, MAKER_HOOK)).layout.tent.outer.kind).toBe('polygon')
    await expect(makerSheet(page)).toBeVisible()

    await makerPanel(page).getByRole('button', { name: '변 길이 표' }).tap()
    const edge = makerPanel(page).getByLabel('변 1', { exact: true })
    await edge.tap()
    await expect(edge).toBeFocused()
    await expect(edge).toBeInViewport({ ratio: 1 })
    await expect(makerNextButton(page)).toBeInViewport({ ratio: 1 })
  })

  test('‹는 배치를 만들지 않고, 예시 → [다음] → [✓ 시작]은 새 배치를 연 뒤 뒤로 가기 한 번에 고르기 화면', async ({ page }) => {
    await openPickScreen(page)
    await openTentMaker(page)
    await tentMaker(page).getByRole('button', { name: '뒤로', exact: true }).tap()
    await expect(tentMaker(page)).toHaveCount(0)
    expect(await onMakerHistoryEntry(page)).toBe(false)
    expect(await getAppLayouts(page)).toHaveLength(0)

    await openTentMaker(page)
    await pickExample(page, '사각형')
    await makerNext(page)
    await expect(makerConfirm(page)).toHaveText('✓ 시작')
    await makerConfirm(page).tap()
    await waitReady(page)
    const doc = await getDoc(page)
    expect(doc.layout.name).toBe('내 텐트 배치')
    expect(doc.layout.tent.outer).toEqual({ kind: 'rect', w: 400, h: 300 })
    expect(doc.canUndo).toBe(false)
    expect((await getUi(page)).mode).toBe('place')
    expect(await getAppLayouts(page)).toHaveLength(1)

    await browserBack(page)
    await expect(page).toHaveURL(/#\/pick$/)
    await expect(pickScreen(page)).toBeVisible()
    await expect(tentMaker(page)).toHaveCount(0)
    expect(await onMakerHistoryEntry(page)).toBe(false) // 만들기 화면 항목에 멈춰 헛돌지 않음
  })
})

test('아래 [텐트] → [다른 텐트로 바꾸기](소유자 승인 2026-12-28): 놓은 물건은 그대로, 바꾼 텐트가 화면에 다 보인다', async ({ page }) => {
  await openEditorWith(page)
  await toolbar(page).getByRole('button', { name: '+물건' }).tap()
  await page.getByTestId('library-sheet').getByRole('button', { name: '누운 사람 추가' }).tap()
  await finishAdding(page)
  const items = (await getDoc(page)).layout.items
  await toolbar(page).getByRole('button', { name: '텐트', exact: true }).tap()
  const menu = toolbar(page).getByRole('menu')
  const box = (await menu.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await menu.getByRole('menuitem', { name: '다른 텐트로 바꾸기' }).tap()
  await swapDialog(page).getByRole('searchbox', { name: '텐트 찾기' }).fill('빌리지 13')
  await swapDialog(page).getByRole('button', { name: 'Village 13', exact: true }).tap()
  await expect(swapDialog(page)).toHaveCount(0)
  await expect.poll(async () => (await getTent(page)).name).toBe('Village 13')
  expect((await getDoc(page)).layout.items).toEqual(items)
  await expect(page.getByLabel('배치 이름')).toHaveValue('Village 13 배치')
  for (const [x, y] of [[-237, 0], [237, 0], [0, -160], [0, 160]] as const) {
    await expect.poll(async () => isCanvasAt(page, await worldToClient(page, x, y))).toBe(true)
  }
})

test.describe('텐트 편집 모드(터치)', () => {
  test.beforeEach(async ({ page }) => {
    await openEditorWith(page)
    await enterTentModeByUi(page)
  })

  test('툴바는 [+이너 ▾] [완료]뿐이고, 대상을 고르면 텐트 시트(× 「선택 해제」)가 열린다. [완료]로 배치 모드', async ({ page }) => {
    await expect(toolbar(page)).toHaveAttribute('data-mode', 'tent')
    await expect(toolbar(page).getByRole('button')).toHaveText(['이너', '완료'])
    await expect(toolbar(page).getByRole('button', { name: '+이너', exact: true })).toBeVisible()

    await selectOuter(page)
    await expect(tentSheet(page)).toBeVisible()
    expect((await getUi(page)).mobileSheet).toBe('tent')
    await tentSheet(page).getByRole('button', { name: '선택 해제', exact: true }).tap()
    await expect(tentSheet(page)).toHaveCount(0)
    const cleared = await getUi(page)
    expect(cleared.tentTarget).toBeNull()
    expect(cleared.mode).toBe('tent')

    await toolbarInner(page, '사각형')
    await expect.poll(async () => (await getTent(page)).inners.length).toBe(2)
    const added = (await getTent(page)).inners[1]!
    expect((await getUi(page)).tentTarget).toEqual({ innerId: added.id })
    await expect(tentSheet(page)).toBeVisible()

    await exitTentModeByUi(page)
    await expect(tentSheet(page)).toHaveCount(0)
    await expect(toolbar(page).getByRole('button', { name: '+물건', exact: true })).toBeVisible()
  })

  test('툴바 [+이너 ▾] → 자유 그리기: 툴바가 [점 되돌리기][완료][그리기 취소]로 바뀌고 시트가 닫히며, 탭 4번 + [완료] = 새 이너(1칸)', async ({
    page,
  }) => {
    await toolbarInner(page, '자유 그리기')
    await expect(toolbar(page).getByRole('button')).toHaveText(['점 되돌리기', '완료', '그리기 취소'])
    await expect(tentSheet(page)).toHaveCount(0)
    const pts: Pt[] = [
      [100, -100],
      [250, -100],
      [250, 100],
      [100, 100],
    ]
    await drawPoints(page, pts)
    expect((await getUi(page)).drawing?.points).toEqual(pts)
    expect((await getDoc(page)).canUndo).toBe(false)
    // Review Focus 1: 누르는 중 터치가 취소되면 점이 생기지 않고 찍은 점은 남음
    const cancelAt = await worldToClient(page, 180, 0)
    const fingers = await Fingers.open(page)
    try {
      await fingers.down(1, cancelAt)
      await fingers.cancel()
    } finally {
      await fingers.detach()
    }
    await nextFrames(page)
    expect((await getUi(page)).drawing?.points).toEqual(pts)
    await toolbar(page).getByRole('button', { name: '점 되돌리기', exact: true }).tap()
    expect((await getUi(page)).drawing?.points).toEqual(pts.slice(0, 3))
    await drawPoints(page, pts.slice(3))
    await drawDoneButton(page).tap()
    await expect.poll(async () => (await getTent(page)).inners.length).toBe(2)
    const added = (await getTent(page)).inners[1]!
    expect(added).toMatchObject({ x: 175, y: 0 })
    await expect(tentSheet(page)).toBeVisible()
    await expect(toolbar(page).getByRole('button')).toHaveText(['이너', '완료'])
    expect((await getDoc(page)).canUndo).toBe(true)
  })

  test('Review Focus 1: 꼭짓점을 끄는 중 두 번째 손가락이 닿으면 시작 위치로 되돌리고 기록을 남기지 않는다', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    await frameAboveTentSheet(page)
    const first = await vertexClient(page, 'outer', 1) // 오른쪽 위 꼭짓점
    expect(await isCanvasAt(page, first)).toBe(true)
    const second = await pickOpenPoint(page, { avoid: [first], minDist: 120 })
    let draggingTent = original

    await touchSecondFinger(page, {
      first,
      dragBy: { x: -30, y: 40 },
      second,
      spreadBy: 80,
      thenPanBy: { x: -20, y: 10 },
      whileDragging: async () => {
        // 끌기가 실제로 시작됐는지 먼저 확인합니다(아니면 이 시험은 아무것도 확인하지 못함).
        await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
        draggingTent = await getTent(page)
      },
      afterSecondDown: async () => {
        await expect.poll(async () => (await getDoc(page)).inGesture).toBe(false)
        expect(await getTent(page)).toEqual(original)
      },
    })
    await nextFrames(page)

    expect(draggingTent).toEqual(original) // 끄는 동안에도 문서는 그대로(미리보기는 문서 밖)
    const doc = await getDoc(page)
    expect(doc.layout.tent).toEqual(original)
    expect(doc.canUndo).toBe(false)
    expect(doc.inGesture).toBe(false)
    const ui = await getUi(page)
    expect(ui.tentTarget).toBe('outer')
    expect(ui.vertexIndex).toBeNull() // 누를 때 고른 꼭짓점도 누르기 전으로
  })

  test('꼭짓점을 끄는 중 터치가 취소되면 시작 위치로 되돌리고 기록을 남기지 않는다', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    await frameAboveTentSheet(page)
    const from = await vertexClient(page, 'outer', 1)
    const fingers = await Fingers.open(page)
    try {
      await fingers.down(1, from)
      await fingers.move({ 1: { x: from.x - 30, y: from.y + 40 } }, 8)
      expect((await getDoc(page)).inGesture).toBe(true)
      await fingers.cancel()
    } finally {
      await fingers.detach()
    }
    await nextFrames(page)
    const doc = await getDoc(page)
    expect(doc.layout.tent).toEqual(original)
    expect(doc.canUndo).toBe(false)
    expect(doc.inGesture).toBe(false)
  })

  test('Review Focus 1: 선택 안 된 이너 위에서 핀치를 시작해도 편집 대상이 바뀌지 않는다', async ({ page }) => {
    const original = await getTent(page)
    await selectOuter(page)
    await frameAboveTentSheet(page)
    const inner = await innerNamed(page, '이너 1')
    const onInner = await worldToClient(page, inner.x, inner.y)
    expect(await isCanvasAt(page, onInner)).toBe(true)
    const other = await pickOpenPoint(page, { avoid: [onInner], minDist: 140 })
    const zoomBefore = (await getUi(page)).view.zoom

    const fingers = await Fingers.open(page)
    try {
      await fingers.down(1, onInner)
      await fingers.down(2, other)
      const dx = other.x - onInner.x
      const dy = other.y - onInner.y
      const len = Math.hypot(dx, dy)
      const ux = (dx / len) * 40
      const uy = (dy / len) * 40
      await fingers.move({ 1: { x: onInner.x - ux, y: onInner.y - uy }, 2: { x: other.x + ux, y: other.y + uy } }, 8)
      await fingers.up(2)
      await fingers.up(1)
    } finally {
      await fingers.detach()
    }
    await nextFrames(page)

    expect((await getUi(page)).view.zoom).toBeGreaterThan(zoomBefore) // 핀치는 확대로 처리됨
    const ui = await getUi(page)
    expect(ui.tentTarget).toBe('outer')
    expect(ui.vertexIndex).toBeNull()
    const doc = await getDoc(page)
    expect(doc.layout.tent).toEqual(original)
    expect(doc.canUndo).toBe(false)
  })

  test('작업 간 상호작용: 선택 안 된 이너를 눌러 바로 끌면 텐트 시트가 열려도 끈 만큼만 움직인다', async ({ page }) => {
    expect((await getUi(page)).tentTarget).toBeNull()
    const inner = await innerNamed(page, '이너 1')
    const { zoom } = (await getUi(page)).view
    const from: ClientPt = await worldToClient(page, inner.x, inner.y)
    expect(await isCanvasAt(page, from)).toBe(true)

    await touchDrag(page, from, { x: from.x + 40, y: from.y + 30 }, 10)
    await expect.poll(async () => (await innerNamed(page, '이너 1')).x).not.toBe(inner.x)
    const moved = await innerNamed(page, '이너 1')
    expect(Math.abs(moved.x - inner.x - 40 / zoom)).toBeLessThan(1)
    expect(Math.abs(moved.y - inner.y - 30 / zoom)).toBeLessThan(1)
    expect((await getUi(page)).tentTarget).toEqual({ innerId: inner.id })
    await expect(tentSheet(page)).toBeVisible()
    expect((await getDoc(page)).canUndo).toBe(true)

    await page.getByTestId('mobile-top-bar').getByRole('button', { name: '실행 취소' }).tap()
    await expect.poll(async () => {
      const back = await innerNamed(page, '이너 1')
      return [back.x, back.y]
    }).toEqual([inner.x, inner.y])
    expect((await getDoc(page)).canUndo).toBe(false)
  })

  test('작업 간 상호작용: 탭으로 연 텐트 시트가 그 손가락 아래로 와도, 그 탭이 시트를 누르지 않는다(고스트 클릭 없음)', async ({
    page,
  }) => {
    const inner = await innerNamed(page, '이너 1')
    const at = await worldToClient(page, inner.x, inner.y + 140) // 이너 아래쪽(시트가 열릴 자리)
    expect(await isCanvasAt(page, at)).toBe(true)
    await page.evaluate(() => {
      const w = window as unknown as { __sheetPresses?: string[] }
      w.__sheetPresses = []
      for (const type of ['mousedown', 'mouseup', 'click']) {
        document.addEventListener(
          type,
          (e) => {
            const t = e.target
            if (t instanceof Element && t.closest('[data-testid="sheet-tent"]') !== null) w.__sheetPresses!.push(type)
          },
          true,
        )
      }
    })

    await tapCanvas(page, at)
    await expect(tentSheet(page)).toBeVisible()
    expect((await getUi(page)).tentTarget).toEqual({ innerId: inner.id })
    // 시험이 뜻이 있으려면 누른 점이 열린 시트 안이어야 합니다.
    expect(at.y).toBeGreaterThan((await tentSheet(page).boundingBox())!.y)
    await nextFrames(page, 3)
    expect(await page.evaluate(() => (window as unknown as { __sheetPresses?: string[] }).__sheetPresses)).toEqual([])
    await expect(tentSheet(page)).toHaveAttribute('data-expanded', 'false')
    expect(await getTent(page)).toEqual((await getDoc(page)).layout.tent)
  })

  test('펼친 텐트 시트 위로 캔버스가 176px 이상 남고, 편집 대상이 시트 위에 보인다', async ({ page }) => {
    const inner = await innerNamed(page, '이너 1')
    await tapCanvas(page, await worldToClient(page, inner.x, inner.y))
    await expect(tentSheet(page)).toBeVisible()
    expect((await getUi(page)).tentTarget).toEqual({ innerId: inner.id })
    await tentSheet(page).getByRole('button', { name: '펼치기' }).tap()
    await expect(tentSheet(page)).toHaveAttribute('data-expanded', 'true')

    const canvas = page.locator('.konvajs-content')
    await expect
      .poll(async () => {
        const c = (await canvas.boundingBox())!
        const sh = (await tentSheet(page).boundingBox())!
        return Math.round(sh.y - c.y)
      })
      .toBeGreaterThanOrEqual(MIN_CANVAS_ABOVE_SHEET_PX - 1)
    await expect.poll(async () => isCanvasAt(page, await worldToClient(page, inner.x, inner.y))).toBe(true)
    const shown = await worldToClient(page, inner.x, inner.y)
    expect(shown.y).toBeLessThan((await tentSheet(page).boundingBox())!.y)
  })
})

test('이너 0개 텐트(티피): 요약 칩은 「이너 — · 바닥 0%」이고 텐트 모드·시트도 깨지지 않는다', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openEditorWith(page, TIPI)
  expect((await getDoc(page)).layout.tent.inners).toEqual([])
  await expect(page.getByRole('button', { name: '면적 현황 열기, 이너 —, 바닥 0%', exact: true })).toBeVisible()

  await enterTentModeByUi(page)
  await selectOuter(page, [0, 0])
  await expect(tentSheet(page)).toBeVisible()
  // 휴대폰 시트에는 [+ 이너]가 없습니다(툴바 [+이너 ▾]가 맡음, 설계 §3)
  await expect(tentSheet(page).getByRole('list', { name: '텐트 구성' }).getByRole('button')).toHaveText([/^외곽/])
  expect(errors).toEqual([])
})

test('최종 리뷰: 텐트 모드 토스트는 요약 칩에 가리지 않고 화면 안, 툴바 위에 보인다', async ({ page }) => {
  await openEditorWith(page, DOME)
  await enterTentModeByUi(page)
  for (let i = 0; i < 4 && !(await toast(page).isVisible()); i++) {
    await toolbarInner(page, '사각형')
    await nextFrames(page, 2)
  }
  await expect(toast(page)).toHaveText('빈 공간이 부족해요')
  const t = (await toast(page).boundingBox())!
  const chip = (await page.getByRole('group', { name: '면적 요약' }).boundingBox())!
  const bar = (await toolbar(page).boundingBox())!
  const overlaps = t.x < chip.x + chip.width && chip.x < t.x + t.width && t.y < chip.y + chip.height && chip.y < t.y + t.height
  expect(overlaps).toBe(false)
  expect(t.y).toBeGreaterThanOrEqual(0)
  expect(t.y + t.height).toBeLessThanOrEqual(bar.y)
})


test('휴대폰 [상하좌우] 토글: 켜면 이너를 비스듬히 끌어도 한 축으로만 움직인다', async ({ page }) => {
  await openEditorWith(page)
  await enterTentModeByUi(page)
  const inner = await innerNamed(page, '이너 1')
  await tapCanvas(page, await worldToClient(page, inner.x, inner.y))
  await expect(tentSheet(page)).toBeVisible()
  const toggle = tentSheet(page).getByRole('button', { name: '상하좌우로만 이동', exact: true })
  await toggle.tap()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => isCanvasAt(page, await worldToClient(page, inner.x, inner.y))).toBe(true)
  const from = await worldToClient(page, inner.x, inner.y)
  await touchDrag(page, from, { x: from.x + 45, y: from.y + 12 }, 10)
  await expect.poll(async () => (await innerNamed(page, '이너 1')).x).not.toBe(inner.x)
  expect((await innerNamed(page, '이너 1')).y).toBe(inner.y)
})

test('폴대(소유자 요청 2026-12-21): 시트의 [+ 가로지르는 폴대]로 찍는 동안 시트가 열려 있고, 넣으면 높이 칸, 위쪽 [높이]로 띠를 켠다', async ({ page }) => {
  await openEditorWith(page)
  await enterTentModeByUi(page)
  const inner = await innerNamed(page, '이너 1')
  await tapCanvas(page, await worldToClient(page, inner.x, inner.y))
  const sheet = page.getByTestId('sheet-tent')
  const add = sheet.getByRole('group', { name: '폴대' }).getByRole('button', { name: '+ 가로지르는 폴대' })
  await add.scrollIntoViewIfNeeded()
  await add.tap()
  await expect(sheet.getByRole('heading', { name: '폴대', level: 2 })).toBeVisible()
  await expect(sheet.getByText(/한쪽 발 자리를 누르세요/)).toBeInViewport()
  await tapCanvas(page, await worldToClient(page, -308, -158))
  await tapCanvas(page, await worldToClient(page, 308, 158))
  await expect.poll(async () => (await getTent(page)).poles?.[0]).toMatchObject({ kind: 'arch', a: [-310, -160], b: [310, 160], h: 100 })
  await expect(sheet.getByLabel('높이', { exact: true })).toBeInViewport()
  await page.getByTestId('mobile-top-bar').getByRole('button', { name: '높이' }).tap()
  const panel = page.getByRole('group', { name: '높이 보기 설정' })
  await panel.getByRole('button', { name: '앉을 수 있는 곳(90cm 이상)' }).tap()
  await expect.poll(async () => (await getUi(page)).heightSit).toBe(true)

  // 실시간 높이 보기: 손가락을 대고 끄는 동안 그 자리 높이(화면은 안 움직임), 톡 누르면 꺼짐
  await panel.getByRole('button', { name: '실시간 높이 보기' }).tap()
  await expect(panel).toHaveCount(0)
  const probeText = () =>
    page.evaluate(
      () =>
        (window as unknown as { Konva: { stages: { findOne(s: string): { text(): string } | undefined }[] } }).Konva.stages[0]!.findOne('.height-probe-text')?.text() ??
        null,
    )
  const { view, poleId } = await getUi(page)
  const fingers = await Fingers.open(page)
  try {
    await fingers.down(1, await worldToClient(page, -150, 0))
    await fingers.move({ 1: await worldToClient(page, 0, 0) })
    // 가로지르는 폴대 꼭대기(100cm) 바로 아래
    await expect.poll(probeText).toBe('높이 100cm')
    await fingers.up(1)
  } finally {
    await fingers.detach()
  }
  expect((await getUi(page)).view).toEqual(view)
  expect((await getUi(page)).heightProbe).toBe(true)
  await tapCanvas(page, await worldToClient(page, 100, 100))
  await expect.poll(async () => (await getUi(page)).heightProbe).toBe(false)
  // 끄려고 누른 톡은 고르기로 이어지지 않음(고른 폴대 그대로)
  expect((await getUi(page)).poleId).toBe(poleId)
})

test('옆면 보기(2026-12-21): 위쪽 [옆에서]를 누르면 바로 앞면 시트(2026-12-28), 텐트 둘레 화살표·시트 버튼으로 면 바꾸기, ×나 [위에서]로 끔', async ({ page }) => {
  await openEditorWith(page)
  await enterTentModeByUi(page)
  const inner = await innerNamed(page, '이너 1')
  await tapCanvas(page, await worldToClient(page, inner.x, inner.y))
  const add = page.getByTestId('sheet-tent').getByRole('group', { name: '폴대' }).getByRole('button', { name: '+ 가로지르는 폴대' })
  await add.scrollIntoViewIfNeeded()
  await add.tap()
  await tapCanvas(page, await worldToClient(page, -308, -158))
  await tapCanvas(page, await worldToClient(page, 308, 158))
  await expect.poll(async () => (await getTent(page)).poles?.length).toBe(1)
  await exitTentModeByUi(page)

  const bar = page.getByTestId('mobile-top-bar')
  await expect(bar.getByRole('button', { name: '위에서' })).toHaveAttribute('aria-pressed', 'true')
  await bar.getByRole('button', { name: '옆에서' }).tap()
  const sheet = page.getByTestId('sheet-side')
  await expect(sheet.getByRole('img', { name: /^앞에서 본 모습 · 바닥 폭 620cm/ })).toBeVisible()
  await page.getByRole('button', { name: '왼쪽에서 보기' }).tap()
  await expect(sheet.getByRole('img', { name: '왼쪽에서 본 모습 · 바닥 폭 320cm · 가장 높은 곳 100cm' })).toBeVisible()
  await sheet.getByRole('group', { name: '보는 면' }).getByRole('button', { name: '뒤' }).tap()
  await expect(sheet.getByRole('img', { name: /^뒤에서 본 모습 · 바닥 폭 620cm/ })).toBeVisible()
  await sheet.getByRole('button', { name: '닫기' }).tap()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('button', { name: '왼쪽에서 보기' })).toHaveCount(0)
  expect((await getUi(page)).sideView).toBeNull()
  await bar.getByRole('button', { name: '옆에서' }).tap()
  await expect(sheet).toBeVisible()
  await bar.getByRole('button', { name: '위에서' }).tap()
  await expect(sheet).toHaveCount(0)
})

test('텐트 형태(소유자 요청 2026-12-22): 휴대폰 시트에서 티피텐트 숫자를 고쳐 시작하면 가운데 기둥 하나, 가로로 넘치지 않음', async ({ page }) => {
  await openPickScreen(page)
  await openTentMaker(page)
  await makerTools(page).getByRole('button', { name: '티피텐트', exact: true }).tap()
  const form = makerSheet(page).getByRole('region', { name: '티피텐트' })
  await expect(form).toBeVisible()
  await form.getByRole('button', { name: '6각', exact: true }).tap()
  await form.getByLabel('높이', { exact: true }).fill('240')
  await form.getByLabel('높이', { exact: true }).press('Enter')
  expect(await horizontalOverflowPx(tentMaker(page), '.tf-maker__tools')).toBeLessThanOrEqual(0)
  await makerNext(page)
  await makerConfirm(page).tap()
  await waitReady(page)
  expect((await getDoc(page)).layout.tent.poles).toMatchObject([{ kind: 'post', at: [0, 0], h: 240 }])
})

test('처음 온 사람 안내(소유자 요청 2026-12-22): 휴대폰은 [물건]으로 놓고 끌어 옮기면 넘어가고, 도중에 새로 고쳐도 이어지며 [그만 보기] 뒤에는 안 뜸', async ({ page }) => {
  await openPickScreen(page, { newcomer: true })
  await expect(heroPicture(page)).toBeInViewport({ ratio: 1 })
  expect(await horizontalOverflowPx(pickScreen(page))).toBeLessThanOrEqual(0)
  await pickCard(page, TUNNEL).tap()
  await waitReady(page)
  const bar = guideBar(page)
  await expect(bar).toContainText('1/4') // 이 텐트는 폴대가 없어 옆면 단계를 뺌
  await toolbar(page).getByRole('button', { name: '+물건' }).tap()
  await expect(bar).toContainText('목록에서')
  await page.getByTestId('library-sheet').getByRole('button', { name: '누운 사람 추가' }).tap()
  await expect(bar).toContainText('2/4')
  await finishAdding(page)
  await page.waitForTimeout(1300) // 1초 뒤 저장
  await page.reload()
  await waitReady(page)
  await expect(bar).toContainText('2/4')
  const item = (await getDoc(page)).layout.items[0]!
  await tapCanvas(page, await worldToClient(page, item.x, item.y))
  await touchDrag(page, await worldToClient(page, item.x, item.y), await worldToClient(page, item.x + 60, item.y))
  await expect(bar).toContainText('3/4')
  await expect(bar).toContainText('매트나 의자를') // 올릴 곳부터
  await guideButton(page, '그만 보기').tap()
  await expect(bar).toHaveCount(0)
  await page.reload()
  await waitReady(page)
  await expect(bar).toHaveCount(0)
})
