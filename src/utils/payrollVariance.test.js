import { describe, it, expect } from 'vitest'
import { payrollVariance, varianceWhy } from './payrollVariance.js'
const net = s => (+s.base || 0) + (+s.ot || 0) + (+s.allowance || 0) - (+s.deduction || 0) - (+s.deductions || 0) - (+s.loan || 0) - (+s.ssf || 0) + (+s.reimburse || 0)

describe('payrollVariance', () => {
  const prev = [
    { staffId: 'a', status: 'paid', base: 20000, ot: 0, allowance: 5000, deduction: 0, ssf: 875 },
    { staffId: 'b', status: 'paid', base: 15000, ot: 1000, allowance: 0, deduction: 0, ssf: 750 },
    { staffId: 'c', status: 'pending', base: 15000, allowance: 0, ssf: 750 },
  ]
  it('flags big changes with the reasons, ignores small, paid and no-history rows', () => {
    const rows = [
      { id: 'a', name: 'เอ', status: 'pending', base: 20000, ot: 0, allowance: 15000, deduction: 0, ssf: 875 },
      { id: 'b', name: 'บี', status: 'pending', base: 15000, ot: 1500, allowance: 0, deduction: 0, ssf: 750 },
      { id: 'c', name: 'ซี', status: 'pending', base: 30000, ssf: 875 },
      { id: 'd', name: 'ดี', status: 'paid', base: 99999 },
    ]
    const v = payrollVariance(rows, prev, net)
    expect(v.map(x => x.id)).toEqual(['a'])
    expect(v[0].diff).toBe(10000)
    expect(varianceWhy(v[0])).toBe('ค่าคอม/เบี้ยเลี้ยง/โบนัส +10,000')
  })
  it('drop from leave deduction and loan shows minus reasons', () => {
    const v = payrollVariance([{ id: 'b', name: 'บี', base: 15000, ot: 0, deductions: 3000, loan: 2000, ssf: 750 }], prev, net)
    expect(v[0].diff).toBe(-6000)
    expect(varianceWhy(v[0])).toBe('หักวันลา/อื่นๆ −3,000 · หักเงินกู้ −2,000 · OT −1,000')
  })
})
