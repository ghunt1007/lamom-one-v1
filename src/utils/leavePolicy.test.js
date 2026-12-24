import { describe, it, expect } from 'vitest'
import { normalizePolicy, countLeaveDays, annualEntitlement, leaveBalance, holidayAppliesTo, holidayDeptLabel, leaveCalendarDays, balanceLine, LAW_MIN } from './leavePolicy.js'
import { departmentOptions } from '../data/departments.js'
import { buildWorkItems, summarize } from './workCalendar.js'

describe('normalizePolicy', () => {
  it('ใช้ขั้นต่ำกฎหมายฉบับที่ 9', () => {
    expect(normalizePolicy({})).toMatchObject({ sick: 30, personal: 3, annual: 6, maternity: 120, paternity: 15 })
  })
  it('ให้มากกว่ากฎหมายได้ แต่ต่ำกว่าไม่ได้', () => {
    const p = normalizePolicy({ annual: 10, personal: 1, sick: 'x' })
    expect(p.annual).toBe(10); expect(p.personal).toBe(LAW_MIN.personal); expect(p.sick).toBe(30)
  })
})

describe('holidays by department', () => {
  const hs = [
    { date: '2027-01-01', name: 'ปีใหม่' },
    { date: '2027-01-02', name: 'หยุดศูนย์บริการ', departments: ['ฝ่ายบริการ'] },
    { date: '2027-01-03', name: 'ลบแล้ว', deleted: true },
  ]
  it('ไม่ระบุฝ่าย = ทุกฝ่าย', () => {
    expect(holidayAppliesTo(hs[0], 'ฝ่ายขาย')).toBe(true)
    expect(holidayDeptLabel(hs[0])).toBe('ทุกฝ่าย')
    expect(holidayAppliesTo(hs[1], 'ฝ่ายขาย')).toBe(false)
    expect(holidayAppliesTo(hs[1], 'ฝ่ายบริการ')).toBe(true)
  })
  it('นับวันลาไม่รวมวันหยุดของฝ่ายตัวเอง', () => {
    expect(countLeaveDays('2027-01-01', '2027-01-04', hs, 'ฝ่ายขาย').days).toBe(3)
    const r = countLeaveDays('2027-01-01', '2027-01-04', hs, 'ฝ่ายบริการ')
    expect(r.days).toBe(2); expect(r.skipped.map(x => x.name)).toEqual(['ปีใหม่', 'หยุดศูนย์บริการ'])
    expect(countLeaveDays('2027-01-05', '2027-01-04', hs).days).toBe(1)
  })
  it('วันบนปฏิทินข้ามวันหยุด และเฉพาะอนุมัติ/รออนุมัติ', () => {
    expect(leaveCalendarDays({ status: 'approved', from: '2027-01-01', to: '2027-01-03' }, hs, 'ฝ่ายบริการ')).toEqual(['2027-01-03'])
    expect(leaveCalendarDays({ status: 'rejected', from: '2027-01-01' }, hs)).toEqual([])
  })
})

describe('annual leave by service', () => {
  it('ครบ 1 ปีในปีนั้นได้เต็มสิทธิ์ ยังไม่ครบได้ 0', () => {
    expect(annualEntitlement('2026-03-15', 2027).days).toBe(6)
    expect(annualEntitlement('2026-03-15', 2027).eligibleOn).toBe('2027-03-15')
    expect(annualEntitlement('2026-03-15', 2026)).toMatchObject({ days: 0, eligibleOn: '2027-03-15' })
    expect(annualEntitlement('', 2026).days).toBe(6)
  })
})

