// @vitest-environment happy-dom
// 개발자에게 문의하기(소유자 요청 2026-12-22): 메일 앱의 새 메일로 연결
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLayout } from '../core/model'
import { CONTACT_EMAIL, contactHref, openContact } from './contact'
import { createStores } from './stores'

afterEach(() => vi.restoreAllMocks())

describe('개발자에게 문의하기', () => {
  it('받는 사람과 제목이 채워진 메일 링크', () => {
    const url = new URL(contactHref())
    expect(url.protocol).toBe('mailto:')
    expect(url.pathname).toBe(CONTACT_EMAIL)
    expect(url.searchParams.get('subject')).toBe('tentFit 문의')
    expect(new URL(contactHref('tentFit 텐트 추가 요청')).searchParams.get('subject')).toBe('tentFit 텐트 추가 요청')
    // 메일 앱은 +를 띄어쓰기로 읽지 않으므로 %20
    expect(contactHref()).not.toContain('+')
  })

  it('누르면 메일 링크를 한 번 열고, 메일 앱이 없을 때를 위해 주소를 알린다. 링크는 화면에 남지 않는다', () => {
    const opened: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      opened.push(this.href)
    })
    const stores = createStores(createLayout({ name: '텐트', outer: { kind: 'rect', w: 200, h: 100 }, inners: [] }, { name: '배치' }))
    openContact(stores)
    expect(opened).toEqual([contactHref()])
    expect(stores.ui.getState().toast?.text).toBe(`메일 앱이 안 열리면 ${CONTACT_EMAIL}으로 보내 주세요`)
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })
})
