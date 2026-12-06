import { describe, it, expect } from 'vitest'
import { greetFirst, stripTitle } from './greetName.js'
describe('greetFirst (v1.0.1995)', () => {
  it('strips titles', () => {
    expect(greetFirst('คุณวิภา ใจดี')).toBe('วิภา')
    expect(greetFirst('นายสมชาย ใจดี')).toBe('สมชาย')
    expect(greetFirst('นางสาว มาลี')).toBe('มาลี')
    expect(greetFirst('น.ส.มาลี')).toBe('มาลี')
    expect(greetFirst('คุณนายสมศรี')).toBe('สมศรี')
    expect(greetFirst('Mr. John Doe')).toBe('John')
  })
  it('keeps names that only look like titles', () => {
    expect(greetFirst('นายิกา')).toBe('นายิกา')
    expect(greetFirst('นาง')).toBe('นาง')
    expect(stripTitle('นางฟ้า สวย')).toBe('ฟ้า สวย') // ยอมรับได้: หายาก
  })
  it('placeholder / empty', () => {
    expect(greetFirst('ลูกค้า 0812')).toBe('')
    expect(greetFirst('')).toBe('')
    expect(greetFirst(null)).toBe('')
  })
})
import { customerStatusMessage } from '../src/utils/bookingNotify.js'
import { quoteText } from '../src/utils/quoteText.js'
describe('greetings use greetFirst (v1.0.1995)', () => {
  it('booking status message has no "คุณนาย"', () => {
    const t = customerStatusMessage({ custName: 'นายสมชาย ใจดี', model: 'S07' }, 'รอรถ') || ''
    expect(t).toContain('สวัสดีครับคุณสมชาย')
  })
  it('quote text', () => {
    const t = quoteText({ customerName: 'คุณวิภา', model: 'S07', price: 1000000 })
    expect(t).toContain('เรียนคุณวิภา')
  })
})
