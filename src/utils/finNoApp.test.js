import { it, expect } from 'vitest'
import { finPlanFromBooking, finResultDone } from './docReader.js'
const c = { id: 'c', firstName: 'ทดสอบ', phone: '0800000000' }
const B = { id: 'a', bookingNo: 'B1', customerId: 'c', status: 'ยอดจองคงค้าง', model: 'S07', financeAmount: 700000, down: 200000, installments: 60, salesName: 'บี' }
it('ไม่มีใบยื่น ใช้ตัวเลขใบจอง', () => {
  const p = finPlanFromBooking({ result: 'approved', bank: 'KTB', loanAmount: 600000 }, c, [B], { today: '2026-12-23' })
  expect(p.app).toMatchObject({ bookingId: 'a', downPayment: 200000, salesperson: 'บี' })
  expect(p.data).toMatchObject({ status: 'approved', approvedLoan: 600000, askedLoan: 700000, downPayment: 300000 })
  expect(finResultDone(p, c).line).toContain('🏦 ผลไฟแนนซ์')
  expect(finResultDone(p, c).copy).toBeTruthy()
})
it('ไม่มีใบจอง / ซื้อสด / ส่งมอบแล้ว / อนุมัติแบบมีเงื่อนไข → null', () => {
  const f = (b, r = 'approved') => finPlanFromBooking({ result: r }, c, b, { today: '2026-12-23' })
  expect(f([])).toBeNull(); expect(f([{ ...B, status: 'ส่งมอบแล้ว' }])).toBeNull(); expect(f([{ ...B, status: 'ถอนจอง' }])).toBeNull()
  expect(f([{ ...B, status: 'ซื้อสดรอเบิกรถ' }])).toBeNull(); expect(f([B], 'conditional')).toBeNull()
})
