// 스토어를 React에 연결합니다(스펙 §7). 문서 스토어와 화면 스토어를 한 묶음(Stores)으로 내려 줍니다.
import { createContext, useContext, type JSX, type ReactNode } from 'react'
import { useStore } from 'zustand'
import type { Layout } from '../core/model'
import { createDocStore, type DocState, type DocStore } from '../store/doc'
import { loadGridStep, loadGuidesVisible, loadHeightView, loadSegmentDims, loadSymmetryMode } from './gridActions'
import { createUiStore, type Mode, type PointerKind, type UiState, type UiStore } from '../store/ui'

export type Stores = { doc: DocStore; ui: UiStore }

const StoresContext = createContext<Stores | null>(null)

export function StoresProvider(props: { stores: Stores; children: ReactNode }): JSX.Element {
  return <StoresContext value={props.stores}>{props.children}</StoresContext>
}

export function useStores(): Stores {
  const stores = useContext(StoresContext)
  if (stores === null) throw new Error('useStores는 StoresProvider 안에서만 쓸 수 있어요')
  return stores
}

/**
 * 문서 스토어 구독(zustand useStore). selector는 매번 새 객체·배열을 만들지 말고 스토어 안의 값(참조)을 그대로
 * 돌려주세요. 새 객체를 돌려주면 React가 무한히 다시 그립니다(여러 값이 필요하면 useDoc을 여러 번 부르세요).
 */
export function useDoc<T>(selector: (s: DocState) => T): T {
  return useStore(useStores().doc, selector)
}

/** 화면 스토어 구독. selector 규칙은 useDoc과 같습니다. */
export function useUi<T>(selector: (s: UiState) => T): T {
  return useStore(useStores().ui, selector)
}

/** 첫 입력 전의 포인터 추정: 터치가 주 입력인 기기면 'touch'(첫 조작에 마우스용 핸들이 붙지 않게) */
export function initialPointer(): PointerKind {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'mouse'
  return window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'
}

/**
 * 배치 하나의 스토어 묶음. 문서가 바뀔 때마다(실행 취소·다시 실행·load 포함) 선택에서 없는 id를 빼고(§8),
 * 텐트 편집 대상도 정리합니다(없는 이너·범위 밖 꼭짓점 번호, Review Focus 3). 대상이 사라진 잰 것도 지웁니다(렌더 중 측정 예외로 흰 화면이 되지 않게).
 * 구독은 스토어와 수명이 같아서 따로 풀지 않습니다(배치를 바꾸면 묶음을 새로 만듦).
 * mode는 처음 모드(만들기 화면 임시 스토어는 'tent').
 */
export function createStores(layout: Layout, opts?: { mode?: Mode }): Stores {
  const doc = createDocStore(layout)
  const ui = createUiStore({ pointer: initialPointer(), gridStep: loadGridStep(), guidesVisible: loadGuidesVisible(), segmentDims: loadSegmentDims(), heightView: loadHeightView(), symmetryMode: loadSymmetryMode(), ...(opts?.mode !== undefined ? { mode: opts.mode } : {}) })
  doc.subscribe((state, prev) => {
    if (state.layout === prev.layout) return
    const s = ui.getState()
    s.pruneSelection(state.layout)
    s.pruneTentTarget(state.layout)
    s.prunePole(state.layout)
    s.pruneMeasurements(state.layout)
  })
  return { doc, ui }
}
