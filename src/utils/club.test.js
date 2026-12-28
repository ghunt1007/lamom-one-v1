import { describe, it, expect } from 'vitest'
import { normClub, tierOf, clubMembers } from './club.js'
describe('สมาชิกลูกค้า (v1.0.3269)', () => {
  const club = normClub({ bahtPer: 1000, tiers: [{ name: 'Gold', min: 1000, benefit: 'ลด 5%' }, { name: 'Silver', min: 0 }, { name: '', min: 5 }], rewards: [{ name: 'ล้างรถ', points: 200 }, { name: 'x', points: 0 }] })
  it('กติกาว่าง = ยังไม่พร้อม ไม่มีระดับ ไม่มีแต้ม', () => {
    const c = normClub(null)
    expect(c).toMatchObject({ bahtPer: null, tiers: [], rewards: [], ready: false })
    expect(clubMembers([{ name: 'ก', clv: 900000 }], [], [], c)[0]).toMatchObject({ earned: 0, tier: null, spend: 900000 })
  })
  it('เรียงระดับเอง ตัดแถวว่าง', () => {
    expect(club.tiers.map(t => t.name)).toEqual(['Silver', 'Gold'])
    expect(club.rewards).toHaveLength(1)
    expect(tierOf(999, club.tiers)).toMatchObject({ tier: { name: 'Silver' }, next: { name: 'Gold' } })
    expect(new Set(normClub({ bahtPer: 1, tiers: [1, 2, 3, 4].map(n => ({ name: 'T' + n, min: n })) }).tiers.map(t => t.icon)).size).toBe(4)
  })
  it('แลกแต้มแล้วยอดลด แต่ระดับไม่ตก · รวมแต้มจากหน้าเดิมทั้งสอง', () => {
    const m = clubMembers([{ name: 'ก', clv: 900000, cars: 1 }], [{ custName: 'ก', points: 50, date: '2026-12-01' }, { custName: 'ก', pts: 60, date: '2026-12-02' }, { custName: 'ก', points: -200, date: '2026-12-03', desc: 'แลก' }],
      [{ custName: 'ก', type: 'contact', date: '2026-12-05' }, { custName: 'ข', type: 'manual_add', totalSpend: 100 }], club)
    expect(m[0]).toMatchObject({ name: 'ก', earned: 1010, balance: 810, tier: { name: 'Gold' }, next: null, lastContact: '2026-12-05' })
    expect(m[0].history[0].desc).toBe('แลก')
    expect(m[1]).toMatchObject({ name: 'ข', manual: true, spend: 100 })
  })
})
