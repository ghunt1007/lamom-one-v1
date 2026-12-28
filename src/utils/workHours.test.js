import { describe, it, expect } from 'vitest'
import { normHours, shiftTime, shiftOf, lateMinutes, statusOf, checkHours } from './workHours.js'
import { lateAnswer } from './opsQuestions.js'
const H = normHours({ day: { start: '8:30', end: '17:30' }, morning: { start: '06:00', end: '' }, grace: 10 })
describe('เวลาทำงานของร้าน', () => {
  it('ยังไม่ตั้ง = ไม่มีเวลา และไม่ตัดสินว่าสาย', () => {
    const h = normHours(null)
    expect(shiftTime(h, 'day')).toBe(''); expect(lateMinutes(h, 'day', '11:00')).toBe(null); expect(statusOf(h, 'day', '11:00')).toBe('present')
    expect(lateMinutes(H, 'morning', '09:00')).toBe(null)
  })
  it('สายเมื่อเกินเวลาผ่อนผัน', () => {
    expect(shiftTime(H, 'day')).toBe('08:30-17:30')
    expect(lateMinutes(H, 'day', '08:40')).toBe(0); expect(lateMinutes(H, 'day', '08:41')).toBe(11)
    expect(statusOf(H, 'day', '08:41')).toBe('late'); expect(statusOf(H, 'day', '13:00', { half: true })).toBe('present'); expect(statusOf(H, 'off', '10:00')).toBe('present')
  })
  it('กะที่จัดไว้มาก่อนวันหยุด', () => {
    const s = { realDept: 'ขาย', weeklyOff: [0] }
    expect(shiftOf(s, '2026-12-27')).toBe('off'); expect(shiftOf(s, '2026-12-28')).toBe('day'); expect(shiftOf(s, '2026-12-27', { assigned: 'afternoon' })).toBe('afternoon')
    expect(shiftOf({ realDept: 'ขาย', weeklyOff: [] }, '2026-12-27')).toBe('day')
  })
  it('ตรวจฟอร์ม', () => {
    expect(checkHours({}).bad).toMatch('ปกติ'); expect(checkHours({ day: { start: '09:00', end: '08:00' } }).bad).toMatch('หลัง')
    expect(checkHours({ day: { start: '09:00', end: '18:00' }, morning: { start: '07:00' } }).bad).toMatch('เช้า')
    expect(checkHours({ grace: '15', day: { start: '09:00', end: '18:00' } }).data).toEqual({ grace: 15, day: { start: '09:00', end: '18:00' }, morning: null, afternoon: null })
  })
  it('คนที่หยุดประจำสัปดาห์วันนี้ไม่อยู่ในรายชื่อยังไม่ลงเวลา', () => {
    const t = lateAnswer([], [{ id: 'a', firstName: 'หยุด', weeklyOff: [1] }, { id: 'b', firstName: 'ทำงาน' }], [], { today: '2026-12-28' }).text
    expect(t).toContain('ยังไม่ลงเวลา 1 คน'); expect(t).not.toContain('• หยุด')
  })
})
