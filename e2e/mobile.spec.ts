// 휴대폰(390×844, 터치) 편집기 흐름. playwright.config.ts의 mobile 프로젝트만 이 파일을 돌립니다.
// 캔버스 터치는 CDP Input.dispatchTouchEvent(helpers.ts의 Fingers)로, 버튼은 locator.tap()으로 누릅니다.
import { expect, test, type Page } from '@playwright/test'
import type { Item } from '../src/core/model'
import {
  Fingers,
  fitView,
  setSnap,
  getDoc,
  getUi,
  isCanvasAt,
  nextFrames,
  pickOpenPoint,
  touchDrag,
  openEditorWith,
  waitReady,
  touchSecondFinger,
  visibleInputFontSizes,
  worldToClient,
  type ClientPt,
} from './helpers'
import { addButton, addMatFromSheet, finishAdding, itemById, librarySheet, MAT, selectionSheet, undoButton } from './mobileFlows'

// 빈 앱 → 고르기 화면 → '터널 4인 예시' 카드(tap) → 편집기(스펙 §4.7)
test.beforeEach(async ({ page }) => {
  await openEditorWith(page)
})

/**
 * 선택 시트의 ×. Plan 4 Task 12가 이름을 '닫기'에서 '선택 해제'로 바꿉니다(R14). 두 이름 모두 받습니다.
 * 동작(선택을 풀고 시트를 닫음)은 같습니다.
 */
const CLEAR_SELECTION = /^(닫기|선택 해제)$/

/** 매트를 추가해 선택한 채로, 선택 시트 위 영역에 맞춤 보기를 하고 매트 가운데의 창 좌표를 돌려줍니다. */
async function addMatAndFrame(page: Page): Promise<{ item: Item; at: ClientPt }> {
  const item = await addMatFromSheet(page)
  // 셸이 시트 높이를 insets.bottom에 넣은 뒤(Task 12) 시트 위 영역에 다시 맞춥니다.
  await expect.poll(async () => (await getUi(page)).insets.bottom).toBeGreaterThan(0)
  await fitView(page)
  const at = await worldToClient(page, item.x, item.y)
  expect(await isCanvasAt(page, at)).toBe(true)
  return { item, at }
}

test('[+물건] → 새 도형 만들기 → 선택 시트, 시트의 ×는 선택만 푼다', async ({ page }) => {
  const item = await addMatFromSheet(page)
  expect(item.name).toBe(MAT)
  await expect(selectionSheet(page)).toContainText(MAT)
  const ui = await getUi(page)
  expect(ui.selection).toEqual([item.id])
  expect(ui.mobileSheet).toBe('selection')

  await selectionSheet(page).getByRole('button', { name: CLEAR_SELECTION }).tap()
  await expect(selectionSheet(page)).toBeHidden()
  const closed = await getUi(page)
  expect(closed.selection).toEqual([])
  expect(closed.mobileSheet).toBe('none')
  expect((await getDoc(page)).layout.items.map((i) => i.id)).toEqual([item.id])
})

test('빈 곳을 한 손가락으로 끌면 화면이 그만큼 이동하고 문서는 그대로다', async ({ page }) => {
  const start = await pickOpenPoint(page, { margin: 100 })
  const before = (await getUi(page)).view

  await touchDrag(page, start, { x: start.x + 60, y: start.y + 80 })
  await nextFrames(page)

  const after = (await getUi(page)).view
  expect(after.zoom).toBe(before.zoom)
  // 탭 경계(8px) 안의 첫 움직임은 빠질 수 있다
  expect(Math.abs(after.panX - before.panX - 60)).toBeLessThanOrEqual(10)
  expect(Math.abs(after.panY - before.panY - 80)).toBeLessThanOrEqual(10)
  const doc = await getDoc(page)
  expect(doc.canUndo).toBe(false)
  expect(doc.inGesture).toBe(false)
  expect((await getUi(page)).selection).toEqual([])
})

