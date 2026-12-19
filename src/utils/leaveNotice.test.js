import { describe, it, expect } from 'vitest'
import { leaveNotice } from './leaveNotice.js'
describe('v1.0.1784 แจ้งเตือนคำขอลา', () => {
  const l = { staff: 'สมหญิง ใจดี', type: 'sick', from: '2026-12-07', to: '2026-12-08', days: 2, reason: 'ไข้', byUid: 'u9' }
  it('ยื่นลา → HR + ผู้จัดการ', () => {
    const m = leaveNotice({ ...l, status: 'pending' })
    expect(m.title).toBe('🏖 ขอลาป่วย 07/12/2026–08/12/2026 (2 วัน): สมหญิง ใจดี')
    expect(m.roles).toEqual(['hr', 'manager'])
  })
  it('อนุมัติ → พนักงาน', () => {
    const m = leaveNotice({ ...l, from: '2026-12-07', to: '2026-12-07', days: 1, status: 'approved', approvedBy: 'บอส' })
    expect(m.title).toBe('✅ อนุมัติลาป่วย 07/12/2026 (1 วัน): สมหญิง ใจดี')
    expect(m.names).toEqual(['สมหญิง ใจดี']); expect(m.uids).toEqual(['u9'])
    expect(leaveNotice({ ...l, status: 'rejected' }).title.startsWith('❌ ไม่อนุมัติ')).toBe(true)
  })
})

import { requestNotice } from './leaveNotice.js'
describe('v1.0.1785 requestNotice', () => {
  it('ยื่น/ผล', () => {
    expect(requestNotice({ what: 'เบิกเงิน ฿5,000', staff: 'เอ' })).toMatchObject({ roles: ['hr', 'manager'], title: '📝 ขอเบิกเงิน ฿5,000: เอ' })
    expect(requestNotice({ what: ' OT 2 ชม.', staff: 'เอ', status: 'approved' })).toMatchObject({ names: ['เอ'], title: '✅ อนุมัติ OT 2 ชม.: เอ' })
  })
})

import { pendingLeaveText } from './leaveNotice.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('v1.0.1792 อนุมัติใบลาจาก LINE', () => {
  it('list + parse', () => {
    const t = pendingLeaveText([{ id: 'Qw9ertY', staff: 'เอ', type: 'personal', from: '2026-12-08', to: '2026-12-08', days: 1, status: 'pending' }, { id: 'x', status: 'approved' }])
    expect(t).toBe('🏖 ใบลารออนุมัติ 1 รายการ\n• เอ · ลากิจ 08/12/2026 (1 วัน)\n   ↳ ตอบ: อนุมัติ qw9er / ไม่อนุมัติ qw9er')
    expect(parseLineCommand('อนุมัติลา qw9er')).toEqual({ type: 'discdecide', ok: true, code: 'qw9er' })
  })
})

describe('requestNotice type/roles (v1.0.1801)', () => {
  it('finance requests go to finance roles, results to requester', () => {
    const a = requestNotice({ type: 'finance', roles: ['finance', 'manager'], what: 'คืนเงิน 5,000', staff: 'เอ', link: '/finance/refund' })
    expect(a.type).toBe('finance'); expect(a.roles).toEqual(['finance', 'manager'])
    const b = requestNotice({ type: 'finance', what: 'คืนเงิน', staff: 'เอ', status: 'approved', byUid: 'u1' })
    expect(b.roles).toEqual([]); expect(b.uids).toEqual(['u1']); expect(b.names).toEqual(['เอ'])
    expect(requestNotice({ what: 'OT' }).roles).toEqual(['hr', 'manager'])
  })
})

