// (v1.0.2545) ลูกค้าเปิดลิงก์ใบเสนอ / กดปุ่มตอบ → 09:00 ต่อเซลส์ + โฟกัส + บรรทัดใบเสนอในใบลูกค้า
import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
import { viewedQuotesToChase, viewedQuoteLine } from '../src/utils/quoteShare.js'
import { quoteStatusLine } from '../src/utils/customerSalesLines.js'

const ago = h => new Date(Date.now() - h * 3600000).toISOString()
const quotes = [
  { id: 'a', customerName: 'วิภา สุขใจ', vehicleLabel: 'DEEPAL S07', salesperson: 'สมศรี', status: 'sent', shareViews: 2, shareLastViewAt: ago(5), createdDate: '2026-12-19' },
  { id: 'b', customerName: 'มานะ ใจดี', vehicleLabel: 'AION V', salesperson: 'สมศรี', status: 'sent', shareViews: 1, shareLastViewAt: ago(40), shareReply: { act: 'book', at: ago(30) }, createdDate: '2026-12-18' },
  { id: 'c', customerName: 'ปิติ', salesperson: 'สมศรี', status: 'sent', shareViews: 4, shareLastViewAt: ago(50), createdDate: '2026-12-10' },
  { id: 'd', customerName: 'ชูใจ', salesperson: 'สมศรี', status: 'sent', shareViews: 1, shareLastViewAt: ago(1), bookingId: 'bk1' },
  { id: 'e', customerName: 'สมหญิง', salesperson: 'สมศรี', status: 'rejected', shareViews: 1, shareLastViewAt: ago(1) },
  { id: 'f', customerName: 'ดวงใจ', salesperson: 'สมศรี', status: 'sent', shareLastViewAt: ago(2), shareReply: { act: 'think', at: ago(2) } },
]

describe('viewed quotes to chase (v1.0.2545)', () => {
  it('helper picks fresh views / replies, skips booked & rejected, replies first', () => {
    const r = viewedQuotesToChase(quotes, Date.now())
    expect(r.map(x => x.q.id)).toEqual(['b', 'f', 'a'])
    expect(viewedQuoteLine(r[0])).toBe('มานะ ใจดี (AION V) · กด "อยากจอง"')
    expect(viewedQuoteLine(r[2])).toBe('วิภา สุขใจ (DEEPAL S07) · เปิดดู 2 ครั้ง')
  })
  it('09:00 seller section + focus', () => {
    const data = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes, rivalDocs: [] }
    const secs = buildMorningSections(data, { today: '2026-12-21' })
    const t = secs.map(s => s.text).join('\n')
    const f = JSON.stringify(secs.map(s => s.focus))
    expect(t).toContain('👀 ลูกค้าเปิดดูลิงก์ใบเสนอ/กดปุ่มตอบ ยังไม่จอง: 3 ราย')
    expect(t).toContain('มานะ ใจดี (AION V) · กด "อยากจอง"')
    expect(f).toContain('โทรหา มานะ ใจดี — กด \\"อยากจอง\\" ในใบเสนอราคา')
  })
  it('customer brief quote line shows views and reply', () => {
    expect(quoteStatusLine([quotes[1]])).toContain('👀 ลูกค้าเปิดดู 1 ครั้ง')
    expect(quoteStatusLine([quotes[1]])).toContain('🙋 กด "อยากจอง"')
    expect(quoteStatusLine([quotes[3]])).not.toContain('👀')
  })
})

import { quoteCardBadge } from '../src/utils/customerSalesLines.js'
describe('pipeline card badge from quote link (v1.0.2548)', () => {
  it('reply / fresh view beat status badge', () => {
    expect(quoteCardBadge([quotes[1]], '2026-12-21').text).toBe('🙋 อยากจอง')
    expect(quoteCardBadge([quotes[0]], '2026-12-21').text).toBe('👀 เพิ่งเปิดใบเสนอ')
    expect(quoteCardBadge([quotes[2]], '2026-12-21').text).toMatch(/^📄 ส่งแล้ว/)
    expect(quoteCardBadge([quotes[3]], '2026-12-21')).toBe(null)
    expect(quoteCardBadge([quotes[4]], '2026-12-21').text).toBe('✗ ไม่เอา')
  })
})
