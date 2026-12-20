// (v1.0.2583) 18:00 ลูกค้าเปิดลิงก์ใบเสนอวันนี้
import { describe, it, expect } from 'vitest'
import { quoteLinkDayLine } from './daily-report.js'

describe('quoteLinkDayLine', () => {
  it('counts views and replies of today (Bangkok)', () => {
    const rows = [
      { shareLastViewAt: '2026-12-21T02:00:00Z', shareReply: { act: 'book', at: '2026-12-21T03:00:00Z' } },
      { shareLastViewAt: '2026-12-20T18:30:00Z' }, // 01:30 วันที่ 21 เวลาไทย
      { shareLastViewAt: '2026-12-20T10:00:00Z', shareReply: { act: 'visit', at: '2026-12-20T10:00:00Z' } },
      { shareLastViewAt: '2026-12-21T05:00:00Z', deleted: true },
    ]
    expect(quoteLinkDayLine(rows, '2026-12-21')).toBe('  • 🔗 ลูกค้าเปิดลิงก์ใบเสนอวันนี้: 2 ราย · กด อยากจอง 1')
    expect(quoteLinkDayLine([], '2026-12-21')).toBeNull()
  })
})