import { parseLeaveRequest } from './leaveNotice.js'
describe('parseLeaveRequest (v1.0.1822)', () => {
  const T = '2026-12-06'
  it('parses LINE leave requests', () => {
    expect(parseLeaveRequest('ขอลาป่วย วันนี้ ไม่สบาย', T)).toEqual({ type: 'sick', from: T, to: T, days: 1, reason: 'ไม่สบาย' })
    expect(parseLeaveRequest('ขอลากิจ พรุ่งนี้', T)).toEqual({ type: 'personal', from: '2026-12-07', to: '2026-12-07', days: 1, reason: 'แจ้งทาง LINE' })
    expect(parseLeaveRequest('ขอลาพักร้อน 20/12 ถึง 22/12 เที่ยว', T)).toMatchObject({ type: 'annual', from: '2026-12-20', to: '2026-12-22', days: 3 })
    expect(parseLeaveRequest('ขอลา 5/1/2570', T)).toMatchObject({ from: '2027-01-05' })
    expect(parseLeaveRequest('ขอลา 5/1', T)).toMatchObject({ from: '2027-01-05' })
    expect(parseLeaveRequest('ขอลา 22/12 ถึง 20/12', T)).toBe(null)
    expect(parseLeaveRequest('ขออนุมัติลา', T)).toBe(null)
  })
})

import { isMyLeaveQuestion, myLeaveText } from './leaveNotice.js'
describe('myLeaveText (v1.0.1823)', () => {
  it('detects questions', () => {
    for (const q of ['ใบลาของฉัน', 'ฉันลาไปกี่วันแล้ว', 'เหลือวันลากี่วัน', 'สิทธิ์ลาเหลือเท่าไหร่', 'ใบลาที่ขอไปอนุมัติยัง', 'วันลาเหลือกี่วัน']) expect(isMyLeaveQuestion(q), q).toBe(true)
    for (const q of ['ใครลาวันนี้', 'ขอลาป่วย วันนี้', 'ใบลารออนุมัติ']) expect(isMyLeaveQuestion(q), q).toBe(false)
  })
  it('summarises this year', () => {
    const rows = [
      { staff: 'สมชาย ใจดี', type: 'sick', from: '2026-03-01', to: '2026-03-02', days: 2, status: 'approved' },
      { staff: 'สมชาย ใจดี', type: 'annual', from: '2026-12-20', to: '2026-12-22', days: 3, status: 'approved' },
      { staff: 'ชาย', type: 'personal', from: '2026-12-10', to: '2026-12-10', days: 1, status: 'pending' },
      { staff: 'สมชาย ใจดี', type: 'sick', from: '2025-03-01', days: 5, status: 'approved' },
      { staff: 'คนอื่น', type: 'sick', from: '2026-03-01', days: 9, status: 'approved' },
    ]
    const t = myLeaveText(rows, ['ชาย', 'สมชาย ใจดี'], '2026-12-06')
    expect(t).toContain('ลาป่วย: ใช้ 2/30 วัน · เหลือ 28')
    expect(t).toContain('ลาพักร้อน: ใช้ 3/10 วัน · เหลือ 7')
    expect(t).toContain('รออนุมัติ 1')
    expect(t).toContain('20/12/2026–22/12/2026')
    expect(myLeaveText(rows, [], '2026-12-06')).toBe('')
  })
})

import { parseOtRequest } from './leaveNotice.js'
describe('parseOtRequest (v1.0.1824)', () => {
  const T = '2026-12-06'
  it('parses', () => {
    expect(parseOtRequest('ขอ OT วันนี้ 2 ชม. เคลียร์งานส่งรถ', T)).toEqual({ date: T, hours: 2, reason: 'เคลียร์งานส่งรถ' })
    expect(parseOtRequest('ขอโอที พรุ่งนี้ 3 ชั่วโมง', T)).toEqual({ date: '2026-12-07', hours: 3, reason: 'แจ้งทาง LINE' })
    expect(parseOtRequest('ขอ OT 1.5 ชม', T)).toMatchObject({ date: T, hours: 1.5 })
    expect(parseOtRequest('ขอot เมื่อวาน 2ชม', T)).toMatchObject({ date: '2026-12-05', hours: 2 })
    expect(parseOtRequest('ขอ OT 10/12 4 ชม', T)).toMatchObject({ date: '2026-12-10', hours: 4 })
    expect(parseOtRequest('ขอ OT 12 ชม', T)).toBe(null)
    expect(parseOtRequest('ขอ OT 1.3 ชม', T)).toBe(null)
    expect(parseOtRequest('OT รออนุมัติ', T)).toBe(null)
  })
})

