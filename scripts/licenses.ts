// 오픈소스 고지(소유자 요청 2026-12-22): 방문자에게 배포되는 라이브러리의 라이선스 전문을 한 파일로 만듭니다.
// 빌드하면 dist/licenses.txt, 개발 서버에서는 같은 주소로 그때그때 만들어 보여 줍니다. 저장소에는 두지 않습니다(늘 설치된 버전 기준).
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

export const LICENSES_FILE = 'licenses.txt'

export type ShippedPackage = { name: string; version: string; license: string; text: string }

type PackageJson = { name: string; version: string; license?: string; dependencies?: Record<string, string> }

const readPackage = (dir: string) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as PackageJson

/** from에서 위로 올라가며 node_modules/name을 찾습니다(pnpm은 실제 폴더 옆에 그 라이브러리가 쓰는 것들이 있음) */
function findPackage(from: string, name: string): string | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, 'node_modules', name)
    if (existsSync(join(p, 'package.json'))) return realpathSync(p)
    if (dirname(dir) === dir) return null
  }
}

/** package.json dependencies와 그 안에서 쓰는 라이브러리 전부(타입 전용 @types 제외), 이름순 */
export function shippedPackages(root: string): ShippedPackage[] {
  const out = new Map<string, ShippedPackage>()
  const visit = (from: string, deps: Record<string, string> | undefined) => {
    for (const name of Object.keys(deps ?? {})) {
      if (name.startsWith('@types/') || out.has(name)) continue
      const dir = findPackage(from, name)
      if (dir === null) throw new Error(`오픈소스 고지: ${name}을(를) 찾을 수 없어요. pnpm install을 먼저 하세요`)
      const pkg = readPackage(dir)
      const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f))
      out.set(name, { name, version: pkg.version, license: pkg.license ?? '', text: file === undefined ? '' : readFileSync(join(dir, file), 'utf8') })
      visit(dir, pkg.dependencies)
    }
  }
  visit(root, readPackage(root).dependencies)
  return [...out.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
}

export function renderLicenses(root: string): string {
  const line = '-'.repeat(72)
  const parts = shippedPackages(root).map((p) => `${line}\n${p.name} ${p.version} (${p.license})\n${line}\n\n${p.text.trim()}\n`)
  return `Open source software used in tentFit\n\n${parts.join('\n')}`
}

export function licensesPlugin(root: string): Plugin {
  return {
    name: 'tentfit-licenses',
    configureServer(server) {
      server.middlewares.use(`/${LICENSES_FILE}`, (_req, res) => {
        res.setHeader('content-type', 'text/plain; charset=utf-8')
        res.end(renderLicenses(root))
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: LICENSES_FILE, source: renderLicenses(root) })
    },
  }
}
