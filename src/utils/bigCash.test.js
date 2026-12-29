import { describe, it, expect } from 'vitest'
import { mustReport, cashReportEvent } from './bigCash.js'

describe('รับเงินสดก้อนใหญ่', () => {
  it('นับเฉพาะเงินสดตั้งแต่ 2 ล้านบาท', () => expect([mustReport('cash', 2e6), mustReport('cash', 1999999), mustReport('transfer', 3e6)]).toEqual([true, false, false]))
  it('กำหนดส่งสิ้นเดือนถัดไป ข้ามปีได้', () => {
    const e = cashReportEvent({ customer: 'ก', amount: 2100000 }, '2026-12-29')
    expect([e.dueDate, cashReportEvent({ amount: 2e6 }, '2027-01-31').dueDate]).toEqual(['2027-01-31', '2027-02-28'])
    expect(e.desc).toContain('2,100,000 บาท วันที่ 29/12/2569')
  })
})
