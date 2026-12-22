import { describe, it, expect } from 'vitest'
import { UNKNOWN_STATUS } from './unknownStatus.js'
import { formatCurrency, formatNumber } from './format.js'
describe('ข้อมูลไม่ครบต้องไม่ทำให้หน้าพังหรือโชว์ NaN', () => {
  it('ตัวเลขที่อ่านไม่ได้แสดงเป็นขีด', () => {
    expect(formatCurrency(undefined * 2)).toBe('-')
    expect(formatCurrency('abc')).toBe('-')
    expect(formatNumber(NaN, 2)).toBe('-')
    expect(formatCurrency(0)).toBe('฿0')
    expect(formatCurrency(-1500)).toBe('-฿1,500')
  })
  it('สถานะที่ไม่รู้จักมีป้ายกลาง', () => { expect(UNKNOWN_STATUS.label).toBe('ไม่ระบุ') })
})
