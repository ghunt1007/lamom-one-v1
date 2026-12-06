import { describe, it, expect } from 'vitest'
import { customerBrief } from './customerBrief.js'
describe('customer brief quote states (v1.0.1918)', () => {
  const c = { id: 'c1', firstName: 'วิภา', stage: 'pp' }
  it('rejected shows reason', () => {
    const t = JSON.stringify(customerBrief({ customer: c, today: '2026-12-06', quotes: [{ status: 'rejected', rejectReason: 'ราคาสูงไป', createdDate: '2026-12-01' }] }))
    expect(t).toContain('ลูกค้าไม่เอา (ราคาสูงไป)')
  })
  it('expired open quote → extend tip', () => {
    const t = JSON.stringify(customerBrief({ customer: c, today: '2026-12-06', quotes: [{ status: 'sent', sentDate: '2026-11-01', validUntil: '2026-12-01', createdDate: '2026-11-01' }] }))
    expect(t).toContain('ใบเสนอ วิภา ต่ออายุ')
  })
})
