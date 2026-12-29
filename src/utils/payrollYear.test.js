import { describe, it, expect } from 'vitest'
import { payrollYearSummary, payrollYearDefault, yearSalaryCert, buildPnd1Kor } from './payrollYear.js'

describe('payrollYearSummary', () => {
  const recs = [
    { staffId: 'a', staffName: 'กมล', month: '2026-01', base: 20000, ot: 1000, allowance: 5000, deduction: 300, ssf: 750, status: 'paid' },
    { staffId: 'a', staffName: 'กมล', month: '2026-02', base: 20000, ot: 0, allowance: 0, deduction: 200, ssf: 750, status: 'paid' },
    { staffId: 'a', staffName: 'กมล', month: '2026-03', base: 20000, status: 'pending' },
    { staffId: 'b', staffName: 'วิภา', month: '2026-02', base: 15000, ssf: 750, status: 'paid' },
    { staffId: 'b', staffName: 'วิภา', month: '2025-12', base: 15000, ssf: 750, status: 'paid' },
  ]
  it('sums paid records of that year per person', () => {
    const r = payrollYearSummary(recs, 2026)
    expect(r.rows.map(x => x.name)).toEqual(['กมล', 'วิภา'])
    expect(r.rows[0]).toMatchObject({ income: 46000, tax: 500, ssf: 1500, ewf: 0, net: 44000, months: ['2026-01', '2026-02'] })
    expect(r.rows[1]).toMatchObject({ income: 15000, months: ['2026-02'] })
    expect(r.total).toEqual({ income: 61000, tax: 500, ssf: 2250, ewf: 0, net: 58250 })
    expect(r.unpaid).toBe(1)
  })
  it('empty when nothing recorded', () => {
    expect(payrollYearSummary([], 2027)).toEqual({ rows: [], total: { income: 0, tax: 0, ssf: 0, ewf: 0, net: 0 }, unpaid: 0 })
  })
  it('default year: Jan–Feb → last year', () => {
    expect(payrollYearDefault('2027-01-05')).toBe(2026)
    expect(payrollYearDefault('2027-02-28')).toBe(2026)
    expect(payrollYearDefault('2027-03-01')).toBe(2027)
    expect(payrollYearDefault('2026-12-20')).toBe(2026)
  })
})

describe('yearSalaryCert (v1.0.3010)', () => {
  const row = { staffId: 's1', name: 'วิภา ทดสอบ', months: ['2026-01', '2026-02'], income: 36000, tax: 120, ssf: 1500 }
  it('builds a yearly 40(1) certificate from the year row and staff_pii', () => {
    const c = yearSalaryCert(row, 2026, { nationalId: '1-2345-67890-12-3', address: 'บางบัวทอง' })
    expect(c).toMatchObject({ yearKey: 's1-2026', payeeName: 'วิภา ทดสอบ', payeeTaxId: '1234567890123', payeeAddress: 'บางบัวทอง', incomeType: 'salary', year: 2026, paymentDate: '2026-12-31', amountPaid: 36000, taxWithheld: 120, sso: 1500, taxRate: null, months: 2, certNo: '' })
  })
  it('keeps the number and id of a certificate issued before', () => {
    const c = yearSalaryCert(row, 2026, null, { id: 'x9', certNo: 'WHT-2026-0007' })
    expect(c.id).toBe('x9'); expect(c.certNo).toBe('WHT-2026-0007'); expect(c.payeeTaxId).toBe('')
  })
})

describe('buildPnd1Kor', () => {
  it('lists yearly income per person, flags missing ids, due end of Feb next year', () => {
    const r = buildPnd1Kor([{ staffId: 'a', name: 'เอ', income: 300000, tax: 1200 }, { staffId: 'b', name: 'บี', income: 120000, tax: 0 }, { staffId: 'c', name: 'ซี', income: 0, tax: 0 }], { a: { nationalId: '1-2345-67890-12-3', address: 'กทม' } }, 2026)
    expect(r.list).toHaveLength(2)
    expect(r.list[0]['เลขประจำตัวผู้เสียภาษี']).toBe('1234567890123')
    expect(r.missingId).toEqual(['บี'])
    expect(r.totals).toEqual({ income: 420000, tax: 1200 })
    expect(r.due).toBe('28/02/2570')
    expect(buildPnd1Kor([], {}, 2027).due).toBe('29/02/2571')
  })
})

describe('buildKt20', () => {
  it('lists actual yearly wages', async () => {
    const { buildKt20 } = await import('./payrollYear.js')
    const r = buildKt20([{ name: 'เอ', income: 300000, months: Array(12) }, { name: 'บี', income: 120000, months: Array(6) }, { name: 'ซี', income: 0 }])
    expect(r.list).toHaveLength(2)
    expect(r.list[0]['จำนวนเดือน']).toBe(12)
    expect(r.totals).toEqual({ wage: 420000 })
  })
})
