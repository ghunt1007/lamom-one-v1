import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'

describe('09:00 per-seller: rival quote without our quote (v1.0.2521)', () => {
  it('goes to the customer owner with model and rival discount', () => {
    const today = '2026-12-20'
    const data = { bookings: [], customers: [{ id: 'c1', firstName: 'วิภา', lastName: 'สุขใจ', assignedTo: 'สมศรี', stage: 'lead' }], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [],
      rivalDocs: [{ category: 'rival_quote', status: 'saved', rival: { dealer: 'โชว์รูม X', brand: 'DEEPAL', model: 'S07', discount: 50000 }, savedTo: { customerId: 'c1' }, createdAt: '2026-12-19T03:00:00.000Z' }] }
    const t = buildMorningSections(data, { today }).map(s => s.text).join('\n')
    expect(t).toContain('👤 สมศรี')
    expect(t).toContain('🥊 ลูกค้าเอาใบเสนอร้านอื่นมา ยังไม่มีใบเสนอของเรา: 1 ราย')
    expect(t).toContain('วิภา สุขใจ (DEEPAL S07) · ร้านอื่นลด 50,000')
    const t2 = buildMorningSections({ ...data, quotes: [{ customerId: 'c1', createdDate: '2026-12-19', status: 'sent', salesperson: 'สมศรี' }] }, { today }).map(s => s.text).join('\n')
    expect(t2).not.toContain('🥊')
  })
})
