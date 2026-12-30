// 텐트 고르기 목록(스펙 §4.7-1): 맨 위 이름 찾기와 브랜드 필터, [직접 만들기] 카드, 일반 예시·브랜드마다 구역(소제목 + 안내 문구) 아래 프리셋 카드.
// 이름을 넣으면 구역 대신 찾은 텐트만 개수와 함께 보입니다(소유자 요청 2026-12-28, tentSearch).
// 고르기 화면(PickScreen)과 텐트 바꾸기 대화상자(Task 11)가 같이 씁니다. 카드를 누르면 확인 없이 onPick(§4.7-1).
// 미니 평면도는 core thumbnailSvg 문자열이고, 목록 안 모든 카드가 같은 축척(extentCm = 목록 최대 외곽 변)입니다.
// PC는 4열 카드, 휴대폰은 그림이 왼쪽에 있는 한 줄짜리 목록이고 오른쪽 끝에 ›를 둡니다.
import { Fragment, useId, useMemo, useRef, useState, type JSX } from 'react'
import { deleteMyTent, useMyTents } from '../../app/persist/storage'
import type { TentCatalog } from '../../app/tentCatalog'
import { BRAND_NAMES_KO, tentNameKo } from '../../app/tentNamesKo'
import type { TentPreset } from '../../core/model'
import { thumbnailSvg } from '../../core/thumbnail'
import { ChevronRightIcon, PlusIcon, SearchIcon } from '../shell/icons'
import { useIsDesktop } from '../shell/useIsDesktop'
import { brandNamesOf, commonExtentCm, outerSizeText, sectionsOf } from './pickSections'
import { highlightParts, searchTents } from './tentSearch'
import './pick.css'

export { outerSizeText, sectionsOf, type PickSection } from './pickSections'

export const MAKE_CARD_TITLE = '직접 만들기'
export const MAKE_CARD_SUBTITLE = '돔·티피·터널 또는 직접 그리기'
export const CATALOG_LOADING_TEXT = '텐트 목록을 불러오는 중…'
export const SEARCH_LABEL = '텐트 찾기'
export const SEARCH_PLACEHOLDER = '텐트 이름(예: 랜드록, Village 13)'
export const NOT_FOUND_TEXT = '찾는 텐트가 없어요. 이름을 짧게 넣거나 [직접 만들기]로 그려 보세요.'

/** 카드 썸네일 SVG의 기본 크기(px). 실제 크기는 CSS가 칸에 맞춥니다(viewBox가 정사각형이라 가운데 정렬). */
const THUMB_PX = 160

function MakeCard(p: { onMake(): void; desktop: boolean }): JSX.Element {
  return (
    <button type="button" className="tf-makecard" data-testid="make-tent-card" onClick={p.onMake}>
      <span className="tf-makecard__plus" aria-hidden="true">
        <PlusIcon size={p.desktop ? 26 : 22} />
      </span>
      <span className="tf-makecard__text">
        <span className="tf-makecard__title">{MAKE_CARD_TITLE}</span>
        <span className="tf-makecard__sub">{MAKE_CARD_SUBTITLE}</span>
      </span>
      {!p.desktop && (
        <span className="tf-makecard__chevron" aria-hidden="true">
          <ChevronRightIcon size={18} />
        </span>
      )}
    </button>
  )
}

/** 이름. 찾는 중이면 맞은 글자를 표시합니다 */
function NameText(p: { text: string; query: string }): JSX.Element {
  if (p.query.trim() === '') return <>{p.text}</>
  return (
    <>
      {highlightParts(p.text, p.query).map((part, i) =>
        part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
      )}
    </>
  )
}

function PresetCard(p: {
  preset: TentPreset
  extentCm: number
  desktop: boolean
  query?: string
  onPick(preset: TentPreset): void
}): JSX.Element {
  const nameId = useId()
  const koId = useId()
  const metaId = useId()
  const { preset, extentCm, query = '' } = p
  const ko = tentNameKo(preset.id)
  const svg = useMemo(
    () => thumbnailSvg({ tent: preset.tent }, { size: THUMB_PX, extentCm: extentCm > 0 ? extentCm : undefined }),
    [preset.tent, extentCm],
  )
  return (
    <button
      type="button"
      className="tf-tentcard"
      data-preset-id={preset.id}
      aria-labelledby={nameId}
      aria-describedby={ko === null ? metaId : `${koId} ${metaId}`}
      onClick={() => p.onPick(preset)}
    >
      <span className="tf-tentcard__thumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <span className="tf-tentcard__info">
        <span className="tf-tentcard__text">
          <span id={nameId} className="tf-tentcard__name">
            <NameText text={preset.tent.name} query={query} />
          </span>
          {ko !== null && (
            <span id={koId} className="tf-tentcard__ko">
              <NameText text={ko} query={query} />
            </span>
          )}
          <span id={metaId} className="tf-tentcard__meta">
            {preset.brand !== undefined && (
              <>
                <span className="tf-tentcard__brand">{preset.brand}</span>
                <span className="tf-tentcard__dot" aria-hidden="true" />
              </>
            )}
            <span className="tf-tentcard__size">{outerSizeText(preset.tent)}</span>
          </span>
        </span>
        {!p.desktop && (
          <span className="tf-tentcard__chevron" aria-hidden="true">
            <ChevronRightIcon size={18} />
          </span>
        )}
      </span>
    </button>
  )
}

