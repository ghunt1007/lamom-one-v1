import { describe, it, expect } from 'vitest'
import { careDueItems } from './careDue.js'

describe('careDueItems (v1.0.2234)', () => {
  const today = '2026-12-13'
  it('next service + insurance by phone', () => {
    const it = careDueItems({
      reminders: [{ phone: '081-111-1111', dueDate: '2026-12-15', detail: 'ครบ 10,000 กม.' }, { phone: '0899999999', dueDate: '2026-12-14' }],
      policies: [{ phone: '+66811111111', expiryDate: '2027-01-10', insurer: 'วิริยะ', premium: 18000 }],
    }, '0811111111', today)
    expect(it.map(x => x.text)).toEqual(['🔧 เช็คระยะครบ 2026-12-15 (อีก 2 วัน) · ครบ 10,000 กม.', '🛡 ประกัน วิริยะ หมด 2027-01-10 (อีก 28 วัน) · เบี้ย 18,000'])
    expect(it.every(x => x.warn)).toBe(true)
  })
  it('booked visit wins; expired insurance; nothing for short phone', () => {
    const it = careDueItems({ reminders: [{ phone: '0811111111', booked: true, bookedDate: '2026-12-20', bookedTime: '09:00' }], policies: [{ phone: '0811111111', expiryDate: '2026-12-01' }] }, '0811111111', today)
    expect(it.map(x => x.text)).toEqual(['📅 นัดเข้าศูนย์ 2026-12-20 09:00', '🛡 ประกัน หมดแล้ว 2026-12-01 (เกินมา 12 วัน)'])
    expect(careDueItems({ reminders: [{ phone: '1' }] }, '', today)).toEqual([])
  })
})
