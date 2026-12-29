import { describe, it, expect } from 'vitest'
import { withBookings, freelanceBoard } from './freelance.js'
import { referralOwedLine } from '../../workers/daily-report.js'

const cs = [
  { id: 'a', referralCode: 'FAAAAA', phone: '081-111-1111', stage: 'lead', createdAt: '2026-12-01' },
  { id: 'b', referralCode: 'FAAAAA', phone: '0822222222', stage: 'pp', isLost: true, createdAt: '2026-12-02' },
  { id: 'c', referralCode: 'FAAAAA', phone: '0833333333', stage: 'lead', createdAt: '2026-12-03' },
  { id: 'd', phone: '0844444444', stage: 'lead' },
]
const bk = [
  { id: 'x', phone: '+66 81 111 1111', status: 'ส่งมอบแล้ว', cutDate: '2026-12-20', bookingNo: 'SK1' },
  { id: 'y', customerId: 'b', status: 'รอรถ', bookingNo: 'SK2' },
  { id: 'z', phone: '0833333333', status: 'ถอนจอง' },
  { id: 'w', phone: '0844444444', status: 'ส่งมอบแล้ว' },
]

describe('v1.0.3423 ใบจองจริงยืนยันขั้นของลูกค้าที่ฟรีแลนซ์พามา', () => {
  it('เบอร์ตรงใบส่งมอบ = ส่งมอบ · ผูกรหัสลูกค้า = จอง · ถอนจองไม่นับ · ไม่มีรหัสไม่แตะ', () => {
    const r = withBookings(cs, bk)
    expect(r.map(c => c.stage)).toEqual(['delivered', 'booking', 'lead', 'lead'])
    expect(r[0].deliveredAt).toBe('2026-12-20'); expect(r[1].isLost).toBe(false)
    expect(withBookings(cs, [])).toBe(cs)
  })
  it('ค่าตอบแทนนับคันที่ส่งมอบจากใบจอง', () => {
    const fl = { id: 'f', kind: 'freelance', name: 'เอ', code: 'FAAAAA', rate: 3000, status: 'active' }
    expect(freelanceBoard([fl], withBookings(cs, bk), '2026-12').owed).toBe(3000)
    expect(freelanceBoard([fl], cs, '2026-12').owed).toBe(0)
    expect(referralOwedLine([fl], withBookings(cs, bk))).toContain('฿3,000')
  })
})
describe('v1.0.3424 ทีมออนไลน์ใช้ใบจองจริงด้วย', () => {
  it('all: true ใช้กับลูกค้าที่ไม่มีรหัสผู้แนะนำ', () => {
    expect(withBookings(cs, bk, { all: true })[3].stage).toBe('delivered')
  })
})
