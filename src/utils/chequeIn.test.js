import { describe, it, expect } from 'vitest'
import { gotOn, chequeMorningLine, chequesWaiting, chequeBad, bounceBill } from './chequeIn.js'
import { moneyRows } from './moneyBook.js'
import { cashAhead } from './cashAhead.js'
import { journalOf } from './journalBook.js'
const p = { id: 'p1', customer: 'เอ', desc: 'ค่าซ่อม', amount: 5000, method: 'cheque', time: '2026-12-10T03:00:00Z', cheque: { no: '123', bank: 'กสิกรไทย', date: '2026-12-15' } }
const ok = { ...p, cheque: { ...p.cheque, clearedAt: '2026-12-16' } }
describe('เช็ครับ', () => {
  it('ยังไม่เคลียร์ไม่นับเป็นเงินเข้า เคลียร์แล้วลงวันที่เงินเข้า', () => {
    expect(moneyRows({ payments: [p] }, '2026-12-29')).toEqual([])
    expect(moneyRows({ payments: [ok] }, '2026-12-29')[0].date).toBe('2026-12-16')
    expect(journalOf({ payments: [p] }, { ym: '2026-12', today: '2026-12-29' }).docs).toEqual([])
    expect(journalOf({ payments: [ok] }, { ym: '2026-12', today: '2026-12-29' }).docs[0].date).toBe('2026-12-16')
  })
  it('ใบเก่าที่ไม่มีข้อมูลเช็คนับตามวันรับ', () => expect(gotOn({ ...p, cheque: undefined })).toBe(p.time))
  it('เงินที่จะเข้านับเช็คที่รออยู่', () => { expect(cashAhead({ payments: [p] }, { today: '2026-12-10' }).coming).toBe(5000); expect(cashAhead({ payments: [ok] }, { today: '2026-12-29' }).coming).toBe(0) })
  it('บรรทัดเช้า', () => { expect(chequeMorningLine([p, ok], '2026-12-16')).toContain('1 ใบ ฿5,000 กด'); expect(chequeMorningLine([p], '2026-12-29')).toContain('เกิน 3 วัน 1 ใบ'); expect(chequeMorningLine([p], '2026-12-12')).toBe('') })
  it('รายการรอเข้าบัญชี', () => {
    expect(chequesWaiting([p, ok, { ...p, deleted: true }], '2026-12-29')).toMatchObject([{ ready: true, late: true }])
    expect(chequesWaiting([p], '2026-12-12')[0]).toMatchObject({ ready: false, late: false })
    expect(chequeBad({ no: '', date: '2026-12-15' })).toBeTruthy(); expect(chequeBad(p.cheque)).toBe('')
    expect(bounceBill(p, 'บี', 'x')).toMatchObject({ amount: 5000, desc: 'เช็คคืน 123 ค่าซ่อม', fromPayment: 'p1' })
  })
})
