import { describe, it, expect, vi, beforeEach } from 'vitest'
const h = vi.hoisted(() => ({ created: [], updated: [], docs: {} }))
vi.mock('../core/db.js', () => ({
  createDoc: async (c, d) => { h.created.push([c, d]); return 'n' + h.created.length },
  updateDocData: async (c, id, p) => { h.updated.push([c, id, p]) },
  readDoc: async (c, id) => h.docs[`${c}/${id}`] || null,
  listDocs: async () => [], listAllDocs: async () => [], softDelete: async () => {},
}))
vi.mock('../core/companyScope.js', () => ({ myEffectiveCompanyId: () => 'co1', companyScopeFilters: () => [] }))
import { afterSheetStatus, sheetStatusExtra, recentWithdraw, sheetStatusNote } from './sheetStatusSync.js'
import { todayBangkok } from './format.js'
import { addDays } from './customerFollowups.js'

const b = { id: 'b1', customerId: 'c1', custName: 'ทดสอบ', phone: '0800000001', status: 'รอรถ', companyId: 'co1' }
beforeEach(() => { h.created = []; h.updated = []; h.docs = { 'customers/c1': { id: 'c1', stage: 'booking', bookingId: 'b1' } } })

describe('สถานะจาก Sheet ทำขั้นต่อเหมือนกดในแอป', () => {
  it('ส่งมอบแล้ว → ลูกค้าเป็นส่งมอบ + นัดหลังส่งมอบ 3 นัด', async () => {
    const r = await afterSheetStatus(b, { status: 'ส่งมอบแล้ว', actualDeliveryDate: todayBangkok() })
    expect(r.followups).toBe(3)
    expect(h.updated.find(x => x[0] === 'customers')[2].stage).toBe('delivered')
    expect(h.updated.find(x => x[0] === 'bookings')[2]).toEqual({ afterSalesScheduled: true })
  })
  it('ส่งมอบนานแล้ว (คีย์ย้อนหลัง) → ไม่สร้างนัด', async () => {
    expect((await afterSheetStatus(b, { status: 'ส่งมอบแล้ว', actualDeliveryDate: addDays(todayBangkok(), -40) })).followups).toBe(0)
  })
  it('ถอนจอง → ลูกค้ากลับเป็น Prospect + นัดโทรตาม · ถอนนานแล้วไม่นัด', async () => {
    expect((await afterSheetStatus(b, { status: 'ถอนจอง', cancelReason: 'ไฟแนนซ์ไม่ผ่าน' })).winBack).toBe(1)
    expect(h.updated[0][2].stage).toBe('pp')
    expect(h.created[0][1].note).toContain('ไฟแนนซ์ไม่ผ่าน')
    h.created = []
    expect((await afterSheetStatus(b, { status: 'ถอนจอง', cancelDate: addDays(todayBangkok(), -60) })).winBack).toBe(0)
    expect(h.created).toEqual([])
    expect(recentWithdraw({ cancelDate: '' })).toBe(true)
  })
  it('กลับจากถอนจอง → ลูกค้ากลับเป็นจองแล้ว', async () => {
    await afterSheetStatus({ ...b, status: 'ถอนจอง' }, { status: 'รอรถ' })
    expect(h.updated[0][2]).toMatchObject({ stage: 'booking', bookingId: 'b1' })
  })
  it('สถานะไม่เปลี่ยน → ไม่ทำอะไร', async () => {
    await afterSheetStatus(b, { margin: 5 })
    expect(h.updated.length + h.created.length).toBe(0)
  })
  it('กลับจากส่งมอบแล้ว → ล้างวันส่งมอบผิด เว้นแต่ Sheet ให้วันใหม่', () => {
    const d = { ...b, status: 'ส่งมอบแล้ว', actualDeliveryDate: todayBangkok(), afterSalesScheduled: true }
    expect(sheetStatusExtra(d, { status: 'รอรถ' })).toEqual({ actualDeliveryDate: '', afterSalesScheduled: false })
    expect(sheetStatusExtra(d, { status: 'รอรถ', actualDeliveryDate: '2026-12-30' }).actualDeliveryDate).toBe('2026-12-30')
    expect(sheetStatusExtra(b, { status: 'ส่งมอบแล้ว' })).toEqual({})
  })
  it('ข้อความสรุป', () => { expect(sheetStatusNote({})).toBe(''); expect(sheetStatusNote({ followups: 3, winBack: 1 })).toContain('3 นัด') })
})
