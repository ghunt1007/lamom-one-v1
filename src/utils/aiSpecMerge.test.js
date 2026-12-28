import { describe, it, expect } from 'vitest'
import { splitAiChanges } from './aiSpecMerge.js'

describe('ผลตรวจสเปกจาก AI', () => {
  const car = { id: 'a', price: 899900, range: 0, pros: [], cons: ['เบาะแข็ง'], seats: 5 }
  const run = (vehicle, fields) => splitAiChanges(car, { vehicle, changes: fields.map(field => ({ field, reason: 'ทดสอบ' })) })
  it('ราคาและสเปกไม่ถูกเขียนทับเอง ต้องให้คนเลือก', () => {
    const r = run({ price: 799900, range: 510 }, ['price', 'range'])
    expect(r.safe).toEqual({}); expect(r.review.map(x => [x.field, x.old, x.now])).toEqual([['price', 899900, 799900], ['range', 0, 510]])
  })
  it('ข้อดีที่ยังว่างเติมให้เลย แต่ของเดิมไม่ทับ', () => {
    const r = run({ pros: ['ประหยัด'], cons: ['เสียงดัง'] }, ['pros', 'cons'])
    expect(r.safe).toEqual({ pros: ['ประหยัด'] }); expect(r.review.map(x => x.field)).toEqual(['cons'])
  })
  it('AI ไม่รู้ ไม่ลบค่าเดิม และไม่เปลี่ยนไอดี', () => {
    expect(run({ price: 0, seats: '', id: 'b' }, ['price', 'seats', 'id', 'wheelbase'])).toEqual({ safe: {}, review: [] })
    expect(run({ seats: 5 }, ['seats']).review).toEqual([])
  })
})
