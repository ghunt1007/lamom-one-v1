import { describe, it, expect } from 'vitest'
import { quoteDayLine, buildReport } from './daily-report.js'
const today = '2026-12-06'
describe('18:00 quote line (v1.0.1897)', () => {
  const quotes = [
    { status: 'draft', createdDate: today }, { status: 'sent', createdDate: today },
    { status: 'accepted', createdDate: '2026-12-01', acceptedAt: '2026-12-06T05:00:00Z' },
    { status: 'rejected', createdDate: '2026-12-01', rejectedAt: today, rejectReason: 'ราคาสูงไป' },
    { status: 'rejected', createdDate: '2026-12-01', rejectedAt: today, rejectReason: 'ราคาสูงไป' },
    { status: 'rejected', createdDate: '2026-12-01', rejectedAt: '2026-12-05', rejectReason: 'อื่นๆ' },
    { status: 'sent', createdDate: today, deleted: true },
  ]
  it('counts today', () => {
    expect(quoteDayLine(quotes, today)).toBe('  • 📄 ใบเสนอราคาวันนี้: ออกใหม่ 2 · ลูกค้าตกลง 1 · ไม่เอา 2 (ราคาสูงไป 2)')
    expect(quoteDayLine([], today)).toBe(null)
  })
  it('in report', () => {
    expect(buildReport({ bookings: [], customers: [], teamTargets: [], quotes }, { today, time: '18:00' })).toContain('📄 ใบเสนอราคาวันนี้: ออกใหม่ 2')
    expect(buildReport({ bookings: [], customers: [], teamTargets: [] }, { today, time: '18:00' })).not.toContain('ใบเสนอราคาวันนี้')
  })
})
