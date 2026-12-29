import { describe, it, expect } from 'vitest'
import { cleanFinPayRows, finPayPlan, finPayLines, finPayPatch, finPayWaiting, isFinPayQuestion, finPayAnswer, finPayMorningLine, bankFinRows, payoutSpeed, payoutLate, waitText } from './finPayDoc.js'
import { parseDocReply, defaultSavePlan } from './docReader.js'

const bks = [
  { id: 'a', custName: 'นายเอ ใจดี', bookingNo: 'BK-1', vin: 'LVTDB123456789012', status: 'ส่งมอบแล้ว', financeAmount: 800000 },
  { id: 'b', custName: 'บี มีสุข', bookingNo: 'BK-2', status: 'รอรถ', financeAmount: 500000 },
  { id: 'b2', custName: 'บี มีสุข', bookingNo: 'BK-3', status: 'รอรถ', financeAmount: 600000 },
  { id: 'c', custName: 'ซี', status: 'ส่งมอบแล้ว', financeAmount: 400000, finPaidAmount: 400000 },
  { id: 'd', custName: 'ดี', status: 'ถอนจอง', financeAmount: 1 },
]
const rows = l => cleanFinPayRows(l)
describe('finPayDoc', () => {
  it('จับคู่ด้วยเลขใบจอง/VIN/ชื่อ และไม่ลงซ้ำ', () => {
    const p = finPayPlan(rows([
      { custName: 'เอ ใจดี', vin: '456789012', amount: '785,000.50', date: '25/12/2569', ref: 'T1', note: 'หักค่าประกัน' },
      { custName: 'บี มีสุข', loanAmount: 600000, amount: 600000 }, { custName: 'บี มีสุข', amount: 1000 },
      { custName: 'ซี', amount: 400000 }, { custName: 'ซี', amount: 390000 }, { custName: 'ดี', amount: 5 }, { custName: 'ไม่มียอด' }]), bks)
    expect(p.rows.map(x => x.state)).toEqual(['ok', 'ok', 'many', 'same', 'diff', 'missing'])
    expect(p.rows[1].b.id).toBe('b2')
    expect(p.ok[0].short).toBe(14999.5)
    expect(finPayPatch(p.ok[0], '2026-12-26')).toEqual({ finPaidAmount: 785000.5, finPaidDate: '2026-12-25', finPaidRef: 'T1' })
    expect(finPayPatch(p.ok[1], '2026-12-26').finPaidDate).toBe('2026-12-26')
    const t = finPayLines(p).join('\n')
    expect(t).toContain('น้อยกว่ายอดจัด 14,999.5 บาท (หักค่าประกัน)')
    expect(t).toContain('25/12/2569')
  })
  it('คันเดียวกันสองแถวในเอกสาร ไม่ลงซ้ำ · VIN คนละคันไม่จับด้วยชื่อ', () => {
    expect(finPayPlan(rows([{ bookingNo: 'BK1', amount: 1 }, { bookingNo: 'BK-1', amount: 2 }]), bks).rows.map(x => x.state)).toEqual(['ok', 'diff'])
    expect(finPayPlan(rows([{ custName: 'เอ ใจดี', vin: 'XXXXX999999999999', amount: 1 }]), bks).rows[0].state).toBe('missing')
  })
  it('รถส่งมอบแล้วแต่เงินยังไม่เข้า', () => {
    const w = finPayWaiting([{ ...bks[0], actualDeliveryDate: '2026-12-25' }, { ...bks[0], id: 'old', actualDeliveryDate: '2026-12-01' }, { ...bks[0], id: 'cash', actualDeliveryDate: '2026-12-25', finStatus: 'ซื้อสด' }, { ...bks[3], actualDeliveryDate: '2026-12-25' }, { ...bks[1], actualDeliveryDate: '2026-12-25' }], '2026-12-30')
    expect(w.map(x => [x.b.id, x.days])).toEqual([['a', 5]])
  })
  it('อ่านจากคำตอบ AI', () => {
    const r = parseDocReply(JSON.stringify({ category: 'finance_payout', title: 'x', cars: [{ custName: 'เอ', amount: '1,000', bank: 'KK' }] }))
    expect(r.cars).toHaveLength(1)
    expect(defaultSavePlan(r).finpay).toBe(true)
  })
})
describe('ถาม/รายงาน/Statement (v1.0.2909)', () => {
  const w = { ...bks[0], actualDeliveryDate: '2026-12-25', salesName: 'วิภา', financeCo: 'กสิกร' }
  it('เข้าใจคำถาม ไม่ปนกับเรื่องลูกค้าโอน', () => {
    for (const q of ['ไฟแนนซ์ยังไม่โอนค่ารถคันไหนบ้าง', 'รอไฟแนนซ์โอนกี่คัน', 'ค่ารถยังไม่เข้ามีคันไหน', 'แบงก์ไหนยังไม่จ่ายค่ารถ']) expect([q, isFinPayQuestion(q)]).toEqual([q, true])
    for (const q of ['ลูกค้ายังไม่โอนเงินจอง', 'ไฟแนนซ์ไม่ผ่านใครบ้าง', 'รอไฟแนนซ์', 'ใครยังไม่โอนดาวน์', 'ไฟแนนซ์รอผล']) expect([q, isFinPayQuestion(q)]).toEqual([q, false])
  })
  it('ตอบ + เตือนเช้าเมื่อเกิน 7 วัน', () => {
    expect(finPayAnswer([w], '2026-12-30').text).toContain('800,000 บาท · ส่งมอบ 25/12/2569 (5 วัน) · 👤 วิภา')
    expect(finPayAnswer([], '2026-12-30').n).toBe(0)
    expect(finPayMorningLine([w], '2026-12-30')).toBe('')
    expect(finPayMorningLine([w], '2027-01-02')).toContain('1 คัน: นายเอ ใจดี (8 วัน)')
  })
  it('Statement: ยอดตรงคันเดียวเท่านั้น', () => {
    const t = [{ date: '2026-12-28', amount: 800000 }, { date: '2026-12-28', amount: -500 }]
    expect(finPayPlan(bankFinRows(t, [w], '2026-12-30'), [w]).ok).toHaveLength(1)
    expect(bankFinRows([...t, t[0]], [w], '2026-12-30')).toHaveLength(0)
    expect(bankFinRows(t, [w, { ...w, id: 'z' }], '2026-12-30')).toHaveLength(0)
  })
})
describe('ตามเงินค่ารถ', () => {
  const p = (d, x = {}) => ({ financeCo: 'ทีทีบี', actualDeliveryDate: '2026-12-01', finPaidAmount: 1, finPaidDate: d, ...x })
  it('จังหวะโอนของแต่ละธนาคาร ต้องมี 3 คันขึ้นไป', () => {
    expect(payoutSpeed([p('2026-12-03'), p('2026-12-04'), p('2026-12-20'), p('2026-12-02', { financeCo: 'กรุงศรี' })])).toEqual({ 'ทีทีบี': 3 })
    const x = days => ({ days, b: { financeCo: 'ทีทีบี' } })
    expect([payoutLate(x(5), { 'ทีทีบี': 3 }), payoutLate(x(6), { 'ทีทีบี': 3 }), payoutLate(x(6)), payoutLate(x(7))]).toEqual([false, true, false, true])
  })
  it('ถึงวันตามแล้วขึ้นรายงานเช้าแม้ยังไม่ครบ 7 วัน', () => {
    const b = { status: 'ส่งมอบแล้ว', custName: 'เอ', financeAmount: 5, actualDeliveryDate: '2026-12-26', finWaitWhy: 'รอธนาคารตรวจ', finWaitNext: '2026-12-29' }
    expect(finPayMorningLine([b], '2026-12-28')).toBe(''); expect(finPayMorningLine([b], '2026-12-29')).toContain('เอ (3 วัน รอธนาคารตรวจ)')
    expect(waitText(b, '2026-12-30')).toContain('เลยแล้ว'); expect(waitText({})).toBe('')
  })
})
