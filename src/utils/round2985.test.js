import { it, expect } from 'vitest'
import { DOC_LINKS, linkPlan, linkNeeds } from './docLinks.js'
import { catFromWords } from './docReader.js'
import { monthVsAsk, carTaxAnswer } from './monthVs.js'

const c = { today: '2026-12-24', by: 'กมล', existing: { followups: [] }, customers: [{ id: 'c1', firstName: 'สมศรี', lastName: 'ทดสอบ', phone: '0812345678', assignedTo: 'วิภา' }], bookings: [{ id: 'b', custName: 'นิด ดี', vin: 'LVTDB123456789012', phone: '0899999999', model: 'S05', salesName: 'กมล', status: 'ส่งมอบแล้ว' }] }
const read = raw => ({ category: 'car_tax', links: DOC_LINKS.car_tax.clean(raw) })
it('ป้ายภาษี → นัดโทรเตือนก่อนหมด', () => {
  const r = read([{ custName: 'นางสมศรี ทดสอบ', plate: '1กข 123', until: '15/03/2570' }]), d = DOC_LINKS.car_tax.data(r.links[0], c)
  expect(d).toMatchObject({ customerId: 'c1', salesperson: 'วิภา', dueDate: '2027-02-13', taxUntil: '2027-03-15', phone: '0812345678' })
  expect(linkNeeds(r)).toMatchObject({ customers: true, bookings: true })
  expect(linkPlan(r, c).items).toHaveLength(1)
  expect(linkPlan(r, { ...c, existing: { followups: [{ id: 'f', ...d }] } }).items).toHaveLength(0)
  // ไม่มีชื่อ รู้จากเลขถังในใบจอง · หมดแล้ว → นัดวันนี้
  const v = DOC_LINKS.car_tax.data(read([{ vin: 'LVTDB123456789012', until: '2026-12-01' }]).links[0], c)
  expect(v).toMatchObject({ customerName: 'นิด ดี', dueDate: '2026-12-24', salesperson: 'กมล' }); expect(v.note).toContain('หมดแล้ว')
  expect(linkPlan(read([{ plate: '9ขข 9', until: '2027-01-01' }]), c).items).toHaveLength(0)
  expect(catFromWords('ป้ายภาษีรถ')).toBe('car_tax')
})
it('ถามภาษีรถ', () => {
  for (const q of ['ใครภาษีรถใกล้หมด', 'ภาษีรถใครจะหมดบ้าง', 'ใครต้องต่อภาษีรถ', 'รถคันไหนภาษีรถหมด']) expect(monthVsAsk(q)?.kind, q).toBe('cartax')
  for (const q of ['ภาษีรถเท่าไหร่', 'ภาษีขายเดือนนี้', 'ใครประกันใกล้หมด']) expect(monthVsAsk(q)?.kind, q).not.toBe('cartax')
  const f = [{ taxUntil: '2027-01-10', customerName: 'ก', note: '🏷️ · ทะเบียน 1กข 1' }, { taxUntil: '2027-06-10', customerName: 'ข' }, { taxUntil: '2026-12-01', customerName: 'ค', status: 'done' }]
  const a = carTaxAnswer(f, { today: '2026-12-24' }); expect(a.n).toBe(1); expect(a.text).toContain('ก · 1กข 1')
  expect(carTaxAnswer([], { today: '2026-12-24' }).text).toContain('ป้ายภาษี')
})
