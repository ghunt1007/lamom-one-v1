import { describe, it, expect } from 'vitest'
import { gcalLink, calButton } from './calLink.js'

describe('gcalLink (v1.0.2176)', () => {
  it('timed event in Bangkok time, default 1 hour', () => {
    const u = new URL(gcalLink({ title: 'ทดลองขับ S07 — คุณเอ', date: '2026-12-13', time: '10:30', details: 'โทร 0812345678' }))
    expect(u.searchParams.get('dates')).toBe('20261213T103000/20261213T113000')
    expect(u.searchParams.get('ctz')).toBe('Asia/Bangkok')
    expect(u.searchParams.get('text')).toBe('ทดลองขับ S07 — คุณเอ')
    expect(u.searchParams.get('details')).toBe('โทร 0812345678')
  })
  it('crosses midnight and month end; no time = all-day', () => {
    expect(new URL(gcalLink({ date: '2026-12-31', time: '23:30' })).searchParams.get('dates')).toBe('20261231T233000/20270101T003000')
    expect(new URL(gcalLink({ date: '2026-12-31' })).searchParams.get('dates')).toBe('20261231/20270101')
    expect(new URL(gcalLink({ date: '2026-12-13', time: '9:05' })).searchParams.get('dates')).toBe('20261213T090500/20261213T100500')
  })
  it('no date → nothing', () => {
    expect(gcalLink({ date: '' })).toBe('')
    expect(calButton({ date: '' })).toBe('')
    expect(calButton({ date: '2026-12-13', title: 'a"b' })).toContain('&amp;')
  })
})
