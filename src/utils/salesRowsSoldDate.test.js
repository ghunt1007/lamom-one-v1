import { describe, it, expect } from 'vitest'
import { salesRowsFromBookings } from './salesRows.js'
import { deliveredMonth } from './salesIncome.js'

describe('salesRows soldDate (v1.0.3248)', () => {
  const rows = salesRowsFromBookings([
    { id: 'a', status: 'ส่งมอบแล้ว', bookingDate: '2026-11-10', cutDate: '2026-12-28', actualDeliveryDate: '2027-01-03', price: 900000 },
    { id: 'b', status: 'ตัดตัวเลขรอส่งมอบ', bookingDate: '2026-12-01', cutDate: '2026-12-20' },
    { id: 'c', status: 'ส่งมอบแล้ว', bookingDate: '2026-12-01', actualDeliveryDate: '2026-12-15' },
    { id: 'd', status: 'รอรถ', bookingDate: '2026-12-05' },
  ])
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  it('ใช้วันตัดตัวเลขก่อนวันรับรถ ตรงกับ deliveredMonth ของหน้ารายได้เซลส์', () => {
    expect(by.a.soldDate).toBe('2026-12-28')
    expect(by.a.soldDate.slice(0, 7)).toBe(deliveredMonth({ cutDate: '2026-12-28', actualDeliveryDate: '2027-01-03' }))
    expect(by.a.date).toBe('2027-01-03') // วันรับรถจริงยังอยู่ให้งานบัญชี
  })
  it('ไม่มีวันตัด ใช้วันรับรถ · ยังไม่ขาย = ว่าง', () => {
    expect(by.b.soldDate).toBe('2026-12-20')
    expect(by.c.soldDate).toBe('2026-12-15')
    expect(by.d.soldDate).toBe('')
  })
})
