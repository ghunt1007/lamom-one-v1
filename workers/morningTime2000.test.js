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
