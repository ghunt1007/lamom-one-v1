import { describe, it, expect } from 'vitest'
import { bankFacts, withRealRate } from './bankFacts.js'
describe('ผลจริงของไฟแนนซ์', () => {
  const B = (finStatus, x) => ({ financeCo: 'กรุงศรี', finStatus, bookingDate: '2026-12-01', submitDate: '2026-12-01', approveDate: finStatus === 'ผ่าน' ? '2026-12-03' : '', status: 'รอผลไฟแนนซ์', phone: '0811111111', ...x })
  const f = bankFacts({ names: ['Krungsri Auto'], today: '2026-12-29', bookings: [B('ผ่าน'), B('ผ่าน'), B('ผ่าน'), B('ไม่ผ่าน'), B('รอผล'), B('รอผล', { status: 'ถอนจอง' }), B('ผ่าน', { bookingDate: '2020-01-01' }), B('', { financeCo: 'สด' })], apps: [{ bank: 'Krungsri Auto', status: 'approved', submittedDate: '2026-12-01', phone: '0811111111' }, { bank: 'SCB', status: 'rejected', submittedDate: '2026-12-01' }] })
  it('รวมชื่อเดียวกัน ไม่นับเคสซ้ำ', () => { expect(f.find(x => x.name === 'Krungsri Auto')).toMatchObject({ sent: 5, pass: 3, fail: 1, wait: 1, rate: 75, days: 2 }); expect(f.find(x => x.name === 'SCB')).toMatchObject({ rate: null, fail: 1 }) })
  it('ใช้แทนค่าที่พิมพ์เมื่อข้อมูลพอ', () => expect(withRealRate([{ bankName: 'Krungsri Auto', approval: 99 }, { bankName: 'SCB', approval: 50 }], f).map(b => b.approval)).toEqual([75, 50]))
})
