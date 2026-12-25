// (v1.0.3132) เป้ารายคนเดือนนี้ · คอมที่ยังไม่ได้จ่าย · อีกกี่คันจะได้ขั้นถัดไป
import { describe, it, expect } from 'vitest'
import { isMonthQuestion, isSellerTargetAsk, sellerTargetLines } from './monthBrief.js'
import { bookingYnColumn } from './bookingYn.js'
import { normalizeQuery } from './queryNormalize.js'

describe('v1.0.3132', () => {
  it('asks', () => {
    for (const q of ['ยอดเทียบเป้ารายคน', 'เซลส์แต่ละคนถึงเป้ายัง', 'ใครใกล้ถึงเป้า']) { expect(isSellerTargetAsk(q)).toBe(true); expect(isMonthQuestion(q)).toBe(true) }
    expect(isMonthQuestion('ทีมขายได้กี่เปอร์เซ็นต์ของเป้า')).toBe(true)
    expect(isSellerTargetAsk('เป้าปีหน้าแต่ละคน')).toBe(false)
    expect(bookingYnColumn('คอมที่ยังไม่ได้จ่าย')?.f).toBe('comPaid')
    expect(normalizeQuery('ขายอีกกี่คันจะได้ขั้นถัดไป')).toBe(normalizeQuery('ขายอีกกี่คันถึงจะได้คอม'))
  })
  it('lines sorted closest first', () => {
    const l = sellerTargetLines({ boardAll: [{ name: 'วิภา ใจดี', delivered: 3, booked: 1 }, { name: 'กมล', delivered: 2, booked: 0 }] }, { 'วิภา': 4, 'กมล': 2, 'สมชาย': 3 })
    expect(l[0]).toContain('ถึงเป้าแล้ว 1/3')
    expect(l[1]).toContain('วิภา — ส่งมอบ 3/4')
    expect(l[3]).toContain('กมล — ส่งมอบ 2/2 คัน (100%) ✅')
    expect(sellerTargetLines({}, {})[0]).toContain('ยังไม่ได้แบ่งเป้า')
  })
})
