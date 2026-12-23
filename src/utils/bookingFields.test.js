import { describe, it, expect } from 'vitest'
import { bookingColor, bookingPhone, bookingPlate, bookingDiscount, bookingAccessories } from './bookingFields.js'
import { bookingFormCheck, deliveryFormCheck } from './docReader.js'
import { monthStats } from './monthBrief.js'
import { bookingTotal } from './replanModal.js'
import { warrantyRows } from './warrantyRows.js'

const b = { id: 'b1', bookingNo: 'BK1', customerId: 'c1', custName: 'สมชาย ใจดี', phone: '0810000000', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', price: 1000000, status: 'active', bookingDate: '2026-12-05', whitePlate: '1กก 1', redPlate: 'ก 22', sale: { discount: 20000, items: [{ salePrice: 5000 }, { salePrice: '3000' }] } }

describe('bookingFields (2773)', () => {
  it('อ่านช่องจริง และยังรองรับช่องเก่า', () => {
    expect([bookingColor(b), bookingPhone(b), bookingPlate(b), bookingDiscount(b), bookingAccessories(b)]).toEqual(['ขาว', '0810000000', '1กก 1', 20000, 8000])
    expect([bookingColor({ color: 'ดำ' }), bookingPhone({ custPhone: '1' }), bookingPlate({ redPlate: 'ก 2' }), bookingDiscount({ discount: '1,500' }), bookingAccessories({ accessories: 200 })]).toEqual(['ดำ', '1', 'ก 2', 1500, 200])
    expect([bookingColor(null), bookingDiscount(null), bookingAccessories(null)]).toEqual(['', 0, 0])
  })
  it('ยอดรวมใบจองหักส่วนลดและบวกของแต่ง', () => expect(bookingTotal(b)).toBe(988000))
  it('สีขายดีรายเดือนใช้สีจริง', () => {
    const s = monthStats({ bookings: [b], today: '2026-12-22', target: 0 })
    expect(s.colors[0].name).toBe('ขาว')
  })
  it('ใบจองกระดาษ: สีคนละภาษาไม่นับว่าต่าง สี/ส่วนลดที่ต่างจริงต้องเตือน', () => {
    const f = o => ({ bookingNo: 'BK1', model: '', variant: '', color: '', price: 0, discount: 0, deposit: 0, down: 0, date: '', ...o })
    const labels = o => bookingFormCheck(f(o), null, [b]).diffs.map(d => d.label)
    expect(labels({ color: 'White', discount: 20000 })).toEqual([])
    expect(labels({ color: 'ดำ', discount: 30000 })).toEqual(expect.arrayContaining(['สี', 'ส่วนลด']))
    expect(deliveryFormCheck(f({ color: 'ดำ' }), null, [b]).diffs.map(d => d.label)).toContain('สี')
  })
  it('รับประกันแสดงทะเบียน', () => {
    const rows = warrantyRows([], [{ ...b, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-10', vin: 'V1' }])
    expect(JSON.stringify(rows)).toContain('1กก 1')
  })
})
