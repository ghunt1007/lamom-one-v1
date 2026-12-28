import { it, expect } from 'vitest'
import { leaseLeft, rentDue, rentId } from './lease.js'
import { waitingRows, payWrites } from './cashierFlow.js'
const t = '2026-12-29'
it('เดือนที่เหลือของสัญญาเช่านับจากวันสิ้นสุด (v1.0.3280)', () => {
  expect(leaseLeft({ term: 36, endDate: '2029-12-29' }, t)).toBe(36); expect(leaseLeft({ term: 36, endDate: '2027-02-01' }, t)).toBe(2)
  expect(leaseLeft({ term: 36, endDate: '2027-01-30' }, t)).toBe(2); expect(leaseLeft({ term: 12, endDate: '2026-01-01' }, t)).toBe(0); expect(leaseLeft({ term: 12 }, t)).toBe(12)
})
const L = { id: 'L1', company: 'ขนส่งดี', model: 'S07', qty: 2, monthlyRate: 15000, startDate: '2026-10-05', endDate: '2027-10-05', term: 12 }
it('สัญญาเก่าไม่ทวงเดือนก่อนๆ ที่ไม่รู้ว่าเก็บหรือยัง', () => {
  expect(rentDue(L, [], t).map(r => [r.month, r.amount, r.late])).toEqual([['2026-12', 30000, true], ['2027-01', 30000, false]])
  expect(rentDue(L, [{ leaseId: 'L1', month: '2026-11', paidAt: '2026-11-06' }], t).map(r => r.month)).toEqual(['2026-12', '2027-01'])
})
it('สัญญาใหม่ทวงตั้งแต่เดือนแรก และหยุดเมื่อหมดสัญญา', () => {
  expect(rentDue({ ...L, trackRent: true }, [], t).map(r => r.month)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01'])
  expect(rentDue({ ...L, trackRent: true, endDate: '2026-12-05', term: 2 }, [], t).map(r => r.month)).toEqual(['2026-10', '2026-11'])
})
it('รับค่าเช่าที่จุดรับเงิน จ่ายไม่ครบยอดที่เหลือยังรอเก็บ', () => {
  const [row, next] = waitingRows({ leases: [L], today: t })
  expect([row.key, row.amount, row.count, next.count]).toEqual(['rent:L1_2026-12', 30000, true, false])
  const [part] = payWrites(row, 10000, t)
  expect(part).toMatchObject({ col: 'lease_rents', id: rentId(L, '2026-12'), set: true, patch: { leaseId: 'L1', paidSoFar: 10000 } })
  expect(part.patch.paidAt).toBeUndefined()
  const left = waitingRows({ leases: [L], rents: [{ id: part.id, ...part.patch }], today: t })[0]
  expect(left.amount).toBe(20000)
  expect(payWrites(left, 20000, t)[0].patch).toMatchObject({ paidSoFar: 30000, paidAt: t })
})
