// 가로로 돌린 휴대폰(844×390, 터치). playwright.config.ts의 mobile-landscape 프로젝트만 이 파일을 돌립니다.
// 폭은 768px 이상이지만 높이가 낮아 PC 3단이 아니라 모바일 셸이어야 합니다(스펙 D8, 최종 리뷰 Important).
import { expect, test } from '@playwright/test'
import { layoutBBox } from '../src/view/viewport'
import { fitView, getDoc, getUi, isCanvasAt, openEditorWith, worldToClient } from './helpers'
import { addMatFromSheet, selectionSheet } from './mobileFlows'

// 빈 앱 → 고르기 화면 → '터널 4인 예시' 카드(tap) → 편집기(스펙 §4.7)
test.beforeEach(async ({ page }) => {
  await openEditorWith(page)
})

test('가로로 돌린 휴대폰은 모바일 셸이고, 시트로 추가한 물건이 캔버스에 보인다', async ({ page }) => {
  await expect(page.getByTestId('mobile-shell')).toBeVisible()
  await expect(page.getByTestId('desktop-shell')).toHaveCount(0)
  const item = await addMatFromSheet(page)
  await expect.poll(async () => isCanvasAt(page, await worldToClient(page, item.x, item.y))).toBe(true)
})

test('재검증 회귀: 선택 시트가 열린 채 맞춤 보기를 하면 텐트 전체가 시트 위에 보인다(띠 111px)', async ({ page }) => {
  await addMatFromSheet(page)
  await expect.poll(async () => (await getUi(page)).insets.bottom).toBeGreaterThan(0)
  await fitView(page)
  const b = layoutBBox((await getDoc(page)).layout)
  const top = await worldToClient(page, b.minX, b.minY)
  const bottom = await worldToClient(page, b.maxX, b.maxY)
  const canvas = (await page.locator('.konvajs-content').boundingBox())!
  const sheetTop = (await selectionSheet(page).boundingBox())!.y
  expect(top.y).toBeGreaterThanOrEqual(canvas.y)
  expect(bottom.y).toBeLessThanOrEqual(sheetTop)
})

test('물건 시트를 열면 만들기 버튼에 가리지 않고 분류와 목록이 보인다(정렬 검수 2026-12-22)', async ({ page }) => {
  await page.getByTestId('toolbar').getByRole('button', { name: '+물건' }).tap()
  const sheet = page.getByTestId('library-sheet')
  await expect(sheet).toBeVisible()
  const body = (await sheet.locator('.tf-sheet__body').boundingBox())!
  const footer = (await sheet.locator('.tf-libsheet__footer').boundingBox())!
  const shown = Math.min(footer.y, body.y + body.height) - body.y
  expect(shown).toBeGreaterThanOrEqual(80)
  // 축척 막대와 모드 칩이 겹치지 않음
  const scale = (await page.locator('.shell-mobile .shell-scalebar').boundingBox())!
  const mode = (await page.locator('.shell-modechip').boundingBox())!
  const apart = scale.x >= mode.x + mode.width || mode.x >= scale.x + scale.width || scale.y >= mode.y + mode.height || mode.y >= scale.y + scale.height
  expect(apart).toBe(true)
})
