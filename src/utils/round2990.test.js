import { it, expect } from 'vitest'
import { docWorkGo, WORK_BTN } from './docWorkGo.js'
import { docWorkRows } from './docWork.js'
import { salesAlias } from './salesPhrase.js'

const row = (cat, savedTo, extra = {}) => docWorkRows({ customers: [{ id: 'a', firstName: 'สมหวัง', lastName: 'ดี', phone: '0811111111', interestedModel: 'S07' }], docs: [{ status: 'saved', category: cat, createdAt: '2026-12-20', savedTo: { customerId: 'a', ...savedTo } }], ...extra }, { today: '2026-12-24' })[0]
it('ปุ่มก้าวถัดไปเปิดหน้าถูกพร้อมข้อมูล', () => {
  const o = { today: '2026-12-24' }
  expect(docWorkGo(row('payment_slip', { waitBk: { slip: { amount: 5000 } } }), o)).toMatchObject({ path: '/crm/bookings?fromDoc=1', prefill: { customerId: 'a', bookingDeposit: 5000 } })
  expect(docWorkGo(row('finance_result', { finAns: { result: 'approved', bank: 'KBANK' } }), o)).toMatchObject({ path: '/crm/bookings?fromDoc=1', prefill: { customerId: 'a' } })
  expect(docWorkGo(row('rival_quote', {}), o)).toMatchObject({ path: '/crm/quotation', prefill: { customerId: 'a', interestedModel: 'S07' } })
  expect(docWorkGo(row('finance_result', { finAns: { result: 'rejected', bank: 'TTB' } }), o)).toMatchObject({ path: '/finance/application', prefill: { customerId: 'a' } })
  expect(docWorkGo(row('customer_doc', { docTypes: ['บัตรประชาชน'] }, { quotations: [{ id: 'q', customerId: 'a', status: 'sent' }] }), o).copy).toContain('สมหวัง')
  expect(docWorkGo(row('own_quote', {}), o)).toEqual({ call: true })
  for (const s of ['book', 'finance', 'retry', 'quote', 'docs', 'call']) expect(WORK_BTN[s]).toBeTruthy()
})
it('คำพูดเรื่องเอกสารของลูกค้า', () => {
  for (const [a, b] of [['เอกสารวิภาเอาไปทำอะไรได้บ้าง', 'วิภาต้องทำอะไรต่อ'], ['ลบเอกสารวิภา', 'เปิดเอกสารวิภา'], ['อาชีพวิภา', 'วิภาทำงานที่ไหน'], ['ใครค้ำวิภา', 'ใครเป็นคนค้ำวิภา'], ['วันนี้รถเข้ากี่คัน', 'รถเข้าวันนี้']]) expect(salesAlias(a)).toBe(b)
  for (const q of ['ลบเอกสารล่าสุด', 'อาชีพค้าขาย', 'คนค้ำประกัน']) expect(salesAlias(q)).toBe(q)
})
