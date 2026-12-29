import { it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { LINE_OPS, lineOpsAnswer } from './lineOps.js'
const ask = (q, raw, mine = () => true) => { const c = parseLineCommand(q); expect(c.type, q).toBe('ops'); expect(LINE_OPS[c.kind], c.kind).toBeTruthy(); return lineOpsAnswer(c.kind, c.spec, raw, '2026-12-29', mine, q) }
it('ไลน์ตอบชุดเดียวกับ LAMI', () => {
  expect(ask('S07 เช็กระยะ 10000 ทำอะไรบ้าง', { maintenance_schedules: [{ brand: 'DEEPAL', model: 'S07', intervalKm: 10000, items: ['ตรวจเบรก'] }] })).toContain('ตรวจเบรก')
  expect(ask('ครั้งหน้าคุณมาลีเข้าศูนย์เมื่อไหร่', { service_reminders: [{ customer: 'มาลี', dueDate: '2027-01-05' }] })).toContain('05/01/2570')
  expect(ask('รถคันไหนยังไม่มีรูป', { vehicles: [{ id: 'v', brand: 'DEEPAL', model: 'S07', status: 'available' }] })).toContain('ยังไม่มีรูป 1')
  expect(ask('สาขาไหนขายดีสุด', { bookings: [{ id: 'b', companyId: 'b2', status: 'ส่งมอบแล้ว', cutDate: '2026-12-05' }], org_companies: [{ id: 'b1', name: 'หนึ่ง' }, { id: 'b2', name: 'สอง' }] })).toContain('1. สอง 1 คัน')
  expect(ask('ลูกค้าคนไหนมาดูรถสองครั้งแล้ว', { walk_ins: [{ name: 'ก', phone: '0811111111', visitTime: '2026-12-01T03:00:00Z' }, { phone: '0811111111', visitTime: '2026-12-09T03:00:00Z' }] })).toContain('1 คน')
  expect(ask('แผนงานสัปดาห์นี้', { action_plans: [{ title: 'ก', salesName: 'วิภา', dueDate: '2026-12-29' }, { title: 'ข', salesName: 'อื่น', dueDate: '2026-12-29' }] }, (r, w) => r[w] === 'วิภา')).toContain('1 เรื่อง')
  const rem = { service_reminders: [{ customer: 'มาลี ใจดี', dueDate: '2027-01-05' }], customers: [{ firstName: 'มาลี', lastName: 'ใจดี', assignedTo: 'วิภา' }] }
  const by = n => (r, w) => r?.[w] === n
  expect(ask('ครั้งหน้าคุณมาลีเข้าศูนย์เมื่อไหร่', rem, by('วิภา'))).toContain('05/01/2570')
  expect(ask('ครั้งหน้าคุณมาลีเข้าศูนย์เมื่อไหร่', rem, by('อื่น'))).not.toContain('05/01')
})
it('ราคารถ ข้อตรวจ บัญชีหมดอายุ', () => {
  const cars = [{ model: 'S05', price: 899000, status: 'available' }, { model: 'S07', price: 1299000, status: 'available' }, { model: 'L07', price: 1500000, status: 'sold' }, { model: 'X', status: 'available' }]
  expect(ask('รถคันไหนแพงสุดในสต็อก', { vehicles: cars })).toMatch(/1\. S07 ฿1,299,000[\s\S]*ยังไม่ได้ตั้งราคา 1 คัน/)
  expect(ask('รถคันไหนถูกสุดในสต็อก', { vehicles: cars })).toContain('1. S05')
  expect(ask('มีข้อตรวจอะไรถึงกำหนด', { compliance_checklist: [{ title: 'ถังดับเพลิง', status: 'na', nextCheck: '2026-12-20' }] })).toContain('ถึงรอบตรวจ 1 ข้อ')
  const t = ask('บัญชีไหนหมดอายุ', { users: [{ displayName: 'ก', accessExpiresAt: '2026-12-01T16:59:00.000Z' }, { displayName: 'ข', accessExpiresAt: '2027-02-01T10:00:00.000Z' }, { displayName: 'ค' }] })
  expect(t).toContain('หมดอายุแล้ว 1'); expect(t).toContain('01/02/2570')
})
