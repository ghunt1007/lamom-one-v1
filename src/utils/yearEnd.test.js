import { describe, it, expect } from 'vitest'
import { yearEndChecks } from './yearEnd.js'

const T = '2026-12-29', by = r => Object.fromEntries(r.map(x => [x.key, x.ok]))
describe('เช็กลิสต์ปิดปี', () => {
  it('ติ๊กจากข้อมูลจริง', () => {
    const r = yearEndChecks({ year: 2026, today: T, audits: [{ date: '2026-12-28' }], parts: [{ id: 1, qty: 2, createdAt: '2026-12-01', log: [{ why: 'นับสต็อกจริง', at: '2026-12-20' }] }, { id: 2, qty: 1, unitCost: 500, createdAt: '2026-01-01' }, { id: 3, qty: 0 }],
      sales: [{ delivered: true, date: '2026-05-01', cost: 1 }, { delivered: true, date: '2026-06-01' }, { delivered: true, date: '2025-06-01' }], debts: [{ id: 'd', amount: 100, dueDate: '2026-01-01' }], floor: [{ kind: 'settings', bankDate: '2026-12-31' }, { status: 'active' }], bank: [{ date: '2026-12-15' }], staff: [{ nationalId: '1234567890123' }] })
    expect(by(r)).toEqual({ cars: true, parts: false, cost: false, debts: false, floor: true, bank: false, ids: true })
    expect(r.find(x => x.key === 'parts').detail).toContain('นับแล้ว 1 จาก 2 รายการ · ไม่ขยับเกิน 6 เดือน 1 รายการ เงินจม ฿500')
    expect(r.find(x => x.key === 'cost').detail).toContain('1 จาก 2')
  })
  it('อ่านไม่ได้ ไม่ขึ้นข้อนั้น', () => expect(yearEndChecks({ year: 2026, today: T })).toEqual([]))
})
