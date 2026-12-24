import { it, expect } from 'vitest'
import { cleanLinks, linkPlan, linkMore } from './docLinks.js'

const staff = [{ id: 's1', firstName: 'สมชาย', lastName: 'ใจดี' }]
const plan = (category, raw, existing, more = {}) => { const r = { category, links: cleanLinks(category, raw) }, c = { today: '2026-12-25', staff, existing, ...more }; return { ...linkPlan(r, c), more: linkMore(r, c) } }
const patch = p => { expect(p.items).toEqual([]); expect(p.updates).toHaveLength(1); return p.updates[0].patch }

it('ตารางเวรฉบับแก้ไข เปลี่ยนกะเดิม ไม่ข้ามเพราะซ้ำ', () => {
  const ex = { shift_schedules: [{ id: 'x', staffId: 's1', date: '2026-12-30', shift: 'morning' }] }, row = shift => [{ staff: 'สมชาย ใจดี', date: '2026-12-30', shift }]
  expect(patch(plan('shift_schedule', row('off'), ex))).toEqual({ shift: 'off' })
  expect(plan('shift_schedule', row('morning'), ex)).toMatchObject({ updates: [], dups: 1 })
})

it('แผนบูธฉบับแก้ไข อัปเดตเวลา สถานที่ และเพิ่มทีม แต่ไม่ลบทีมเดิม', () => {
  const o = { id: 'e', title: 'มอเตอร์โชว์', startDate: '2027-01-10', endDate: '2027-01-12', startTime: '10:00', venue: 'โซน A', staff: ['กมล'], status: 'planning' }
  const raw = [{ title: 'มอเตอร์โชว์', startDate: '2027-01-10', endDate: '2027-01-14', venue: 'โซน B', staff: ['วิภา'] }]
  expect(patch(plan('event_plan', raw, { marketing_events: [o] }))).toEqual({ endDate: '2027-01-14', venue: 'โซน B', staff: ['กมล', 'วิภา'] })
  expect(plan('event_plan', raw, { marketing_events: [{ ...o, status: 'done' }] }).updates).toEqual([])
})

it('ใบอนุญาตที่ต่ออายุ เปลี่ยนวันหมดของใบเดิม · คนละเลขที่ = คนละใบ', () => {
  const ex = { licenses: [{ id: 'l', name: 'ใบอนุญาตค้ารถ', no: 'A1', expiry: '2026-12-31' }] }, raw = no => [{ name: 'ใบอนุญาตค้ารถ', no, expiry: '2027-12-31' }]
  expect(patch(plan('license_doc', raw('A1'), ex))).toMatchObject({ expiry: '2027-12-31', status: 'ok' })
  expect(plan('license_doc', raw('B2'), ex).items).toHaveLength(1)
  expect(plan('license_doc', [{ name: 'ใบอนุญาตค้ารถ', no: 'A1', expiry: '2025-12-31' }], ex)).toMatchObject({ items: [], updates: [] })
})

it('ใบนัดศูนย์และใบเคลม เติมข้อมูลที่ขาด แต่ไม่แก้งานที่จบแล้ว', () => {
  const s = { id: 's', custName: 'ฝน', date: '2026-12-28', time: '09:00', phone: '', status: 'scheduled' }, raw = [{ custName: 'ฝน', date: '2026-12-28', time: '13:30', phone: '0812345678' }]
  expect(patch(plan('service_doc', raw, { service_appointments: [s] }))).toEqual({ time: '13:30', phone: '0812345678' })
  expect(plan('service_doc', raw, { service_appointments: [{ ...s, status: 'done' }] }).updates).toEqual([])
  const c = { id: 'c', customer: 'ฝน', plate: '—', claimNo: 'C1', status: 'reported', estimate: 0 }, cr = { customer: 'ฝน', plate: 'กข 1', claimNo: 'C1', estimate: 25000 }
  expect(patch(plan('accident_claim', cr, { insurance_claims: [c] }))).toEqual({ estimate: 25000, plate: 'กข 1' })
  expect(plan('accident_claim', cr, { insurance_claims: [{ ...c, status: 'approved' }] }).updates).toEqual([])
})

it('ใบลาที่วันไม่ตรงกับใบเดิม ไม่แก้เอง แต่บอกให้ HR แก้', () => {
  const p = plan('leave_form', { staff: 'สมชาย ใจดี', type: 'sick', from: '2026-12-28', to: '2026-12-30', medical: true }, { holidays: [], leave_requests: [{ id: 'v', staff: 'สมชาย ใจดี', from: '2026-12-28', to: '2026-12-28', status: 'pending' }] })
  expect(p).toMatchObject({ items: [], updates: [], dups: 1 })
  expect(p.more.join()).toContain('ให้ HR หรือผู้จัดการแก้')
})
