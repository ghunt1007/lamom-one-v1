import { describe, it, expect } from 'vitest'
import { claimBook } from './claimBook.js'
import { normalizeProgram, copyToNextMonth } from './salesPrograms.js'
const b = (id, day, x = {}) => ({ id, brand: 'DEEPAL', model: 'S07', status: 'ส่งมอบแล้ว', actualDeliveryDate: day, ...x })
const p = { ...normalizeProgram({ type: 'brand', title: 'ธ.ค.', brand: 'DEEPAL', models: 'S07', dateFrom: '2026-12-01', dateTo: '2026-12-31', claimPer: '20,000' }), id: 'p1' }
describe('เงินแคมเปญที่ค่ายต้องคืน', () => {
  it('นับเฉพาะคันที่ส่งมอบในช่วง และหักคันที่ได้เงินแล้ว', () => {
    const r = claimBook([{ ...p, claimed: { a: '2026-12-20' } }], [b('a', '2026-12-05'), b('b', '2026-12-09'), b('c', '2026-11-30'), b('d', '2026-12-10', { status: 'รอส่งมอบ' }), b('e', '2026-12-31')], '2026-12-29')
    expect(r).toMatchObject({ cars: 1, amount: 20000, oldest: 20 }); expect(r.rows[0].got).toBe(1)
  })
  it('ไม่ได้ตั้งเงินคืน หรือเป็นร่าง = ไม่นับ', () => {
    expect(claimBook([{ ...p, claimPer: 0 }, { ...p, status: 'draft' }], [b('b', '2026-12-09')], '2026-12-29')).toMatchObject({ rows: [], cars: 0, amount: 0, oldest: 0 })
  })
  it('แคมเปญดอกเบี้ยนับเฉพาะคันที่จัดกับเจ้านั้น', () => {
    const f = { ...p, type: 'finance', financeCo: 'ธนาคารทดสอบ' }
    expect(claimBook([f], [b('a', '2026-12-05', { financeCo: 'ธนาคารทดสอบ' }), b('b', '2026-12-05', { financeCo: 'ซื้อสด' }), b('c', '2026-12-05')], '2026-12-29').cars).toBe(1)
  })
  it('คัดลอกไปเดือนหน้า ได้ยอดคืนต่อคัน แต่ไม่ติดรายการที่ได้เงินแล้ว', () => {
    const n = copyToNextMonth({ ...p, claimed: { a: 'x' } }); expect(n.claimPer).toBe(20000); expect(n.claimed).toBeUndefined()
  })
})
