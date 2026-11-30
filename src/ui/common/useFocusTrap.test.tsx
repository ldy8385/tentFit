// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, type ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { useFocusTrap } from './useFocusTrap'

afterEach(cleanup)

function Trap(p: { name: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const trapTab = useFocusTrap(ref)
  return (
    <div ref={ref} onKeyDown={trapTab} role="dialog" aria-label={p.name}>
      <button type="button">{`${p.name} 처음`}</button>
      <button type="button">{`${p.name} 끝`}</button>
      {p.children}
    </div>
  )
}

/** 캔버스를 누르면 Board가 입력칸 포커스를 풀어 activeElement가 body가 됩니다. */
function blurToBody(): void {
  ;(document.activeElement as HTMLElement | null)?.blur()
  expect(document.activeElement).toBe(document.body)
}

describe('useFocusTrap: 포커스가 가두기 밖(body)에 있을 때의 Tab(전체 점검 2026-11-30)', () => {
  it('Tab은 안쪽 처음으로, Shift+Tab은 안쪽 끝으로 옮겨 뒤 화면 입력칸으로 가지 않는다', () => {
    render(
      <>
        <input aria-label="배치 이름" />
        <Trap name="만들기" />
      </>,
    )
    blurToBody()
    fireEvent.keyDown(document.body, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '만들기 처음' }))
    blurToBody()
    fireEvent.keyDown(document.body, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '만들기 끝' }))
  })

  it('겹쳐 열면 맨 위(나중에 연) 가두기만 받고, 그것이 닫히면 아래 가두기가 다시 받는다', () => {
    const view = render(
      <>
        <Trap name="만들기" />
        <Trap name="확인" />
      </>,
    )
    blurToBody()
    fireEvent.keyDown(document.body, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '확인 처음' }))

    view.rerender(
      <>
        <Trap name="만들기" />
      </>,
    )
    blurToBody()
    fireEvent.keyDown(document.body, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '만들기 처음' }))
  })

  it('포커스가 이미 안에 있으면 문서 쪽 처리는 끼어들지 않는다(안쪽 이동은 브라우저 기본)', () => {
    render(<Trap name="만들기" />)
    const first = screen.getByRole('button', { name: '만들기 처음' })
    first.focus()
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    first.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(first)
  })
})
