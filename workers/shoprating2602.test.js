// (v1.0.2602) คะแนนรวมร้านในหน้าใบเสนอออนไลน์
import { describe, it, expect, vi } from 'vitest'
import { shopRating } from '../src/utils/csatStats.js'
import { handleQuoteView } from './quoteShare.js'

describe('shopRating (v1.0.2602)', () => {
  it('needs 5 ratings within a year', () => {
    const rows = [5, 5, 4, 5, 4].map((c, i) => ({ csat: c, date: '2026-12-1' + i }))
    expect(shopRating(rows, '2026-12-21')).toEqual({ avg: 4.6, n: 5 })
    expect(shopRating(rows.slice(0, 4), '2026-12-21')).toBe(null)
    expect(shopRating([...rows.slice(0, 4), { csat: 1, date: '2025-01-01' }], '2026-12-21')).toBe(null)
  })
  it('quote view returns rating aggregate only', async () => {
    const T = 'ABCDEFGHJKLMNPQRSTUVWX'
    const q = { id: 'q1', shareToken: T, status: 'sent', customerName: 'วิภา', vehicleLabel: 'S07', finalPrice: 1000000, createdDate: '2026-12-20' }
    const r = await handleQuoteView(new URL('https://w/quote/view?t=' + T + '&p=1'), { findByToken: async () => q, shopRating: async () => ({ avg: 4.7, n: 12 }), now: Date.now() }, '8.8.8.1')
    expect(r.body.rating).toEqual({ avg: 4.7, n: 12 })
    const r2 = await handleQuoteView(new URL('https://w/quote/view?t=' + T + '&p=1'), { findByToken: async () => q, shopRating: async () => ({ avg: 4.7, n: 2 }), now: Date.now() }, '8.8.8.2')
    expect(r2.body.rating).toBeUndefined()
  })
})
