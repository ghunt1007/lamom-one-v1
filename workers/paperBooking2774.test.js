import { describe, it, expect } from 'vitest'
import { docReadReply } from './lineDoc.js'

const res = { category: 'booking_form', title: 'ใบจอง', summary: '', keyPoints: [], programs: [], customer: { name: 'ก', phone: '', docTypes: [] }, booking: { bookingNo: 'BK1', model: 'S07', price: 1 } }
describe('LINE ใบจองกระดาษที่ยังไม่มีในแอป (2774)', () => {
  it('ให้ลิงก์สร้างใบจอง เฉพาะตอนยังไม่มีใบ', () => {
    const url = 'https://x/ai/doc-reader?open=d1'
    expect(docReadReply(res, { code: 'AB', bk: { booking: null, diffs: [] }, openUrl: url }).text).toContain(url)
    expect(docReadReply(res, { code: 'AB', bk: { booking: { id: 'b', bookingNo: 'BK1' }, diffs: [] }, openUrl: url }).text).not.toContain(url)
    expect(docReadReply(res, { code: 'AB', bk: null, openUrl: url }).text).not.toContain(url)
  })
})
