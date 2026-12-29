import { it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { LINE_OPS, lineOpsAnswer } from './lineOps.js'
const ask = (q, raw = {}) => { const c = parseLineCommand(q); expect(c.type, q).toBe('ops'); return lineOpsAnswer(c.kind, c.spec, raw, '2026-12-29', () => true, q) }
it('ไลน์ตอบเรื่องในร้านเหมือน LAMI', () => {
  expect(ask('รถสำรองว่างไหม', { loaner_cars: [{ id: 'a', model: 'S05', plate: 'กก1' }] })).toContain('ว่าง 1')
  expect(ask('ลูกค้าจังหวัดไหนเยอะสุด', { bookings: [{ id: '1', custName: 'ก', phone: '0811111111', province: 'นนทบุรี' }] })).toContain('นนทบุรี มากสุด 1 คน')
  expect(ask('ความพอใจได้กี่คะแนน', { csat: [{ id: 'c', csat: 4, createdAt: '2026-12-01' }] })).toContain('4.0')
  expect(ask('ใครนำแข่งขัน', { gamification_challenges: [{ title: 'ธันวา', type: 'sales', startDate: '2026-12-01', endDate: '2026-12-31', target: 2, participants: [{ name: 'วิภา' }] }], bookings: [{ id: 'b', salesName: 'วิภา', status: 'ส่งมอบแล้ว', cutDate: '2026-12-05', custName: 'ก' }] })).toMatch(/วิภา/)
  expect(ask('อะไหล่ในสต็อกมูลค่าเท่าไหร่', { parts: [{ name: 'กรอง', qty: 2, unitCost: 100 }] })).toContain('฿200')
  expect(ask('งบเหลือเท่าไหร่')).toContain('งบประมาณ'); expect(ask('kpi เดือนนี้เป็นไง')).toContain('ตัวชี้วัด')
  expect(LINE_OPS.hs_bonus.ownerOnly).toBe(true)
})
it('(v1.0.3320) รายงานแยกตาม... ในไลน์', () => {
  const b = [{ id: '1', status: 'ส่งมอบแล้ว', salesName: 'วิภา', brand: 'DEEPAL', model: 'S05', price: 800000, bookingDate: '2026-12-01', cutDate: '2026-12-10', actualDeliveryDate: '2026-12-11', colorOut: 'ขาว', custName: 'ก' }]
  expect(ask('ยอดขายแยกตามรุ่นปีนี้', { bookings: b })).toContain('S05 — 1 คัน · ยอดขาย ฿800,000')
  expect(ask('ใบจองแยกตามสี', { bookings: b })).toContain('ขาว — 1 ใบ')
  expect(ask('ลูกค้าแยกตามจังหวัดเดือนนี้', { customers: [{ id: 'c', province: 'นนทบุรี', createdAt: '2026-12-02' }], bookings: [] })).toContain('นนทบุรี — 1 คน')
  expect(parseLineCommand('กำไรแยกตามรุ่น').kind).toBe('hs_rep_boss'); expect(LINE_OPS.hs_rep_boss.ownerOnly).toBe(true)
})
it('ไม่แย่งคำสั่งเดิม', () => { for (const [q, t] of [['พรุ่งนี้มีส่งมอบกี่คัน', 'deliveries'], ['วันนี้ใครมาสาย', 'late'], ['เงินสดย่อยเหลือเท่าไหร่', 'ops']]) expect(parseLineCommand(q).type).toBe(t) })
it('(v1.0.3320) รถ คนซื้อ งานค้าง ปีใหม่', () => {
  for (const [q, k] of [['รุ่นไหนควรดันขาย', 'hs_pushcar'], ['มีลูกค้ารอคิวรถกี่คน', 'hs_waitcar'], ['รถเลขตัวถังลงท้าย 0001 อยู่ไหน', 'hs_carvin'], ['ลูกค้าเงินเดือนเท่าไหร่ซื้อ S05', 'hs_buyincome'], ['ใครยังไม่ปิดงาน', 'hs_openwork'], ['งานซ่อมเฉลี่ยใช้เวลากี่วัน', 'hs_repairdays'], ['วันนี้มีเงินเข้าเท่าไหร่', 'cashday']]) expect(parseLineCommand(q).kind, q).toBe(k)
  expect(parseLineCommand('วันหยุดปีใหม่ร้านเปิดไหม').type).toBe('holiday'); expect(parseLineCommand('ลูกค้าคนไหนมีโอกาสหลุด').kind).toBe('cancelrisk')
})
