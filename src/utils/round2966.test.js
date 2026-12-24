import { describe, it, expect } from 'vitest'
import { finPlanFromCustomer, finResultDone, finResultFollowup } from './docReader.js'
import { finBookingPrefill } from './paperBooking.js'
import { renewalCopy } from './insuranceRenewal.js'
import { templateDraft } from './draftTemplates.js'
import { salesAlias } from './salesPhrase.js'

describe('v1.0.2966 ผลไฟแนนซ์ของลูกค้าที่ยังไม่มีใบยื่นและใบจอง', () => {
  const c = { id: 'C1', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0810000000', interestedModel: 'DEEPAL S07', assignedTo: 'วิภา' }
  const fin = { result: 'approved', bank: 'TTB', loanAmount: 800000, months: 72, rate: 2.5, monthly: 13500 }
  it('อนุมัติ → ข้อความแจ้งลูกค้า + นัดโทรวันนี้ + ฟอร์มจองเติมให้', () => {
    const p = finPlanFromCustomer(fin, c, { today: '2026-12-24' })
    expect(finResultDone(p, c).copy).toMatch(/มานะ/)
    expect(finResultFollowup(p, c, { today: '2026-12-24' })).toMatchObject({ customerId: 'C1', dueDate: '2026-12-24', salesperson: 'วิภา' })
    expect(finBookingPrefill({ ...p.app, ...p.data }, c, { today: '2026-12-24' })).toMatchObject({ customerId: 'C1', financeCo: 'TTB', installments: 72, interestRate: 2.5 })
  })
  it('ไม่ผ่าน = มีข้อความกับนัดโทร · รอผล/ไม่รู้ลูกค้า = ไม่ทำ', () => {
    expect(finResultDone(finPlanFromCustomer({ result: 'rejected', bank: 'TTB' }, c, { today: '2026-12-24' }), c).copy).toBeTruthy()
    expect(finPlanFromCustomer({ result: 'pending' }, c)).toBeNull(); expect(finPlanFromCustomer(fin, null)).toBeNull()
  })
  it('กรมธรรม์ใกล้หมด → ข้อความชวนต่อ · ยังอีกนาน/หมดนานแล้ว = ไม่มี', () => {
    const p = d => renewalCopy({ customerName: 'มานะ ทดสอบ', type: 'class1', expiryDate: d }, '2026-12-24')
    expect(p('2027-01-10')).toMatch(/คุณมานะ[\s\S]*10\/01\/2570/); expect(p('2026-12-01')).toMatch(/หมดอายุแล้ว/); expect(p('2027-12-01')).toBe(''); expect(p('2026-01-01')).toBe('')
  })
  it('ขอข้อความ: ต่อประกัน / เทิร์น / รีวิว / ลองขับ', () => {
    expect(templateDraft('ข้อความชวนมาลีต่อประกัน')).toMatch(/เช็คเบี้ย/)
    expect(templateDraft('ข้อความชวนมาลีเอารถเก่ามาเทิร์น')).toMatch(/ประเมินราคาเทิร์น/)
    expect(salesAlias('ข้อความนัดมาลีลองขับ S07')).toBe('ช่วยเขียนข้อความชวนมาลีลองขับ S07')
    expect(salesAlias('ข้อความขอรีวิวมาลี')).toBe('ขอรีวิวมาลี')
    expect(salesAlias('มาลีประกันจะหมดแล้ว ส่งข้อความหน่อย')).toBe('ช่วยเขียนข้อความชวนมาลีต่อประกัน')
  })
})
