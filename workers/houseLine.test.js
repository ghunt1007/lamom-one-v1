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
it('ไม่แย่งคำสั่งเดิม', () => { for (const [q, t] of [['พรุ่งนี้มีส่งมอบกี่คัน', 'deliveries'], ['วันนี้ใครมาสาย', 'late'], ['เงินสดย่อยเหลือเท่าไหร่', 'ops']]) expect(parseLineCommand(q).type).toBe(t) })