import { parseClaimRequest } from './leaveNotice.js'
describe('parseClaimRequest (v1.0.1827)', () => {
  it('parses', () => {
    expect(parseClaimRequest('ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า')).toEqual({ cat: 'fuel', amount: 500, desc: 'ค่าน้ำมัน ไปส่งรถลูกค้า' })
    expect(parseClaimRequest('ขอเบิก ค่าอาหาร 350 บาท')).toMatchObject({ cat: 'meals', amount: 350 })
    expect(parseClaimRequest('ขอเบิก 200 ค่าจอดรถ')).toMatchObject({ cat: 'transport', amount: 200, desc: 'ค่าจอดรถ' })
    expect(parseClaimRequest('ขอเบิกค่าทางด่วน 1,250')).toMatchObject({ cat: 'transport', amount: 1250 })
    expect(parseClaimRequest('ขอเบิกค่าป้ายโฆษณา 900')).toMatchObject({ cat: 'other', amount: 900 })
    expect(parseClaimRequest('ขอเบิกเงินล่วงหน้า 5000')).toBe(null)
    expect(parseClaimRequest('ขอเบิกค่าน้ำมัน 50000')).toBe(null)
    expect(parseClaimRequest('ขอเบิก')).toBe(null)
  })
})

import { onLeaveToday } from './leaveNotice.js'
describe('onLeaveToday (v1.0.1830)', () => {
  it('lists people off today', () => {
    const r = onLeaveToday([
      { staff: 'เอ', type: 'sick', from: '2026-12-06', to: '2026-12-06', status: 'approved' },
      { staff: 'บี', type: 'annual', from: '2026-12-05', to: '2026-12-08', status: 'pending' },
      { staff: 'ซี', type: 'annual', from: '2026-12-07', to: '2026-12-08', status: 'approved' },
      { staff: 'ดี', type: 'sick', from: '2026-12-06', status: 'rejected' },
      { staff: 'เอ', type: 'personal', from: '2026-12-06', status: 'pending' },
    ], '2026-12-06')
    expect(r).toEqual([{ staff: 'เอ', label: 'ลาป่วย', pending: false }, { staff: 'บี', label: 'ลาพักร้อน', pending: true }])
  })
})

import { leaveDaysInYear as ldy, myLeaveText as mlt } from './leaveNotice.js'
describe('v1.0.2446 leave days split by year', () => {
  it('same-year leave = its days; other year = 0', () => {
    expect(ldy({ from: '2026-12-10', to: '2026-12-11', days: 2 }, 2026)).toBe(2)
    expect(ldy({ from: '2026-12-10', to: '2026-12-11', days: 2 }, 2027)).toBe(0)
  })
  it('a leave over New Year splits days between the years and sums to the days filed', () => {
    const l = { from: '2026-12-30', to: '2027-01-02', days: 4 }
    expect([ldy(l, 2026), ldy(l, 2027)]).toEqual([2, 2])
    const w = { from: '2026-12-30', to: '2027-01-02', days: 3 } // หักวันหยุด 1 วัน
    expect(ldy(w, 2026) + ldy(w, 2027)).toBe(3)
  })
  it('bad dates → 0, missing to = one day', () => {
    expect(ldy({ from: '' }, 2026)).toBe(0)
    expect(ldy({ from: '2027-01-05', days: 1 }, 2027)).toBe(1)
  })
  it('"ใบลาของฉัน" in January counts the New Year part of a leave filed in December', () => {
    const t = mlt([{ staff: 'วิภา', type: 'annual', status: 'approved', from: '2026-12-31', to: '2027-01-02', days: 3 }], ['วิภา'], '2027-01-05')
    expect(t).toContain('ปี 2027')
    expect(t).toContain('ลาพักร้อน: ใช้ 2/10')
  })
})
