// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { createLayout, type Tent } from '../../core/model'
import { installFakeMatchMedia, type FakeMedia } from '../shell/fakeMatchMedia'
import { DESKTOP_QUERY } from '../shell/useIsDesktop'
import { HelpDialog } from './HelpDialog'

const TENT: Tent = { name: '시험', outer: { kind: 'rect', w: 300, h: 200 }, inners: [] }
let stores: Stores
let media: FakeMedia

beforeEach(() => {
  localStorage.clear()
  media = installFakeMatchMedia({ [DESKTOP_QUERY]: true })
  stores = createStores(createLayout(TENT, { name: '시험' }))
})
afterEach(() => media.restore())

const open = () => {
  stores.ui.getState().patch({ editorDialog: 'help' })
  render(
    <StoresProvider stores={stores}>
      <HelpDialog />
    </StoresProvider>,
  )
  return within(screen.getByRole('dialog', { name: '사용법' }))
}

describe('사용법(소유자 요청 2026-12-22)', () => {
  it('이너·전실의 뜻, 직접 만들기, 저장·백업을 짧게 설명', () => {
    const d = open()
    expect(d.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      '물건 놓기',
      '들어가는지 보기',
      '사람 놓아 보기',
      '옆면과 높이',
      '다른 텐트에 놓아 보기',
      '이너와 전실',
      '텐트 직접 만들기',
      '저장과 백업',
    ])
    expect(d.getByText(/\[파일\] 메뉴/)).toBeTruthy()
    expect(d.getByText(/매트나 야전침대 위에 놓으면 그 높이만큼 올라가고.*의자에 앉은 모습/)).toBeTruthy()
  })

  it('휴대폰은 메뉴 자리를 ☰로 말함', () => {
    media.set(DESKTOP_QUERY, false)
    const d = open()
    expect(d.queryByText(/\[파일\] 메뉴/)).toBeNull()
    expect(d.getAllByText(/☰ 메뉴/).length).toBeGreaterThan(0)
  })

  it('[따라 하기 시작]은 창을 닫고 배치 모드에서 첫 단계부터', () => {
    stores.ui.getState().setMode('tent')
    const d = open()
    fireEvent.click(d.getByRole('button', { name: '따라 하기 시작' }))
    expect(stores.ui.getState()).toMatchObject({ editorDialog: null, guide: 'add', mode: 'place' })
  })
})
