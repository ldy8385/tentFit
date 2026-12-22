// 물건 1개 편집 칸(스펙 §4.1 오른쪽 위 선택 속성, §4.2 선택 시트 펼침). PC 속성 패널과 모바일 선택 시트가 같이 씁니다.
// 입력칸은 item.id를 targetId로 받아 포커스 시점의 물건에 반영합니다. key로 다시 만들지 않습니다(그래야 기억이 유지됨).
import { savedToast, saveMyItem } from '../../app/persist/storage'
import type { JSX } from 'react'
import { useId } from 'react'
import { useStores } from '../../app/stores'
import { CATEGORY_LABELS, itemHeight, LIMITS, seatHeightOf, SHAPE_CATEGORIES, type Item } from '../../core/model'
import { NumberField } from '../fields/NumberField'
import { TextField } from '../fields/TextField'
import { INPUT_FONT_PX } from '../fields/numberInput'
import { ColorSwatches } from './ColorSwatches'
import { deleteAndDeselect, duplicateAndSelect, rotateBy90, setHeight, setProps, setRotation, setSeat, setStature } from './commands'
import { SavePresetForm } from './SavePresetForm'
import { dimsText, restText } from './itemDims'
import './panels.css'

/** compact: 모바일 선택 시트 펼침용. [90도]·[복제]·[삭제]는 시트 요약 줄에 있으므로 여기서는 뺍니다. */
export function ItemFields(p: { item: Item; compact?: boolean }): JSX.Element {
  const stores = useStores()
  const categoryId = useId()
  const { item } = p
  const compact = p.compact === true
  const rest = restText(item, ' cm')
  return (
    <div className="tf-item-fields" data-compact={compact}>
      <TextField label="이름" value={item.name} targetId={item.id} onCommit={(id, name) => setProps(stores, id, { name })} />

      {/* 배치 모드는 이동·회전만(소유자 결정 2026-10-15): 크기·모서리·꼭짓점은 [모양 편집] 화면에서 */}
      <div className="tf-item-size">
        <span className="tf-field__label">크기</span>
        <span className="tf-item-size__value" data-testid="item-size">
          {dimsText(item.shape)} cm{item.person !== undefined && ` · 높이 ${itemHeight(item)} cm`}
        </span>
        {item.person === undefined && (
          <button type="button" className="tf-btn" onClick={() => stores.ui.getState().patch({ itemMaker: { editId: item.id } })}>
            모양 편집
          </button>
        )}
        {/* 사람이 매트·의자 위에 있으면(소유자 요청 2026-12-22). 높이에는 이미 들어 있음 */}
        {rest !== null && (
          <span className="tf-item-size__rest" data-testid="item-rest">
            {rest}
            {item.person?.seat !== undefined && ` · 앉는 면 ${item.person.seat} cm`}
          </span>
        )}
      </div>
      {/* 높이(옆면 보기, 2026-12-21): 값이 없으면 분류 기본값을 보임. 배치 화면에서도 고침(소유자 요청 2026-12-21), [모양 편집] 화면에도 같은 칸 */}
      {item.person === undefined ? (
        <NumberField
          label="높이"
          unit="cm"
          value={itemHeight(item)}
          targetId={item.id}
          min={LIMITS.length[0]}
          max={LIMITS.length[1]}
          onCommit={(id, h) => setHeight(stores, id, h)}
        />
      ) : (
        // 사람 모형(소유자 요청 2026-12-22): 키만 넣으면 모양과 높이가 정해집니다
        <NumberField
          label="키"
          unit="cm"
          value={item.person.stature}
          targetId={item.id}
          min={LIMITS.stature[0]}
          max={LIMITS.stature[1]}
          onCommit={(id, cm) => setStature(stores, id, cm)}
        />
      )}
      {/* 앉은 사람을 이 의자 위에 놓으면 이 높이에 앉음(소유자 요청 2026-12-22). 모르면 22.5 */}
      {item.category === 'CHAIR' && (
        <NumberField
          label="앉는 면 높이"
          unit="cm"
          value={seatHeightOf(item)}
          targetId={item.id}
          min={LIMITS.length[0]}
          max={LIMITS.length[1]}
          onCommit={(id, h) => setSeat(stores, id, h)}
        />
      )}
      <button
        type="button"
        className="tf-btn"
        onClick={() => {
          void saveMyItem(item).then((r) =>
            stores.ui.getState().showToast(savedToast(r, `내 도형에 「${r.preset.name}」로 저장했어요 · 라이브러리 「내 도형」에서 쓸 수 있어요`)),
          )
        }}
      >
        내 도형으로 저장
      </button>
      {import.meta.env.DEV && !compact && item.person === undefined && <SavePresetForm key={item.id} item={item} />}

      <div className="tf-rotate-row" data-compact={compact}>
        {/* 회전은 아무 실수나 받고 [0,360)으로 정규화합니다(§5.1). 400 → 40 */}
        <NumberField
          label="회전"
          unit="°"
          value={item.rotation}
          targetId={item.id}
          min={Number.NEGATIVE_INFINITY}
          max={Number.POSITIVE_INFINITY}
          onCommit={(id, deg) => setRotation(stores, [id], deg)}
        />
        {!compact && (
          <button type="button" className="tf-btn" onClick={() => rotateBy90(stores, [item.id])}>
            90도
          </button>
        )}
      </div>

      <div className="tf-field">
        <span className="tf-field__label">색</span>
        <ColorSwatches value={item.color} onChange={(color) => setProps(stores, item.id, { color })} />
      </div>

      {item.person === undefined && (
        <div className="tf-field">
          <label className="tf-field__label" htmlFor={categoryId}>
            카테고리
          </label>
          <select
            id={categoryId}
            className="tf-select"
            style={{ fontSize: INPUT_FONT_PX }}
            value={item.category}
            onChange={(e) => {
              const category = SHAPE_CATEGORIES.find((c) => c === e.target.value)
              if (category !== undefined) setProps(stores, item.id, { category })
            }}
          >
            {SHAPE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
      )}

      <label className="tf-toggle">
        <input
          type="checkbox"
          role="switch"
          checked={item.countsArea}
          onChange={(e) => setProps(stores, item.id, { countsArea: e.target.checked })}
        />
        <span>점유 면적에 포함</span>
      </label>

      {!compact && (
        <div className="tf-row2">
          <button type="button" className="tf-btn" onClick={() => duplicateAndSelect(stores, [item.id])}>
            복제
          </button>
          <button type="button" className="tf-btn tf-btn--danger" onClick={() => deleteAndDeselect(stores, [item.id])}>
            삭제
          </button>
        </div>
      )}
    </div>
  )
}
