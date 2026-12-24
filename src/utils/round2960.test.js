import { describe, it, expect } from 'vitest'
import { DOC_LINKS, linkPlan, linkMore } from './docLinks.js'
import { LINK_SAMPLES } from './docLinks.samples.js'
import { moreAsk, finDraftAnswer, finSentAnswer, canAffordAnswer } from './moreAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { salesAlias } from './salesPhrase.js'
import { custAsk } from './custAsk.js'
import { catFromWords } from './docReader.js'
const read = raw => ({ category: 'loan_form', links: DOC_LINKS.loan_form.clean(raw) })
const cust = { id: 'c1', firstName: 'สมศรี', lastName: 'ทดสอบ', phone: '0812345678', assignedTo: 'วิภา', bookingId: 'b1' }
const ctx = (o = {}) => ({ today: '2026-12-24', customers: [cust], existing: { finance_applications: [] }, ...o })
describe('v1.0.2960 ใบคำขอสินเชื่อ', () => {
  it('→ ร่างใบยื่น + อาชีพ/รายได้ในแฟ้มที่ยังว่าง', () => {
    const p = linkPlan(read(LINK_SAMPLES.loan_form), ctx())
    expect(p.items[0]).toMatchObject({ col: 'finance_applications', data: { status: 'draft', customerId: 'c1', bookingId: 'b1', salesperson: 'วิภา', loanAmount: 719200, tenure: 72, occupation: 'พนักงานบริษัทเอกชน' } })
    expect(p.items[0].data.monthlyPayment).toBeGreaterThan(11000)
    expect(p.updates).toEqual([expect.objectContaining({ col: 'customers', id: 'c1', patch: { occupation: 'พนักงานบริษัทเอกชน', monthlyIncome: 35000, monthlyDebt: 4000 }, before: { occupation: null, monthlyIncome: null, monthlyDebt: null } })])
  })
  it('มีใบยื่นอยู่แล้ว เติมเฉพาะช่องว่าง ไม่ทับ · คนละธนาคาร = ใบใหม่', () => {
    const app = { id: 'a1', custName: 'สมศรี ทดสอบ', phone: '0812345678', bank: 'กสิกรไทย', status: 'submitted', loanAmount: 700000 }
    const full = { ...cust, occupation: 'เกษตรกร', monthlyIncome: 1, monthlyDebt: 1 }
    const p = linkPlan(read(LINK_SAMPLES.loan_form), ctx({ customers: [full], existing: { finance_applications: [app] } }))
    expect(p.items).toHaveLength(0); expect(p.updates[0]).toMatchObject({ col: 'finance_applications', id: 'a1', patch: { tenure: 72 } })
    expect(p.updates[0].patch).not.toHaveProperty('loanAmount'); expect(p.updates[0].patch).not.toHaveProperty('bank')
    expect(linkPlan(read(LINK_SAMPLES.loan_form), ctx({ existing: { finance_applications: [{ ...app, bank: 'กรุงศรี' }] } })).items).toHaveLength(1)
    expect(linkPlan(read(LINK_SAMPLES.loan_form), ctx({ existing: { finance_applications: [{ ...app, status: 'rejected' }] } })).items).toHaveLength(1)
  })
  it('เตือนลายเซ็น ช่องที่ขาด และผ่อนเกินรายได้', () => {
    const t = linkMore(read([{ name: 'สมศรี ทดสอบ', phone: '0812345678', price: 899000, down: 0, months: 60, rate: 3, income: 20000, signed: false }]), ctx()).join('\n')
    expect(t).toContain('ลายเซ็น'); expect(t).toContain('ธนาคาร · อาชีพ'); expect(t).toMatch(/เกณฑ์ผ่อนไหว 40%/)
    expect(linkMore(read(LINK_SAMPLES.loan_form), ctx({ customers: [] })).join('\n')).toContain('ยังไม่มีในรายชื่อลูกค้า')
    expect(JSON.stringify(read([{ name: 'ก ข', idNo: '1234567890123' }]))).not.toContain('1234567890123')
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('ใบคำขอสินเชื่อ')).toBe('loan_form'); expect(catFromWords('ใบสมัครงาน')).not.toBe('loan_form') })

  it('ถามเคสไฟแนนซ์', () => {
    const K = { 'ใบยื่นไฟแนนซ์ที่ยังเป็นร่าง': { kind: 'findraft' }, 'ใครกรอกใบคำขอแล้วยังไม่ส่งธนาคาร': { kind: 'findraft' }, 'วันนี้ส่งไฟแนนซ์ไปกี่เคส': { kind: 'finsent', day: 'today' }, 'เดือนนี้ยื่นไฟแนนซ์กี่ราย': { kind: 'finsent', day: 'month' }, 'ใครรายได้ไม่พอ': { kind: 'canafford', no: true }, 'ใครงบไม่ถึง': { kind: 'canafford', no: true }, 'ใครผ่อนไหว': { kind: 'canafford', no: false } }
    for (const [q, w] of Object.entries(K)) { expect(moreAsk(q), q).toMatchObject(w); expect(parseLineCommand(q), q).toMatchObject({ type: 'ops', kind: w.kind }) }
    for (const q of ['มาลีผ่อนไหวไหม', 'ใครผ่านไฟแนนซ์วันนี้', 'รายได้ไม่พอทำไง']) expect(moreAsk(q), q).toBe(null)
    const apps = [{ custName: 'ก', status: 'draft', submittedDate: '2026-12-20' }, { custName: 'ข', status: 'approved', submittedDate: '2026-12-24', bank: 'ttb' }, { custName: 'ค', status: 'submitted', submittedDate: '2026-12-02' }]
    expect(finDraftAnswer(apps, '2026-12-24').text).toContain('ค้าง 4 วัน')
    expect(finSentAnswer(apps, { today: '2026-12-24' }).text).toMatch(/ส่งเคสไฟแนนซ์ 1 ราย · ✅ ผ่าน 1[\s\S]*ร่าง ไม่ได้ส่งอีก 1/)
    expect(finSentAnswer(apps, { today: '2026-12-24', day: 'month' }).n).toBe(2)
  })
  it('ใครผ่อนไหว/ไม่ไหว คิดจากรายได้ − ภาระเดิม', () => {
    const cs = [{ firstName: 'ไหว', monthlyIncome: 60000, interestedModel: 'S05' }, { firstName: 'ไม่ไหว', monthlyIncome: 30000, monthlyDebt: 3000, interestedModel: 'S05' }, { firstName: 'ไม่รู้รายได้', interestedModel: 'S05' }], o = { priceOf: () => 899000 }
    const no = canAffordAnswer(cs, { no: true, ...o }), ok = canAffordAnswer(cs, o)
    expect(no.n).toBe(1); expect(no.text).toMatch(/ไม่ไหว · S05 · ผ่อนไหว ฿9,000.*→ ดาวน์ 30% ถึงจะไหว/); expect(ok.text).toContain('ไหว · S05'); expect(ok.n).toBe(1)
    expect(canAffordAnswer([cs[2]], o).text).toContain('โยนสลิปเงินเดือน')
  })
  it('คำพูดไฟแนนซ์', () => {
    expect(custAsk('มาลีภาระหนี้เท่าไหร่')).toMatchObject({ topic: 'job', who: 'มาลี' })
    expect(salesAlias('เปิดใบยื่นไฟแนนซ์มาลี')).toBe('มาลีไฟแนนซ์ถึงไหนแล้ว'); expect(salesAlias('กสิกรอนุมัติกี่วัน')).toBe('ไฟแนนซ์ไหนอนุมัติเร็วสุด')
    expect(salesAlias('ปิดยอดก่อนกำหนดได้ส่วนลดไหม')).toBe('ปิดไฟแนนซ์ก่อนกำหนดได้ส่วนลดไหม')
  })

  it('LAMI ไม่เปลี่ยนคำถามเรื่องเอกสารเป็นผลไฟแนนซ์', async () => {
    const { normalizeQuery } = await import('./queryNormalize.js'), { isIncomeQuestion } = await import('./incomeBrief.js'), { faqKind } = await import('../../workers/lineFaq.js')
    expect(normalizeQuery('โยนใบคำขอสินเชื่อได้ไหม')).toContain('โยนใบคำขอ'); expect(normalizeQuery('โยนใบคำขอสินเชื่อได้ไหม')).not.toContain('ผ่านยัง')
    expect(isIncomeQuestion('ใครรายได้ไม่พอ')).toBe(false); expect(isIncomeQuestion('รายได้เดือนนี้เท่าไหร่')).toBe(true)
    expect(faqKind('ปิดยอดก่อนกำหนดได้ส่วนลดไหม')).toBe('ask')
  })
})