describe('leaveBalance', () => {
  const leaves = [
    { staff: 'สมชาย ใจดี', type: 'sick', status: 'approved', from: '2027-02-01', to: '2027-02-02', days: 2 },
    { staff: 'สมชาย  ใจดี', type: 'sick', status: 'pending', from: '2027-03-01', days: 1 },
    { staff: 'สมชาย ใจดี', type: 'personal', status: 'approved', from: '2027-04-01', to: '2027-04-04', days: 4 },
    { staff: 'สมชาย ใจดี', type: 'sick', status: 'rejected', from: '2027-05-01', days: 5 },
    { staff: 'คนอื่น', type: 'sick', status: 'approved', from: '2027-02-01', days: 9 },
    { staff: 'สมชาย ใจดี', type: 'annual', status: 'approved', from: '2026-12-30', to: '2027-01-02', days: 4 },
  ]
  const b = leaveBalance({ name: 'สมชาย ใจดี', leaves, year: 2027, startDate: '2020-01-01' })
  it('ใช้แล้ว/รอ/เหลือ/เกิน', () => {
    expect(b.sick).toMatchObject({ used: 2, pending: 1, total: 30, left: 28, over: 0 })
    expect(b.personal).toMatchObject({ used: 4, total: 3, left: 0, over: 1 })
    expect(b.annual).toMatchObject({ used: 2, total: 6, left: 4 })
    expect(b.unpaid.total).toBe(null)
  })
  it('ข้อความสิทธิ์', () => {
    expect(balanceLine('sick', b.sick)).toBe('ลาป่วย ใช้แล้ว 2 · เหลือ 28 จาก 30 วัน (รออนุมัติ 1)')
    const nb = leaveBalance({ name: 'x', leaves: [], year: 2026, startDate: '2026-06-01' })
    expect(balanceLine('annual', nb.annual)).toBe('ลาพักร้อน: ยังไม่ครบ 1 ปี ได้สิทธิ์ตั้งแต่ 01/06/2570')
  })
})

describe('departmentOptions', () => {
  it('รวมฝ่ายที่ตั้งเอง', () => {
    const o = departmentOptions([{ dept: 'ฝ่ายขาย' }, { dept: 'ฝ่ายประกัน' }, {}])
    expect(o.filter(d => d === 'ฝ่ายขาย').length).toBe(1)
    expect(o).toContain('ฝ่ายประกัน')
  })
})

describe('workCalendar leave items', () => {
  it('วันลาขึ้นปฏิทินทุกวัน ไม่นับเป็นงาน', () => {
    const items = buildWorkItems({
      leaves: [{ id: 'L1', staff: 'สมชาย ใจดี', type: 'sick', status: 'pending', from: '2027-01-01', to: '2027-01-03', days: 2 }],
      staff: [{ firstName: 'สมชาย', lastName: 'ใจดี', dept: 'ฝ่ายขาย' }],
      holidays: [{ date: '2027-01-02', name: 'x', departments: ['ฝ่ายขาย'] }],
    }, '2027-01-01')
    expect(items.map(i => i.date)).toEqual(['2027-01-01', '2027-01-03'])
    expect(items[0]).toMatchObject({ kind: 'leave', title: 'สมชาย ใจดี ลาป่วย', tag: '⏳ รออนุมัติ', shared: true, ref: 'leave_requests:L1' })
    expect(summarize(items, '2027-01-01').today).toBe(0)
  })
})

import { traditionalCount, traditionalByDept, leaveTotals, daysLabel, weeklyOffLabel } from './leavePolicy.js'
import { parseLeaveRequest, myLeaveText, leaveNotice } from './leaveNotice.js'

describe('v1.0.3001 weekly off / half day / 13 days', () => {
  it('ไม่นับวันหยุดประจำสัปดาห์', () => {
    // 2027-01-03 = อาทิตย์
    const r = countLeaveDays('2027-01-02', '2027-01-04', [], 'ฝ่ายขาย', [0])
    expect(r.days).toBe(2); expect(r.skipped[0]).toMatchObject({ date: '2027-01-03', weekly: true })
    expect(leaveCalendarDays({ status: 'approved', from: '2027-01-02', to: '2027-01-04' }, [], '', [0])).toEqual(['2027-01-02', '2027-01-04'])
    expect(weeklyOffLabel([3, 0])).toBe('พ, อา')
  })
  it('LINE ลาครึ่งวัน', () => {
    expect(parseLeaveRequest('ขอลากิจ พรุ่งนี้ ครึ่งเช้า ไปธนาคาร', '2027-01-04')).toMatchObject({ type: 'personal', from: '2027-01-05', days: 0.5, half: 'am', reason: 'ไปธนาคาร' })
    expect(parseLeaveRequest('ขอลาป่วย วันนี้ ครึ่งวันบ่าย', '2027-01-04')).toMatchObject({ days: 0.5, half: 'pm' })
    expect(parseLeaveRequest('ขอลากิจ 05/01 ถึง 06/01 ครึ่งเช้า', '2027-01-04').days).toBe(2)
    expect(daysLabel({ days: 0.5, half: 'pm' })).toBe('0.5 วัน (ครึ่งบ่าย)')
    expect(leaveNotice({ type: 'sick', from: '2027-01-04', days: 0.5, half: 'am', staff: 'ก' }).title).toContain('0.5 วัน ครึ่งเช้า')
  })
  it('วันหยุดตามประเพณี 13 วันแยกฝ่าย', () => {
    const hs = [
      ...Array.from({ length: 12 }, (_, i) => ({ date: `2027-0${(i % 9) + 1}-1${i % 9}`, type: 'national' })),
      { date: '2027-11-11', type: 'company', departments: ['ฝ่ายขาย'] },
      { date: '2027-11-12', type: 'special' },
      { date: '2026-11-12', type: 'national' },
    ]
    const n = new Set(hs.slice(0, 12).map(h => h.date)).size
    expect(traditionalCount(hs, 2027, 'ฝ่ายขาย')).toBe(n + 1)
    expect(traditionalByDept(hs, 2027, ['ฝ่ายบริการ'])[0].n).toBe(n)
  })
  it('ข้อความวันลาของฉันใช้สิทธิ์จริง', () => {
    const t = myLeaveText([{ staff: 'ก ข', type: 'annual', status: 'approved', from: '2026-03-01', days: 1 }], ['ก ข'], '2026-12-24', { totals: leaveTotals({}, '2026-06-01', 2026) })
    expect(t).toContain('ลาพักร้อน: ยังไม่ครบ 1 ปี ได้สิทธิ์ตั้งแต่ 01/06/2570')
    expect(t).toContain('ลากิจ: ใช้ 0/3 วัน · เหลือ 3')
    expect(myLeaveText([{ staff: 'ก', type: 'sick', status: 'approved', from: '2026-03-01', days: 1 }], ['ก'], '2026-12-24')).toContain('ลาป่วย: ใช้ 1/30 วัน · เหลือ 29')
  })
})

