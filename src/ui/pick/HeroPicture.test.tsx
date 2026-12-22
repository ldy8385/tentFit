// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HeroPicture } from './HeroPicture'

describe('처음 화면 예시 그림(소유자 요청 2026-12-22)', () => {
  it('위에서 본 모습과 옆에서 본 모습이 나란히, 물건은 모두 텐트에 들어감(빨간 선 없음)', () => {
    const { container } = render(<HeroPicture />)
    expect(screen.getByRole('img', { name: '위에서 본 모습' })).toBeTruthy()
    expect(screen.getByRole('img', { name: /^오른쪽에서 본 모습/ })).toBeTruthy()
    const items = [...container.querySelectorAll('[data-part="item"]')]
    expect(items).toHaveLength(4)
    expect(items.map((el) => el.getAttribute('data-clash'))).toEqual(['false', 'false', 'false', 'false'])
  })

  it('처음 보는 사람이 뜻을 모르는 40·90 기준선과 천장선은 뺌', () => {
    const { container } = render(<HeroPicture />)
    expect([...container.querySelectorAll('svg text')].map((el) => el.textContent)).toEqual(['140cm'])
    expect(container.querySelector('[data-part="ceiling"]')).toBeNull()
  })
})
