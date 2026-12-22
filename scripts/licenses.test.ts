// 오픈소스 고지(소유자 요청 2026-12-22): 방문자에게 배포되는 라이브러리의 이름·버전·라이선스 전문
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LICENSES_FILE, renderLicenses, shippedPackages } from './licenses'

const ROOT = new URL('..', import.meta.url).pathname
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> }

describe('오픈소스 고지', () => {
  const list = shippedPackages(ROOT)
  const names = list.map((p) => p.name)

  it('package.json dependencies와 그 안에서 쓰는 라이브러리까지, 개발용·타입 전용은 빼고 이름순', () => {
    for (const name of Object.keys(pkg.dependencies)) expect(names).toContain(name)
    for (const name of ['scheduler', 'react-reconciler', 'tinyqueue', 'its-fine']) expect(names).toContain(name)
    for (const name of Object.keys(pkg.devDependencies)) expect(names).not.toContain(name)
    expect(names.some((n) => n.startsWith('@types/'))).toBe(false)
    expect(names).toEqual([...new Set(names)].sort())
  })

  it('모두 라이선스 전문이 있다(없는 라이브러리를 더하면 여기서 걸림)', () => {
    expect(list.filter((p) => p.text.trim().length < 100).map((p) => p.name)).toEqual([])
  })

  it('파일 글자에 라이브러리마다 이름·버전·종류와 전문이 들어간다', () => {
    const text = renderLicenses(ROOT)
    expect(LICENSES_FILE).toBe('licenses.txt')
    for (const p of list) {
      expect(text).toContain(`${p.name} ${p.version} (${p.license})`)
      expect(text).toContain(p.text.trim())
    }
  })
})
