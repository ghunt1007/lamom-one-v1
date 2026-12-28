import { describe, it, expect } from 'vitest'

import { payrollOpexEntries, PAYROLL_LABEL } from './opex.js'
import { moneyMonthAnswer } from './opsQuestions.js'
describe('payrollOpexEntries (v1.0.3060)', () => {
  it('paid payroll rows → monthly cost (wages + employer SSO, tax not a cost)', () => {
    const e = payrollOpexEntries([
      { month: '2026-12', status: 'paid', base: 20000, ot: 1000, allowance: 5000, deduction: 800, deductions: 500, ssf: 875 },
      { month: '2026-12', status: 'pending', base: 99999 },
      { month: '2026-11', status: 'paid', name: 'old', base: 15000, commission: 2000, bonus: 1000, tax: 100, sso: 750 },
    ])
    expect(e).toEqual([
      { month: '2026-12', date: '2026-12-31', cat: 'payroll', label: PAYROLL_LABEL, amt: 20000 + 1000 + 5000 - 500 + 875, who: '' },
      { month: '2026-11', date: '2026-11-30', cat: 'payroll', label: PAYROLL_LABEL, amt: 15000 + 2000 + 1000 + 750, who: '' },
    ])
  })
  it('profit answer says payroll is included only when it is', () => {
    const opex = payrollOpexEntries([{ month: '2026-12', status: 'paid', base: 20000, ssf: 875 }])
    const t = moneyMonthAnswer({ sales: [{ date: '2026-12-05', salePrice: 1000000, cost: 900000 }], opex, today: '2026-12-25', kind: 'profit', saleCost: x => x.cost }).text
    expect(t).toMatch(/ค่าใช้จ่าย \(เบิก \+ เงินเดือน\) ฿20,875/)
    expect(t).not.toMatch(/ยังไม่รวมเงินเดือน/)
    const t2 = moneyMonthAnswer({ sales: [{ date: '2026-12-05', salePrice: 1000000, cost: 900000 }], opex: [], today: '2026-12-25', kind: 'profit', saleCost: x => x.cost }).text
    expect(t2).toMatch(/ยังไม่รวมเงินเดือน/)
  })
})
