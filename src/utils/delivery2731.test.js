import { describe, it, expect } from 'vitest'
import { parseDocReply, deliveryFormCheck, deliveryCheckLines, owedFollowup, customerNoteText, PERSON_CATEGORIES, DOC_CATEGORIES } from './docReader.js'
import { docReadReply } from '../../workers/lineDoc.js'

const bks = [
  { id: 'b1', bookingNo: 'BK-001', custName: 'สมชาย ทดสอบ', phone: '0811111111', model: 'Seal', color: 'ขาว', vin: 'LGXCE4CB0P1234567', status: 'รอส่งมอบ', bookingDate: '2026-11-01' },
  { id: 'b2', bookingNo: 'BK-002', custName: 'สมหญิง ตัวอย่าง', phone: '0822222222', model: 'Atto 3', color: 'ดำ', vin: '', status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01' },
]
const c1 = { id: 'c1', firstName: 'สมชาย', lastName: 'ทดสอบ', phone: '0811111111' }

describe('v1.0.2731 delivery_form', () => {
  it('category registered as person doc', () => {
    expect(DOC_CATEGORIES.delivery_form.icon).toBe('📦')
    expect(PERSON_CATEGORIES).toContain('delivery_form')
  })
  it('parses booking block for delivery form', () => {
    const r = parseDocReply(JSON.stringify({ category: 'delivery_form', title: 'ใบส่งมอบ', summary: 's', customer: { name: 'สมชาย ทดสอบ', phone: '0811111111' },
      booking: { bookingNo: 'BK-001', date: '2026-12-21', model: 'Seal', color: 'ขาว', vin: 'lgxce4cb0p 1234567', signed: true, owed: ['ฟิล์ม', 'พรม'] } }))
    expect(r.category).toBe('delivery_form')
    expect(r.booking.vin).toBe('LGXCE4CB0P1234567')
    expect(r.booking.owed).toEqual(['ฟิล์ม', 'พรม'])
    expect(r.booking.signed).toBe(true)
  })
  it('finds booking by VIN and says not closed yet', () => {
    const chk = deliveryFormCheck({ vin: 'CB0P1234567', model: 'Seal', color: 'ขาว', date: '2026-12-21' }, null, bks)
    expect(chk.booking.id).toBe('b1')
    expect(chk.delivered).toBe(false)
    const lines = deliveryCheckLines(chk, { date: '2026-12-21', owed: ['ฟิล์ม'] })
    expect(lines[0]).toContain('ยังเป็น "รอส่งมอบ"')
    expect(lines[0]).toContain('21/12/2569')
    expect(lines.join('\n')).toContain('ของค้างส่งลูกค้า: ฟิล์ม')
  })
  it('finds by customer, reports delivered, colour diff and missing VIN', () => {
    const chk = deliveryFormCheck({ vin: 'LGXCE4CB0P7654321', color: 'แดง' }, { id: 'x', firstName: 'สมหญิง', lastName: 'ตัวอย่าง', phone: '0822222222' }, bks)
    expect(chk.booking.id).toBe('b2')
    expect(chk.delivered).toBe(true)
    expect(chk.vinMissing).toBe(true)
    const t = deliveryCheckLines(chk, { vin: 'LGXCE4CB0P7654321', color: 'แดง' }).join('\n')
    expect(t).toContain('ปิดส่งมอบในแอปแล้ว')
    expect(t).toContain('สี: ใบส่งมอบ แดง / ในแอป ดำ')
    expect(t).toContain('ใบจองยังไม่มีเลขตัวถัง')
  })
  it('VIN mismatch is flagged; unknown booking gives sync hint', () => {
    const chk = deliveryFormCheck({ bookingNo: 'bk 001', vin: 'ZZZZZZZZZZZ9999' }, c1, bks)
    expect(chk.diffs.map(d => d.label)).toContain('เลขตัวถัง')
    const none = deliveryFormCheck({ bookingNo: 'BK-999' }, null, bks)
    expect(deliveryCheckLines(none, { bookingNo: 'BK-999' })[0]).toContain('ยังไม่พบใบจอง BK-999')
  })
  it('LINE reply uses delivery lines', () => {
    const res = parseDocReply(JSON.stringify({ category: 'delivery_form', title: 'ใบส่งมอบ', summary: 's', customer: { name: 'สมชาย ทดสอบ' }, booking: { bookingNo: 'BK-001' } }))
    const bk = deliveryFormCheck(res.booking, c1, bks)
    const msg = docReadReply(res, { code: 'AB12', bk: { ...bk, told: true } })
    const text = typeof msg === 'string' ? msg : JSON.stringify(msg)
    expect(text).toContain('ยังเป็น')
    expect(text).toContain('แจ้งเจ้าของให้อัปเดต')
  })
  it('owed items → follow-up in 3 days, no duplicate; note carries delivery line', () => {
    const fu = owedFollowup({ model: 'Seal', owed: ['ฟิล์ม', 'พรม'] }, { ...c1, assignedTo: 'เอ' }, { today: '2026-12-22', followups: [] })
    expect(fu).toMatchObject({ customerId: 'c1', purpose: 'ส่งของค้าง', dueDate: '2026-12-25', salesperson: 'เอ', type: 'call' })
    expect(fu.note).toContain('ฟิล์ม, พรม')
    expect(owedFollowup({ owed: ['ฟิล์ม'] }, c1, { today: '2026-12-22', followups: [{ customerId: 'c1', purpose: 'ส่งของค้าง', status: 'pending' }] })).toBeNull()
    expect(owedFollowup({ owed: [] }, c1, { today: '2026-12-22' })).toBeNull()
    const note = customerNoteText({ category: 'delivery_form', summary: 's', customer: { name: 'x', docTypes: ['ใบส่งมอบรถ'] }, booking: { date: '2026-12-21', model: 'Seal', vin: 'LGXCE4CB0P1234567', signed: true, owed: ['ฟิล์ม'] } })
    expect(note).toContain('📦 รับรถใหม่ 21/12/2569 Seal')
    expect(note).toContain('ค้างส่ง: ฟิล์ม')
  })
})

describe('v1.0.2732 LINE bound customer for paper forms', () => {
  it('binds delivery/booking/td forms without a readable name', async () => {
    const { bindResult } = await import('../../workers/lineDoc.js')
    const r = bindResult({ category: 'delivery_form', customer: null, booking: { bookingNo: 'BK-1' } }, { id: 'C1', name: 'วิภา สุขใจ' })
    expect(r.category).toBe('delivery_form')
    expect(r.customer).toMatchObject({ name: 'วิภา สุขใจ', docTypes: ['ใบส่งมอบรถ'] })
    expect(bindResult({ category: 'testdrive_form', customer: { name: 'x', phone: '081', docTypes: ['ใบขอทดลองขับ'] } }, { id: 'C1', name: 'วิภา' }).customer.name).toBe('วิภา')
    expect(bindResult({ category: 'booking_form', customer: null }, null).customer).toBeNull()
  })
})
