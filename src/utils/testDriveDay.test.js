import { describe, it, expect } from 'vitest'
import { dayRows, driveClash } from './testDriveDay.js'
const D = '2026-12-29', d = (id, time, model, staff, x = {}) => ({ id, date: D, time, model, staff, status: 'scheduled', ...x })
describe('ตารางทดลองขับรายวัน', () => {
  it('ไม่ทำนัดหาย: เวลานอกชั่วโมงเต็ม นัดพร้อมกันหลายคน และนัดที่ไม่มีเวลา', () => {
    const rows = dayRows([d('a', '10:15', 'S07', 'ก'), d('b', '10:00', 'L07', 'ข'), d('c', '19:30', 'S07', 'ก'), d('e', '', 'S07', 'ก'), d('x', '10:00', 'S07', 'ก', { deleted: true })], D)
    expect(rows.find(r => r.time === '10:00').list.map(t => t.id)).toEqual(['b', 'a'])
    expect(rows.find(r => r.time === '19:00').list).toHaveLength(1)
    expect(rows.at(-1)).toMatchObject({ time: '' }); expect(rows).toHaveLength(11)
  })
  it('ซ้อนเมื่อรุ่นเดียวกันหรือเซลส์คนเดียวกันในเวลาที่ทับกัน', () => {
    const list = [d('a', '10:00', 'DEEPAL S07', 'ก')]
    expect(driveClash(list, { date: D, time: '10:20', model: 'Deepal S07', staff: 'ข' })?.same).toBe('car')
    expect(driveClash(list, { date: D, time: '10:00', model: 'L07', staff: 'ก' })?.same).toBe('staff')
    expect(driveClash(list, { date: D, time: '10:00', model: 'L07', staff: 'ข' })).toBe(null)
    expect(driveClash(list, { date: D, time: '10:30', model: 'Deepal S07', staff: 'ก' })).toBe(null)
    expect(driveClash([{ ...list[0], status: 'cancelled' }], { date: D, time: '10:00', model: 'Deepal S07' })).toBe(null)
  })
})
