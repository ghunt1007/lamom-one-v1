import { describe, it, expect } from 'vitest'
import { debtRows, openDebts, debtSummary, toChase, payPatch } from './debtRows.js'
import { statementOf, statementHtml, writeOffCheck, writeOffPatch, undoWriteOff, writtenSheet, sameDebtor } from './debtPaper.js'

const T = '2026-12-29'
const raw = [
  { id: '1', customer: 'คุณเอ ใจดี', phone: '081-111-1111', type: 'ค่าซ่อม', amount: 5000, dueDate: '2026-10-01', contacts: 3, payments: [{ date: '2026-11-01', amount: 2000 }] },
  { id: '2', customer: 'เอ ใจดี', phone: '0811111111', type: 'ค่าอะไหล่', amount: 1000, dueDate: '2027-01-10' },
  { id: '3', customer: 'เอ ใจดี', phone: '0822222222', amount: 700, dueDate: '2026-12-01' },
  { id: '4', customer: 'บริษัท ข', used: 195001, oldest: '2026-12-01', status: 'current' },
  { id: '5', customer: 'บริษัท ข', amount: 5000, dueDate: '2026-12-01' },
]
describe('v1.0.3365 ใบแจ้งยอดและตัดหนี้สูญ', () => {
  const rows = debtRows(raw, T)
  it('รวมยอดของลูกค้าคนเดียวกัน ชื่อซ้ำแต่คนละเบอร์ไม่รวม', () => {
    const s = statementOf(rows, rows[0])
    expect(s.list.map(r => r.id)).toEqual(['1', '2'])
    expect(s).toMatchObject({ total: 6000, late: 5000 })
    expect(s.buckets.reduce((a, b) => a + b[1], 0)).toBe(6000)
    const h = statementHtml(s, x => String(x).replace(/</g, '&lt;'))
    expect(h).toContain('7,000.00'); expect(h).toContain('6,000.00')
    expect(statementHtml(statementOf(debtRows([{ customer: '<b>x', amount: 1 }], T), debtRows([{ customer: '<b>x', amount: 1 }], T)[0]), x => String(x).replace(/</g, '&lt;'))).not.toContain('<b>x')
  })
  it('เกณฑ์ภาษีคิดจากยอดรวมของลูกหนี้รายนั้น', () => {
    expect(writeOffCheck(rows, rows[0]).warn).toEqual([])
    expect(writeOffCheck(rows, rows[3])).toMatchObject({ total: 200001 })
    expect(writeOffCheck(rows, rows[3]).rule).toContain('ศาลรับคำฟ้อง')
    expect(writeOffCheck(rows, rows[1]).warn).toHaveLength(2)
  })
  it('ตัดแล้วไม่นับเป็นหนี้ค้างหรือเงินที่เก็บได้ เอากลับมาได้ และลงแฟ้มนักบัญชีของเดือนที่ตัด', () => {
    for (const i of [0, 3]) {
      const off = { ...raw[i], ...writeOffPatch(rows[i], { today: T, reason: 'ติดต่อไม่ได้', by: 'ผจก.' }) }, r = debtRows([off], T)
      expect(r[0].status).toBe('written')
      expect(openDebts(r)).toEqual([]); expect(toChase(r, T)).toEqual([]); expect(sameDebtor(r, r[0])).toEqual([])
      expect(debtSummary(r, T)).toMatchObject({ n: 0, total: 0, collected: 0 })
      expect(writtenSheet(r, '2026-12')).toHaveLength(1); expect(writtenSheet(r, '2026-11')).toEqual([])
      expect(debtRows([{ ...off, ...undoWriteOff() }], T)[0]).toMatchObject({ amount: rows[i].amount, late: true })
    }
    expect(payPatch(rows[0], 5000, T).status).toBe('paid')
  })
})
