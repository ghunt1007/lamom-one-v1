import { describe, it, expect } from 'vitest'
import { leaveWork, coverPatch, uncoverPatch } from './leaveWork.js'

const L = { staff: 'วิภา ใจดี', from: '2026-12-28', to: '2026-12-31' }, T = '2026-12-29'
describe('นัดที่ตกวันลา', () => {
  it('เฉพาะของคนลา ในช่วงลาที่ยังไม่ผ่าน และยังไม่จบ', () => {
    const d = {
      followups: [{ id: 1, salesperson: 'วิภา ใจดี', dueDate: '2026-12-30', status: 'pending', customerName: 'ก' }, { id: 2, salesperson: 'วิภา ใจดี', dueDate: '2026-12-28', status: 'pending' }, { id: 3, salesperson: 'กมล', dueDate: '2026-12-30', status: 'pending' }, { id: 4, salesperson: 'วิภา', dueDate: '2026-12-30', status: 'done' }],
      test_drives: [{ id: 5, staff: 'วิภา', date: '2026-12-29', time: '10:00', status: 'scheduled', custName: 'ข' }],
      bookings: [{ id: 6, salesName: 'วิภา ใจดี', deliveryDate: '2026-12-31', status: 'รอส่งมอบ', custName: 'ค' }],
    }
    expect(leaveWork(L, d, { today: T }).map(w => [w.id, w.fixed])).toEqual([[5, false], [1, false], [6, true]])
  })
  it('ฝากแล้วยังเห็นว่าฝากใคร และเอาคืนได้ชื่อเดิม', () => {
    const [w] = leaveWork(L, { appointments: [{ id: 1, salesperson: 'วิภา', date: '2026-12-30' }] }, { today: T })
    const p = coverPatch(w, 'กมล')
    expect(p).toEqual(['appointments', 1, { salesperson: 'กมล', coverFor: 'วิภา' }])
    const [c] = leaveWork(L, { appointments: [{ id: 1, date: '2026-12-30', ...p[2] }] }, { today: T })
    expect(c.by).toBe('กมล')
    expect(uncoverPatch(c)).toEqual(['appointments', 1, { salesperson: 'วิภา', coverFor: '' }])
  })
})
