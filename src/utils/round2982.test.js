// (v1.0.2982) "ใครไฟแนนซ์ไม่ผ่าน" ต้องเห็นคนที่ยังไม่มีใบจองด้วย
import { describe, it, expect } from 'vitest'
import { failedAppsLines } from './financeQueue.js'
const today = '2026-12-24', app = (n, o = {}) => ({ id: 'a' + n, customerId: n, custName: n, bank: 'KBank', vehicle: 'S07', salesperson: 'วิภา', status: 'rejected', submittedDate: '2026-12-15', rejectedDate: '2026-12-20', ...o })
describe('v1.0.2982', () => {
  it('นับคนละครั้ง ไม่นับคนที่ยื่นที่อื่นอยู่/ผ่านแล้ว/มีใบจอง/เก่ากว่า 30 วัน', () => {
    const t = failedAppsLines([app('ก'), app('ก', { bank: 'TTB' }), app('ข'), app('ข', { status: 'submitted' }), app('ค'), app('ง', { rejectedDate: '2026-10-01', submittedDate: '2026-10-01' }), app('จ'), app('ฉ', { deleted: true })],
      [{ id: 'b', customerId: 'ค', bookingDate: '2026-12-19', status: 'จอง', finStatus: 'ผ่าน' }, { id: 'b2', customerId: 'จ', bookingDate: '2025-01-01', status: 'ส่งมอบแล้ว' }], { today })
    expect(t[0]).toContain('2 ราย')
    expect(t.filter(x => x.startsWith('•'))).toEqual(['• ก · S07 · KBank', '• จ · S07 · KBank'])
  })
  it('เซลส์เห็นเฉพาะของตัวเอง', () => expect(failedAppsLines([app('ก')], [], { today, mine: a => a.salesperson === 'บี' })).toEqual([]))
  it('ใบจองยังรอผลแบงก์เดิม = โชว์ · ยื่นแบงก์อื่นอยู่ = ไม่โชว์', () => {
    const b = { id: 'b', customerId: 'ก', bookingDate: '2026-12-19', status: 'จอง', finStatus: 'รอผล', financeCo: 'KBank' }
    expect(failedAppsLines([app('ก')], [b], { today }).length).toBe(3)
    expect(failedAppsLines([app('ก')], [{ ...b, financeCo: 'TTB' }], { today })).toEqual([])
  })
  it('ไม่มี → ไม่ต่อท้าย', () => expect(failedAppsLines([], [], { today })).toEqual([]))
})
