import { describe, it, expect } from 'vitest'
import { buildMorningReminder } from './daily-report.js'
describe('morning list shows follow-up time (v1.0.2000)', () => {
  it('timed follow-ups sorted and labelled', () => {
    const data = { customers: [], bookings: [], followups: [
      { status: 'pending', dueDate: '2026-12-07', time: '15:00', salesperson: 'บี', customerName: 'ช้า' },
      { status: 'pending', dueDate: '2026-12-07', time: '09:30', salesperson: 'บี', customerName: 'เช้า' },
      { status: 'pending', dueDate: '2026-12-07', salesperson: 'บี', customerName: 'ไม่มีเวลา' },
      { status: 'pending', dueDate: '2026-12-05', time: '08:00', salesperson: 'บี', customerName: 'เลย' },
    ] }
    const text = buildMorningReminder(data, { today: '2026-12-07' })
    expect(text).toContain('09:30 เช้า')
    expect(text).toContain('เลย ⚠️ เลยกำหนด')
    expect(text).not.toContain('08:00 เลย')
    const i = k => text.indexOf(k)
    expect(i('เลย ⚠️')).toBeLessThan(i('09:30 เช้า'))
    expect(i('09:30 เช้า')).toBeLessThan(i('15:00 ช้า'))
    expect(i('15:00 ช้า')).toBeLessThan(i('ไม่มีเวลา'))
  })
})

import { buildTomorrowText } from './daily-report.js'
describe('tomorrow list follow-up time (v1.0.2015)', () => {
  it('shows and sorts by time', () => {
    const t = buildTomorrowText({ followups: [
      { status: 'pending', dueDate: '2026-12-08', time: '15:00', salesperson: 'บี', customerName: 'บ่าย' },
      { status: 'pending', dueDate: '2026-12-08', time: '09:00', salesperson: 'บี', customerName: 'เช้า' }] }, 'บี', '2026-12-07')
    expect(t.indexOf('09:00 เช้า')).toBeGreaterThan(-1)
    expect(t.indexOf('09:00 เช้า')).toBeLessThan(t.indexOf('15:00 บ่าย'))
  })
})

describe('buildWeekText (v1.0.2027)', async () => {
  const { buildWeekText, parseLineCommand } = await import('./daily-report.js')
  const data = {
    followups: [
      { status: 'pending', dueDate: '2026-12-09', time: '14:00', salesperson: 'บี', customerName: 'วิภา' },
      { status: 'pending', dueDate: '2026-12-07', salesperson: 'บี', customerName: 'สมชาย' },
      { status: 'pending', dueDate: '2026-12-01', salesperson: 'บี', customerName: 'เก่า' },
      { status: 'pending', dueDate: '2026-12-20', salesperson: 'บี', customerName: 'ไกล' },
      { status: 'pending', dueDate: '2026-12-08', salesperson: 'เอ', customerName: 'คนอื่น' },
    ],
    testDrives: [{ date: '2026-12-09', time: '10:00', status: 'scheduled', staff: 'บี', customerName: 'มานี', model: 'S07' }],
    appointments: [], bookings: [{ deliveryDate: '2026-12-12', status: 'รอส่งมอบ', salesName: 'บี', custName: 'ปิติ', model: 'S05' }],
  }
  it('groups by day, sorted by time, only mine', () => {
    const r = buildWeekText(data, 'บี', '2026-12-07')
    expect(r).toContain('4 รายการ')
    expect(r.indexOf('10:00 มานี')).toBeLessThan(r.indexOf('14:00 วิภา'))
    expect(r).toContain('📍 วันนี้')
    expect(r).toContain('ส่งมอบ ปิติ')
    expect(r).not.toContain('คนอื่น')
    expect(r).not.toContain('ไกล')
    expect(r).toContain('เลยกำหนดอีก 1')
  })
  it('next week = Mon–Sun', () => {
    expect(buildWeekText(data, 'บี', '2026-12-07', 'nextweek')).toContain('ไกล') // 14–20 Dec
  })
  it('routes', () => {
    expect(parseLineCommand('นัดสัปดาห์นี้')).toEqual({ type: 'week', mode: 'week' })
    expect(parseLineCommand('สัปดาห์หน้ามีนัดอะไรบ้าง')).toEqual({ type: 'week', mode: 'nextweek' })
    expect(parseLineCommand('งานพรุ่งนี้').type).toBe('tomorrow')
  })
})

describe('fuNoteShort (v1.0.2045)', async () => {
  const { fuNoteShort } = await import('./daily-report.js')
  it('cleans', () => {
    expect(fuNoteShort('ตามผล: จะโอนจองพรุ่งนี้')).toBe('จะโอนจองพรุ่งนี้')
    expect(fuNoteShort('นัดผ่าน LINE')).toBe('')
    expect(fuNoteShort('')).toBe('')
    expect(fuNoteShort('x'.repeat(60)).length).toBe(41)
  })
})
