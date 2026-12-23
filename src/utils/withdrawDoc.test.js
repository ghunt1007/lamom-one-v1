import { describe, it, expect } from 'vitest'
import { withdrawFormCheck, withdrawCheckLines, withdrawPrefill } from './withdrawDoc.js'
import { parseDocReply, catFromWords, docReaderPrompt } from './docReader.js'
import { docReadReply } from '../../workers/lineDoc.js'

const w = { bookingNo: 'BK-1', date: '2026-12-20', reason: 'ไฟแนนซ์ไม่ผ่าน', refund: 4000, signed: true }
const c = { id: 'c1', firstName: 'ก', lastName: 'ข', phone: '0811111111' }
const bk = o => ({ id: 'b1', bookingNo: 'BK-1', customerId: 'c1', status: 'รอรถ', bookingDate: '2026-12-01', bookingDeposit: 5000, ...o })

describe('ใบขอถอนจอง (2777)', () => {
  it('หาใบจองจากเลข/ลูกค้า + บอกว่าถอนแล้วหรือยัง', () => {
    expect(withdrawFormCheck(w, null, [bk()])).toMatchObject({ withdrawn: false, booking: { id: 'b1' } })
    const y = withdrawFormCheck({ ...w, bookingNo: '' }, c, [bk({ id: 'old', status: 'ถอนจอง', bookingDate: '2026-12-10' }), bk(), bk({ id: 'd', status: 'ส่งมอบแล้ว' })])
    expect(y.booking.id).toBe('b1'); expect(y.many).toBe(false)
    expect(withdrawFormCheck(w, null, []).booking).toBe(null)
    expect(withdrawCheckLines(withdrawFormCheck(w, null, [bk()]), w).join()).toContain('ในแอปยังเป็น "รอรถ"')
    expect(withdrawCheckLines(withdrawFormCheck(w, null, [bk({ status: 'ถอนจอง', refundStatus: 'รอคืนเงิน', refundAmount: 4000 })]), w)[0]).toContain('รอการเงินคืนเงินลูกค้า 4,000')
  })
  it('เติมฟอร์ม: หมวด วันที่ ยอดหัก', () => {
    expect(withdrawPrefill(w, bk(), '2026-12-22')).toEqual({ id: 'b1', date: '2026-12-20', reason: 'ไฟแนนซ์ไม่ผ่าน', category: 'finance', competitor: '', deduct: 1000 })
    expect(withdrawPrefill({ reason: 'บริการไม่ดี', date: '2027-01-01' }, bk(), '2026-12-22')).toMatchObject({ category: 'other', date: '', deduct: 0 })
    expect(withdrawPrefill({ competitor: 'BYD' }, bk()).category).toBe('competitor')
    expect(withdrawPrefill({}, bk()).category).toBe('')
  })
  it('AI ตอบ → อ่านครบ ปิดเลขบัตร', () => {
    const r = parseDocReply(JSON.stringify({ category: 'withdraw_form', title: 't', summary: 's', booking: { ...w, reason: 'กู้ไม่ผ่าน 1-1234-56789-01-2' }, customer: { name: 'ก ข' } }))
    expect(r.booking).toMatchObject({ bookingNo: 'BK-1', refund: 4000, signed: true }); expect(r.booking.reason).not.toContain('56789')
    expect(docReaderPrompt({ today: '2026-12-22' })).toContain('withdraw_form')
  })
  it('คำสั่งจัดประเภท + LINE มีลิงก์ถอนจอง', () => {
    expect(catFromWords('ใบถอนจอง')).toBe('withdraw_form'); expect(catFromWords('ใบจอง')).toBe('booking_form')
    const res = { category: 'withdraw_form', title: 't', summary: '', keyPoints: [], programs: [], customer: { name: 'ก', docTypes: [] }, booking: w }
    const t = docReadReply(res, { code: 'A', bk: withdrawFormCheck(w, c, [bk()]), openUrl: 'https://x/d' }).text
    expect(t).toContain('📤 กดถอนจองในแอป'); expect(t).toContain('https://x/d')
  })
})
