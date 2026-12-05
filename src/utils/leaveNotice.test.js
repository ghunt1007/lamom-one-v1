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
