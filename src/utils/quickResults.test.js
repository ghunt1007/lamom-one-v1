import { describe, it, expect } from 'vitest'
import { QUICK_RESULTS, addResult, quickResultsHtml } from './quickResults.js'
import { suggestNextDue } from './nextFollowup.js'
describe('quick call results (v1.0.2800)', () => {
  it('appends once', () => {
    expect(addResult('', 'ก')).toBe('ก'); expect(addResult('ข', 'ก')).toBe('ข · ก'); expect(addResult('ข · ก', 'ก')).toBe('ข · ก')
    expect((quickResultsHtml().match(/fu-qr-b/g) || []).length).toBe(QUICK_RESULTS.length)
  })
  it('the suggested next call agrees with the button', () => {
    const t = '2026-12-23', plus = n => new Date(Date.parse(t) + n * 864e5).toISOString().slice(0, 10)
    for (const [txt, d] of QUICK_RESULTS) if (d != null) expect(suggestNextDue(txt, t).dueDate).toBe(plus(d))
    expect(suggestNextDue('🙅 ไม่สนใจแล้ว', t).skip).toBe(true)
    expect(suggestNextDue('ไม่รับสาย โทรใหม่เสาร์นี้', t).dueDate).toBe('2026-12-26')
  })
})
