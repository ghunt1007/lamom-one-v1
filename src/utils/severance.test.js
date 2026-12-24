import { describe, it, expect } from 'vitest'
import { severanceDays, exitPay, tenureDays, tenureLabel } from './severance.js'

describe('severanceDays ม.118', () => {
  it.each([[119, 0], [120, 30], [364, 30], [365, 90], [3 * 365, 180], [6 * 365, 240], [10 * 365, 300], [20 * 365, 400]])('%i วัน → %i', (d, n) => expect(severanceDays(d)).toBe(n))
})

describe('exitPay', () => {
  const leaves = [{ staff: 'เอ บี', type: 'annual', status: 'approved', from: '2026-03-02', to: '2026-03-03', days: 2 }]
  it('ลาออกเอง: ไม่มีค่าชดเชย ไม่มีวันยกมา = 0', () => {
    const r = exitPay({ exitType: 'resign', startDate: '2020-01-01', lastDay: '2026-06-30', salary: 30000, name: 'เอ บี', leaves })
    expect(r).toMatchObject({ sevDays: 0, severance: 0, leaveDays: 0, total: 0 })
  })
  it('เลิกจ้าง 6 ปีขึ้นไป: 240 วัน + พักร้อนตามส่วน', () => {
    const r = exitPay({ exitType: 'layoff', startDate: '2020-01-01', lastDay: '2026-06-30', salary: 30000, name: 'เอ บี', leaves })
    expect(r.sevDays).toBe(240)
    expect(r.severance).toBe(240000)
    expect(r.leaveDays).toBe(1) // 6 × 181/365 = 2.97 − ใช้ไป 2
    expect(r.noticeNote).toBe(true)
  })
  it('ลาออก แต่มีวันพักร้อนยกมาที่ยังไม่ใช้ → จ่ายส่วนที่ยกมา', () => {
    const r = exitPay({ exitType: 'resign', startDate: '2020-01-01', lastDay: '2027-02-10', salary: 30000, name: 'เอ บี', leaves, policy: { annualCarryMax: 5 } })
    expect(r.leaveDays).toBe(4) // ปี 2026 เหลือ 4 ยกมา
    expect(r.leavePay).toBe(4000)
  })
  it('อายุงาน', () => {
    expect(tenureDays('2026-01-01', '2026-01-31')).toBe(31)
    expect(tenureLabel(tenureDays('2020-01-01', '2026-06-30'))).toBe('6 ปี 6 เดือน')
  })
})
