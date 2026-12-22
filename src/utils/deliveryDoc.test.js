import { describe, it, expect } from 'vitest'
import { deliveryPrefill, deliveryExtra, deliveryDocConfirm } from './deliveryDoc.js'
const V = 'LRZTEST0000000001'
describe('ใบส่งมอบ → ปิดส่งมอบในแอป', () => {
  it('เติมวันจริง + เลขถังเฉพาะที่ว่าง', () => {
    const b = { id: 'b1', bookingNo: 'SK1', custName: 'ก' }
    const pre = deliveryPrefill({ date: '2026-12-20', vin: 'lrz-test0000000001' }, b, '2026-12-23')
    expect(deliveryExtra(pre, b)).toEqual({ actualDeliveryDate: '2026-12-20', vin: V })
    expect(deliveryExtra(pre, { ...b, vin: 'X', actualDeliveryDate: '2026-12-19' })).toEqual({})
    expect(deliveryExtra(pre, { id: 'b2' })).toEqual({})
    const owner = { bookingNo: 'SK9', custName: 'ข' }
    expect(deliveryExtra(pre, b, owner)).toEqual({ actualDeliveryDate: '2026-12-20' })
    expect(deliveryDocConfirm(b, {}, pre, owner).join(' ')).toContain('SK9')
  })
  it('วันในอนาคตหรือเลขถังไม่ครบ → ไม่ใช้', () => {
    expect(deliveryPrefill({ date: '2027-01-05', vin: '123' }, { id: 'b' }, '2026-12-23')).toEqual({ id: 'b', date: '', vin: '' })
  })
})
