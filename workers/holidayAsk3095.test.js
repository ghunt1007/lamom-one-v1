import { describe, it, expect } from 'vitest'
import { isHolidayQuestion } from './holidayHeadsUp.js'
describe('holiday phrasing (v1.0.3095)', () => {
  it('new year / shop closed questions', () => {
    for (const q of ['ปีใหม่ร้านหยุดวันไหน', 'ร้านหยุดวันไหนบ้าง', 'วันหยุดปีใหม่', 'ช่วงปีใหม่หยุดกี่วัน', 'โชว์รูมปิดวันไหนบ้างครับ', 'หยุดปีใหม่กี่วัน']) expect(isHolidayQuestion(q), q).toBe(true)
    for (const q of ['หยุดขาย S07', 'ลูกค้าปิดการขายวันไหน', 'ปิดยอดวันไหน']) expect(isHolidayQuestion(q), q).toBe(false)
  })
})
