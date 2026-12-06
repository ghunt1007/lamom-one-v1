import { describe, it, expect } from 'vitest'
import { quoteOutcomeOf, computeSalesMetrics } from './salesMetrics.js'

describe('quoteOutcomeOf (v1.0.1904)', () => {
  it('counts won / lost / open and win rate from decided quotes only', () => {
    const o = quoteOutcomeOf([
      { status: 'accepted' }, { status: 'sent', bookingId: 'b1' }, { status: 'rejected', rejectReason: 'ราคาสูงไป' },
      { status: 'rejected', rejectReason: 'ราคาสูงไป' }, { status: 'rejected' }, { status: 'draft' }, { status: 'sent' },
      { status: 'accepted', deleted: true }, { status: 'cancelled' },
    ])
    expect(o).toMatchObject({ issued: 7, won: 2, lost: 3, open: 2, winPct: 40 })
    expect(o.reasons[0]).toEqual({ reason: 'ราคาสูงไป', n: 2 })
  })
  it('null win rate when nothing decided', () => {
    expect(quoteOutcomeOf([{ status: 'draft' }]).winPct).toBe(null)
    expect(quoteOutcomeOf(null).issued).toBe(0)
  })
})

describe('computeSalesMetrics per-seller quote outcome (v1.0.1904)', () => {
  it('adds quotesWon/quotesLost to kpi and quoteOutcome', () => {
    const m = computeSalesMetrics({ quotations: [
      { salesName: 'เอ', createdAt: '2026-12-02T03:00:00Z', status: 'accepted' },
      { salesName: 'เอ', createdAt: '2026-12-03T03:00:00Z', status: 'rejected', rejectReason: 'ไฟแนนซ์ไม่ผ่าน' },
      { salesName: 'บี', createdAt: '2026-12-03T03:00:00Z', status: 'sent' },
    ] }, { today: '2026-12-06', period: 'month' })
    expect(m.quoteOutcome).toMatchObject({ issued: 3, won: 1, lost: 1, open: 1, winPct: 50 })
    expect(m.kpi.find(k => k.name === 'เอ')).toMatchObject({ quotes: 2, quotesWon: 1, quotesLost: 1 })
  })
})

describe('Sheet booking counts as quote won (v1.0.1912)', () => {
  it('marks won by phone', () => {
    const m = computeSalesMetrics({ quotations: [{ salesName: 'เอ', createdAt: '2026-12-02T03:00:00Z', createdDate: '2026-12-02', status: 'sent', phone: '0812223333' }],
      bookings: [{ phone: '081-222-3333', bookingDate: '2026-12-04', status: 'รอรถ', salesName: 'เอ' }] }, { today: '2026-12-06', period: 'month' })
    expect(m.quoteOutcome).toMatchObject({ issued: 1, won: 1, winPct: 100 })
  })
})
