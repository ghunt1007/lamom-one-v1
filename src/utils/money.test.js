import { describe, it, expect } from 'vitest'
import { toMoney } from './money.js'
import { bahtText } from './print.js'
describe('toMoney', () => {
  it('เก็บสตางค์ รับลูกน้ำ และคืน 0 เมื่ออ่านไม่ออก', () => {
    expect(toMoney('1234.50')).toBe(1234.5)
    expect(toMoney('1,234.567')).toBe(1234.57)
    expect(toMoney('฿ 5,000')).toBe(5000)
    expect(toMoney('')).toBe(0)
    expect(toMoney(undefined)).toBe(0)
    expect(toMoney('abc')).toBe(0)
  })
  it('จำนวนไม่ถึงหนึ่งบาทอ่านเป็นสตางค์อย่างเดียว', () => {
    expect(bahtText(0.75)).toBe('เจ็ดสิบห้าสตางค์')
    expect(bahtText(1234.5)).toBe('หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์')
    expect(bahtText(101)).toBe('หนึ่งร้อยเอ็ดบาทถ้วน')
  })
})
