// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Layout } from '../../core/model'
import { createStores, StoresProvider, type Stores } from '../../app/stores'
import { tentHeightsOf } from '../../core/innerHeight'
import { formatM2 } from '../../core/stats'
import { buildZones } from '../../core/zones'
import { AREA_NOTE, POLE_NOTE } from './AreaNote'
import { AreaSummary } from './AreaSummary'
import { rectItem, tipiLayout, tunnelLayout } from './testLayouts'

function renderSummary(layout: Layout): Stores {
  const stores = createStores(layout)
  render(
    <StoresProvider stores={stores}>
      <AreaSummary />
    </StoresProvider>,
  )
  return stores
}

const zoneText = (key: string) => document.querySelector(`[data-zone="${key}"]`)?.textContent ?? ''

describe('AreaSummary', () => {
  it('이너 전체·전실 전체 행에 점유율·구역 넓이·남은 넓이를 보여 준다', () => {
    // 이너 안에 매트 200×60 = 12,000cm² → 이너 66,000cm² 중 18%(내림), 남은 54,000cm²
    renderSummary(tunnelLayout([rectItem('m', '매트', -200, 0)]))
    expect(zoneText('total-inner')).toContain('이너 전체')
    expect(zoneText('total-inner')).toContain('18%')
    expect(zoneText('total-inner')).toContain('6.60m² 중')
    expect(zoneText('total-inner')).toContain('남은 5.40m²')
    expect(zoneText('total-floor')).toContain('전실 전체')
    expect(zoneText('total-floor')).toContain('0%')
    expect(zoneText('total-floor')).toContain('13.24m² 중')
  })

  it("이너가 없는 텐트는 이너 전체 '—', 바닥 전체로 표시하고 경고가 없으면 [보기]가 없다", () => {
    renderSummary(tipiLayout())
    expect(zoneText('total-inner')).toContain('—')
    expect(zoneText('total-floor')).toContain('바닥 전체')
    expect(zoneText('total-floor')).toContain('0%')
    expect(screen.queryByRole('button', { name: /보기/ })).toBeNull()
    expect(screen.getByText('경고 없음')).toBeTruthy()
  })

  it('텐트 밖에 둔 물건 수를 알리고, 경고로 세지 않는다(소유자 요청 2026-12-28)', () => {
    renderSummary(tunnelLayout([rectItem('m', '매트', 0, 400)]))
    expect(screen.getByText('텐트 밖에 둔 물건 1개')).toBeTruthy()
    expect(screen.getByText('경고 없음')).toBeTruthy()
  })

  it('맨 아래에 바닥 면적 기준 참고용 안내(벽 기울기·높이 미반영), 접었을 때와 펼쳤을 때 모두', () => {
    expect(AREA_NOTE).toContain('바닥 면적 기준의 참고용')
    expect(AREA_NOTE).toContain('벽의 기울기와 높이는 반영되지 않')
    renderSummary(tunnelLayout([rectItem('m', '매트', -200, 0)]))
    expect(screen.getByText(AREA_NOTE)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '자세히' }))
    expect(screen.getByText(AREA_NOTE)).toBeTruthy()
  })

  it('폴대가 있는 텐트는 가장 높은 곳·누울 수 있는 바닥·앉을 수 있는 바닥과 폴대 기준 안내(소유자 요청 2026-12-21)', () => {
    const layout = tunnelLayout()
    // 620×320 외곽 가운데에 210cm 기둥 하나(이너 없음): 높이 c 이상 = 외곽을 (1 − c/210)배로 줄인 사각형
    layout.tent = { ...layout.tent, inners: [], poles: [{ id: 'q', kind: 'post', at: [0, 0], h: 210 }] }
    renderSummary(layout)
    const rows = screen.getByRole('group', { name: '높이(폴대 기준)' })
    expect(rows.textContent).toContain('가장 높은 곳210cm')
    const lie = 620 * 320 * (1 - 40 / 210) ** 2
    const sit = 620 * 320 * (1 - 90 / 210) ** 2
    expect(rows.textContent).toContain(`누울 수 있는 바닥(40cm 이상)${(Math.round(lie / 100) / 100).toFixed(2)}m²`)
    expect(rows.textContent).toContain(`앉을 수 있는 바닥(90cm 이상)${(Math.round(sit / 100) / 100).toFixed(2)}m²`)
    expect(screen.getByText(POLE_NOTE)).toBeTruthy()
    expect(screen.queryByText(AREA_NOTE)).toBeNull()
    expect(POLE_NOTE).toBe('높이는 폴대와 팩 지점으로 계산한 근사치입니다. 천의 처짐과 재질은 반영하지 않았습니다.')
  })

  it('이너가 있으면 누울·앉을 수 있는 바닥은 이너 바닥을 이너 높이로 셈(소유자 요청 2026-12-21)', () => {
    const layout = tunnelLayout()
    layout.tent = { ...layout.tent, poles: [{ id: 'q', kind: 'post', at: [0, 0], h: 210 }] }
    renderSummary(layout)
    const h = tentHeightsOf(layout.tent, buildZones(layout.tent))!
    expect(h.lieArea).toBeLessThan(h.fly.lieArea) // 이너는 플라이보다 낮음
    const rows = screen.getByRole('group', { name: '높이(폴대 기준)' })
    expect(rows.textContent).toContain('가장 높은 곳210cm')
    expect(rows.textContent).toContain(`누울 수 있는 바닥(40cm 이상)${formatM2(h.lieArea)}`)
    expect(rows.textContent).toContain(`앉을 수 있는 바닥(90cm 이상)${formatM2(h.sitArea)}`)
  })

  it('폴대가 없으면 높이 줄이 없다', () => {
    renderSummary(tunnelLayout())
    expect(screen.queryByRole('group', { name: '높이(폴대 기준)' })).toBeNull()
  })

  it("경고가 있으면 '경고 N건 [보기]'가 경고 패널을 연다", () => {
    const stores = renderSummary(tunnelLayout([rectItem('out', '나간 매트', 300, 0)]))
    const btn = screen.getByRole('button', { name: /보기/ })
    expect(btn.textContent).toContain('경고 1건')
    fireEvent.click(btn)
    expect(stores.ui.getState().desktopPanel).toBe('warnings')
  })

  it('[자세히]로 펼치면 상세가 나오고, 펼친 채로 선택이 생기면 자동으로 접는다', () => {
    const stores = renderSummary(tunnelLayout([rectItem('m', '매트', -200, 0)]))
    expect(screen.queryByText('겹친 부분은 한 번만 세서 합과 다를 수 있어요')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '자세히' }))
    expect(stores.ui.getState().areaExpanded).toBe(true)
    expect(screen.getByRole('button', { name: '접기' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('겹친 부분은 한 번만 세서 합과 다를 수 있어요')).toBeTruthy()

    act(() => stores.ui.getState().setSelection(['m']))
    expect(stores.ui.getState().areaExpanded).toBe(false)
    expect(screen.queryByText('겹친 부분은 한 번만 세서 합과 다를 수 있어요')).toBeNull()
  })

  it('이미 선택이 있을 때 펼치면 펼친 상태를 유지한다(선택이 "생길 때"만 접음)', () => {
    const stores = createStores(tunnelLayout([rectItem('m', '매트', -200, 0)]))
    stores.ui.getState().setSelection(['m'])
    render(
      <StoresProvider stores={stores}>
        <AreaSummary />
      </StoresProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '자세히' }))
    expect(stores.ui.getState().areaExpanded).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '접기' }))
    expect(stores.ui.getState().areaExpanded).toBe(false)
  })
})
