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

import { holidayNoticeRows, holidayNoticeBody } from './hrDocs.js'
describe('holiday notice (v1.0.3075)', () => {
  const H = [
    { date: '2027-04-13', name: 'วันสงกรานต์', type: 'national' },
    { date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national' },
    { date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national' },
    { date: '2027-02-02', name: 'งานบูธ', type: 'special' },
    { date: '2027-05-01', name: 'วันแรงงาน', type: 'company', departments: ['ฝ่ายขาย'] },
    { date: '2026-12-31', name: 'สิ้นปี', type: 'national' },
  ]
  it('rows: year only, sorted, no duplicates, no special', () => {
    const r = holidayNoticeRows(H, 2027)
    expect(r.map(x => x.name)).toEqual(['วันขึ้นปีใหม่', 'วันสงกรานต์', 'วันแรงงาน'])
    expect(r[0].weekday).toBe('ศุกร์')
    expect(r[2].depts).toBe('ฝ่ายขาย')
  })
  it('body: BE year, count, dept column only when needed, escapes', () => {
    const b = holidayNoticeBody({ org: { name: 'บริษัท <ทดสอบ>' }, holidays: H, year: 2027, today: '2026-12-25' })
    expect(b).toContain('พ.ศ. 2570 รวม 3 วัน')
    expect(b).toContain('ฝ่ายที่หยุด')
    expect(b).toContain('&lt;ทดสอบ&gt;')
    expect(b).toContain('1 มกราคม 2570')
    expect(holidayNoticeBody({ holidays: H.slice(0, 2), year: 2027 })).not.toContain('ฝ่ายที่หยุด')
  })
})
