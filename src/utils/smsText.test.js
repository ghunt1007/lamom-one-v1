import { describe, it, expect } from 'vitest'
import { smsParts, unfilled, unfilledMsg } from './smsText.js'
describe('ข้อความส่งกลุ่ม', () => {
  it('ภาษาไทยนับ 70 ตัวต่อ 1 SMS', () => {
    expect(smsParts('')).toMatchObject({ parts: 0 })
    expect(smsParts('ก'.repeat(70)).parts).toBe(1)
    expect(smsParts('ก'.repeat(71)).parts).toBe(2)
    expect(smsParts('ก'.repeat(160)).parts).toBe(3)
    expect(smsParts('a'.repeat(160)).parts).toBe(1)
    expect(smsParts('a'.repeat(161)).parts).toBe(2)
  })
  it('เจอช่องที่ลืมเติม', () => {
    expect(unfilled('สวัสดี [ชื่อ] รุ่น {{รุ่น}} [ชื่อ]')).toEqual(['[ชื่อ]', '{{รุ่น}}'])
    expect(unfilledMsg('ส่งฟรี (จำกัด)')).toBe('')
  })
})
