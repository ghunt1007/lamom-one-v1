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
