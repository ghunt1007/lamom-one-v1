import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine } from './custAsk.js'
const today = '2026-12-26'
const c = { id: 'c1', firstName: 'มาลี' }
describe('v1.0.3211 custAsk', () => {
  it('route ซื้อประกัน', () => { expect(custAsk('มาลีซื้อประกันที่ไหน')).toMatchObject({ topic: 'insurance' }) })
  it('insurance from booking', () => {
    const t = custAskLine('insurance', { c, b: { status: 'รอรถ', insuranceCo: 'วิริยะ', insuranceAmount: 18000 }, policies: [], today })
    expect(t).toContain('วิริยะ'); expect(t).toContain('฿18,000')
    expect(custAskLine('insurance', { c, b: { status: 'รอรถ' }, policies: [], today })).toContain('ยังไม่มีวันหมดประกัน')
  })
  it('gift with only bought accessories', () => {
    const t = custAskLine('gift', { c, b: { status: 'รอรถ', sale: { items: [{ name: 'ฟิล์ม', salePrice: 5000 }] }, accessoryAmount: 5000 }, today })
    expect(t).toContain('ไม่มีของแถม'); expect(t).toContain('ฟิล์ม'); expect(t).toContain('฿5,000')
    expect(custAskLine('gift', { c, b: { status: 'รอรถ', sale: { items: [{ name: 'พรม' }] } }, today })).toBe('🎁 ของแถม: พรม')
  })
  it('delivery shows wait days', () => {
    expect(custAskLine('delivery', { c, b: { status: 'รอรถ', bookingDate: '2026-11-11', deliveryDate: '2026-12-30' }, today })).toContain('จองมา 45 วัน')
  })
})
