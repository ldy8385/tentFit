// 새 물건은 텐트 아래쪽 바깥에 놓이므로(소유자 요청 2026-12-28), 화면 밖이면 텐트까지 다 보이게 맞춥니다.
// 휴대폰은 물건을 고르는 시트가 닫히고, 선택이 있으면 선택 시트가 열려 높이가 정해진 뒤에 맞춥니다.
import { useEffect } from 'react'
import { useStores, useUi } from '../../app/stores'
import { fitIfHidden } from '../../app/viewActions'

export function useShowNewItems(mobile: boolean): void {
  const stores = useStores()
  const ids = useUi((s) => s.showItems)
  const waiting = useUi((s) => {
    if (!(s.size.width > 0)) return true
    if (!mobile) return false
    return s.mobileSheet === 'library' || s.mobileSheet === 'newShape' || (s.selection.length > 0 && s.mobileSheet !== 'selection')
  })
  useEffect(() => {
    if (ids.length === 0 || waiting) return
    stores.ui.getState().patch({ showItems: [] })
    fitIfHidden(stores, ids)
  }, [ids, waiting, stores])
}
