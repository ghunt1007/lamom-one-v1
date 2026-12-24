import { describe, it, expect } from 'vitest'
import { hrYearSummary } from './hrYear.js'
describe('hrYearSummary', () => {
  it('counts people, paid wages, OT and approved leave of the year', () => {
    const s = hrYearSummary({
      year: 2026,
      staff: [{ firstName: 'เอ', lastName: 'หนึ่ง', startDate: '2020-01-01' }, { firstName: 'บี', lastName: 'สอง', startDate: '2026-03-01' }, { firstName: 'ซี', lastName: 'สาม', startDate: '2025-01-01' }, { firstName: 'ดี', startDate: '2027-01-05' }, { firstName: 'ลบ', deleted: true }],
      offboarding: [{ name: 'ซี สาม', lastDay: '2026-06-30' }],
      payroll: [
        { month: '2026-01', status: 'paid', base: 20000, ot: 1000, allowance: 5000, bonus: 2000, deduction: 500, deductions: 0, ssf: 875 },
        { month: '2026-02', status: 'paid', base: 20000, allowance: 0, ssf: 875, deductions: 1000 },
        { month: '2026-03', status: 'pending', base: 20000 },
        { month: '2025-12', status: 'paid', base: 99999 },
      ],
      overtime: [{ date: '2026-05-01', hours: 3, status: 'approved' }, { date: '2026-05-02', hours: 2, status: 'pending' }],
      leaves: [{ type: 'sick', days: 2, from: '2026-04-01', to: '2026-04-02', status: 'approved' }, { type: 'annual', days: 3, from: '2026-12-30', to: '2027-01-01', status: 'approved' }, { type: 'sick', days: 9, from: '2026-01-01', status: 'rejected' }],
    })
    expect(s.headcount).toBe(2)
    expect(s.joined).toBe(1)
    expect(s.left).toBe(1)
    expect(s.wages).toBe(20000 + 1000 + 5000 + 20000 - 1000)
    expect(s.ssoEmployer).toBe(1750)
    expect(s.months).toBe(2)
    expect(s.otHours).toBe(3)
    expect(s.leave).toEqual({ sick: 2, annual: 3 })
  })
})
