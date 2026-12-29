import { describe, it, expect } from 'vitest'
import { officeAsk, officeAnswer } from './officeAsk.js'

describe('freelance + online team questions', () => {
  it('routes', () => {
    for (const q of ['ฟรีแลนซ์เดือนนี้', 'ฟรีแลนซ์คนไหนขายได้', 'ค้างจ่ายฟรีแลนซ์เท่าไหร่', 'ผลงานฟรีแลนซ์', 'ตัวแทนขายมีใครบ้าง']) expect(officeAsk(q), q).toBe('freelance')
    for (const q of ['ฟรีแลนซ์ออกรถต้องเตรียมเอกสารอะไร', 'ลูกค้าเป็นฟรีแลนซ์', 'วิภาเป็นฟรีแลนซ์ รายได้เดือนละ 40,000']) expect(officeAsk(q), q).not.toBe('freelance')
    for (const q of ['ทีมออนไลน์เดือนนี้', 'ลีดออนไลน์เป็นไง', 'ทีมขายออนไลน์ใครยังไม่โทร']) expect(officeAsk(q), q).toBe('online')
    expect(officeAsk('เทียบทีมหน้าร้านกับทีมออนไลน์')).not.toBe('online')
  })
  it('freelance answer', () => {
    const t = officeAnswer('freelance', { referrers: [{ kind: 'freelance', name: 'สมชาย', code: 'F1', rate: 2000 }, { code: 'R1', name: 'ลูกค้า' }], customers: [{ referralCode: 'F1', stage: 'delivered', createdAt: '2026-12-01T03:00:00Z' }] }, { today: '2026-12-30' })
    expect(t).toMatch(/ฟรีแลนซ์ 1 คน/); expect(t).toMatch(/สมชาย: ลูกค้า 1/); expect(t).toMatch(/ค้าง 2,000 บาท/)
    expect(officeAnswer('freelance', { referrers: [], customers: [] }, { today: '2026-12-30' })).toMatch(/ยังไม่มีฟรีแลนซ์/)
  })
  it('online answer', () => {
    const now = Date.parse('2026-12-30T03:00:00Z')
    const t = officeAnswer('online', { master_data: [{ salesStaffChannel: { 'แอน': 'online', 'บี': 'showroom' } }], customers: [
      { firstName: 'ก', source: 'facebook', createdAt: '2026-12-30T02:00:00Z' },
      { firstName: 'ข', source: 'line', assignedTo: 'แอน', createdAt: '2026-12-30T01:00:00Z' },
    ] }, { today: '2026-12-30', now })
    expect(t).toMatch(/ลีดออนไลน์เดือนนี้ 2 ราย/); expect(t).toMatch(/ยังไม่มีคนดูแล 1 ราย/); expect(t).toMatch(/ข \(แอน รอ 2 ชม\.\)/); expect(t).toMatch(/• แอน: ลีด 1/)
  })
})
