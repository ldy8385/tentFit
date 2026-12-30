// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeMatchMedia, type FakeMedia } from '../ui/shell/fakeMatchMedia'
import { AD_CLIENT, AD_HOST, canShowAds, STANDALONE_QUERY } from './ads'

let media: FakeMedia

beforeEach(() => {
  media = installFakeMatchMedia({})
})

afterEach(() => {
  media.restore()
  vi.restoreAllMocks()
  vi.resetModules()
  delete window.adsbygoogle
})

describe('구글 광고(소유자 요청 2026-12-30)', () => {
  it('홈 화면에 추가해 주소창 없이 연 창에는 광고를 넣지 않는다(애드센스 규정)', () => {
    expect(canShowAds()).toBe(true)
    media.restore()
    media = installFakeMatchMedia({ [STANDALONE_QUERY]: true })
    expect(canShowAds()).toBe(false)
  })

  it('광고 코드는 한 번만 불러오고, 칸마다 하나씩 청한다', async () => {
    const { requestAd } = await import('./ads')
    const added: HTMLScriptElement[] = []
    vi.spyOn(document.head, 'append').mockImplementation((...nodes) => void added.push(...(nodes as HTMLScriptElement[])))
    const first = requestAd()
    const second = requestAd()
    expect(added).toHaveLength(1)
    expect(added[0]!.src).toBe(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`)
    added[0]!.dispatchEvent(new Event('load'))
    await Promise.all([first, second])
    expect(window.adsbygoogle).toHaveLength(2)
  })

  it('못 불러오면(오프라인·광고 차단) 알리고, 다음에 다시 불러온다', async () => {
    const { requestAd } = await import('./ads')
    const added: HTMLScriptElement[] = []
    vi.spyOn(document.head, 'append').mockImplementation((...nodes) => void added.push(...(nodes as HTMLScriptElement[])))
    const first = requestAd()
    added[0]!.dispatchEvent(new Event('error'))
    await expect(first).rejects.toThrow()
    void requestAd().catch(() => {})
    expect(added).toHaveLength(2)
  })

  it('주소와 계정 번호가 index.html과 같다', async () => {
    const { readFileSync } = await import('node:fs')
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain(`<meta name="google-adsense-account" content="${AD_CLIENT}" />`)
    expect(html).toContain(`https://${AD_HOST}/`)
  })
})
