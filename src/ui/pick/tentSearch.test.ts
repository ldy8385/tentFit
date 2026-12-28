import { describe, expect, it } from 'vitest'
import tentsJson from '../../../presets/tents.json'
import { TENT_NAMES_KO } from '../../app/tentNamesKo'
import type { TentPreset } from '../../core/model'
import { parseTentPresetFile } from '../../core/presets'
import { highlightParts, searchTents } from './tentSearch'

const ALL: TentPreset[] = parseTentPresetFile(tentsJson, { file: 'tents.json', requireBrand: true }).presets

const find = (query: string) => searchTents(ALL, query).map((p) => p.id)

describe('searchTents — 한글·영어로 텐트 찾기(소유자 요청 2026-12-28)', () => {
  it('한글 이름으로 찾는다', () => {
    expect(find('빌리지')).toEqual(['naturehike/village-13', 'naturehike/village-6-0'])
    expect(find('랜드록')).toEqual(['snow-peak/land-lock', 'snow-peak/land-lock-x'])
  })

  it('영어 이름은 대소문자를 가리지 않는다', () => {
    expect(find('village 13')).toEqual(['naturehike/village-13'])
    expect(find('VILLAGE')).toEqual(['naturehike/village-13', 'naturehike/village-6-0'])
  })

  it('띄어쓰기와 기호가 달라도 찾는다', () => {
    for (const q of ['도크돔pro6', '도크돔 프로 6', '도크 돔', 'dock dome pro.6']) expect(find(q), q).toContain('snow-peak/dock-dome-pro-6')
    expect(find('쉘터 g 에어')).toContain('minimal-works/shelter-g-air')
    expect(find('셸터g')).toContain('minimal-works/shelter-g')
    expect(find('터프돔 3025 플러스')).toContain('coleman/tough-dome-air-3025-plus')
  })

  it('다른 표기로도 찾는다', () => {
    expect(find('랜드락')).toContain('snow-peak/land-lock')
    expect(find('제너두 2.5')).toEqual(['backcountry/xanadu-2-5'])
  })

  it('브랜드 이름으로도, 브랜드와 텐트 이름을 함께 넣어도 찾는다', () => {
    expect(find('힐레베르그')).toHaveLength(9)
    expect(find('hilleberg')).toHaveLength(9)
    expect(find('노르디스크 아스가르드')).toHaveLength(4)
    expect(find('아스가르드 노르디스크')).toHaveLength(4)
    expect(find('스노우피크랜드록')).toHaveLength(2)
  })

  it('「텐트」를 붙여 넣어도 찾는다', () => {
    expect(find('빌리지 텐트')).toHaveLength(2)
    expect(find('빌리지 텐')).toHaveLength(2)
    expect(find('에어텐트 6.3')).toEqual(['naturehike/air-6-3'])
  })

  it('글자를 치는 중에도 결과가 끊기지 않는다(받침을 넣기 전, 자음만 친 때)', () => {
    expect(find('랜드로')).toContain('snow-peak/land-lock')
    expect(find('빌리ㅈ')).toEqual(['naturehike/village-13', 'naturehike/village-6-0'])
  })

  it('이름이 그대로 맞는 텐트를 맨 앞에 두고, 나머지는 원래 차례(소유자 요청 2026-12-28)', () => {
    const rest = ['snow-peak/amenity-dome-m', 'snow-peak/amenity-dome-2', 'snow-peak/amenity-dome-3', 'snow-peak/amenity-dome-l']
    for (const q of ['어메니티돔 S', '어메니티 돔 s', 'Amenity Dome S', '스노우피크 어메니티돔 S', 'snow peak amenity dome s', '어메니티돔 S 텐트']) {
      expect(find(q), q).toEqual(['snow-peak/amenity-dome-s', ...rest])
    }
    expect(find('어메니티돔')).toEqual([...rest, 'snow-peak/amenity-dome-s'])
    // 한글과 영어를 섞어 써도 같은 이름으로 봄
    expect(find('도크돔 프로 6')[0]).toBe('snow-peak/dock-dome-pro-6')
  })

  it('빈칸뿐이면 모두, 맞는 텐트가 없으면 빈 목록', () => {
    expect(find('  ')).toHaveLength(ALL.length)
    expect(find('없는이름')).toEqual([])
  })

  it('한글 이름이 없는 텐트도 영어 이름과 브랜드 한글 이름으로 찾는다', () => {
    expect(find('sarek')).toHaveLength(3)
    expect(find('아릭시 r3')).toEqual(['aricxi/r3'])
  })

  it('프리셋마다 제 영어 이름과 한글 이름으로 찾으면 맨 앞에 나온다', () => {
    for (const p of ALL) {
      for (const name of [p.model, `${p.brand} ${p.model}`, ...(TENT_NAMES_KO[p.id] ?? [])]) expect(find(name)[0], name).toBe(p.id)
    }
  })
})

describe('highlightParts — 찾은 글자 표시', () => {
  const marked = (text: string, query: string) => highlightParts(text, query).map((p) => (p.hit ? `[${p.text}]` : p.text)).join('')

  it('맞은 자리만 표시한다(띄어쓰기가 달라도)', () => {
    expect(marked('빌리지 13', '빌리지')).toBe('[빌리지] 13')
    expect(marked('Village 13', 'village13')).toBe('[Village 13]')
    expect(marked('클라우드 피크2', '피크')).toBe('클라우드 [피크]2')
  })

  it('맞은 자리가 없거나 검색어가 비면 그대로', () => {
    expect(marked('빌리지 13', '')).toBe('빌리지 13')
    expect(marked('Village 13', '빌리지')).toBe('Village 13')
  })
})
