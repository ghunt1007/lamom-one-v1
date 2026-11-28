import { describe, it, expect } from 'vitest'
import { deliveryAnswer } from './opsQuestions.js'
import { deliveryWeekAnswer } from './deliveryWeek.js'
describe('delivery lists show place + missing prep (v1.0.1568)', () => {
  const today = '2026-11-28'
  const bk = [
    { id: 'a', custName: 'ก', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-11-29', deliveryPlace: 'โชว์รูมบางบัวทอง', insuranceNotified: '' },
    { id: 'b', custName: 'ข', model: 'L07', status: 'รอส่งมอบ', deliveryDate: '2026-12-04', insuranceNotified: '' },
    { id: 'c', custName: 'ค', status: 'ส่งมอบแล้ว', insuranceNotified: 'Y' },
  ]
  it('LAMI', () => {
    const t = deliveryAnswer(bk, { today, day: 'week' }).text
    expect(t).toContain('📍 โชว์รูมบางบัวทอง')
    expect(t).toContain('⛔ ยังขาด: แจ้งประกัน')
    expect(t.match(/ยังขาด/g).length).toBe(1)
  })
  it('LINE', () => {
    const t = deliveryWeekAnswer(bk, today)
    expect(t).toContain('📍 โชว์รูมบางบัวทอง')
    expect(t.match(/⛔ ยังขาด: แจ้งประกัน/g).length).toBe(1)
  })
})
