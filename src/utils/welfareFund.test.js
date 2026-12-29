import { describe, it, expect } from 'vitest'
import { ewfEmployee, ewfOn, ewfRate } from './welfareFund.js'
import { buildMonthlyFiling } from './payrollFiling.js'
import { normPayroll, netOf } from './payrollRecord.js'
import { payrollOpexEntries } from './opex.js'
import { payrollAnswer } from './opsQuestions.js'
import { upcomingDeadlines } from './taxDeadlines.js'
import { monthCloseChecks } from './monthCloseChecks.js'

describe('กองทุนสงเคราะห์ลูกจ้าง', () => {
  it('อัตราตามเดือน ไม่มีเพดาน เริ่ม ม.ค. 2570', () => {
    expect(ewfEmployee(20000, '2026-12')).toBe(0)
    expect(ewfEmployee(20000, '2027-01')).toBe(50)
    expect(ewfEmployee(15000, '2027-01')).toBe(37.5)
    expect(ewfEmployee(100000, '2031-12')).toBe(250)
    expect(ewfRate('2032-01')).toBe(0.005)
  })
  it('เปิดเองเมื่อมี 10 คนขึ้นไป เจ้าของสั่งเปิดหรือปิดได้', () => {
    expect([ewfOn('', 9, '2027-01'), ewfOn('', 10, '2027-01'), ewfOn('off', 30, '2027-01'), ewfOn('on', 3, '2027-01'), ewfOn('on', 30, '2026-12')]).toEqual([false, true, false, true, false])
  })
  const r = { id: 's1', name: 'ก', staffName: 'ก', month: '2027-01', base: 15000, ot: 0, allowance: 0, deduction: 0, deductions: 0, ssf: 750, ewf: 37.5, status: 'paid', paidAt: '2027-01-25' }
  it('ไฟล์ยื่น บัญชีสมดุล ยอดโอน ต้นทุนร้าน และคำตอบ ใช้ยอดเดียวกัน', () => {
    const f = buildMonthlyFiling({ rows: [r, { ...r, id: 's2', name: 'ข', ewf: 0 }], month: '2027-01' })
    expect(f.ewf).toHaveLength(1)
    expect(f.totals.ewfTotal).toBe(75)
    expect(f.balanced).toBe(true)
    expect(f.bank[0]['ยอดโอน']).toBe(14212.5)
    expect(netOf(normPayroll(r))).toBe(14212.5)
    expect(payrollOpexEntries([r])[0].amt).toBe(15787.5)
    expect(payrollAnswer([r], { month: '2027-01' }).text).toContain('14,213')
  })
  it('กำหนดส่งและปิดเดือนมีเฉพาะเดือนที่ต้องส่ง', () => {
    expect(upcomingDeadlines('2027-01-05', 20).some(x => x.key.startsWith('ewf'))).toBe(false)
    expect(upcomingDeadlines('2027-02-05', 20).find(x => x.key === 'ewf-2027-01').date).toBe('2027-02-15')
    expect(monthCloseChecks({ month: '2027-01', payroll: [r] }).items.some(x => x.key === 'ewf')).toBe(true)
    expect(monthCloseChecks({ month: '2027-01', payroll: [{ ...r, ewf: 0 }] }).items.some(x => x.key === 'ewf')).toBe(false)
  })
})
