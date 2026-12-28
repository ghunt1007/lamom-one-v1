import { describe, it, expect } from 'vitest'
import { nextLevel, nextPremium, pctOf, fromOld } from './goodDriver.js'
describe('ส่วนลดประวัติดีเกณฑ์ใหม่', () => {
  it('ขึ้นปีละระดับ สูงสุด 40%', () => { expect(nextLevel({ driveLevel: 1 })).toBe(2); expect(nextLevel({ driveLevel: 5 })).toBe(5); expect(pctOf(5)).toBe(40); expect(pctOf(1)).toBe(0) })
  it('เคลมฝ่ายผิดกลับระดับ 1', () => expect(nextPremium({ driveLevel: 5, atFault: true, premium: 12000 })).toBe(20000))
  it('ไม่รู้ระดับไม่เดา', () => expect(nextPremium({ premium: 12000 })).toBe(null))
  it('ไม่มีเคลม เบี้ยลดลง', () => expect(nextPremium({ driveLevel: 1, premium: 20000 })).toBe(18000))
  it('รายการเดิมอ่านต่อได้', () => expect(fromOld({ customer: 'ก', ncbYears: 2, basePremium: 10000, claimed: false })).toMatchObject({ driveLevel: 3, premium: 8000, atFault: false }))
})
