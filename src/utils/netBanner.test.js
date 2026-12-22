import { watchWrite, slowWrites, onSlowWrites } from '../core/writeError.js'
import { describe, it, expect } from 'vitest'
import { netBannerText } from './netBanner.js'

describe('netBannerText', () => {
  it('warns when offline, confirms once back, silent otherwise', () => {
    expect(netBannerText(false, false)).toMatch('ไม่มีสัญญาณ')
    expect(netBannerText(true, true)).toMatch('ออนไลน์')
    expect(netBannerText(true, false)).toBe('')
  })
})

describe('สัญญาณอ่อน (v1.0.2757)', () => {
  it('says how many saves are still being sent', () => {
    expect(netBannerText(true, false, 2)).toContain('2 รายการ')
    expect(netBannerText(false, false, 2)).toContain('ไม่มีสัญญาณ')
    expect(netBannerText(true, false, 0)).toBe('')
  })
  it('a hanging save becomes slow, then clears when sent or refused', async () => {
    const seen = []; onSlowWrites(n => seen.push(n))
    let ok, bad
    watchWrite(new Promise(r => { ok = r }), 5); watchWrite(new Promise((_, r) => { bad = r }), 5); watchWrite(Promise.resolve(), 5)
    await new Promise(r => setTimeout(r, 25)); expect(slowWrites()).toBe(2)
    ok(); bad(new Error('x')); await new Promise(r => setTimeout(r, 5))
    expect(slowWrites()).toBe(0); expect(seen).toEqual([1, 2, 1, 0])
  })
})
