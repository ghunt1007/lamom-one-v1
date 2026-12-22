import { describe, it, expect } from 'vitest'
import { finBookingPlan, finBookingLine } from './finBooking.js'
import { planBookingImport } from './bookingImport.js'
import { performHandoff } from './docHandoff.js'

const now = '2026-12-23T01:00:00.000Z', today = '2026-12-23'
const bk = (x = {}) => ({ id: 'b1', bookingNo: 'SK1', customerId: 'c1', phone: '0800000001', status: 'รอผลไฟแนนซ์', finStatus: 'รอผล', financeCo: 'กสิกร', ...x })
const app = { id: 'a1', customerId: 'c1', bank: 'กสิกร', status: 'approved' }
const plan = (r, b, o = {}) => finBookingPlan(r, { ...app, ...(o.app || {}) }, { bookings: [b], today, now, apps: o.apps || [] })

describe('ผลไฟแนนซ์ → ใบจอง', () => {
  it('อนุมัติ → ผ่าน + วันที่ผ่าน (มีวันแล้วไม่ทับ)', () => {
    const p = plan('approved', bk())
    expect(p.patch).toEqual({ finStatus: 'ผ่าน', approveDate: today, finResultAt: now })
    expect(p.before).toEqual({ finStatus: 'รอผล', approveDate: '', finResultAt: '' })
    expect(finBookingLine(p)).toContain('ผ่าน')
    expect(plan('approved', bk({ approveDate: '2026-12-20' })).patch.approveDate).toBeUndefined()
  })
  it('อนุมัติอีกธนาคารหลังเจ้าแรกไม่ผ่าน → เปลี่ยนไฟแนนซ์ · ใบที่ผ่านแล้วไม่เปลี่ยนเจ้า', () => {
    expect(plan('approved', bk({ finStatus: 'ไม่ผ่าน' }), { app: { bank: 'ทิสโก้' } }).patch).toMatchObject({ finStatus: 'ผ่าน', financeCo: 'ทิสโก้' })
    expect(plan('approved', bk({ finStatus: 'ผ่าน', approveDate: '2026-12-01' }), { app: { bank: 'ทิสโก้' } })).toBe(null)
    expect(plan('approved', bk({ finStatus: 'รอเซ็นสัญญา' })).patch.finStatus).toBeUndefined()
  })
  it('ไม่ผ่าน → เฉพาะเมื่อไม่มีธนาคารอื่นรออยู่ และเป็นไฟแนนซ์เดียวกับใบจอง', () => {
    expect(plan('rejected', bk()).patch.finStatus).toBe('ไม่ผ่าน')
    expect(plan('rejected', bk(), { apps: [{ id: 'a2', customerId: 'c1', status: 'submitted' }] })).toBe(null)
    expect(plan('rejected', bk(), { app: { bank: 'ทิสโก้' } })).toBe(null)
    expect(plan('rejected', bk({ status: 'รอรถ' }))).toBe(null)
  })
  it('ส่งแล้ว → รอผล + วันส่งเคส', () => {
    expect(plan('submitted', bk({ finStatus: 'รอส่ง', financeCo: '' })).patch).toMatchObject({ finStatus: 'รอผล', submitDate: today, financeCo: 'กสิกร' })
  })
  it('ซื้อสด/ถอนจอง/ส่งมอบแล้ว ไม่แตะ', () => {
    for (const x of [{ finStatus: 'ซื้อสด' }, { status: 'ถอนจอง' }, { status: 'ส่งมอบแล้ว' }]) expect(plan('approved', bk(x))).toBe(null)
  })
  it('ซิงก์ Sheet ที่ยัง "รอผล" ไม่ย้อนผลที่ออกแล้ว · เปลี่ยนไฟแนนซ์ = ยื่นใหม่ รับค่าจาก Sheet', () => {
    const ex = bk({ finStatus: 'ผ่าน', finResultAt: now, custName: 'ก' })
    const row = fin => ({ 'เลขใบจอง': 'SK1', 'ชื่อลูกค้า-นามสกุล': 'ก', 'สถานะ': 'รอผลไฟแนนซ์', 'หมายเลขโทรศัพท์': '0800000001', 'สถานะเช่าซื้อ': 'รอผล', 'ไฟแนนซ์': fin })
    const ch = (e, fin) => (planBookingImport([row(fin)], [e]).updates[0]?.changes || [])
    expect(ch(ex, 'กสิกร')).not.toContain('finStatus')
    expect(ch(ex, 'ทิสโก้')).toContain('finStatus')
    expect(ch({ ...ex, finResultAt: '' }, 'กสิกร')).toContain('finStatus')
  })
  it('ผู้จัดการยืนยันคำขอ → ใบจองอัปเดตด้วย และเก็บไว้ย้อน', async () => {
    const w = []
    const r = await performHandoff({ kind: 'fin', targetId: 'a1', data: { status: 'approved' }, before: { status: 'pending' }, aiDocId: 'd1', label: 'x' }, { create: async () => 'n', update: async (...a) => w.push(a), load: async c => c === 'ai_documents' ? { savedTo: {} } : { status: 'pending' }, finBooking: async (id, st) => ({ undo: { id: 'b1', st } }) })
    expect(r.done).toBe(true)
    expect(w.at(-1)[2].savedTo.finResult.booking).toEqual({ id: 'b1', st: 'approved' })
  })
})
