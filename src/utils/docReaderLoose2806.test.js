import { describe, it, expect } from 'vitest'
import { parseDocReply, DOC_CATEGORIES } from './docReader.js'
import { looseFinResult, looseCategory, looseInterest, looseYes } from './looseRead.js'
const parse = parseDocReply
describe('AI ตอบตามที่พิมพ์ในเอกสาร (ไม่ใช่รูปแบบที่ขอ)', () => {
  it('สลิป: ยอด ".-" และเวลาไทยยังเข้าครบ', () => {
    const r = parse(JSON.stringify({ category: 'payment_slip', summary: 'สลิป', slip: { amount: '5,000.-', paidAt: '22/12/2569 14.30 น.', bank: 'กสิกร' } }))
    expect(r.slip.amount).toBe(5000)
    expect(r.slip.paidAt).toBe('2026-12-22T14:30')
  })
  it('ผลไฟแนนซ์: ยอดเป็นล้านและงวดมีหน่วย', () => {
    const r = parse(JSON.stringify({ category: 'finance_result', summary: 'ผล', finance: { result: 'approved', loanAmount: '1.2 ล้านบาท', months: '60 งวด', down: '๒๐๐,๐๐๐' } }))
    expect(r.finance.loanAmount).toBe(1200000)
    expect(r.finance.months).toBe(60)
    expect(r.finance.down).toBe(200000)
  })
  it('ผลไฟแนนซ์เป็นภาษาไทย ไม่กลับด้านและไม่เดา', () => {
    const f = x => looseFinResult(x)
    for (const x of ['อนุมัติ', 'อนุมัติแล้ว', 'ผ่านการอนุมัติ', 'ผ่าน', 'Approved']) expect(f(x), x).toBe('approved')
    for (const x of ['ไม่อนุมัติ', 'ไม่ผ่าน', 'ไม่ผ่านการอนุมัติ', 'ปฏิเสธ', 'Not Approved', 'Rejected', 'declined']) expect(f(x), x).toBe('rejected')
    for (const x of ['อนุมัติแบบมีเงื่อนไข', 'conditional']) expect(f(x), x).toBe('conditional')
    for (const x of ['รออนุมัติ', 'รอผล', 'ยังไม่อนุมัติ', 'อยู่ระหว่างพิจารณา', 'เอกสารครบ รออนุมัติ', 'ธนาคารยังไม่อนุมัติ', '', null, 'อื่นๆ', {}]) expect(f(x)).toBe('pending')
  })
  it('ชนิดเอกสาร ความสนใจ ลายเซ็น', () => {
    const c = x => looseCategory(x, DOC_CATEGORIES)
    expect(c('Payment Slip')).toBe('payment_slip')
    expect(c('สลิปโอนเงิน')).toBe('payment_slip')
    expect(c(DOC_CATEGORIES.trade_in.label)).toBe('trade_in')
    for (const x of ['constructor', 'toString', '', null, 'อะไรก็ไม่รู้']) expect(c(x)).toBe('')
    for (const k of Object.keys(DOC_CATEGORIES)) expect(c(k)).toBe(k)
    expect(['hot', 'สนใจมาก', 'อุ่น', 'ไม่สนใจ', ''].map(looseInterest)).toEqual(['hot', 'hot', 'warm', 'cold', ''])
    expect([true, 'มี', 'ไม่มี', '', false, null].map(looseYes)).toEqual([true, true, false, false, false, false])
  })
})
