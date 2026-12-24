// (v1.0.2978) เอกสารมาก่อนลูกค้า → ลูกค้าเข้าระบบแล้วใส่แฟ้มให้เอง
import { describe, it, expect } from 'vitest'
import { lateDocMatches } from './docReader.js'
describe('v1.0.2978', () => {
  const cs = [{ id: 'a', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111' }, { id: 'b', firstName: 'วิภา', lastName: 'ดี', phone: '0822222222' }, { id: 'c', firstName: 'วิภา', lastName: 'ดี', phone: '0833333333' }]
  const ids = p => lateDocMatches([{ id: 'd', pending: p }], cs).map(x => x.customer.id)
  it('ชื่อเต็มหรือเบอร์ตรงคนเดียว = ใส่แฟ้ม · ไม่มั่นใจ = ไม่ทำ', () => {
    expect(ids({ customer: { name: 'มานะ ใจดี', phone: '' } })).toEqual(['a'])
    expect(ids({ byPhone: { name: '', phone: '0811111111' } })).toEqual(['a'])
    expect(ids({ customer: { name: 'วิภา ดี', phone: '' } })).toEqual([]) // ชื่อซ้ำ 2 คน
    expect(ids({ customer: { name: 'มานะ', phone: '' } })).toEqual([]) // ชื่อต้นอย่างเดียว
    expect(ids({ customer: null })).toEqual([])
    expect(lateDocMatches([null, {}], cs)).toEqual([])
  })
})
