import { it, expect } from 'vitest'
import { payId, payState, payrollOf } from './commissionPay.js'
const c = { salesName: 'สมชาย ใจดี', month: '2026-12', com70Total: 3000, comFinanceTotal: 1000 }, now = { total: 12000, breakdown: [{ label: 'ก', amount: 12000 }] }
const S = id => ({ id, delivered: true, salesName: 'สมชาย ใจดี', soldDate: '2026-12-10', custName: 'คุณ' + id })
it('จ่ายแล้วยอดไม่เปลี่ยนตามกติกาใหม่ และบอกรถที่หายหรือเพิ่มหลังจ่าย', () => {
  const docs = [{ id: payId(c), status: 'paid', paidAt: '2026-12-29', paidTotal: 10000, lines: [{ label: 'ก', amount: 10000 }], cars: [{ id: 'a' }, { id: 'b', name: 'คุณb' }] }]
  expect(payState(c, now, { docs, sales: [S('a'), S('z')] })).toMatchObject({ paid: true, total: 10000, diff: 2000, gone: [{ id: 'b' }], added: [{ id: 'z' }] })
})
it('จ่ายพร้อมเงินเดือนแล้วไม่ให้จ่ายซ้ำ', () => {
  const r = { month: '2026-12', status: 'paid', allowance: 4000, staffName: 'สมชาย ใจดี', paidAt: '2026-12-28' }
  expect(payState(c, now, { records: [r] })).toMatchObject({ by: 'payroll', paid: true, total: 4000 })
  expect(payState(c, now, { records: [{ ...r, status: 'draft' }] })).toMatchObject({ paid: false, total: 12000, slip: 4000 })
  expect(payrollOf({ ...c, salesName: 'สมชาย' }, [r, { ...r, staffName: 'สมชาย อื่น' }])).toBeNull()
  expect(payrollOf({ ...c, salesName: 'สมชาย' }, [r])).toBe(r)
})
