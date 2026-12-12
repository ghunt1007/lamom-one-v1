import { describe, it, expect } from 'vitest'
import { netBannerText } from './netBanner.js'

describe('netBannerText', () => {
  it('warns when offline, confirms once back, silent otherwise', () => {
    expect(netBannerText(false, false)).toMatch('ไม่มีสัญญาณ')
    expect(netBannerText(true, true)).toMatch('ออนไลน์')
    expect(netBannerText(true, false)).toBe('')
  })
})
