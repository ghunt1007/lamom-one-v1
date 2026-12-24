import { describe, it, expect } from 'vitest'
import { isHolidayQuestion, holidayYearOf, holidayYearText } from './holidayHeadsUp.js'
import { parseLineCommand } from './daily-report.js'

describe('holiday year questions (v1.0.3082)', () => {
  it('parses', () => {
    for (const q of ['วันหยุดปี 2570', 'วันหยุดปีหน้า', 'วันหยุดประเพณีปีหน้าครบไหม', 'วันหยุดตามประเพณีปี 2570 มีกี่วัน', 'วันหยุดปีนี้มีอะไรบ้าง']) expect(isHolidayQuestion(q), q).toBe(true)
    expect(holidayYearOf('วันหยุดปี 2570', '2026-12-25')).toBe(2027)
    expect(holidayYearOf('วันหยุดปีหน้า', '2026-12-25')).toBe(2027)
    expect(holidayYearOf('วันหยุดเดือนหน้า', '2026-12-25')).toBe(null)
    expect(parseLineCommand('วันหยุดปี 2570')).toMatchObject({ type: 'holiday', year: 2027 })
  })
  it('text counts traditional days for everyone', () => {
    const H = [
      { date: '2027-01-01', name: 'ปีใหม่', type: 'national' },
      { date: '2027-04-13', name: 'สงกรานต์', type: 'national' },
      { date: '2027-04-20', name: 'หยุดฝ่ายบริการ', type: 'company', departments: ['ฝ่ายบริการ'] },
      { date: '2027-05-05', name: 'บูธ', type: 'special' },
      { date: '2026-12-31', name: 'สิ้นปี', type: 'national' },
    ]
    const t = holidayYearText(H, 2027)
    expect(t).toContain('📅 วันหยุดปี 2570: 4 รายการ')
    expect(t).toContain('ทุกฝ่ายหยุด 2 วัน — ยังขาด 11 วัน')
    expect(t).toContain('• 20/04 หยุดฝ่ายบริการ (ฝ่ายบริการ)')
    expect(holidayYearText([], 2027)).toContain('ยังไม่มีวันหยุด')
  })
})
