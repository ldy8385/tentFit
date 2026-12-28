// 「사용법」(소유자 요청 2026-12-22): PC [파일] 메뉴·휴대폰 ☰ 메뉴에서 엽니다. 따라 하기를 다시 시작하고, 자주 헷갈리는 것만 짧게 적습니다.
import type { JSX } from 'react'
import { startGuide } from '../../app/guide'
import { useStores, useUi } from '../../app/stores'
import { exitTentMode } from '../../app/tentActions'
import { Dialog } from '../common/Dialog'
import { useIsDesktop } from '../shell/useIsDesktop'
import './guide.css'

export const HELP_TITLE = '사용법'

function sections(desktop: boolean): ReadonlyArray<{ title: string; text: string }> {
  return [
    {
      title: '물건 놓기',
      text: `${desktop ? '왼쪽 목록' : '아래 [물건] 목록'}에서 ${desktop ? '누르면' : '여러 개를 이어서 누르고 [완료]를 누르면'} 텐트 아래쪽에 놓여요. 텐트 안으로 끌어서 옮기고, 둥근 손잡이를 끌어 돌려요. 찾는 물건이 없으면 목록 아래 [${desktop ? '+ 새 도형' : '+ 새 도형 만들기'}]에서 크기를 넣어 만들 수 있어요.`,
    },
    {
      title: '들어가는지 보기',
      text: `벽 밖으로 삐져나가거나 천장에 닿는 부분은 빨간 빗금으로 보여요. 텐트 밖에 둔 물건은 빗금 대신 「텐트 밖」 개수로 알려 줘요. 남은 바닥 넓이는 ${desktop ? '오른쪽 아래 「면적 현황」에' : '왼쪽 위 이너·전실 숫자를 누르면'} 나와요.`,
    },
    {
      title: '사람 놓아 보기',
      text: `목록의 [사람]을 매트나 야전침대 위에 놓으면 그 높이만큼 올라가고, 앉은 사람을 의자 위로 끌면 의자에 앉은 모습으로 바뀌어요. 사람의 키와 의자의 앉는 면 높이는 ${desktop ? '물건을 누르면 나오는 오른쪽 칸' : '물건을 누르고 아래 창을 펼치면 나오는 칸'}에서 고쳐요.`,
    },
    {
      title: '옆면과 높이',
      text: `${desktop ? '텐트' : '화면'} 위쪽의 [옆에서]를 누르면 앞에서 본 모습이 나와요. 텐트 둘레 화살표를 누르면 다른 쪽에서도 볼 수 있어요. [높이]에서는 누울 수 있는 곳과 앉을 수 있는 곳을 볼 수 있고, [위에서]를 누르면 원래 모습으로 돌아와요.`,
    },
    {
      title: '다른 텐트에 놓아 보기',
      text: `놓은 물건은 그대로 두고 텐트만 바꿀 수 있어요. ${desktop ? '맨 위의 [텐트 바꾸기]' : '아래 [텐트]의 [다른 텐트로 바꾸기]'}를 누르고 텐트를 고르면 새 텐트에서 튀어나오는 곳이 바로 보여요.`,
    },
    { title: '이너와 전실', text: '이너는 잠을 자는 안쪽 텐트이고, 전실은 이너 바깥의 지붕이 덮인 공간이에요.' },
    { title: '텐트 직접 만들기', text: '처음 화면의 [직접 만들기]에서 돔·티피·터널을 고르고 가로·세로·높이를 넣으면 돼요. 바닥 모양만 고르거나 그려서 만들 수도 있어요.' },
    {
      title: '저장과 백업',
      text: `배치는 이 브라우저에만 자동으로 저장돼요. 브라우저 데이터를 지우면 함께 사라지니, ${desktop ? '[파일] 메뉴' : '☰ 메뉴'}의 [전체 백업]으로 파일을 받아 두세요. [PNG로 저장]을 누르면 그림으로 남길 수 있어요.`,
    },
  ]
}

export function HelpDialog(): JSX.Element {
  const stores = useStores()
  const open = useUi((s) => s.editorDialog === 'help')
  const desktop = useIsDesktop()
  const close = () => stores.ui.getState().patch({ editorDialog: null })
  const start = () => {
    close()
    exitTentMode(stores)
    startGuide(stores)
  }
  return (
    <Dialog title={HELP_TITLE} open={open} onClose={close} testId="help-dialog">
      <div className="tf-help">
        <button type="button" className="tf-guide__next tf-help__start" onClick={start}>
          따라 하기 시작
        </button>
        {sections(desktop).map((s) => (
          <section key={s.title}>
            <h3 className="tf-help__title">{s.title}</h3>
            <p className="tf-help__text">{s.text}</p>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
