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
