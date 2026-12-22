import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const TITLE = 'tentFit — 텐트 배치 시뮬레이터'

describe('index.html', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')

  it('문서 제목과 언어가 정해져 있다', () => {
    expect(html).toContain(`<title>${TITLE}</title>`)
    expect(html).toContain('<html lang="ko">')
  })

  it('링크를 공유하면 나오는 미리보기(제목·설명·아이콘·주소)', () => {
    const og = (name: string) => new RegExp(`<meta property="og:${name}" content="([^"]+)" />`).exec(html)?.[1]
    expect(og('title')).toBe(TITLE)
    expect(og('description')).toBe(/<meta name="description" content="([^"]+)"/.exec(html)?.[1])
    expect(og('type')).toBe('website')
    // 미리보기 그림은 전체 주소여야 함
    const url = og('url')!
    expect(url).toMatch(/^https:\/\/.+\/$/)
    expect(og('image')).toBe(`${url}icons/icon-512.png`)
  })

  it('뷰포트는 스펙 §4.5 값이고 진입점은 src/main.tsx다', () => {
    expect(html).toContain(
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
    )
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>')
  })
})