test('물건을 끄는 중 두 번째 손가락이 닿으면 시작 위치로 되돌리고 기록을 남기지 않는다(Review Focus 1)', async ({
  page,
}) => {
  const { item, at: start } = await addMatAndFrame(page)
  await setSnap(page, false) // 끈 거리를 그대로 보려고 자석 맞춤은 끔
  const second = await pickOpenPoint(page, { avoid: [start], minDist: 120, margin: 90 })
  const zoomBefore = (await getUi(page)).view.zoom

  await touchSecondFinger(page, {
    first: start,
    dragBy: { x: 40, y: 30 },
    second,
    spreadBy: 80,
    thenPanBy: { x: 20, y: 20 },
    whileDragging: async () => {
      // 끌기가 실제로 시작됐는지 먼저 확인합니다(아니면 이 시험은 아무것도 확인하지 못함).
      await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
    },
    afterSecondDown: async () => {
      await expect.poll(async () => (await getDoc(page)).inGesture).toBe(false)
    },
  })
  await nextFrames(page, 3)

  const doc = await getDoc(page)
  const mat = doc.layout.items.find((i) => i.id === item.id)
  expect([mat?.x, mat?.y]).toEqual([item.x, item.y])
  expect(doc.inGesture).toBe(false)
  expect(doc.canRedo).toBe(false)
  // 두 손가락은 확대로 쓰였다
  expect((await getUi(page)).view.zoom).toBeGreaterThan(zoomBefore)

  // 되돌린 물건은 화면에서도 제자리다: 문서 위치를 다시 끌면 손가락 이동량만큼만 움직인다
  await fitView(page)
  const { zoom } = (await getUi(page)).view
  const from = await worldToClient(page, item.x, item.y)
  expect(await isCanvasAt(page, from)).toBe(true)
  await touchDrag(page, from, { x: from.x + 50, y: from.y })
  await expect.poll(async () => (await itemById(page, item.id))?.x).not.toBe(item.x)
  const moved = await itemById(page, item.id)
  expect(Math.abs((moved?.x ?? 0) - (item.x + 50 / zoom))).toBeLessThan(1)
  expect(moved?.y).toBe(item.y)

  // 기록은 '추가'와 '다시 끌기' 2칸뿐이다: 두 손가락 제스처는 실행 취소 기록을 남기지 않았다
  await undoButton(page).tap()
  await expect.poll(async () => {
    const back = await itemById(page, item.id)
    return [back?.x, back?.y]
  }).toEqual([item.x, item.y])
  await undoButton(page).tap()
  await expect.poll(async () => (await getDoc(page)).layout.items.length).toBe(0)
  expect((await getDoc(page)).canUndo).toBe(false)
})

test('물건을 끄는 중 터치가 취소되면 시작 위치로 되돌리고 기록을 남기지 않는다', async ({ page }) => {
  const { item, at: start } = await addMatAndFrame(page)

  const fingers = await Fingers.open(page)
  try {
    await fingers.down(1, start)
    await fingers.move({ 1: { x: start.x + 40, y: start.y + 30 } }, 8)
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
    await fingers.cancel()
  } finally {
    await fingers.detach()
  }
  await nextFrames(page, 3)

  const doc = await getDoc(page)
  const mat = doc.layout.items.find((i) => i.id === item.id)
  expect([mat?.x, mat?.y]).toEqual([item.x, item.y])
  expect(doc.inGesture).toBe(false)
  // 기록은 '추가' 1칸뿐: 실행 취소 한 번에 물건이 사라진다
  await undoButton(page).tap()
  await expect.poll(async () => (await getDoc(page)).layout.items.length).toBe(0)
  expect((await getDoc(page)).canUndo).toBe(false)
})