import { annualCarry } from './leavePolicy.js'
describe('ยกพักร้อนข้ามปี (v1.0.3004)', () => {
  const leaves = [{ staff: 'เอ บี', type: 'annual', status: 'approved', from: '2026-03-02', to: '2026-03-03', days: 2 }]
  it('ไม่ได้ตั้ง = ไม่ยก', () => {
    expect(annualCarry({ leaves, names: ['เอ บี'], year: 2027, policy: {}, startDate: '2020-01-01' })).toBe(0)
  })
  it('ยกที่เหลือปีก่อนแต่ไม่เกินเพดาน และรวมในยอดปีนี้', () => {
    const policy = { annualCarryMax: 3 }
    expect(annualCarry({ leaves, names: ['เอ บี'], year: 2027, policy, startDate: '2020-01-01' })).toBe(3) // เหลือ 4 ยกได้ 3
    const b = leaveBalance({ name: 'เอ บี', leaves, year: 2027, policy, startDate: '2020-01-01' })
    expect(b.annual).toMatchObject({ total: 9, carry: 3, left: 9 })
    expect(leaveTotals(policy, '2020-01-01', 2027, { leaves, names: ['เอบี'] })).toMatchObject({ annual: 9, annualCarry: 3 })
  })
  it('ปีก่อนยังไม่ครบ 1 ปี = ไม่มีให้ยก', () => {
    expect(annualCarry({ leaves: [], names: ['เอ บี'], year: 2027, policy: { annualCarryMax: 5 }, startDate: '2026-06-01' })).toBe(0)
  })
  it('normalizePolicy เก็บ annualCarryMax 0..60', () => {
    expect(normalizePolicy({ annualCarryMax: 99 }).annualCarryMax).toBe(60)
    expect(normalizePolicy({ annualCarryMax: -2 }).annualCarryMax).toBe(0)
  })
})

import { afterRequestLine, leaveBalance as lb3047 } from './leavePolicy.js'
describe('afterRequestLine (v1.0.3047)', () => {
  const leaves = [
    { staff: 'สมชาย ใจดี', type: 'personal', from: '2027-02-01', to: '2027-02-02', days: 2, status: 'approved' },
    { staff: 'สมชาย ใจดี', type: 'personal', from: '2027-03-01', to: '2027-03-02', days: 2, status: 'pending' },
  ]
  it('shows left and warns when over the quota', () => {
    const b = lb3047({ name: 'สมชาย ใจดี', leaves, year: 2027 })
    const t = afterRequestLine('personal', b.personal)
    expect(t).toMatch(/^📊 /)
    expect(t).toMatch(/เกินสิทธิ์ 1 วัน/)
  })
  it('no warning inside the quota, nothing for unpaid', () => {
    const b = lb3047({ name: 'สมชาย ใจดี', leaves: leaves.slice(0, 1), year: 2027 })
    expect(afterRequestLine('personal', b.personal)).not.toMatch(/เกินสิทธิ์/)
    expect(afterRequestLine('unpaid', b.unpaid)).toBe('')
  })
})
