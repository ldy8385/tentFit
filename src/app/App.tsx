// 앱 진입 화면과 라우팅(스펙 §4.7, R16).
// - '#/pick': 텐트 고르기(PickRoute). 배치가 있어도 자동으로 편집기로 보내지 않습니다(편집기에서 뒤로 가기의 도착지).
// - '#/edit/<id>': 그 배치가 보관소에 있으면 편집기. 없으면(새로고침 등) 새 배치를 만들지 않고 시작 규칙으로 갑니다.
// - 그 밖(빈 해시, '#/', 모르는 경로): 시작 규칙 = 마지막으로 연 배치 → 가장 최근 수정 배치 → 없으면 '#/pick'.
//   location.replace라서 뒤로 가기에 시작 주소가 남지 않습니다. 고르기 화면에서 편집기로 갈 때는 push입니다.
// 보관소는 layoutRepo(지금은 메모리, Plan 7이 IndexedDB로 바꿉니다).
import { useEffect, useState } from 'react'
import type { Layout } from '../core/model'
import { toPointerKind } from '../store/ui'
import { DesktopShell } from '../ui/shell/DesktopShell'
import { ItemMakerHost } from '../ui/shell/ItemMakerHost'
import { MobileShell } from '../ui/shell/MobileShell'
import { useIsDesktop } from '../ui/shell/useIsDesktop'
import { HelpDialog } from '../ui/guide/HelpDialog'
import { SwapTentDialog } from '../ui/tent/SwapTentDialog'
import { onRememberedChange } from './gridActions'
import { loadGuide, watchGuide } from './guide'
import { getLastLayoutId, getLayout, listLayoutSummaries, putLayout, setLastLayoutId } from './layoutRepo'
import { flushSaves, STORAGE_UNAVAILABLE_MESSAGE, takeUnreadableNotice, useStorageStatus } from './persist/storage'
import { PickRoute } from './PickRoute'

/** 저장소를 못 쓸 때(§9.6) */
import { editHash, PICK_HASH, useRoute } from './router'
import { useShortcuts } from './shortcuts'
import { startRoute } from './startRoute'
import { createStores, StoresProvider } from './stores'
import { installAppTestHook, installTestHook } from './testHook'
import '../ui/shell/shell.css'

/** 시작 규칙(R16)으로 갈 주소. 편집기 또는 고르기 화면입니다. */
function startHash(): string {
  const target = startRoute(listLayoutSummaries(), getLastLayoutId())
  return target.name === 'edit' ? editHash(target.layoutId) : PICK_HASH
}

/**
 * 시작 규칙으로 주소를 바꿉니다(location.replace). 배치를 만들지 않으므로 StrictMode에서 효과가 두 번 돌아도
 * 같은 주소로 두 번 바꿀 뿐입니다.
 */
function StartRedirect() {
  useEffect(() => {
    window.location.replace(startHash())
  }, [])
  return (
    <div className="shell-start" role="status">
      여는 중…
    </div>
  )
}

/**
 * 텐트 바꾸기·물건 그리기(만들기 화면)는 셸 밖에 둡니다. 셸 안에 있으면 창 폭이 기준을 넘나들 때 셸과 함께 다시 만들어져
 * 만들던 모양이 사라지고 뒤로 가기가 한 번 헛돌았습니다(전체 점검 2026-11-30). 둘 다 body로 포털이라 보이는 자리는 같습니다.
 */
function EditorShell() {
  useShortcuts()
  return (
    <>
      {useIsDesktop() ? <DesktopShell /> : <MobileShell />}
      <SwapTentDialog />
      <ItemMakerHost />
      <HelpDialog />
    </>
  )
}

function Editor(p: { layout: Layout }) {
  const [stores] = useState(() => createStores(p.layout))

  // 시작 규칙의 "마지막으로 연 배치"(§4.7)
  useEffect(() => {
    setLastLayoutId(p.layout.id)
  }, [p.layout.id])

  // 문서가 바뀔 때마다 보관본을 최신으로(같은 탭에서 해시를 오가도 이어서 편집). 브라우저 저장은 1초 뒤, 배치를 떠날 때는 바로.
  useEffect(() => {
    const off = stores.doc.subscribe((s) => putLayout(s.layout))
    return () => {
      off()
      void flushSaves()
    }
  }, [stores])

  // 만들기 화면(임시 스토어)에서 바꾼 기억값(격자 간격·구간 치수·정렬 안내선·대칭 방식)을 편집기에도 바로
  useEffect(() => onRememberedChange((patch) => stores.ui.getState().patch(patch)), [stores])

  // 처음 쓰는 사람용 따라 하기(소유자 요청 2026-12-22): 기억해 둔 단계부터 이어 보이고, 해내면 다음으로
  useEffect(() => {
    stores.ui.getState().patch({ guide: loadGuide() })
    return watchGuide(stores)
  }, [stores])

  // 저장되지 않는 환경이면 한 번 알립니다(§9.6).
  const storage = useStorageStatus()
  useEffect(() => {
    if (storage === 'unavailable' || storage === 'failed') stores.ui.getState().showToast(STORAGE_UNAVAILABLE_MESSAGE)
  }, [storage, stores])

  // 이 버전이 읽지 못하는 저장 데이터가 있으면 앱을 연 뒤 한 번 알립니다(고르기 화면에는 늘 보임).
  useEffect(() => {
    const notice = takeUnreadableNotice()
    if (notice !== null) stores.ui.getState().showToast(notice)
  }, [stores])

  // 시트·버튼(DOM)을 눌러도 마지막 포인터 종류를 기억합니다. 캔버스를 누르기 전에도 핸들 모양이 입력에 맞게.
  useEffect(() => {
    const onDown = (e: PointerEvent) => stores.ui.getState().setPointer(toPointerKind(e.pointerType))
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [stores])

  useEffect(() => {
    if (import.meta.env.MODE !== 'test') return
    return installTestHook(stores)
  }, [stores])

  return (
    <StoresProvider stores={stores}>
      <EditorShell />
    </StoresProvider>
  )
}

export default function App() {
  const route = useRoute()

  // 앱 수준 테스트 훅(라우트와 무관): 고르기·만들기 화면에서도 배치 목록을 읽을 수 있게
  useEffect(() => {
    if (import.meta.env.MODE !== 'test') return
    return installAppTestHook()
  }, [])

  if (route.name === 'pick') return <PickRoute />
  const layout = route.name === 'edit' ? getLayout(route.layoutId) : undefined
  if (layout === undefined) return <StartRedirect key={route.name === 'edit' ? `edit:${route.layoutId}` : route.name} />
  return <Editor key={layout.id} layout={layout} />
}
