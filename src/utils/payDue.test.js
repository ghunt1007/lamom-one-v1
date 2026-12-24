import { describe, it, expect } from 'vitest'
import { payDateOf, payrollDue, payDueText } from './payDue.js'

const staff = [{ id: 'a', firstName: 'เอ' }, { id: 'b', firstName: 'บี' }, { id: 'c', firstName: 'ซี', status: 'inactive' }, { id: 'd', firstName: 'ดี', startDate: '2027-01-05' }]
describe('payDue', () => {
  it('pay date: last day or clipped day', () => {
    expect(payDateOf('2026-02', 'last')).toBe('2026-02-28')
    expect(payDateOf('2026-02', 30)).toBe('2026-02-28')
    expect(payDateOf('2026-12', 25)).toBe('2026-12-25')
    expect(payDateOf('2026-12')).toBe('2026-12-31')
  })
  it('warns 3 days before, skips inactive / not started / paid', () => {
    const x = payrollDue({ staff, records: [{ staffId: 'a', month: '2026-12', status: 'paid' }], today: '2026-12-28' })
    expect(x).toEqual({ month: '2026-12', date: '2026-12-31', daysLeft: 3, unpaid: ['บี'] })
    expect(payDueText(x)).toContain('ยังไม่กดจ่าย 1 คน')
    expect(payrollDue({ staff, records: [], today: '2026-12-27' })).toBeNull()
  })
  it('keeps nagging previous month up to 7 days late', () => {
    const x = payrollDue({ staff, records: [], today: '2027-01-03' })
    expect(x.month).toBe('2026-12'); expect(x.daysLeft).toBe(-3)
    expect(payDueText(x)).toContain('ดอกเบี้ย 15%')
    expect(payrollDue({ staff, records: [], today: '2027-01-09' })).toBeNull()
  })
  it('all paid or no salary → nothing', () => {
    const rec = ['a', 'b'].map(id => ({ staffId: id, month: '2026-12', status: 'paid' }))
    expect(payrollDue({ staff, records: rec, today: '2026-12-30' })).toBeNull()
    expect(payrollDue({ staff, records: [], salaries: { a: 0, b: 0 }, today: '2026-12-30' })).toBeNull()
  })
})
