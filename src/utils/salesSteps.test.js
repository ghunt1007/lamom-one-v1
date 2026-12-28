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
describe('v1.0.3254 จองข้ามขั้น ไม่ติ๊กสิ่งที่ไม่มีบันทึก', () => {
  const c = { id: 'c1', firstName: 'มาลี', stage: 'pp', bookingId: 'b1', lastContactAt: '2026-12-01' }
  const of = ctx => Object.fromEntries(salesSteps(c, ctx).steps.map(s => [s.key, s]))
  const empty = { testDrives: [], quotes: [], finApps: [] }
  it('ไม่มีบันทึก = skipped แต่ขั้นต่อไปยังเป็นส่งมอบ', () => {
    const s = of({ ...empty, booking: { finStatus: '' } })
    expect([s.td.skipped, s.quote.skipped, s.fin.skipped, s.book.skipped]).toEqual([true, true, true, undefined])
    expect(s.td.unknown).toBeUndefined()
    expect(salesSteps(c, empty).next.key).toBe('deliver')
  })
  it('ดูผลไฟแนนซ์จากใบจอง: ผ่าน = ติ๊ก · ไม่ผ่าน = ไม่ติ๊กและบอกผล · ซื้อสด = เงินสด', () => {
    expect(of({ ...empty, booking: { finStatus: 'ผ่าน' } }).fin.skipped).toBeUndefined()
    const bad = of({ ...empty, booking: { finStatus: 'ไม่ผ่าน' } }).fin
    expect([bad.skipped, bad.note]).toEqual([true, 'ไม่ผ่าน'])
    expect(of({ ...empty, booking: { finStatus: 'ซื้อสด' } }).fin.label).toBe('เงินสด')
  })
  it('ข้อมูลยังไม่โหลด = unknown ไม่กล่าวหาว่าไม่มีบันทึก', () => expect(of({}).quote.unknown).toBe(true))
})
