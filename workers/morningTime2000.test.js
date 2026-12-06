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
