import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseServiceSet, serviceSetPlan, serviceSetText } from './serviceSet.js'
import { parseDeliverySet } from './deliverySet.js'
import { finResultFromText } from './finDocList.js'
import { storyTip } from './storyTips.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'

const T = '2026-12-24'
describe('v1.0.2934', () => {
  it('ไม่ผ่านต้องไม่กลายเป็นผ่าน', () => {
    for (const q of ['มานะไม่ผ่านกสิกร', 'กสิกรไม่ผ่าน มานะ', 'มานะกสิกรไม่ผ่าน', 'มานะโดนรีเจค', 'มานะไม่ผ่าน scb']) expect(finResultFromText(normalizeQuery(q)), q).toBe('rejected')
    for (const q of ['กสิกรผ่านแล้ว มานะ', 'มานะกสิกรผ่านแล้ว', 'มานะผ่านกสิกร']) expect(finResultFromText(normalizeQuery(q)), q).toBe('approved')
    for (const q of ['มานะยังไม่ผ่านกสิกร', 'มานะไฟแนนซ์ยังไม่ผ่าน']) expect(finResultFromText(normalizeQuery(q)), q).toBe('')
  })
  it('นัดเข้าศูนย์', () => {
    expect(parseServiceSet('นัดเข้าศูนย์มานะพรุ่งนี้ 10 โมง แอร์ไม่เย็น', T)).toEqual({ q: 'มานะ', date: '2026-12-25', time: '10:00', type: 'แก้ไขปัญหา / ซ่อม', note: 'แอร์ไม่เย็น' })
    expect(parseServiceSet('มานะจะเอารถเข้าเช็คระยะ 28/12 บ่าย 2', T)).toMatchObject({ q: 'มานะ', date: '2026-12-28', time: '14:00', type: 'เช็กระยะ 10,000 km' })
    expect(parseServiceSet('นัดเข้าศูนย์ มานะ ทดสอบ พรุ่งนี้', T)).toMatchObject({ q: 'มานะ ทดสอบ', time: '' })
    for (const q of ['เข้าศูนย์พรุ่งนี้', 'นัดเข้าศูนย์วันนี้มีใครบ้าง', 'รถเข้าศูนย์พรุ่งนี้', 'ลูกค้าเข้าศูนย์พรุ่งนี้กี่คน', 'ยกเลิกนัดเข้าศูนย์มานะพรุ่งนี้', 'ค่าซ่อมมานะ 28/12', 'มานะเข้าศูนย์เมื่อไหร่']) expect(parseServiceSet(q, T), q).toBeNull()
  })
  it('สร้างนัดพร้อมข้อมูลรถ · มีนัดเดิม = เลื่อน ไม่สร้างซ้ำ', () => {
    const c = { id: 'c1', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0800000001' }, cmd = parseServiceSet('นัดเข้าศูนย์มานะพรุ่งนี้ 10 โมง', T)
    const p = serviceSetPlan(cmd, c, { bookings: [{ customerId: 'c1', model: 'S07', whitePlate: 'กก 1', status: 'ส่งมอบแล้ว' }, { customerId: 'c1', model: 'S05', status: 'ถอนจอง' }], today: T })
    expect(p.row).toMatchObject({ custName: 'มานะ ทดสอบ', model: 'S07', plate: 'กก 1', date: '2026-12-25', status: 'scheduled' })
    const old = [{ id: 'a1', phone: '080-000-0001', date: '2026-12-27', time: '09:00', status: 'scheduled' }, { id: 'a0', phone: '0800000009', custName: 'มานะ ทดสอบ', date: '2026-12-26', status: 'scheduled' }]
    const m = serviceSetPlan(cmd, c, { appts: old, today: T })
    expect(m).toMatchObject({ id: 'a1', patch: { date: '2026-12-25', time: '10:00' } }); expect(serviceSetText(cmd, c, m)).toContain('เลื่อนนัดเข้าศูนย์')
    expect(serviceSetText(cmd, c, serviceSetPlan(cmd, c, { today: T }))).toContain('ยังไม่พบรถ')
  })
  it('LAMI ลงนัดเข้าศูนย์', async () => {
    const [cmd] = parseLamiCommand('นัดเข้าศูนย์มานะ พรุ่งนี้ 10 โมง', [{ id: 'c1', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0800000001' }], T), made = []
    expect(cmd.kind).toBe('svcset')
    await runLamiCommand(cmd, { db: { listDocs: async () => [], createDoc: async (c, d) => { made.push([c, d]); return 'x' }, updateDocData: async () => {} } })
    expect(made).toHaveLength(1); expect(made[0][0]).toBe('service_appointments')
  })
  it('ชื่อขึ้นก่อน + วันรับรถ', () => {
    expect(parseDeliverySet('มานะนัดรับรถ 28/12 บ่ายโมง', T)).toEqual({ q: 'มานะ', date: '2026-12-28', time: '13:00', story: true })
    for (const q of ['มานะจะรับรถ 28/12', 'มานะขอเลื่อนรับรถ 28/12', 'ใครรับรถ 28/12', 'มานะรับรถแล้ว 28/12', 'ลูกค้ารับรถพรุ่งนี้', 'รอรับรถ 28/12']) expect(parseDeliverySet(q, T), q).toBeNull()
  })
  it('เรื่องเล่า → ขั้นต่อไป', () => {
    expect(storyTip('ตกลงซื้อ S05 สีขาว', { first: 'มานะ' })).toContain('จองให้มานะ S05 สีขาว')
    expect(storyTip('ขาดทะเบียนบ้าน', { first: 'มานะ' })).toContain('เอกสารไฟแนนซ์ มานะ')
    expect(storyTip('แจ้งแอร์ไม่เย็น', { first: 'มานะ' })).toContain('นัดเข้าศูนย์มานะ พรุ่งนี้ 10 โมง แอร์ไม่เย็น')
    expect(normalizeQuery('แฟนมานะเป็นคนตัดสินใจ')).toBe('จด มานะ แฟนเป็นคนตัดสินใจ')
    expect(normalizeQuery('ร้องเรียน มานะ แอร์ไม่เย็น')).toBe('มานะร้องเรียนเรื่องแอร์ไม่เย็น')
    expect(normalizeQuery('มานะให้คะแนน 5 ดาว')).toBe('จด มานะ ให้คะแนน 5 ดาว')
  })
})
