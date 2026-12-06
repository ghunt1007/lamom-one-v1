import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
import { quoteFollowItems } from '../src/utils/quoteQuestions.js'
const today = '2026-12-06'
const base = { bookings: [], customers: [], followups: [], testDrives: [] }
describe('quotes to chase in the 09:00 seller message (v1.0.1893)', () => {
  const quotes = [
    { id: 'a', status: 'accepted', customerName: 'ตกลงแล้ว', vehicleLabel: 'Deepal S07', salesperson: 'สมชาย', validUntil: '2026-12-30' },
    { id: 'b', status: 'sent', customerName: 'ใกล้หมด', salesperson: 'สมชาย', sentDate: '2026-12-05', validUntil: '2026-12-08' },
    { id: 'c', status: 'sent', customerName: 'เงียบ', salesperson: 'สมชาย', sentDate: '2026-11-28', validUntil: '2026-12-28' },
    { id: 'd', status: 'sent', customerName: 'เพิ่งส่ง', salesperson: 'สมชาย', sentDate: '2026-12-04', validUntil: '2026-12-28' },
    { id: 'e', status: 'accepted', bookingId: 'x', customerName: 'จองแล้ว', salesperson: 'สมชาย' },
    { id: 'f', status: 'sent', customerName: 'หมดแล้ว', salesperson: 'สมชาย', sentDate: '2026-11-01', validUntil: '2026-12-01' },
    { id: 'g', status: 'sent', customerName: 'หมดนาน', salesperson: 'สมชาย', sentDate: '2026-10-01', validUntil: '2026-11-01' },
  ]
  it('picks accepted-not-booked, expiring and quiet', () => {
    expect(quoteFollowItems(quotes, today).map(q => q.id + q._why)).toEqual(['abook', 'bexpiring', 'cquiet', 'fexpired']) // v1.0.1942: expired ≤7 days
  })
  it('shows under the seller', () => {
    const [sec] = buildMorningSections({ ...base, quotes }, { today })
    expect(sec.name).toBe('สมชาย')
    expect(sec.text).toContain('📄 ใบเสนอราคาต้องตาม: 4 ใบ · ตอบใน LINE')
    expect(sec.text).toContain('ตกลงแล้ว (Deepal S07) · ลูกค้าตกลงแล้ว ยังไม่ทำใบจอง')
    expect(sec.text).toContain('ใกล้หมด · หมดอายุใน 2 วัน')
    expect(sec.text).toContain('เงียบ · ส่งไป 8 วันยังเงียบ')
    expect(sec.text).not.toContain('เพิ่งส่ง')
    expect(sec.text).toContain('หมดแล้ว · หมดอายุแล้ว 5 วัน (ต่ออายุ: ใบเสนอ หมดแล้ว ต่ออายุ)')
    expect(sec.text).not.toContain('หมดนาน')
  })
  it('no quotes, no line', () => {
    expect(buildMorningSections(base, { today })).toEqual([])
  })
})
import { focusLines } from './daily-report.js'
describe('quote focus (v1.0.1893)', () => {
  it('accepted quote is a top focus', () => {
    const p = { deliver: [], stale: [], fu: [], fin: [], unsched: [], td: [], promo: [], income: [], stuck: [], quote: [{ name: 'คุณเอ', why: 'book' }] }
    expect(focusLines(p).join('\n')).toContain('ทำใบจอง คุณเอ')
  })
})
