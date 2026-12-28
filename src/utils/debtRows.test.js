import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { debtRows, debtSummary, debtMorningLine, toChase, payPatch, editPatch, debtMessage } from './debtRows.js'
import { debtAnswer } from './opsQuestions.js'

const T = '2026-12-29'
const raw = [
  { id: 'a', customer: 'มาลี', type: 'ค่าซ่อม', amount: 10000, dueDate: '2026-10-01', status: 'current' },
  { id: 'b', customer: 'บริษัท ก', type: 'b2b', used: 5000, creditLimit: 4000, oldest: '2026-12-20', status: 'overdue_7' },
  { id: 'c', customer: 'สมชาย', amount: 3000, dueDate: '2027-01-15', status: 'current', paidMonth: '2026-12', paidThisMonth: 700 },
  { id: 'd', customer: 'จบแล้ว', amount: 900, dueDate: '2026-01-01', status: 'paid' },
  { id: 'e', customer: 'ลบ', amount: 900, deleted: true },
]
const rows = debtRows(raw, T)
describe('ลูกหนี้ที่เดียว', () => {
  it('คิดวันค้างจากวันครบกำหนด ไม่เชื่อสถานะที่บันทึกไว้', () => {
    expect(rows.map(r => [r.id, r.col, r.status, r.days])).toEqual([['a', 'debts', 'overdue90', 89], ['b', 'debt_settlements', 'overdue30', 9], ['c', 'debts', 'current', 0], ['d', 'debts', 'paid', 362]])
    expect(debtSummary(rows, T)).toEqual({ n: 3, total: 18000, late: 2, lateSum: 15000, old: 1, oldSum: 10000, collected: 700 })
    expect(debtRows(rows, T).map(r => r.status)).toEqual(rows.map(r => r.status))
  })
  it('ควรตามวันนี้: ค้างนานก่อน · นัดวันข้างหน้าไว้ไม่ต้องตาม · ถึงวันนัดต้องตาม', () => {
    expect(toChase(rows, T).map(r => r.id)).toEqual(['a', 'b'])
    const p = debtRows([{ ...raw[0], promiseDate: '2027-01-03' }, { ...raw[2], promiseDate: T }], T)
    expect(toChase(p, T).map(r => r.id)).toEqual(['c'])
    const c = x => toChase(debtRows([{ ...raw[0], lastContact: x }], T), T).length
    expect([c('2026-12-27'), c('2026-12-26'), c('')]).toEqual([0, 1, 1])
  })
  it('บรรทัดเช้าใน LINE', () => {
    expect(debtMorningLine(raw, T)).toBe('💳 ลูกหนี้ที่ควรตามวันนี้ 2 ราย รวม 15,000 บาท: มาลี (ค้าง 89 วัน) · บริษัท ก (ค้าง 9 วัน)')
    expect(debtMorningLine([{ ...raw[2], promiseDate: T }], T)).toContain('สมชาย (นัดจ่ายวันนี้)')
    expect(debtMorningLine([raw[3]], T)).toBe('')
  })
  it('รับเงินบางส่วน/ครบ บันทึกลงช่องของชุดเดิม', () => {
    expect(payPatch(rows[2], 1000, T)).toMatchObject({ amount: 2000, paidMonth: '2026-12', paidThisMonth: 1700, payments: [{ date: T, amount: 1000 }] })
    expect(payPatch(rows[2], 1000, T)).not.toHaveProperty('status')
    expect(payPatch(rows[0], 10000, T)).toMatchObject({ amount: 0, status: 'paid', paidThisMonth: 10000 })
    expect(payPatch(rows[1], 5000, T)).toMatchObject({ used: 0, status: 'settled' })
    expect(editPatch(rows[1], { customer: 'x', amount: 7, note: 'n' })).toMatchObject({ used: 7, notes: 'n' })
  })
  it('ข้อความแจ้งยอดสุภาพ มียอดกับวันที่', () => {
    expect(debtMessage(rows[0])).toContain('เรียน คุณมาลี\nทางร้านขอแจ้งยอดค้างชำระค่าซ่อม 10,000 บาท ครบกำหนดเมื่อ 01/10/2026')
    expect(debtMessage(rows[1])).toContain('เรียน บริษัท ก')
  })
  it('LAMI/LINE รวมสองชุด', () => {
    const t = debtAnswer(raw, T).text
    expect(t).toContain('ลูกหนี้ค้างชำระ 3 ราย · รวม ฿18,000 · เกินกำหนด 2 ราย')
    expect(t).toContain('มาลี — ฿10,000 · ค้าง 89 วัน')
    expect(t).toContain('ควรตามวันนี้ 2 ราย: มาลี, บริษัท ก')
  })
})
describe('จองรถใหม่', () => {
  it('คอมเซลส์เริ่มที่ 0 ไม่คิด % ให้เอง (เจ้าของเลือก 29/12/2026)', () => {
    const s = readFileSync('src/pages/crm/Bookings.js', 'utf8')
    expect(s).toContain('com70: 0, comFinance: 0, marginLeft: 0, totalIncome: 0,')
    expect(s).not.toMatch(/\* 0\.03\b/)
  })
})
