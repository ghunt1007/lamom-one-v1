// (v1.0.2981) ไฟแนนซ์ให้ยอดไม่เต็ม → ใครต้องดาวน์เพิ่มเท่าไหร่
import { describe, it, expect } from 'vitest'
import { bossAsk, shortLoanAnswer } from './bossAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
const today = '2026-12-24'
const app = (id, o = {}) => ({ id, status: 'approved', custName: id, bank: 'KBank', customerId: id, askedLoan: 700000, approvedLoan: 600000, downPayment: 300000, approvedDate: '2026-12-20', submittedDate: '2026-12-18', ...o })
describe('v1.0.2981', () => {
  it.each(['ใครต้องเพิ่มดาวน์', 'ลูกค้าที่ดาวน์ไม่พอ', 'ใครต้องดาวน์เพิ่มบ้าง', 'ใครไฟแนนซ์อนุมัติไม่เต็ม', 'ลูกค้าคนไหนไฟแนนซ์ให้ยอดไม่เต็ม', 'ใครได้ยอดจัดไม่เต็มบ้าง'])('%s', q => { expect(bossAsk(q)?.kind).toBe('shortloan'); expect(parseOpsSpec(q)?.kind).toBe('shortloan') })
  it.each(['ใครจองแล้วยังไม่จ่ายดาวน์', 'วิภาดาวน์เพิ่ม 5 หมื่น', 'ใครเอกสารไม่ครบ', 'ใครผ่อนไม่ไหว'])('ไม่แย่งคำถามอื่น: %s', q => expect(bossAsk(q)?.kind).not.toBe('shortloan'))
  it('เรียงขาดมากก่อน ไม่นับที่รับรถ/ถอน/ให้เต็ม/เก่า', () => {
    const r = shortLoanAnswer([app('ก'), app('ข', { approvedLoan: 500000 }), app('ค'), app('ง'), app('จ', { askedLoan: undefined }), app('ฉ', { status: 'rejected' }), app('ช', { approvedDate: '2026-01-01', submittedDate: '2026-01-01' })],
      [{ id: 'b1', customerId: 'ค', status: 'ส่งมอบแล้ว', bookingDate: '2026-12-19' }, { id: 'b2', customerId: 'ง', status: 'ถอนจอง', bookingDate: '2026-12-19' }], { today })
    expect(r.n).toBe(2)
    expect(r.text.indexOf('• ข')).toBeLessThan(r.text.indexOf('• ก'))
    expect(r.text).toContain('ขาด ฿200,000 (ดาวน์รวม ฿300,000)')
  })
  it('รถคันเก่าที่รับไปแล้วไม่ตัดใบยื่นคันใหม่', () => expect(shortLoanAnswer([app('ก')], [{ id: 'b0', customerId: 'ก', status: 'ส่งมอบแล้ว', bookingDate: '2025-01-01' }], { today }).n).toBe(1))
  it('ไม่มีข้อมูล', () => expect(shortLoanAnswer([], [], { today }).n).toBe(0))
})
