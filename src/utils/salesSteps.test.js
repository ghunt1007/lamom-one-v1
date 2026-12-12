import { describe, it, expect } from 'vitest'
import { salesSteps } from './salesBoost.js'
describe('v1.0.2161 salesSteps', () => {
  const c = { id: 'c1', firstName: 'วิภา', phone: '0811111111', stage: 'pp', lastContactAt: '2026-12-01' }
  it('fresh lead: next = contact', () => {
    expect(salesSteps({ id: 'x', stage: 'lead' }).next.key).toBe('contact')
  })
  it('contacted prospect with scheduled test drive skips to quote', () => {
    const r = salesSteps(c, { testDrives: [{ customerId: 'c1', status: 'scheduled' }], quotes: [], finApps: [] })
    expect(r.steps.find(s => s.key === 'td').note).toBe('นัดไว้แล้ว')
    expect(r.next.key).toBe('quote')
  })
  it('quote accepted + finance submitted → next finance; approved → book', () => {
    const ctx = { testDrives: [{ customerId: 'c1', status: 'done' }], quotes: [{ customerId: 'c1', status: 'accepted' }], finApps: [{ customerId: 'c1', status: 'submitted', createdAt: '2026-12-02' }] }
    const r = salesSteps(c, ctx)
    expect(r.next.key).toBe('fin')
    expect(r.steps.find(s => s.key === 'fin').note).toBe('ยื่นแล้ว รอผล')
    ctx.finApps[0].status = 'approved'
    expect(salesSteps(c, ctx).next.key).toBe('book')
  })
  it('cash buyer skips finance; booked → deliver; lost → no next', () => {
    expect(salesSteps({ ...c, paymentType: 'เงินสด' }, { testDrives: [{ customerId: 'c1', status: 'done' }], quotes: [{ customerId: 'c1', status: 'sent' }] }).next.key).toBe('book')
    expect(salesSteps({ ...c, stage: 'booking' }).next.key).toBe('deliver')
    expect(salesSteps({ ...c, isLost: true }).next).toBe(null)
  })
})
import { journeyText } from './customerBrief.js'
describe('v1.0.2162 journeyText', () => {
  it('marks done/next/todo', () => {
    expect(journeyText({ id: 'c', stage: 'pp', lastContactAt: 'x' }, { testDrives: [], quotes: [{ customerId: 'c', status: 'sent' }], finApps: [] }))
      .toBe('🧭 ✓ติดต่อ → ▶ลองขับ → ✓ใบเสนอ → ○ไฟแนนซ์ → ○จอง → ○ส่งมอบ')
  })
})