test('위 막대에 다른 손가락이 닿아 있어도 캔버스 한 손가락 끌기는 그대로 되고, 그 손가락의 취소도 끌기를 끊지 않는다(전체 점검 2026-11-30)', async ({
  page,
}) => {
  const { item, at: start } = await addMatAndFrame(page)
  await setSnap(page, false)
  const { zoom } = (await getUi(page)).view
  // 위 막대에서 버튼이 아닌 자리(엄지를 올려 둔 곳)
  const thumb = await page.evaluate(() => {
    const bar = document.querySelector('header.shell-mtopbar')!.getBoundingClientRect()
    for (let x = bar.left + 4; x < bar.right; x += 4) {
      const y = bar.top + bar.height / 2
      const el = document.elementFromPoint(x, y)
      if (el !== null && el.closest('button, a, input, [role="button"]') === null) return { x, y }
    }
    return null
  })
  expect(thumb).not.toBeNull()

  const fingers = await Fingers.open(page)
  try {
    await fingers.down(1, thumb!)
    await fingers.down(2, start)
    await fingers.move({ 2: { x: start.x + 40, y: start.y } }, 8)
    await expect.poll(async () => (await getDoc(page)).inGesture).toBe(true)
    // 캔버스 밖 손가락의 취소(시트 스크롤 등)는 캔버스 끌기와 무관
    await page.evaluate(() => {
      const bar = document.querySelector('header.shell-mtopbar')!
      window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 9999, pointerType: 'touch' }))
      const t = new Touch({ identifier: 9999, target: bar, clientX: 0, clientY: 0 })
      window.dispatchEvent(new TouchEvent('touchcancel', { changedTouches: [t], touches: [] }))
    })
    expect((await getDoc(page)).inGesture).toBe(true)
    await fingers.move({ 2: { x: start.x + 60, y: start.y } }, 4)
    await fingers.up(2)
    await fingers.up(1)
  } finally {
    await fingers.detach()
  }
  await expect.poll(async () => (await getDoc(page)).inGesture).toBe(false)
  const moved = await itemById(page, item.id)
  expect(Math.abs((moved?.x ?? 0) - (item.x + 60 / zoom))).toBeLessThan(1)
})

test('입력칸 글자는 16px 이상이다(iOS 포커스 확대 방지)', async ({ page }) => {
  for (const size of await visibleInputFontSizes(page)) expect(size).toBeGreaterThanOrEqual(16)

  await addButton(page).tap()
  await librarySheet(page).getByRole('button', { name: /새 도형 만들기/ }).tap()
  await expect.poll(async () => (await getUi(page)).mobileSheet).toBe('newShape')

  const sizes = await visibleInputFontSizes(page)
  // 새 도형 폼: 이름·가로·세로
  expect(sizes.length).toBeGreaterThanOrEqual(3)
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16)
})

// ── 최종 리뷰 회귀(2026-10-08) ────────────────────────────────────────────

/** 먼저 빈 곳을 터치해 pointer='touch'로 만들고(첫 터치 문제와 분리), 매트를 추가한 뒤 선택을 풉니다. */
async function addMatDeselected(page: Page): Promise<Item> {
  const s = await pickOpenPoint(page, { margin: 100 })
  await touchDrag(page, s, { x: s.x + 1, y: s.y + 20 })
  const item = await addMatFromSheet(page)
  await selectionSheet(page).getByRole('button', { name: CLEAR_SELECTION }).tap()
  await expect(selectionSheet(page)).toBeHidden()
  await nextFrames(page, 3)
  return item
}

test('리뷰 Critical: 화면 아래쪽의 선택 안 된 물건을 눌러 바로 끌면 끈 만큼만 움직인다', async ({ page }) => {
  const item = await addMatDeselected(page)
  await setSnap(page, false)
  // 매트가 캔버스 아래쪽(시트에 가려질 자리)에 오도록 화면을 옮깁니다.
  let c = await worldToClient(page, item.x, item.y)
  const box = (await page.locator('.konvajs-content').boundingBox())!
  const targetY = box.y + box.height - 60
  const s = await pickOpenPoint(page, { avoid: [c], minDist: 80, margin: 100 })
  await touchDrag(page, s, { x: s.x, y: s.y + (targetY - c.y) }, 12)
  await nextFrames(page, 3)
  c = await worldToClient(page, item.x, item.y)
  expect(await isCanvasAt(page, c)).toBe(true)
  const zoom = (await getUi(page)).view.zoom

  await touchDrag(page, c, { x: c.x + 20, y: c.y }, 6)
  await page.waitForTimeout(300)
  const after = (await itemById(page, item.id))!
  expect(Math.abs(after.y - item.y)).toBeLessThan(1)
  expect(Math.abs(after.x - item.x - 20 / zoom)).toBeLessThan(2)
})

test('리뷰 Important: 시트로 추가한 물건을 첫 터치로 중심 밖에서 끌면 크기가 아니라 위치가 바뀐다', async ({ page }) => {
  const item = await addMatFromSheet(page)
  await nextFrames(page, 3)
  const c = await worldToClient(page, item.x, item.y)
  const start = { x: c.x, y: c.y - 9 }
  await touchDrag(page, start, { x: start.x, y: start.y - 40 })
  await page.waitForTimeout(200)
  const after = (await itemById(page, item.id))!
  expect(after.shape).toEqual(item.shape)
  expect(after.y).toBeLessThan(item.y - 5)
  expect((await getUi(page)).pointer).toBe('touch')
})

