// 작은 휴대폰(375×667, 터치). playwright.config.ts의 mobile-small 프로젝트만 이 파일을 돌립니다.
// 시트를 펼쳐도 캔버스가 남고, 선택한 물건이 그 위 영역에 보이는지 봅니다(최종 리뷰 Important).
import { expect, test } from '@playwright/test'
import { isCanvasAt, openEditorWith, worldToClient } from './helpers'
import { addMatFromSheet, selectionSheet } from './mobileFlows'

/** 펼친 시트 위로 남기는 캔버스 높이(sheets.css: 요약 칩 56 + 보일 영역 88 + 여백 32) */
const MIN_CANVAS_ABOVE_SHEET_PX = 176

// 빈 앱 → 고르기 화면 → '터널 4인 예시' 카드(tap) → 편집기(스펙 §4.7)
test.beforeEach(async ({ page }) => {
  await openEditorWith(page)
})

test('선택 시트를 펼쳐도 캔버스가 176px 이상 남고, 선택한 물건이 시트 위에 보인다', async ({ page }) => {
  const item = await addMatFromSheet(page)
  await selectionSheet(page).getByRole('button', { name: '펼치기' }).tap()
  await expect(selectionSheet(page)).toHaveAttribute('data-expanded', 'true')

  const canvas = page.locator('.konvajs-content')
  await expect
    .poll(async () => {
      const c = (await canvas.boundingBox())!
      const sh = (await selectionSheet(page).boundingBox())!
      return Math.round(sh.y - c.y)
    })
    .toBeGreaterThanOrEqual(MIN_CANVAS_ABOVE_SHEET_PX - 1)
  // 셸이 시트 높이를 반영해 물건을 시트 위로 옮길 때까지
  await expect.poll(async () => isCanvasAt(page, await worldToClient(page, item.x, item.y))).toBe(true)
  const at = await worldToClient(page, item.x, item.y)
  expect(at.y).toBeLessThan((await selectionSheet(page).boundingBox())!.y)
})

test('상단 바의 [위에서][옆에서]는 폭이 같고 44px 이상이며, 캔버스 위 요약 칩과 모드 표시는 겹치지 않는다(경고·100%일 때도, 정렬 검수 2026-12-22)', async ({ page }) => {
  await addMatFromSheet(page)
  const summary = page.locator('.tf-summary-chip')
  // 가장 넓은 경우: 두 칸 모두 100%에 경고 두 자리
  await summary.evaluate((el) => {
    const main = el.querySelector('.tf-summary-chip__main')!
    main.textContent = '이너 100% · 전실 100%'
    if (el.querySelector('.tf-summary-chip__warn') === null) {
      const warn = document.createElement('button')
      warn.className = 'tf-summary-chip__warn'
      warn.style.minHeight = '44px'
      warn.textContent = '⚠ 12'
      el.append(warn)
    }
  })
  const chip = (await summary.boundingBox())!
  const mode = (await page.locator('.shell-modechip').boundingBox())!
  const bar = page.getByTestId('mobile-top-bar')
  const [top, side] = await Promise.all(['위에서', '옆에서'].map(async (name) => (await bar.getByRole('button', { name }).boundingBox())!))
  expect(Math.abs(top!.width - side!.width)).toBeLessThanOrEqual(1)
  expect(top!.height).toBeGreaterThanOrEqual(44)
  expect(chip.y).toBeGreaterThanOrEqual(top!.y + top!.height + 4)
  await expect(page.getByRole('button', { name: '배경 이미지' })).toHaveCount(0) // ☰ 메뉴로(2026-12-28)
  expect(mode.y - (chip.y + chip.height)).toBeGreaterThanOrEqual(4)
  expect(Math.abs(mode.x - chip.x)).toBeLessThanOrEqual(1)
})
