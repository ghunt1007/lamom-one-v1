import { describe, it, expect } from 'vitest'
import { planLeadImport } from './leadImport.js'
import { normalizeProgram } from './salesPrograms.js'
import { parseDocReply, parseTarget, DOC_CATEGORIES } from './docReader.js'
import { looseFinResult, looseCategory, looseInterest, looseYes, looseMonth, looseText } from './looseRead.js'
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
  it('แคมเปญปี พ.ศ. และเป้าขายที่บอกชื่อเดือน', () => {
    const p = normalizeProgram({ type: 'brand', title: 'โปร', dateFrom: '2569-12-01', dateTo: '31 ธ.ค. 69', amount: '10,000.-' })
    expect([p.dateFrom, p.dateTo, p.amount]).toEqual(['2026-12-01', '2026-12-31', 10000])
    expect(normalizeProgram({ type: 'finance', rates: [{ down: '25% ขึ้นไป', months: '60 งวด', rate: '2.79%' }] }).rates).toEqual([{ down: 25, months: 60, rate: 2.79 }])
    const t = parseTarget({ year: '69', months: [{ month: 'ม.ค.', units: '12 คัน' }, { month: 'ธันวาคม', units: 20 }, { month: 3, units: 5 }] })
    expect(t.year).toBe(2026)
    expect([t.units[0], t.units[2], t.units[11]]).toEqual([12, 5, 20])
    expect(['13', '0', 'รวม', '', 'Jan', 'มี.ค. 69'].map(looseMonth)).toEqual([0, 0, 0, 0, 1, 3])
  })
  it('รายชื่อที่มีสองเบอร์: เบอร์แรกโทรได้ เบอร์สองอยู่ในหมายเหตุ', () => {
    const r = parse(JSON.stringify({ category: 'lead_list', summary: 'x', leads: [{ name: 'คุณ ก', phone: '081-234-5678, 089-111-2222', note: 'สนใจ S07' }, { name: 'ข', phone: 812345679 }] }))
    expect(r.leads.map(l => [l.phone, l.note])).toEqual([['0812345678', 'สนใจ S07 · เบอร์สำรอง 0891112222'], ['0812345679', '']])
    const p = planLeadImport([{ 'ชื่อ': 'ก', 'เบอร์โทร': '081-234-5678 / 089-111-2222' }], [])
    expect([p.creates[0].phone, p.creates[0].notes]).toEqual(['0812345678', 'เบอร์สำรอง 0891112222'])
  })
  it('คำว่า "ไม่ระบุ" ไม่กลายเป็นชื่อลูกค้า และรายการซ้อนไม่ขึ้น [object Object]', () => {
    const a = parse(JSON.stringify({ category: 'customer_doc', summary: 'บัตร', customer: { name: 'ไม่ระบุ', phone: 'N/A' } }))
    expect(a.customer).toBe(null)
    const b = parse(JSON.stringify({ category: 'campaign', summary: ['บรรทัด 1', 'บรรทัด 2'], models: [{ name: 'S07' }, { model: 'L07' }], keyPoints: [{ text: 'ฟรีประกัน' }, null, '-'] }))
    expect([b.summary, b.models, b.keyPoints]).toEqual(['บรรทัด 1, บรรทัด 2', 'S07, L07', ['ฟรีประกัน']])
    expect(looseText('ไม่ระบุสีรถ แต่ขอสีขาว')).toBe('ไม่ระบุสีรถ แต่ขอสีขาว')
  })
})
