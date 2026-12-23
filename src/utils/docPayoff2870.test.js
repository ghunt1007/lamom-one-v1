import { describe, it, expect } from 'vitest'
import { parseDocReply, tradeInPlan, insurancePlan, insuranceLine, docReaderPrompt, catFromWords } from './docReader.js'
const read = o => parseDocReply(JSON.stringify(o))
const c = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ' }
const letter = read({ category: 'trade_in', title: 'ยอดปิดบัญชี', customer: { name: 'วิภา ทดสอบ' }, car: { brand: 'Honda', model: 'City', plate: '1กก 1234', payoff: true, financeCo: 'กสิกร', loanLeft: '312,000', payoffUntil: '2026-12-31' } })
describe('ใบแจ้งยอดปิดบัญชี', () => {
  it('อ่านยอด + วันหมดอายุ', () => expect(letter.car).toMatchObject({ payoff: true, loan: true, loanLeft: 312000, payoffUntil: '2026-12-31' }))
  it('ใส่ยอดหนี้ให้รถเทิร์นที่มี บอกส่วนต่าง', () => {
    const p = tradeInPlan(letter.car, c, [{ id: 't1', customerId: 'c1', oldCar: 'Honda City', plate: '1กก 1234', status: 'offered', offerPrice: 400000, outstandingLoan: 350000, mileage: 1 }], { today: '2026-12-23' })
    expect(p).toMatchObject({ id: 't1', patch: { outstandingLoan: 312000, payoffUntil: '2026-12-31' } })
    expect(p.patch.offerPrice).toBeUndefined()
    expect(p.info).toMatch(/312,000.*เดิม 350,000.*31\/12\/2569.*88,000/)
  })
  it('หนี้มากกว่าราคารับซื้อ = เตือน · เอกสารทั่วไปไม่ทับยอดเดิม', () => {
    expect(tradeInPlan(letter.car, c, [{ id: 't1', customerId: 'c1', oldCar: 'Honda City', status: 'offered', offerPrice: 300000 }], {}).info).toMatch(/หนี้มากกว่า.*12,000/)
    expect(tradeInPlan({ brand: 'Honda', model: 'City', loanLeft: 99000 }, c, [{ id: 't1', customerId: 'c1', oldCar: 'Honda City', outstandingLoan: 350000, status: 'offered' }], {})).toBeNull()
  })
  it('ยังไม่มีรายการ = เพิ่มใหม่พร้อมยอดหนี้', () => {
    expect(tradeInPlan(letter.car, c, [], { today: '2026-12-23' }).create).toMatchObject({ outstandingLoan: 312000, payoffUntil: '2026-12-31', status: 'appraisal' })
    expect(tradeInPlan(letter.car, c, [], {}).create.note).toContain('ยอดปิดบัญชี 312,000')
  })
})
describe('ใบเสนอเบี้ยประกัน', () => {
  const q = read({ category: 'insurance_policy', title: 'เทียบเบี้ย', customer: { name: 'วิภา' }, insurance: { isQuote: true, model: 'S07', expiryDate: '2027-12-01', offers: [{ insurer: 'ก', type: 'class1', premium: '28,000', coverAmount: 900000, repair: 'ซ่อมศูนย์' }, { insurer: 'ข', type: 'ชั้น 2+', premium: 12000 }] } })
  it('ไม่สร้างกรมธรรม์ แสดงเรียงถูกสุด', () => {
    expect(insurancePlan(q.insurance, c, [])).toBeNull()
    expect(insuranceLine(q.insurance)).toMatch(/ยังไม่ซื้อ[\s\S]*ข ชั้น 2\+ เบี้ย 12,000 ✅ ถูกสุด[\s\S]*ก ชั้น 1 เบี้ย 28,000 · ทุน 900,000 · ซ่อมศูนย์/)
  })
  it('กรมธรรม์จริงยังทำงานเหมือนเดิม', () => {
    const r = read({ category: 'insurance_policy', insurance: { insurer: 'ก', policyNo: 'P1', type: 'class1', premium: 20000, expiryDate: '2027-12-01' } })
    expect(r.insurance.isQuote).toBeUndefined(); expect(insurancePlan(r.insurance, c, []).create.expiryDate).toBe('2027-12-01')
  })
})
it('คำสั่ง AI รู้จักโน้ตที่เซลส์จด', () => { expect(docReaderPrompt({})).toMatch(/โน้ต\/สมุดที่เซลส์จด/); expect(catFromWords('ยอดปิดบัญชีรถเก่า')).toBe('trade_in') })
