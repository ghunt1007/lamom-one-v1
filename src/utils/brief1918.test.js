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

import { latestNegFor } from './customerBrief.js'
describe('discount request in brief (v1.0.1928)', () => {
  const c = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', stage: 'pp', assignedTo: 'เอ', phone: '0811111111' }
  const negs = [
    { customer: 'คุณวิภา ทดสอบ', model: 'S07', discount: 25000, status: 'approved', sales: 'เอ', date: '2026-12-04' },
    { customer: 'วิภา', model: 'S07', discount: 50000, status: 'pending', sales: 'บี', date: '2026-12-05' },
    { customer: 'มานี', model: 'S07', discount: 9000, status: 'pending', sales: 'เอ', date: '2026-12-05' },
  ]
  it('picks newest own match', () => {
    expect(latestNegFor(negs, c, '2026-12-06')).toMatchObject({ discount: 25000 })
    expect(latestNegFor(negs, c, '2027-03-01')).toBe(null)
  })
  it('brief line + tip when no quote after approval', () => {
    const t = customerBrief({ customer: c, today: '2026-12-06', negs, quotes: [] })
    expect(t).toContain('💰 ขอส่วนลด ฿25,000 (S07): ✅ อนุมัติแล้ว · 04/12/2569')
    expect(t).toContain('💡 ส่วนลดอนุมัติแล้วแต่ยังไม่ออกใบเสนอ — พิมพ์: ออกใบเสนอ วิภา S07')
    const t2 = customerBrief({ customer: c, today: '2026-12-06', negs, quotes: [{ status: 'sent', createdDate: '2026-12-05' }] })
    expect(t2).not.toContain('ยังไม่ออกใบเสนอ')
  })
})
