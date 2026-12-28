import { describe, it, expect } from 'vitest'
import { holidayDateAsk, holidayDateText } from './holidayHeadsUp.js'
import { salesAlias } from '../src/utils/salesPhrase.js'

describe('holiday on a date (v1.0.3244)', () => {
  it('parses dates', () => {
    expect(holidayDateAsk('1/1 ร้านหยุดไหม', '2026-12-28')).toBe('2027-01-01')
    expect(holidayDateAsk('วันที่ 1 มกราคมร้านเปิดไหม', '2026-12-28')).toBe('2027-01-01')
    expect(holidayDateAsk('ร้านเปิดวันที่ 1 ไหม', '2026-12-28')).toBe('2027-01-01')
    expect(holidayDateAsk('วันที่ 30 หยุดไหม', '2026-12-28')).toBe('2026-12-30')
    expect(holidayDateAsk('นัด มาลี 1/1', '2026-12-28')).toBe('')
  })
  it('answers', () => {
    expect(holidayDateText([], '2027-01-01')).toContain('ไม่มีวันหยุดในปฏิทิน')
    const t = holidayDateText([{ date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national', showroomOpen: false }], '2027-01-01')
    expect(t).toContain('ตรงกับวันขึ้นปีใหม่'); expect(t).toContain('โชว์รูมปิด'); expect(t).toContain('ธนาคาร')
  })
  it('year-end aliases', () => {
    expect(salesAlias('ยอดสิ้นปี')).toBe('ยอดทั้งปี')
    expect(salesAlias('ปิดปีได้กี่คัน')).toBe('ยอดทั้งปี')
    expect(salesAlias('S07 กับ BYD Seal')).toBe('S07 เทียบ BYD Seal')
    expect(salesAlias('ส่งข้อความหามาลี')).toBe('ร่างข้อความหามาลี')
  })
})

describe('v1.0.3247 finance-chance aliases', () => {
  it('aliases', () => {
    expect(salesAlias('มาลีน่าจะผ่านไฟแนนซ์ไหม')).toBe('มาลีผ่อนไหวไหม')
    expect(salesAlias('นัดของมาลี')).toBe('มาลีนัดวันไหน')
    expect(salesAlias('มาลีไฟแนนซ์ผ่านยัง')).not.toBe('มาลีผ่อนไหวไหม')
  })
})
