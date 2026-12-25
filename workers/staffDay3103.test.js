import { describe, it, expect } from 'vitest'
import { staffDayLine } from './daily-report.js'
describe('staffDayLine (v1.0.3103)', () => {
  it('birthdays + anniversaries today, active only', () => {
    const staff = [{ firstName: 'วิภา', birthDate: '1995-12-25' }, { nickname: 'กมล', startDate: '2020-12-25' }, { firstName: 'ใหม่', startDate: '2026-12-25' }, { firstName: 'อดีต', birthDate: '1990-12-25', status: 'inactive' }]
    const t = staffDayLine(staff, '2026-12-25')
    expect(t).toContain('🎂 วันเกิด วิภา'); expect(t).toContain('กมล ครบ 6 ปี'); expect(t).not.toContain('ใหม่'); expect(t).not.toContain('อดีต')
    expect(staffDayLine(staff, '2026-12-24')).toBe('')
  })
})
