import { describe, it, expect } from 'vitest'
import { parseDocReply } from './docReader.js'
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
})
