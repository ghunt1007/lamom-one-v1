import { describe, it, expect } from 'vitest'
import { buildMonthlyFiling, dueDates } from './payrollFiling.js'

describe('buildMonthlyFiling', () => {
  const rows = [
    { id: 'a', name: 'เอ', base: 30000, ot: 1500, allowance: 5000, deduction: 1200, deductions: 1000, ssf: 875, loan: 500, status: 'paid', paidAt: '2026-12-28T09:00:00Z' },
    { id: 'b', name: 'บี', base: 12000, ot: 0, allowance: 0, deduction: 0, ssf: 600, status: 'paid', paidAt: '2026-12-28T09:00:00Z' },
    { id: 'c', name: 'ซี', base: 20000, status: 'pending' },
  ]
  const pii = { a: { nationalId: '1-1037-00000-00-1', bankName: 'กสิกรไทย', bankAccount: '123-4-56789-0' }, b: { nationalId: '12' } }
  const r = buildMonthlyFiling({ rows, pii, month: '2026-12' })
  it('นับเฉพาะที่จ่ายแล้ว', () => { expect(r.count).toBe(2); expect(r.pending).toBe(1) })
  it('ภ.ง.ด.1: เงินได้หักวันลาแล้ว', () => {
    expect(r.pnd1[0]).toMatchObject({ 'เลขประจำตัวผู้เสียภาษี': '1103700000001', 'เงินได้ที่จ่าย': 35500, 'ภาษีที่หัก': 1200, 'วันที่จ่าย': '28/12/2569' })
  })
  it('สปส.1-10: ค่าจ้างคิดเงินสมทบไม่เกินเพดาน นายจ้างสมทบเท่ากัน', () => {
    expect(r.sso[0]).toMatchObject({ 'ค่าจ้างที่จ่ายจริง': 29000, 'ค่าจ้างคิดเงินสมทบ': 17500, 'เงินสมทบลูกจ้าง': 875, 'เงินสมทบนายจ้าง': 875 })
    expect(r.totals.ssoTotal).toBe((875 + 600) * 2)
  })
  it('โอนเงิน = สุทธิหลังหักทุกอย่าง และบอกคนที่ข้อมูลไม่ครบ', () => {
    expect(r.bank[0]['ยอดโอน']).toBe(35500 - 1200 - 875 - 500)
    expect(r.missingId).toEqual(['บี'])
    expect(r.missingBank).toEqual(['บี'])
  })
  it('กำหนดยื่นเดือนถัดไป (ข้ามปี)', () => {
    expect(dueDates('2026-12')).toEqual({ pnd1: '07/01/2570', pnd1Online: '15/01/2570', sso: '15/01/2570', ewf: '15/01/2570' })
  })
})

describe('payroll journal', () => {
  it('debits equal credits incl. loan and reimbursement', async () => {
    const { buildMonthlyFiling } = await import('./payrollFiling.js')
    const f = buildMonthlyFiling({ month: '2026-12', rows: [
      { id: 'a', name: 'เอ', status: 'paid', base: 30000, ot: 1500, allowance: 5000, deductions: 1000, deduction: 700, ssf: 875, loan: 2000, reimburse: 450 },
      { id: 'b', name: 'บี', status: 'paid', base: 15000, ssf: 750 },
    ] })
    expect(f.balanced).toBe(true)
    const tot = f.journal[f.journal.length - 1]
    expect(tot['เดบิต']).toBe(35500 + 15000 + 1625 + 450)
  })
})
