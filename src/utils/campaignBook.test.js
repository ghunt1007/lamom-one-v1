import { describe, it, expect } from 'vitest'
import { uniq, unifyCampaigns, withResults, spentIn } from './campaignBook.js'
import { summarizeSources } from './sourcePerformance.js'
const T = '2026-12-29'
const rows = unifyCampaigns({
  marketing_campaigns: [{ id: 'a', name: 'S07 ปีใหม่', type: 'social', status: 'planned', startDate: '2026-12-01', endDate: '2026-12-31', spent: 10000, leads: 50 }, { id: 'x', deleted: true }],
  lead_gen_campaigns: [{ id: 'b', name: 'กูเกิล', channel: 'google', status: 'draft', startDate: '2026-12-01', spent: 0 }, { id: 'c', name: 'ไลน์', channel: 'line', status: 'active', startDate: '2026-11-01', endDate: '2026-11-30', spent: 3000 }],
}, T)
const customers = [
  { id: '1', source: 'facebook', createdAt: '2026-12-05T03:00:00Z' }, { id: '2', source: 'tiktok', createdAt: '2026-12-06T03:00:00Z', stage: 'booking' },
  { id: '3', source: 'line', createdAt: '2026-12-06T03:00:00Z' }, { id: '4', source: 'line', createdAt: '2026-11-06T03:00:00Z' },
]
describe('แคมเปญชุดเดียว', () => {
  it('รวมสองที่ สถานะตามวันจริง', () => expect(Object.fromEntries(rows.map(r => [r.id, r.state]))).toEqual({ a: 'active', b: 'draft', c: 'ended' }))
  it('นับลีดและการจองจากลูกค้าจริงในช่วงแคมเปญ', () => {
    const r = Object.fromEntries(withResults(rows, { customers, bookings: [] }, T).map(x => [x.id, x]))
    expect(r.a).toMatchObject({ leads: 2, booked: 1, reported: 50, exact: false, cpl: 5000, perBooking: 10000, roi: null })
    expect(r.b.leads).toBe(0); expect(r.c.leads).toBe(1)
  })
  it('รวมหลายแคมเปญไม่นับคนซ้ำ', () => { const r = withResults(rows, { customers }, T).find(x => x.id === 'a'); expect([uniq([r, r], 'leadIds'), uniq([r, r], 'bookedIds')]).toEqual([2, 1]) })
  it('รู้ชื่อโฆษณา = นับเฉพาะคนจากโฆษณานั้น', () => expect(withResults(rows, { customers: [...customers, { id: '5', fbCampaignName: 's07 ปีใหม่', source: 'facebook', createdAt: '2026-12-07T03:00:00Z' }] }, T).find(r => r.id === 'a')).toMatchObject({ exact: true, leads: 1 }))
  it('แคมเปญคร่อมเดือน แบ่งยอดใช้ตามวัน', () => {
    const c = { startDate: '2026-11-21', endDate: '2026-12-10', spent: 2000 }
    expect(spentIn(c, { from: '2026-12-01', to: '2026-12-31' }, T)).toBe(1000); expect(spentIn(c, {}, T)).toBe(2000); expect(spentIn(c, { from: '2027-01-01', to: '2027-01-31' }, T)).toBe(0)
    expect(summarizeSources({ campaigns: [{ ...c, channel: 'facebook' }] }, { from: '2026-12-01', to: '2026-12-31' }).total.spent).toBe(1000)
  })
})
