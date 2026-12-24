import { it, expect } from 'vitest'
import { docWorkRows } from './docWork.js'
import { salesAlias } from './salesPhrase.js'
import { howtoAsk, howtoText } from './saleHowto.js'

it('เอกสารที่ลูกค้าถาม', () => {
  for (const q of ['คนต่างชาติซื้อรถใช้เอกสารอะไร', 'ต่างด้าวออกรถต้องใช้อะไรบ้าง', 'เอกสารต่างชาติ']) expect(howtoAsk(q), q).toBe('foreigndocs')
  for (const q of ['จดทะเบียนใช้เอกสารอะไร', 'จดทะเบียนรถใหม่ต้องใช้อะไรบ้าง']) expect(howtoAsk(q), q).toBe('regdocs')
  expect(howtoAsk('รับรถใช้เอกสารอะไร')).toBe('pickup')
  for (const q of ['ใครเป็นคนต่างชาติ', 'ฝรั่งซื้อรถได้ไหม', 'จดทะเบียนวิภา']) expect(howtoAsk(q), q).toBe('')
  expect(howtoText('foreigndocs')).toContain('ยืนยันอีกครั้ง'); expect(howtoText('regdocs')).toContain('มอบอำนาจ')
})
it('คำถามต่อจากเอกสาร', () => {
  for (const [a, b] of [['คิดวงเงินจากสลิปฝน', 'ฝนกู้ได้เท่าไหร่'], ['สู้ราคาร้านอื่นให้ฝน', 'ร้านอื่นให้ฝนเท่าไหร่'], ['วงเงินอนุมัติฝน', 'ฝนอนุมัติเท่าไหร่'], ['ขอเอกสารผู้ค้ำฝน', 'ใครเป็นคนค้ำฝน'], ['ขอไฟล์ใบเสนอฝน', 'ลิงก์ใบเสนอ ฝน'], ['อ่านสลิปเงินเดือนแล้วคิดค่างวดให้เลย', 'โยนสลิปเงินเดือนแล้วได้อะไร'], ['โยนใบเสนอคู่แข่งแล้วเทียบให้หน่อย', 'โยนใบเสนอราคาคู่แข่งแล้วได้อะไร']]) expect(salesAlias(a), a).toBe(b)
  for (const q of ['เอกสารผู้ค้ำใช้อะไร', 'ยอดอนุมัติเท่าไหร่', 'ใบจองล่าสุด']) expect(salesAlias(q), q).toBe(q)
})
it('ใบจองที่รู้แค่ชื่อเต็มก็นับ · ลูกค้าเก่าที่กลับมาซื้อคันใหม่ยังขึ้น', () => {
  const c = { id: 'a', firstName: 'สมหวัง', lastName: 'ดีมาก', phone: '0811111111' }, docs = [{ status: 'saved', category: 'payment_slip', createdAt: '2026-12-20', savedTo: { customerId: 'a', waitBk: { slip: { amount: 5000 } } } }]
  const n = (b, x = c) => docWorkRows({ docs, customers: [x], bookings: b }, { today: '2026-12-24' }).length
  expect(n([])).toBe(1)
  expect(n([{ custName: 'คุณสมหวัง ดีมาก', status: 'รอรถ' }])).toBe(0)
  expect(n([{ customerId: 'a', status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-10' }])).toBe(0)
  expect(n([{ customerId: 'a', status: 'ส่งมอบแล้ว', deliveryDate: '2025-06-01' }])).toBe(1)
  expect(n([{ customerId: 'a', status: 'ส่งมอบแล้ว', deliveryDate: '2025-06-01' }, { phone: '0811111111', status: 'รอรถ' }])).toBe(0)
  expect(n([{ phone: '0811111111', status: 'รอรถ' }, { phone: '0811111111', status: 'ส่งมอบแล้ว', deliveryDate: '2025-06-01' }])).toBe(0)
  expect(n([], { ...c, bookingId: 'x', deliveryDate: '2025-06-01' })).toBe(1); expect(n([], { ...c, bookingId: 'x' })).toBe(0)
})
