import { describe, it, expect } from 'vitest'
import { holidayHeadsUp } from './holidayHeadsUp.js'

const H = [
  { date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national' },
  { date: '2026-12-31', name: 'วันสิ้นปี', type: 'national' },
  { date: '2027-01-02', name: 'ปิดร้านต่อ', type: 'company', showroomOpen: false },
  { date: '2027-01-05', name: 'ลบแล้ว', deleted: true },
]
describe('holidayHeadsUp', () => {
  it('evening 30/12: tomorrow + next 2 days, bank warning', () => {
    const l = holidayHeadsUp(H, '2026-12-30')
    expect(l[0]).toBe('🎌 วันหยุด: พรุ่งนี้ พฤ. 31/12/2569 วันสิ้นปี · มะรืน ศ. 01/01/2570 วันขึ้นปีใหม่ · ส. 02/01/2570 ปิดร้านต่อ (โชว์รูมปิด)')
    expect(l[1]).toContain('ธนาคาร/ไฟแนนซ์ปิด')
  })
  it('morning includes today; company-only = no bank line', () => {
    const l = holidayHeadsUp(H, '2027-01-02', { includeToday: true })
    expect(l).toEqual(['🎌 วันหยุด: วันนี้ ส. 02/01/2570 ปิดร้านต่อ (โชว์รูมปิด)'])
  })
  it('lists open bookings delivering on a bank holiday', () => {
    const bookings = [
      { custName: 'สมชาย', deliveryDate: '2027-01-01', status: 'ผ่านไฟแนนซ์รอเบิก' },
      { custName: 'ส่งแล้ว', deliveryDate: '2027-01-01', status: 'ส่งมอบแล้ว' },
      { custName: 'วันหยุดบริษัท', deliveryDate: '2027-01-02', status: 'รอส่งมอบ' },
    ]
    const l = holidayHeadsUp(H, '2026-12-30', { bookings })
    expect(l[2]).toBe('   ⚠️ นัดส่งมอบตรงวันหยุดธนาคาร 1 ใบ: สมชาย (ศ. 01/01/2570 · ผ่านไฟแนนซ์รอเบิก) — เช็กเงินเข้าก่อนวันหยุด')
  })
  it('nothing near / deleted ignored / bad input', () => {
    expect(holidayHeadsUp(H, '2027-01-03')).toEqual([])
    expect(holidayHeadsUp(null, '2027-01-03')).toEqual([])
    expect(holidayHeadsUp(H, '')).toEqual([])
  })
})
