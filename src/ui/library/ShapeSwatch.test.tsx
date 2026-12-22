// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PERSON_PRESETS, personDetail } from '../../core/person'
import { ShapeSwatch } from './ShapeSwatch'

afterEach(cleanup)

describe('라이브러리 견본: 사람 모형(소유자 요청 2026-12-22)', () => {
  it('보이는 면마다 한 번만 칠하고, 몸통 위에 온 머리는 선만', () => {
    for (const p of PERSON_PRESETS) {
      const { container, unmount } = render(<ShapeSwatch shape={p.shape} color={p.color} countsArea={p.countsArea} person={p.person} size={32} />)
      const drawn = [...container.querySelectorAll<SVGPolygonElement>('[data-shape="person-detail"]')].map((el) => el.style.fill !== 'none')
      expect(drawn).toEqual(personDetail(p.person!).map((f) => f.filled))
      unmount()
    }
  })
})
