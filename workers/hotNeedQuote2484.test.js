import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
const today = '2026-12-20'
const base = { bookings: [], followups: [], quotes: [], testDrives: [] }
const customers = [
  { id: 'h1', firstName: 'วิภา', lastName: 'ทดสอบ', temperature: 'hot', stage: 'pp', assignedTo: 'สมชาย', interestedModel: 'S07', lastContactAt: '2026-12-19T03:00:00Z', createdAt: '2026-12-10T03:00:00Z' },
  { id: 'h2', firstName: 'มีใบแล้ว', temperature: 'hot', stage: 'lead', assignedTo: 'สมชาย', lastContactAt: '2026-12-19T03:00:00Z' },
]
describe('09:00 seller: hot customers with no quote (v1.0.2484)', () => {
  it('lists hot customers without a quote and adds a focus item', () => {
    const [sec] = buildMorningSections({ ...base, customers, quotes: [{ customerId: 'h2', createdDate: '2026-12-15', salesperson: 'สมชาย', status: 'accepted' }] }, { today })
    expect(sec.text).toContain('🔥 ลูกค้า Hot ยังไม่มีใบเสนอราคา: 1 ราย')
    expect(sec.text).toContain('วิภา ทดสอบ (S07)')
    expect(sec.text).not.toMatch(/Hot ยังไม่มีใบเสนอราคา[^\n]*\n[^\n]*มีใบแล้ว/)
    expect(sec.focus.join('\n')).toContain('ส่งใบเสนอราคาให้ วิภา ทดสอบ (S07)')
  })
})
