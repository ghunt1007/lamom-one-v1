import { describe, it, expect } from 'vitest'
import { otForMonth, unpaidLeaveForMonth, autoPayrollRow, hourlyRate } from './payrollAuto.js'

describe('otForMonth', () => {
  const recs = [
    { staff: 'สมชาย ใจดี', date: '2026-12-05', hours: 2, hourlyRate: 100, status: 'approved' },
    { staff: 'สมชาย  ใจดี', date: '2026-12-10', hours: 3, status: 'paid' }, // จาก LINE ไม่มีค่าแรง
    { staff: 'สมชาย ใจดี', date: '2026-12-11', hours: 4, status: 'pending' },
    { staff: 'สมชาย ใจดี', date: '2026-11-30', hours: 4, status: 'approved' },
    { staff: 'สมหญิง', date: '2026-12-05', hours: 4, status: 'approved' },
    { staff: 'สมชาย ใจดี', date: '2026-12-12', hours: 1, status: 'approved', deleted: true },
  ]
  it('นับเฉพาะอนุมัติ/จ่ายแล้วของเดือนนั้น ใช้ค่าแรงจากเงินเดือนเมื่อใบ OT ไม่มี', () => {
    const r = otForMonth({ name: 'สมชาย ใจดี', base: 24000, month: '2026-12', records: recs })
    expect(hourlyRate(24000)).toBe(100)
    expect(r).toEqual({ hours: 5, pay: 2 * 100 * 1.5 + 3 * 100 * 1.5, count: 2 })
  })
  it('ไม่มี OT = 0', () => {
    expect(otForMonth({ name: 'ไม่มี', base: 15000, month: '2026-12', records: recs }).pay).toBe(0)
  })
})

describe('unpaidLeaveForMonth', () => {
  const name = 'เอ บี'
  it('ลาไม่รับค่าจ้างหักทุกวัน ข้ามวันหยุดประจำสัปดาห์', () => {
    // 2026-12-06 = อาทิตย์
    const leaves = [{ staff: name, type: 'unpaid', from: '2026-12-05', to: '2026-12-07', status: 'approved' }]
    const r = unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves, weeklyOff: [0] })
    expect(r.days).toBe(2)
    expect(r.deduct).toBe(2000)
    expect(r.lines).toEqual(['ลาไม่รับค่าจ้าง 2 วัน'])
  })
  it('ลาป่วยเกิน 30 วัน — หักเฉพาะวันที่เกิน และเฉพาะเดือนที่ดู', () => {
    const leaves = [
      { staff: name, type: 'sick', from: '2026-11-01', to: '2026-11-29', status: 'approved' }, // 29 วัน
      { staff: name, type: 'sick', from: '2026-12-01', to: '2026-12-03', status: 'approved' }, // วันที่ 30 ได้ค่าจ้าง เกิน 2
      { staff: name, type: 'sick', from: '2026-12-10', to: '2026-12-10', status: 'pending' },
    ]
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves }).days).toBe(2)
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-11', leaves }).days).toBe(0)
  })
  it('ลากิจครึ่งวันนับ 0.5 และใช้สิทธิ์บริษัทที่มากกว่ากฎหมาย', () => {
    const leaves = [
      { staff: name, type: 'personal', from: '2026-12-01', to: '2026-12-03', status: 'approved' },
      { staff: name, type: 'personal', from: '2026-12-08', to: '2026-12-08', half: 'am', status: 'approved' },
    ]
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves }).days).toBe(0.5)
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves, policy: { personal: 5 } }).days).toBe(0)
  })
  it('วันหยุดของฝ่ายไม่นับ', () => {
    const leaves = [{ staff: name, type: 'unpaid', from: '2026-12-30', to: '2026-12-31', status: 'approved' }]
    const holidays = [{ date: '2026-12-31', name: 'สิ้นปี', departments: ['ขาย'] }]
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves, holidays, dept: 'ขาย' }).days).toBe(1)
    expect(unpaidLeaveForMonth({ name, base: 30000, month: '2026-12', leaves, holidays, dept: 'บริการ' }).days).toBe(2)
  })
})

describe('autoPayrollRow', () => {
  it('รวมเป็นค่าเริ่มต้นของแถว', () => {
    const staff = { id: 's1', firstName: 'เอ', lastName: 'บี', dept: 'ขาย' }
    const r = autoPayrollRow({ staff, base: 24000, month: '2026-12',
      otRecords: [{ staffId: 's1', staff: 'ชื่ออื่น', date: '2026-12-02', hours: 2, status: 'approved' }],
      leaves: [{ staff: 'เอ บี', type: 'unpaid', from: '2026-12-02', to: '2026-12-02', status: 'approved' }] })
    expect(r).toMatchObject({ ot: 300, otHours: 2, deductions: 800, leaveDays: 1, leaveNote: 'ลาไม่รับค่าจ้าง 1 วัน' })
  })
})