test('리뷰 Important: 선택 안 된 물건 위에서 핀치를 시작해도 선택이 바뀌지 않는다', async ({ page }) => {
  const item = await addMatDeselected(page)
  const c = await worldToClient(page, item.x, item.y)
  const second = await pickOpenPoint(page, { avoid: [c], minDist: 120, margin: 60 })
  const z0 = (await getUi(page)).view.zoom
  const f = await Fingers.open(page)
  await f.down(1, c)
  await f.down(2, second)
  await f.move({ 1: { x: c.x - 40, y: c.y - 40 }, 2: { x: second.x + 40, y: second.y + 40 } }, 8)
  await f.up(2)
  await f.up(1)
  await f.detach()
  await page.waitForTimeout(300)
  const ui = await getUi(page)
  expect(ui.view.zoom).not.toBe(z0)
  expect(ui.selection).toEqual([])
  expect(ui.mobileSheet).toBe('none')
  expect((await getDoc(page)).canUndo).toBe(true) // 매트 추가 1칸뿐(핀치는 기록 없음)
})

test('물건 목록은 하나를 놓아도 열려 있어 이어서 고르고, [완료]를 누르면 텐트와 놓은 물건이 다 보인다(소유자 승인 2026-12-28)', async ({ page }) => {
  await addButton(page).tap()
  const sheet = librarySheet(page)
  await sheet.getByRole('button', { name: '사람', exact: true }).tap()
  await sheet.getByRole('button', { name: '누운 사람 추가' }).tap()
  await sheet.getByRole('button', { name: /^누운 사람 추가/ }).tap()
  await sheet.getByRole('button', { name: '앉은 사람 추가' }).tap()
  await expect(sheet.getByRole('status')).toHaveText('3개 넣음')
  await expect(sheet.getByRole('button', { name: '누운 사람 추가, 2개 넣음' })).toBeVisible()
  await expect(sheet.getByRole('list').getByRole('button')).toHaveCount(3) // 고른 구분 그대로
  // 만들기 두 버튼은 한 줄
  const [a, b] = await Promise.all(['+ 새 도형 만들기', '그려서 만들기'].map((name) => sheet.getByRole('button', { name }).boundingBox()))
  expect(a!.y).toBe(b!.y)
  await finishAdding(page)
  expect((await getUi(page)).selection).toEqual([])
  await expect(selectionSheet(page)).toBeHidden()
  const canvas = (await page.locator('.konvajs-content').boundingBox())!
  for (const it of (await getDoc(page)).layout.items) {
    const at = await worldToClient(page, it.x, it.y)
    expect(at.y).toBeLessThan(canvas.y + canvas.height)
    expect(await isCanvasAt(page, at)).toBe(true)
  }
  await expect(page.getByRole('button', { name: /텐트 밖 3개/ })).toBeVisible()
})

test('배경 이미지는 ☰ 메뉴에서 깔고(소유자 승인 2026-12-28), 다시 누르면 설정 창', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mNk+M9QzwAEjDAGACCDAv8cI7IoAAAAAElFTkSuQmCC', 'base64')
  const menu = async () => {
    await page.getByTestId('mobile-top-bar').getByRole('button', { name: '메뉴' }).tap()
    await page.getByRole('menuitem', { name: '배경 이미지' }).tap()
  }
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu()])
  await chooser.setFiles({ name: 'mat.png', mimeType: 'image/png', buffer: png })
  const panel = page.getByRole('group', { name: '배경 이미지 설정' })
  await expect(panel).toBeVisible()
  // 창은 왼쪽 위 요약 칩을 가리지 않음
  const chip = (await page.locator('.tf-summary-chip').boundingBox())!
  expect((await panel.boundingBox())!.y).toBeGreaterThanOrEqual(chip.y + chip.height)
  await panel.getByRole('button', { name: '닫기' }).tap()
  await expect(panel).toHaveCount(0)
  await menu()
  await panel.getByRole('button', { name: '위치·크기 맞추기' }).tap()
  const banner = page.getByText('끌어서 옮기고, 휠·두 손가락으로 크기를 맞추세요')
  const bar = (await page.getByTestId('mobile-top-bar').boundingBox())!
  expect((await banner.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height)
  await panel.getByRole('button', { name: '빼기' }).tap()
  await expect(panel).toHaveCount(0)
})

