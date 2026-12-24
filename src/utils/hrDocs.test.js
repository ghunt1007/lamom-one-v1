import { describe, it, expect } from 'vitest'
import { employmentCertBody, employmentCertTitle } from './hrDocs.js'

describe('employment certificate (v1.0.3022)', () => {
  const staff = { firstName: 'วิภา', lastName: 'ทดสอบ', position: 'ที่ปรึกษาการขาย', dept: 'ฝ่ายขาย', startDate: '2024-06-01', nationalId: '1234567890123' }
  it('current employee with salary', () => {
    const h = employmentCertBody({ org: { name: 'บริษัท ทดสอบ จำกัด' }, staff, withSalary: true, salary: 18000, bahtText: () => 'หนึ่งหมื่นแปดพันบาทถ้วน', purpose: 'ยื่นขอสินเชื่อ', today: '2026-12-25' })
    expect(h).toContain('บริษัท ทดสอบ จำกัด ขอรับรองว่า <b>วิภา ทดสอบ</b> เลขประจำตัวประชาชน 1-2345-67890-12-3')
    expect(h).toContain('ตั้งแต่วันที่ 1 มิถุนายน 2567 จนถึงปัจจุบัน')
    expect(h).toContain('(อายุงาน 2 ปี 6 เดือน)')
    expect(h).toContain('ได้รับเงินเดือนเดือนละ 18,000.00 บาท (หนึ่งหมื่นแปดพันบาทถ้วน)')
    expect(h).toContain('ออกให้เพื่อยื่นขอสินเชื่อ ให้ไว้ ณ วันที่ 25 ธันวาคม 2569')
    expect(employmentCertTitle(true)).toBe('หนังสือรับรองการทำงานและเงินเดือน')
  })
  it('former employee, no salary, escapes', () => {
    const h = employmentCertBody({ org: { name: 'A' }, staff: { ...staff, firstName: '<x>', status: 'inactive', endDate: '2026-11-30' }, today: '2026-12-25' })
    expect(h).toContain('&lt;x&gt;')
    expect(h).toContain('เคยเป็นพนักงานของบริษัท ตั้งแต่วันที่ 1 มิถุนายน 2567 ถึงวันที่ 30 พฤศจิกายน 2569')
    expect(h).not.toContain('เงินเดือนเดือนละ')
    expect(h).toContain('ตามคำร้องขอของพนักงาน')
  })
})
