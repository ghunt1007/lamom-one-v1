import { describe, it, expect } from 'vitest'
import { parseDocReply, affordForDoc, docNewCustomer, newCustomerFromDoc, docReaderPrompt } from './docReader.js'
import { factsIn, factsLabel, parseCustFacts } from './custFacts.js'
import { affordLine, parsePayCustomer, parsePaySpec } from './payQuestions.js'

const doc = customer => parseDocReply(JSON.stringify({ category: 'customer_doc', title: 'สลิป', summary: 's', keyPoints: [], customer: { name: 'มานะ ใจดี', docTypes: ['สลิปเงินเดือน'], ...customer } }))
describe('ภาระผ่อนเดิม', () => {
  it('อ่านจากเอกสาร · ตัวเลขแปลกไม่เอา', () => {
    expect(docReaderPrompt({})).toContain('"debt"')
    expect(doc({ income: 40000, debt: '6,000 บาท' }).customer.debt).toBe(6000)
    for (const d of [0, '', null, 100, 9e6, 'ไม่มี']) expect(doc({ income: 40000, debt: d }).customer.debt).toBeUndefined()
    expect(newCustomerFromDoc({ name: 'ก', debt: 6000, income: 40000 }).extra).toMatchObject({ monthlyDebt: 6000, monthlyIncome: 40000 })
  })
  it('ผ่อนไหวเท่าไหร่ หักภาระเดิม', () => {
    expect(affordForDoc(doc({ income: 40000, debt: 6000 }), { id: 'c' }, [])).toContain('10,000 บาท (40% หักที่ผ่อนอยู่เดิม 6,000)')
    expect(affordForDoc(doc({ income: 40000 }), { id: 'c', monthlyDebt: 6000 }, [])).toContain('10,000')
    expect(affordForDoc(doc({ debt: 6000 }), { id: 'c', monthlyIncome: 40000 }, [])).toContain('10,000')
    expect(affordForDoc(doc({ debt: 6000 }), { id: 'c' }, [])).toBe('')
    const spec = { price: 800000, downPct: 20, months: 84 }
    expect(affordLine(spec, 30000)).toContain('✅'); expect(affordLine(spec, 30000, 8000)).toContain('⚠️')
    expect(affordLine(spec, 10000, 50000)).toContain('ผ่อนไหวราว ฿0')
  })
  it('พิมพ์บอกเองได้', () => {
    for (const [t, n] of [['มานะผ่อนบ้านเดือนละ 8000', 8000], ['มานะมีภาระเดือนละ 1 หมื่น', 10000], ['มานะติดหนี้เดือนละ 7,500 บาท', 7500]]) expect(parseCustFacts(t)?.facts.monthlyDebt, t).toBe(n)
    expect(factsLabel({ monthlyDebt: 8000 })).toContain('8,000/เดือน')
    for (const t of ['ผ่อนเดือนละ 8000', 'ผ่อนรถเดือนละ 8000 ไหวไหม']) expect(factsIn(t).monthlyDebt, t).toBeUndefined()
  })
  it('ผ่อนได้เดือนละเท่านี้ → ต้องดาวน์เท่าไหร่', () => {
    const V = [{ brand: 'Deepal', model: 'S05', price: 800000 }]
    for (const [t, n] of [['มานะผ่อนเดือนละ 8000 ได้', 8000], ['มานะผ่อนไหวเดือนละหมื่น', 10000]]) { const p = parsePayCustomer(t); expect(parsePaySpec(`S05 ${p.rest}`, V).wantMonthly, t).toBe(n) }
    expect(parsePayCustomer('มานะผ่อน 60 งวด').rest).toBe('60 งวด')
    expect(affordLine({ price: 800000, wantMonthly: 8000 }, 30000)).toContain('✅ ผ่อน ฿8,000'); expect(affordLine({ price: 800000, wantMonthly: 8000 }, 30000, 9000)).toContain('⚠️')
  })
})
import { custAsk, custAskLine } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { otherCar } from './quickBooking.js'
describe('คำของเซลส์', () => {
  it('ที่อยู่ลงช่องลูกค้า · ถามไฟแนนซ์โอน · ของแต่ง', () => {
    expect(parseCustFacts(normalizeQuery('ที่อยู่มานะ 99/1 บางบัวทอง'))?.facts).toEqual({ address: '99/1 บางบัวทอง' })
    expect(custAsk('ที่อยู่มานะ')).toEqual({ who: 'มานะ', topic: 'address' })
    for (const t of ['ไฟแนนซ์โอนค่ารถมานะแล้วหรือยัง', 'ค่ารถมานะเข้าหรือยัง']) expect(custAsk(t), t).toEqual({ who: 'มานะ', topic: 'finpaid' })
    expect(custAskLine('finpaid', { b: { status: 'ส่งมอบแล้ว', finPaidDate: '2026-12-20', finPaidAmount: 700000 } })).toBe('💰 ไฟแนนซ์โอนค่ารถแล้ว 20/12/2569 · ฿700,000')
    expect(custAskLine('finpaid', { b: { status: 'ส่งมอบแล้ว' } })).toContain('ยังไม่มีบันทึก')
    expect(custAsk('มานะสั่งของแต่งอะไรบ้าง')).toEqual({ who: 'มานะ', topic: 'gift' })
    for (const t of ['ร้านมีของแต่งอะไรบ้าง', 'รถเรามีของแต่งอะไรบ้าง', 'มีของแต่งอะไรบ้าง']) expect(custAsk(t), t).toBeNull()
  })
  it('จองคนละรุ่นกับใบเดิม', () => {
    const b = { brand: 'Deepal', model: 'S07' }
    expect(otherCar('&car=s05%20max', b)).toBe('S05 MAX'); expect(otherCar('&car=s07', b)).toBe(''); expect(otherCar('', b)).toBe('')
  })
})