import { payrollYearSummary } from './payrollYear.js'
describe('payrollYearSummary กับหักวันลา', () => {
  it('หักวันลาไม่ได้ค่าจ้างลดเงินได้ทั้งปี', () => {
    const r = payrollYearSummary([{ staffId: 'a', staffName: 'เอ', month: '2026-12', base: 30000, ot: 0, allowance: 0, deduction: 0, deductions: 2000, ssf: 875, status: 'paid' }], 2026)
    expect(r.rows[0].income).toBe(28000)
    expect(r.rows[0].net).toBe(28000 - 875)
  })
})

import { loansForMonth, loanInstallment } from './payrollAuto.js'
describe('loansForMonth', () => {
  it('(v1.0.3387) อนุมัติแล้วยังไม่โอนไม่หัก โอนแล้วเริ่มหักเดือนถัดไป', () => {
    const N = L({ date: '2026-12-29', installments: 1 }), at = (o, month) => loansForMonth({ name: 'เอ บี', month, loans: [{ ...N, ...o }] }).deduct
    expect([at({}, '2026-12'), at({}, '2027-01'), at({ paidOutAt: '2026-12-30' }, '2026-12'), at({ paidOutAt: '2026-12-30' }, '2027-01')]).toEqual([0, 0, 0, 10000])
  })
  const L = (o) => ({ id: 'l1', staff: 'เอ บี', amount: 10000, installments: 3, paidInstallments: 0, status: 'approved', date: '2026-11-20', ...o })
  it('งวดละเท่ากัน งวดสุดท้ายเก็บเศษ', () => {
    expect(loanInstallment(L())).toBe(3333)
    expect(loanInstallment(L({ paidInstallments: 2 }))).toBe(3334)
  })
  it('หักงวดถัดไปของสัญญาที่อนุมัติ ไม่หักที่รออนุมัติ/ผ่อนครบ/ยังไม่ถึงเดือน', () => {
    const loans = [L(), L({ id: 'l2', status: 'pending' }), L({ id: 'l3', paidInstallments: 3, status: 'paid' }), L({ id: 'l4', date: '2027-01-02' }), L({ id: 'l5', staff: 'คนอื่น' })]
    const r = loansForMonth({ name: 'เอ บี', month: '2026-12', loans })
    expect(r.items.map(x => x.id)).toEqual(['l1'])
    expect(r.deduct).toBe(3333)
  })
  it('หักงวดเดือนนี้ไปแล้ว (จากหน้าเงินกู้) ยังโชว์ในเงินเดือน แต่ไม่หักซ้ำ', () => {
    const r = loansForMonth({ name: 'เอ บี', month: '2026-12', loans: [L({ paidInstallments: 3, status: 'paid', lastDeductMonth: '2026-12', lastDeductAmount: 3334 })] })
    expect(r.items).toEqual([{ id: 'l1', amount: 3334, no: 3, of: 3, already: true }])
  })
})

import { employmentForMonth, exitDayOf, autoPayrollRow as apr } from './payrollAuto.js'
describe('employment in month (v1.0.3012)', () => {
  it('start mid-month / last day mid-month / outside month', () => {
    expect(employmentForMonth({ startDate: '2026-12-10', month: '2026-12' })).toMatchObject({ active: true, off: 9, dim: 31, note: 'เริ่มงาน 10/12 (ไม่นับ 9 วัน)' })
    expect(employmentForMonth({ lastDay: '2026-11-15', month: '2026-11' })).toMatchObject({ active: true, off: 15, dim: 30 })
    expect(employmentForMonth({ lastDay: '2026-11-30', month: '2026-11' })).toMatchObject({ active: true, off: 0, note: '' })
    expect(employmentForMonth({ startDate: '2027-01-05', month: '2026-12' }).active).toBe(false)
    expect(employmentForMonth({ lastDay: '2026-11-30', month: '2026-12' }).active).toBe(false)
    expect(employmentForMonth({ month: '2026-12' })).toMatchObject({ active: true, off: 0 })
  })
  it('exit day matched by full name or nickname, latest wins', () => {
    const exits = [{ name: 'กมล ทดสอบ', lastDay: '2026-12-15' }, { name: 'ต้น', lastDay: '2026-10-01' }, { name: 'ต้น', lastDay: '2026-11-20' }]
    expect(exitDayOf({ firstName: 'กมล', lastName: 'ทดสอบ' }, exits)).toBe('2026-12-15')
    expect(exitDayOf({ firstName: 'สมชาย', nickname: 'ต้น' }, exits)).toBe('2026-11-20')
    expect(exitDayOf({ firstName: 'ใคร' }, exits)).toBe('')
  })
  it('autoPayrollRow deducts unworked days and flags inactive months', () => {
    const r = apr({ staff: { firstName: 'กมล', lastName: 'ทดสอบ' }, base: 31000, month: '2026-12', exits: [{ name: 'กมล ทดสอบ', lastDay: '2026-12-15' }] })
    expect(r.empDeduct).toBe(16000); expect(r.deductions).toBe(16000); expect(r.active).toBe(true); expect(r.leaveNote).toContain('วันสุดท้าย 15/12')
    expect(apr({ staff: { firstName: 'กมล', lastName: 'ทดสอบ' }, base: 31000, month: '2027-01', exits: [{ name: 'กมล ทดสอบ', lastDay: '2026-12-15' }] }).active).toBe(false)
  })
})