test('확대한 상태에서 추가해도 텐트 아래쪽에 놓이고, 텐트와 새 물건이 다 보이게 화면을 맞춘다(소유자 요청 2026-12-28)', async ({ page }) => {
  const box = (await page.locator('.konvajs-content').boundingBox())!
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const f = await Fingers.open(page)
  const a = { x: center.x - 20, y: center.y - 20 }
  const b = { x: center.x + 20, y: center.y + 20 }
  await f.down(1, a)
  await f.down(2, b)
  await f.move({ 1: { x: a.x - 100, y: a.y - 100 }, 2: { x: b.x + 100, y: b.y + 100 } }, 12)
  await f.up(2)
  await f.up(1)
  await f.detach()
  await page.waitForTimeout(200)

  const item = await addMatFromSheet(page) // 텐트 620×320: 아래 끝 160 + 20
  expect(item).toMatchObject({ x: -210, y: 210 })
  await expect.poll(async () => (await getUi(page)).showItems).toEqual([])
  const sheetTop = (await page.getByTestId('sheet-host').boundingBox())!.y
  const topLeft = await worldToClient(page, -310, -160)
  const bottom = await worldToClient(page, -110, 240)
  expect(topLeft.x).toBeGreaterThan(box.x)
  expect(topLeft.y).toBeGreaterThan(box.y)
  expect(bottom.y).toBeLessThan(sheetTop)
  await expect(page.getByRole('button', { name: /텐트 밖 1개/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /경고/ })).toHaveCount(0)
})

test('재검증 회귀: 펼친 라이브러리 시트에서 추가해도, 이미 잘 보이는 새 물건 때문에 화면이 튀지 않는다', async ({ page }) => {
  const before = (await getUi(page)).view
  const item = await addMatFromSheet(page)
  await expect.poll(async () => (await getUi(page)).insets.bottom).toBeGreaterThan(0)
  await nextFrames(page, 3)
  expect(await isCanvasAt(page, await worldToClient(page, item.x, item.y))).toBe(true)
  expect((await getUi(page)).view).toEqual(before)
})

test('☰ 메뉴 「처음 화면」 = 텐트 고르기, [취소]로 보던 배치에 돌아옴', async ({ page }) => {
  const editUrl = page.url()
  await page.getByRole('button', { name: '메뉴' }).tap()
  await page.getByRole('menuitem', { name: '처음 화면' }).tap()
  await expect(page).toHaveURL(/#\/pick$/)
  const pick = page.getByTestId('pick-screen')
  await expect(pick).toBeVisible()
  await pick.getByRole('button', { name: '취소', exact: true }).tap()
  await expect(page).toHaveURL(editUrl)
  await waitReady(page)
})

test('사람 모형(소유자 요청 2026-12-22): [+물건] → 「사람」 → 누운 사람 → [완료], 눌러서 선택 시트를 펼쳐 키를 고친다', async ({ page }) => {
  await addButton(page).tap()
  await librarySheet(page).getByRole('button', { name: '사람', exact: true }).tap()
  await librarySheet(page).getByRole('button', { name: '누운 사람 추가' }).tap()
  await finishAdding(page)
  const made = (await getDoc(page)).layout.items.at(-1)!
  const at = await worldToClient(page, made.x, made.y)
  await page.touchscreen.tap(at.x, at.y) // 놓은 물건을 누르면 선택 시트
  const sheet = selectionSheet(page)
  await expect(sheet).toContainText('키 170cm · 회전 0°')
  await sheet.getByRole('button', { name: '펼치기' }).tap()
  const stature = sheet.getByLabel('키', { exact: true })
  await stature.scrollIntoViewIfNeeded()
  await stature.fill('158')
  await stature.press('Enter')
  await expect(sheet).toContainText('키 158cm · 회전 0°')
  expect((await getDoc(page)).layout.items.at(-1)).toMatchObject({ category: 'PERSON', person: { pose: 'lie', stature: 158 } })
})
