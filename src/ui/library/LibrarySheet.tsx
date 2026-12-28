import { useMemo, useState } from 'react'
import type { ItemPreset } from '../../core/model'
import { addPresetItem } from '../../app/actions'
import { deleteMyItem, useMyItems } from '../../app/persist/storage'
import { useItemPresets } from '../../app/presets'
import { useDoc, useStores } from '../../app/stores'
import { BottomSheet } from '../sheets/BottomSheet'
import { CategoryChips } from './CategoryChips'
import { BrandSelect } from './BrandSelect'
import { emptyLibraryText, filterByBrand, filterByCategory, isMine, liveBrand, liveCategory, rowMeta, sortByName, type CategoryFilter } from './libraryUtils'
import { ShapeSwatch } from './ShapeSwatch'
import './library.css'

/**
 * 모바일 라이브러리 시트(스펙 §4.2 [+물건]). 2열 카드(견본·이름·치수), 하단 고정 [새 도형 만들기].
 * 카드를 누르면 텐트 아래쪽 바깥에 놓고 시트는 그대로 두어 이어서 고릅니다(소유자 승인 2026-12-28).
 * 놓은 개수는 카드와 머리에 보이고, [완료]로 닫으면 셸이 텐트와 놓은 물건을 다 보이게 맞춥니다. 아무것도 고르지 않은 채로 닫힙니다.
 */
export function LibrarySheet() {
  const stores = useStores()
  const [pickedFilter, setFilter] = useState<CategoryFilter>('ALL')
  const [pickedBrand, setBrand] = useState<string | null>(null)
  const mine = useMyItems()
  const shared = useItemPresets()
  const all = useMemo(() => [...mine, ...shared], [mine, shared])
  // 고른 칩·제조사가 목록에서 사라졌으면 전체로(마지막 내 도형을 지운 뒤 빈 목록이 남지 않게)
  const filter = liveCategory(all, pickedFilter)
  const brand = liveBrand(all, pickedBrand)
  const presets = useMemo(() => sortByName(filterByBrand(filterByCategory(all, filter), brand)), [all, filter, brand])

  // 이 시트를 연 뒤 놓은 물건. 실행 취소로 없앤 것은 문서에 없어 빠집니다.
  const [added, setAdded] = useState<readonly string[]>([])
  const items = useDoc((s) => s.layout.items)
  const placed = useMemo(() => items.filter((it) => added.includes(it.id)), [items, added])
  const countOf = (preset: ItemPreset) => placed.filter((it) => it.presetId === preset.id).length

  const pick = (preset: ItemPreset) => {
    const id = addPresetItem(stores, preset, { select: false })
    setAdded((ids) => [...ids, id])
  }

  return (
    <BottomSheet
      title="물건 추가"
      expanded
      onClose={() => stores.ui.getState().patch({ mobileSheet: 'none' })}
      done={placed.length > 0 ? { note: `${String(placed.length)}개 넣음`, label: '완료' } : undefined}
      testId="library-sheet"
    >
      <div className="tf-libsheet">
        <CategoryChips presets={all} value={filter} onChange={setFilter} />
        <BrandSelect presets={all} value={brand} onChange={setBrand} />
        {presets.length === 0 && <p className="tf-lib__empty">{emptyLibraryText(filter)}</p>}
        <ul className="tf-libsheet__grid">
          {presets.map((p) => {
            const n = countOf(p)
            return (
              <li key={p.id} className={isMine(p) ? 'tf-lib__mine' : undefined}>
                <button
                  type="button"
                  className="tf-libsheet__card"
                  data-added={n > 0}
                  aria-label={n > 0 ? `${p.name} 추가, ${String(n)}개 넣음` : `${p.name} 추가`}
                  onClick={() => pick(p)}
                >
                  {n > 0 && <span className="tf-libsheet__count">{n}개</span>}
                  <span className="tf-libsheet__thumb">
                    <ShapeSwatch shape={p.shape} color={p.color} countsArea={p.countsArea} person={p.person} size={64} />
                  </span>
                  <span className="tf-libsheet__name">{p.name}</span>
                  <span className="tf-libsheet__dims">{rowMeta(p)}</span>
                </button>
                {isMine(p) && (
                  <button
                    type="button"
                    className="tf-lib__delete"
                    aria-label={`${p.name} 내 도형에서 지우기`}
                    onClick={() => {
                      if (window.confirm(`「${p.name}」을(를) 내 도형에서 지울까요?`)) void deleteMyItem(p.id)
                    }}
                  >
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        <div className="tf-libsheet__footer">
          <button
            type="button"
            className="tf-libsheet__new"
            onClick={() => stores.ui.getState().patch({ mobileSheet: 'newShape' })}
          >
            + 새 도형 만들기
          </button>
          <button
            type="button"
            className="tf-libsheet__new"
            onClick={() => stores.ui.getState().patch({ mobileSheet: 'none', itemMaker: { editId: null } })}
          >
            그려서 만들기
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
