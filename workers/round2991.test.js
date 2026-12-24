import { it, expect } from 'vitest'
import { buildMorningReminder } from './daily-report.js'

it('รายงานเช้า: ส่งสลิปแล้วยังไม่มีใบจอง', () => {
  const customers = [{ id: 'a', firstName: 'สมหวัง', assignedTo: 'กมล' }, { id: 'b', firstName: 'มีจอง', assignedTo: 'กมล' }]
  const doc = id => ({ status: 'saved', category: 'payment_slip', createdAt: '2026-12-20T01:00:00Z', savedTo: { customerId: id, waitBk: { slip: { amount: 5000 } } } })
  const t = buildMorningReminder({ bookings: [{ id: 'x', customerId: 'b', status: 'รอรถ' }], customers, followups: [], testDrives: [], rivalDocs: [doc('a'), doc('b')] }, { today: '2026-12-24' })
  expect(t).toContain('ยังไม่มีใบจอง: 1 ราย'); expect(t).toContain('สมหวัง · สลิป ฿5,000')
})