function Section(p: {
  title: string
  note: string
  sectionKey: string
  presets: readonly TentPreset[]
  extentCm: number
  desktop: boolean
  onPick(preset: TentPreset): void
}): JSX.Element {
  const titleId = useId()
  return (
    <section className="tf-picker__section" aria-labelledby={titleId} data-section={p.sectionKey}>
      <h2 id={titleId} className="tf-picker__title">
        {p.title}
      </h2>
      {p.note !== '' && <p className="tf-picker__note">{p.note}</p>}
      <ul className="tf-picker__grid tf-picker__grid--list">
        {p.presets.map((preset) => (
          <li key={preset.id} className={p.sectionKey === 'mine' ? 'tf-picker__mine' : undefined}>
            <PresetCard preset={preset} extentCm={p.extentCm} desktop={p.desktop} onPick={p.onPick} />
            {p.sectionKey === 'mine' && (
              <button
                type="button"
                className="tf-picker__delete"
                aria-label={`${preset.model} 지우기`}
                title="내 텐트에서 지우기"
                onClick={() => {
                  if (window.confirm(`「${preset.model}」을(를) 내 텐트에서 지울까요?`)) void deleteMyTent(preset.id)
                }}
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TentPickerList(p: {
  catalog: TentCatalog | null
  error?: string
  onPick(preset: TentPreset): void
  onMake(): void
  /** 오류일 때 [다시 시도]를 누르면 부르는 함수(부모가 다시 불러옴). 없으면 버튼을 그리지 않습니다. */
  onRetry?(): void
  /** 두 번째와 세 번째 브랜드 구역 사이에 끼울 광고(고르기 화면만). 이름을 찾거나 브랜드를 고르면 나오지 않습니다 */
  ad?: JSX.Element
}): JSX.Element {
  const desktop = useIsDesktop()
  const mine = useMyTents()
  const brands = useMemo(() => brandNamesOf(p.catalog), [p.catalog])
  const [picked, setPicked] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  // 고른 브랜드가 목록에서 사라졌으면 전체로
  const brand = picked !== null && brands.includes(picked) ? picked : null
  const sections = useMemo(() => (p.catalog === null ? [] : sectionsOf(p.catalog, mine, brand)), [p.catalog, mine, brand])
  const thirdBrand = sections.filter((s) => s.key === 'brand')[2]
  const searching = query.trim() !== ''
  const found = useMemo(() => (searching ? searchTents(sections.flatMap((s) => s.presets), query) : []), [sections, searching, query])
  const extentCm = useMemo(() => commonExtentCm(searching ? found : sections.flatMap((s) => s.presets)), [sections, searching, found])
  const hasError = p.error !== undefined && p.error !== ''
  const ready = p.catalog !== null && !hasError

  return (
    <div className="tf-picker" data-layout={desktop ? 'desktop' : 'mobile'}>
      {ready && (
        <div className="tf-picker__filter">
          <div className="tf-picker__search">
            <span className="tf-picker__search-icon" aria-hidden="true">
              <SearchIcon size={18} />
            </span>
            <input
              ref={searchRef}
              type="search"
              className="tf-picker__search-input"
              aria-label={SEARCH_LABEL}
              placeholder={SEARCH_PLACEHOLDER}
              autoComplete="off"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query !== '' && (
              <button
                type="button"
                className="tf-picker__search-clear"
                aria-label="검색어 지우기"
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                ×
              </button>
            )}
          </div>
          {brands.length > 0 && (
            <select
              className="tf-picker__filter-select"
              aria-label="브랜드"
              value={brand ?? ''}
              onChange={(e) => setPicked(e.target.value === '' ? null : e.target.value)}
            >
              <option value="">브랜드 전체</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {BRAND_NAMES_KO[b] === undefined ? b : `${b} ${BRAND_NAMES_KO[b][0]}`}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {searching && ready && (
        <p className="tf-picker__found" role="status">
          {found.length > 0 ? `찾은 텐트 ${found.length}개` : NOT_FOUND_TEXT}
        </p>
      )}
      {(!searching || !ready || found.length === 0) && (
        <ul className="tf-picker__grid tf-picker__grid--make">
          <li>
            <MakeCard onMake={p.onMake} desktop={desktop} />
          </li>
        </ul>
      )}
      {hasError ? (
        <div className="tf-picker__error" role="alert">
          <p className="tf-picker__error-text">{p.error}</p>
          {p.onRetry !== undefined && (
            <button type="button" className="tf-picker__retry" onClick={p.onRetry}>
              다시 시도
            </button>
          )}
        </div>
      ) : p.catalog === null ? (
        <p className="tf-picker__loading" role="status">
          {CATALOG_LOADING_TEXT}
        </p>
      ) : searching ? (
        found.length > 0 && (
          <ul className="tf-picker__grid tf-picker__grid--list">
            {found.map((preset) => (
              <li key={preset.id}>
                <PresetCard preset={preset} extentCm={extentCm} desktop={desktop} query={query} onPick={p.onPick} />
              </li>
            ))}
          </ul>
        )
      ) : (
        sections.map((s) => (
          <Fragment key={`${s.key}:${s.brand ?? ''}`}>
            {s === thirdBrand && p.ad}
            <Section
              sectionKey={s.key}
              title={s.title}
              note={s.note}
              presets={s.presets}
              extentCm={extentCm}
              desktop={desktop}
              onPick={p.onPick}
            />
          </Fragment>
        ))
      )}
    </div>
  )
}
