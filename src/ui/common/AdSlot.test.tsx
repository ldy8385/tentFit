// @vitest-environment happy-dom
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as ads from '../../app/ads'
import { AdSlot } from './AdSlot'

beforeEach(() => {
  vi.spyOn(ads, 'canShowAds').mockReturnValue(true)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AdSlot', () => {
  it('광고 단위 번호가 아직 없으면 아무것도 그리지 않고 구글에도 묻지 않는다', () => {
    const ask = vi.spyOn(ads, 'requestAd').mockResolvedValue()
    const { container } = render(<AdSlot slot="" />)
    expect(container.innerHTML).toBe('')
    expect(ask).not.toHaveBeenCalled()
  })

  it('광고를 넣을 수 없는 창이면 그리지 않는다', () => {
    vi.spyOn(ads, 'canShowAds').mockReturnValue(false)
    const { container } = render(<AdSlot slot="123" />)
    expect(container.innerHTML).toBe('')
  })

  it('번호가 있으면 「광고」 표시와 함께 한 번만 청하고, 실제 주소가 아니면 시험 광고로', () => {
    const ask = vi.spyOn(ads, 'requestAd').mockResolvedValue()
    const { rerender } = render(<AdSlot slot="123" />)
    rerender(<AdSlot slot="123" />)
    const box = screen.getByRole('complementary', { name: '광고' }).querySelector('ins')!
    expect(box.dataset.adClient).toBe(ads.AD_CLIENT)
    expect(box.dataset.adSlot).toBe('123')
    expect(box.dataset.adtest).toBe('on')
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('광고 코드를 못 불러오면 빈칸을 남기지 않는다', async () => {
    vi.spyOn(ads, 'requestAd').mockRejectedValue(new Error('x'))
    const { container } = render(<AdSlot slot="123" />)
    await act(async () => {})
    expect(container.innerHTML).toBe('')
  })
})
