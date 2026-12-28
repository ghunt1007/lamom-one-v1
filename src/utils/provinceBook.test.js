import { describe, it, expect } from 'vitest'
import { provinceRows, buyerCount } from './provinceBook.js'

const B = [
  { id: '1', custName: 'มาลี ใจงาม', phone: '081-234-5678', province: 'นนทบุรี', price: 1000000, bookingDate: '2026-03-01' },
  { id: '2', custName: 'คุณมาลี', phone: '0812345678', province: 'นนทบุรี', price: 900000, bookingDate: '2026-05-01' },
  { id: '3', custName: 'สมชาย', province: 'นนทบุรี', price: 800000, bookingDate: '2025-02-01' },
  { id: '4', custName: 'สมชาย', province: '', price: 700000, bookingDate: '2025-12-31' },
  { id: '5', custName: 'ถอน', province: 'นนทบุรี', price: 1, status: 'ถอนจอง' },
  { id: '6', custName: 'ลบ', province: 'นนทบุรี', price: 1, deleted: true },
]

describe('ลูกค้าแยกจังหวัด', () => {
  it('นับคน ไม่ใช่จำนวนใบจอง', () => {
    const [a, b] = provinceRows(B, new Date(2026, 5, 1))
    expect(a).toMatchObject({ name: 'นนทบุรี', customers: 2, bookings: 3, revenue: 2700000, growth: 100 })
    expect(b).toMatchObject({ name: 'ไม่ระบุจังหวัด', customers: 1, bookings: 1, growth: null })
    expect(buyerCount(B)).toBe(2)
  })
  it('ไม่มีชื่อไม่มีเบอร์ ไม่ยุบรวมกันเป็นคนเดียว', () => {
    expect(buyerCount([{ id: 'x' }, { id: 'y' }])).toBe(2)
  })
})
