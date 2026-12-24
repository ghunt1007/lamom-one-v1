import { describe, it, expect } from 'vitest'
import { holidayHeadsUp, isHolidayQuestion, holidayListText } from './holidayHeadsUp.js'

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

describe('holiday LINE question', () => {
  it('recognises phrasing', () => {
    for (const q of ['วันหยุด', 'วันหยุดเดือนหน้ามีวันไหนบ้าง', 'พรุ่งนี้ธนาคารหยุดไหม', 'พรุ่งนี้หยุดไหมครับ', 'ธนาคารหยุดวันไหนบ้าง', 'มีวันหยุดยาวไหม', 'วันหยุดปีหน้า']) expect(isHolidayQuestion(q)).toBe(true)
    for (const q of ['วันหยุดของวิภา', 'ขอลาวันหยุด', 'โปร', 'พรุ่งนี้นัดวิภา']) expect(isHolidayQuestion(q)).toBe(false)
  })
  it('lists next 60 days and answers tomorrow', () => {
    const t = holidayListText(H, '2026-12-31')
    expect(t.split('\n')[0]).toBe('🎌 พรุ่งนี้ ศ. 01/01/2570 เป็นวันหยุด (วันขึ้นปีใหม่) — ธนาคาร/ไฟแนนซ์ปิด')
    expect(t).toContain('• พฤ. 31/12/2569 วันสิ้นปี 🏦')
    expect(t).toContain('• ส. 02/01/2570 ปิดร้านต่อ (โชว์รูมปิด)')
    expect(holidayListText([], '2027-03-01')).toContain('ยังไม่มีวันหยุดในปฏิทิน')
  })
})

import { holidayNoteFor } from './holidayHeadsUp.js'
describe('v1.0.2450 holiday note on LINE appointments', () => {
  const hs = [{ date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national', showroomOpen: false }, { date: '2027-04-13', name: 'วันสงกรานต์', type: 'national', showroomOpen: true }, { date: '2027-05-01', name: 'x', deleted: true }]
  it('closed showroom → warn to move', () => {
    const t = holidayNoteFor(hs, '2027-01-01')
    expect(t).toContain('⚠️'); expect(t).toContain('วันขึ้นปีใหม่'); expect(t).toContain('โชว์รูมปิด'); expect(t).toContain('เลื่อนนัด')
  })
  it('open holiday → banks closed note', () => {
    expect(holidayNoteFor(hs, '2027-04-13')).toMatch(/^🎌 .*วันสงกรานต์ — ธนาคาร\/ไฟแนนซ์ปิด$/)
  })
  it('normal or deleted day → null', () => {
    expect(holidayNoteFor(hs, '2027-01-04')).toBeNull(); expect(holidayNoteFor(hs, '2027-05-01')).toBeNull(); expect(holidayNoteFor(null, '2027-01-01')).toBeNull()
  })
})

describe('holidayHeadsUp closed-day appointments (v1.0.3054)', () => {
  it('lists test drives, showroom visits and service appointments on closed days', () => {
    const hol = [{ date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national', showroomOpen: false }]
    const l = holidayHeadsUp(hol, '2026-12-30', {
      drives: [{ date: '2027-01-01', time: '10:00', customerName: 'คุณเอ', staff: 'ต้น', status: 'scheduled' }, { date: '2027-01-01', customerName: 'คุณยกเลิก', status: 'cancelled' }],
      appts: [{ date: '2027-01-01', custName: 'คุณบี', status: 'scheduled' }],
      service: [{ date: '2027-01-01', time: '09:00', custName: 'คุณซี', status: 'booked' }],
    })
    const t = l.join('\n')
    expect(t).toMatch(/🚪 นัดลูกค้าตรงวันที่โชว์รูมปิด 3 นัด/)
    expect(t).toMatch(/ทดลองขับ คุณเอ/)
    expect(t).toMatch(/มาโชว์รูม คุณบี/)
    expect(t).toMatch(/เข้าศูนย์ คุณซี/)
    expect(t).not.toMatch(/คุณยกเลิก/)
  })
})