import { otForMonth as ofm, otMult } from './payrollAuto.js'
describe('OT kinds (v1.0.3018)', () => {
  it('1.5 / 1 / 3 by kind, old records default 1.5', () => {
    expect([otMult({}), otMult({ otKind: 'holiday' }), otMult({ otKind: 'holidayot' }), otMult({ otKind: 'x' })]).toEqual([1.5, 1, 3, 1.5])
    const recs = [{ staff: 'A', date: '2026-12-05', hours: 2, hourlyRate: 100, status: 'approved' }, { staff: 'A', date: '2026-12-06', hours: 8, hourlyRate: 100, status: 'approved', otKind: 'holiday' }, { staff: 'A', date: '2026-12-06', hours: 2, hourlyRate: 100, status: 'paid', otKind: 'holidayot' }]
    expect(ofm({ name: 'A', month: '2026-12', records: recs })).toMatchObject({ hours: 12, pay: 300 + 800 + 600 })
  })
})

import { claimsForMonth } from './payrollAuto.js'
describe('expense claims with salary (v1.0.3019)', () => {
  it('approved unpaid up to month end + already paid via this month', () => {
    const claims = [
      { id: 'a', staffName: 'วิภา ทดสอบ', amount: 850, date: '2026-12-20', status: 'approved' },
      { id: 'b', staffName: 'วิภา ทดสอบ', amount: 400, date: '2026-12-21', status: 'pending' },
      { id: 'c', staffName: 'วิภา ทดสอบ', amount: 100, date: '2026-11-01', status: 'paid', payrollMonth: '2026-12' },
      { id: 'd', staffName: 'วิภา ทดสอบ', amount: 300, date: '2027-01-02', status: 'approved' },
      { id: 'e', staffName: 'คนอื่น', amount: 999, date: '2026-12-01', status: 'approved' },
      { id: 'f', staffName: 'วิภา ทดสอบ', amount: 50, date: '2026-10-01', status: 'paid', paidDate: '2026-10-05' },
    ]
    expect(claimsForMonth({ name: 'วิภา ทดสอบ', month: '2026-12', claims })).toEqual({ total: 950, items: [{ id: 'a', amount: 850, already: false }, { id: 'c', amount: 100, already: true }] })
  })
})

describe('bonusForMonth', () => {
  it('matches by name/nickname for the chosen payroll month', async () => {
    const { bonusForMonth, autoPayrollRow } = await import('./payrollAuto.js')
    const bonuses = [{ id: 'b1', name: 'สมชาย ใจดี', payrollMonth: '2026-12', approvedBonus: 20000 }, { id: 'b2', name: 'ต้น', payrollMonth: '2026-12', approvedBonus: 5000, paid: true }, { id: 'b3', name: 'สมชาย ใจดี', payrollMonth: '2027-01', approvedBonus: 1 }, { id: 's', kind: 'settings', payrollMonth: '2026-12', approvedBonus: 9 }]
    expect(bonusForMonth({ staff: { firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'ต้น' }, month: '2026-12', bonuses })).toEqual({ total: 25000, items: [{ id: 'b1', amount: 20000, already: false }, { id: 'b2', amount: 5000, already: true }] })
    expect(autoPayrollRow({ staff: { firstName: 'สมชาย', lastName: 'ใจดี' }, base: 20000, month: '2026-12', bonuses }).bonus).toBe(20000)
  })
})
