import { it, expect } from 'vitest'
import { docWorkAsk, docWorkRows, docWorkAnswer } from './docWork.js'
import { custIncomeAsk, custIncomeAnswer } from './custIncome.js'
import { docsFor } from './finDocList.js'


it('คำถาม', () => {
  for (const q of ['ลูกค้าที่ส่งเอกสารมาแต่ยังไม่จอง', 'ใครส่งเอกสารแล้วยังไม่จองบ้าง']) expect(docWorkAsk(q)).toEqual({ kind: 'docwork', m: 'nobook' })
  for (const q of ['วันนี้มีเอกสารอะไรต้องทำต่อ', 'งานจากเอกสาร', 'งานเอกสารวันนี้มีอะไรบ้าง', 'เอกสารไหนต้องทำต่อ']) expect(docWorkAsk(q)).toEqual({ kind: 'docwork', m: 'todo' })
  for (const q of ['เอกสารไหนยังไม่บันทึก', 'ใครยังไม่จอง', 'ใครส่งเอกสารครบแล้ว', 'วิภาส่งเอกสารแล้วยังไม่จอง', 'เอกสารวิภา']) expect(docWorkAsk(q)).toBeNull()

  expect(custIncomeAsk('ใครมีภาระหนี้เยอะ')).toEqual({ kind: 'custincome', m: 'debt' })
  expect(custIncomeAsk('วิภามีหนี้')).toBeNull()
})
const day = '2026-12-20T03:00:00.000Z', doc = (id, savedTo = {}, more = {}) => ({ id: 'd' + id + Math.random(), status: 'saved', category: 'customer_doc', createdAt: day, savedTo: { customerId: id, ...savedTo }, ...more })
const C = (id, more = {}) => ({ id, firstName: id, phone: '08100000' + id.charCodeAt(0), ...more })
it('ก้าวถัดไปของแต่ละคน เรียงใกล้ปิดก่อน', () => {
  const customers = [...'abcdefghijk'].map(x => C(x, x === 'g' ? { isLost: true } : x === 'c' ? { occupation: 'พนักงานบริษัทเอกชน' } : {}))
  const docs = [
    doc('a', { docTypes: ['บัตรประชาชน'] }), doc('b', { waitBk: { slip: { amount: 5000 } } }, { category: 'payment_slip' }),
    doc('c', { docTypes: docsFor('พนักงานบริษัทเอกชน') }), doc('d', { finAns: { result: 'approved', bank: 'KBANK' } }, { category: 'finance_result' }),
    doc('e', {}, { category: 'rival_quote' }), doc('f'), doc('g'), doc('h', { finAns: { result: 'rejected', bank: 'TTB' } }, { category: 'finance_result' }),
    doc('i', {}, { createdAt: '2026-08-01T00:00:00Z' }), doc('j', {}, { category: 'own_quote' }), doc('k', { docTypes: ['บัตรประชาชน'] }),
  ]
  const rows = docWorkRows({ docs, customers, bookings: [{ customerId: 'f', status: 'ส่งมอบแล้ว' }], quotations: [{ id: 'q1', customerId: 'k', status: 'sent' }] }, { today: '2026-12-24' })
  expect(Object.fromEntries(rows.map(r => [r.c.id, r.step]))).toEqual({ d: 'book', b: 'book', c: 'finance', h: 'retry', a: 'quote', e: 'quote', k: 'docs', j: 'call' })
  expect(rows[0].step).toBe('book')
  const t = docWorkAnswer({ docs: [...docs, { status: 'read', createdAt: '2026-12-24T01:00:00Z', byName: 'x' }], customers, bookings: [] }, { m: 'todo', today: '2026-12-24' })
  expect(t.text).toContain('อ่านแล้วยังไม่บันทึก 1 ใบ'); expect(t.text).toContain('ทำใบจองให้ d')
  expect(docWorkAnswer({}, { m: 'todo', today: '2026-12-24' }).n).toBe(0)
})
it('ภาระหนี้', () => {
  const r = custIncomeAnswer([{ firstName: 'ก', monthlyDebt: 8000, monthlyIncome: 50000 }, { firstName: 'ข', monthlyDebt: '12,000' }, { firstName: 'ค' }], { m: 'debt' })
  expect(r.n).toBe(2); expect(r.text.indexOf('ข')).toBeLessThan(r.text.indexOf('ก ')); expect(custIncomeAnswer([], { m: 'debt' }).n).toBe(0)
})
