// (v1.0.2874) ถามเรื่องเอกสารที่โยนให้ AI + สลิปรอตรวจ (LAMI + LINE)
import { describe, it, expect } from 'vitest'
import { docAskSpec, docAskAnswer, finDocsWhoAnswer } from './docAsk.js'
import { parseOpsSpec, slipWaitAnswer, noteSearchTerm, modelEtaAsk, incomingAnswer } from './opsQuestions.js'
import { salesPhraseRewrite } from './salesPhrase.js'
import { custAsk, custAskLine } from './custAsk.js'
import { isRateQuestion } from './payQuestions.js'
import { DOC_CATEGORIES, isRivalPromoQuestion, rivalPromoBrand, rivalPromoText } from './docReader.js'

const T = '2026-12-23', at = (d, h = '03') => `${d}T${h}:00:00.000Z`
describe('จับคำถาม', () => {
  it('เอกสาร', () => {
    const m = q => docAskSpec(q)
    expect(m('เอกสารไหนยังไม่ได้บันทึก')).toEqual({ kind: 'docask', mode: 'unsaved' })
    expect(m('เอกสารที่อ่านวันนี้มีอะไรบ้าง')).toEqual({ kind: 'docask', mode: 'list', day: 'today' })
    expect(m('ประกาศล่าสุดว่ายังไง')).toEqual({ kind: 'docask', mode: 'latest', cat: 'knowledge' })
    expect(m('แคมเปญที่อัปโหลดล่าสุด')).toEqual({ kind: 'docask', mode: 'latest', cat: 'campaign' })
    for (const q of ['ส่งเอกสารเคลมภายในวันไหน', 'กำหนดส่งเอกสารเคลมแคมเปญวันไหน']) expect(m(q), q).toMatchObject({ mode: 'dates', word: 'เคลม' })
    expect(m('สลิปที่รอตรวจมีกี่ใบ')).toEqual({ kind: 'slipwait' })
    for (const q of ['เคลมประกันค้างกี่เรื่อง', 'เอกสารไฟแนนซ์ใช้อะไรบ้าง', 'ใบเสนอล่าสุดของวิภา', 'วิภาขาดเอกสารอะไร', 'ประกาศ: พรุ่งนี้ประชุม 9 โมง', 'โปรเดือนนี้มีอะไรบ้าง']) expect(m(q), q).toBe(null)
    expect(parseOpsSpec('รอรถ S07 นานไหม')).toMatchObject({ kind: 'leadtime' })
    expect(noteSearchTerm('ลูกค้าบอกว่าแพงตอบยังไง')).toBe('')
    expect(noteSearchTerm('ใครบอกว่าแพง')).toBe('แพง')
  })
  it('ถามของลูกค้าคนหนึ่ง', () => {
    for (const [q, topic] of [['หาเอกสารของวิภา', 'docs'], ['ขอดูบัตรประชาชนวิภา', 'docs'], ['วิภาส่งสลิปมาหรือยัง', 'pay'], ['ใบอนุมัติวิภามาหรือยัง', 'fin'], ['วิภาอนุมัติเท่าไหร่', 'fin'], ['วิภาได้ดอกเบี้ยเท่าไหร่', 'loan']]) expect(custAsk(q), q).toEqual({ who: 'วิภา', topic })
    for (const q of ['กสิกรดอกเบี้ยเท่าไหร่', 'ตอนนี้ดอกเบี้ยเท่าไหร่', 'ดอกเบี้ย S07 เท่าไหร่']) { expect(custAsk(q), q).toBe(null); expect(isRateQuestion(q), q).toBe(true) }
    expect(isRateQuestion('วิภาได้ดอกเบี้ยเท่าไหร่')).toBe(false)
    expect(custAskLine('fin', { b: { status: 'รอส่งมอบ', finStatus: 'ผ่าน', financeCo: 'กสิกร', financeAmount: 800000 } })).toMatch(/กสิกร · ✅ ผ่านแล้ว.*ยอดจัด ฿800,000/)
  })
})
describe('คำตอบ', () => {
  const docs = [
    { id: 1, category: 'knowledge', title: 'ประกาศส่งเคลม', summary: 'ส่งเอกสารภายใน 5 ม.ค.', keyPoints: ['ครบทุกคัน'], status: 'saved', createdAt: at('2026-12-21'), byName: 'เอ' },
    { id: 2, category: 'campaign', title: 'ลด S07', summary: 'ลด 3 หมื่น', validTo: '2026-12-20', status: 'saved', createdAt: at('2026-12-22'), byName: 'เอ' },
    { id: 3, category: 'customer_doc', title: 'บัตร', customerName: 'วิภา', status: 'read', createdAt: at('2026-12-22', '20'), byName: 'บี' },
  ]
  const run = (spec, o = {}) => docAskAnswer({ docs, cats: DOC_CATEGORIES, tasks: [{ title: '📌 ส่งเอกสารเคลมแคมเปญ', dueDate: '2027-01-05', status: 'todo' }, { title: '📌 ประชุม', dueDate: '2026-12-25', status: 'todo' }, { title: '📌 ส่งเคลม', dueDate: '2026-12-01', status: 'todo' }] }, spec, { today: T, ...o })
  it('ล่าสุด / ยังไม่บันทึก / วันนี้ (เวลาไทย) / กำหนดวัน', () => {
    expect(run({ mode: 'latest', cat: 'knowledge' }).text).toBe('📘 ล่าสุด: ประกาศส่งเคลม (21/12/2569)\nส่งเอกสารภายใน 5 ม.ค.\n• ครบทุกคัน')
    expect(run({ mode: 'latest', cat: 'campaign' }).text).toContain('⚠️ หมดเขตแล้ว')
    expect(run({ mode: 'unsaved' }).text).toContain('บัตร · วิภา · 23/12/2569')
    expect(run({ mode: 'unsaved' }, { mine: d => d.byName === 'เอ' }).n).toBe(0)
    expect(run({ mode: 'list', day: 'today' }).n).toBe(1)
    expect(run({ mode: 'list', day: 'today' }, { see: d => d.category !== 'customer_doc' }).n).toBe(0)
    expect(run({ mode: 'dates', word: 'เคลม' }).text).toBe('📌 วันกำหนดจากเอกสาร (เคลม)\n• 05/01/2570 (อีก 13 วัน) — ส่งเอกสารเคลมแคมเปญ')
    expect(docAskAnswer({}, { mode: 'dates' }, { today: T }).text).toContain('ยังไม่มีกำหนดวัน')
  })
  it('ใครขาดเอกสาร', () => {
    for (const q of ['ใครขาดเอกสารบ้าง', 'ลูกค้าคนไหนเอกสารไฟแนนซ์ยังไม่ครบ', 'เอกสารไฟแนนซ์ใครยังไม่ครบ']) expect(docAskSpec(q), q).toEqual({ kind: 'findocswho' })
    expect(docAskSpec('วิภาขาดเอกสารอะไร')).toBe(null)
    const r = finDocsWhoAnswer([{ custName: 'วิภา', bank: 'กสิกร', status: 'draft', documents: [], occupation: '' }, { custName: 'เอ', status: 'approved', documents: [] }])
    expect(r.n).toBe(1); expect(r.text).toContain('วิภา (กสิกร) · ได้ 0/')
    expect(finDocsWhoAnswer([]).n).toBe(0)
  })
  it('โปรยี่ห้ออื่น', () => {
    for (const [q, b] of [['BYD ลดเท่าไหร่', 'BYD'], ['MG มีโปรอะไรบ้าง', 'MG'], ['โปร BYD ตอนนี้', 'BYD'], ['BYD Seal ลดเท่าไหร่', 'BYD'], ['ฮอนด้าแถมอะไร', 'ฮอนด้า']]) { expect(rivalPromoBrand(q), q).toBe(b); expect(isRivalPromoQuestion(q)).toBe(true) }
    for (const q of ['S07 ลดเท่าไหร่', 'โปร S07', 'วิภาเทียบ BYD อยู่', 'BYD ราคาเท่าไหร่', 'วิภาบอกว่า BYD ลดเยอะกว่า']) expect(isRivalPromoQuestion(q), q).toBe(false)
    const l = [{ title: 'ลด 1 แสน', brand: 'BYD', models: 'Seal' }, { title: 'ผ่อน 0%', brand: 'MG', models: '4' }]
    expect(rivalPromoText(l, 'BYD')).toMatch(/1 รายการ\n• BYD Seal: ลด 1 แสน$/)
    expect(rivalPromoText(l, 'ฮอนด้า')).toContain('ยังไม่มีโปร HONDA')
  })
  it('รุ่น/สีนี้มาเมื่อไหร่', () => {
    expect(parseOpsSpec('S07 สีดำมาเมื่อไหร่')).toEqual({ kind: 'incoming', model: 'S07', color: 'ดำ' })
    expect(parseOpsSpec('รถ S07 จะเข้าวันไหน')).toMatchObject({ kind: 'incoming', model: 'S07' })
    expect(modelEtaAsk('วิภาจะมาเมื่อไหร่')).toBe(null)
    const vs = [{ model: 'S07', color: 'ดำ', status: 'transit' }, { model: 'S07', color: 'ขาว', status: 'available' }, { model: 'S05', color: 'ดำ', status: 'transit' }]
    const os = [{ model: 'S07', color: 'ดำ', status: 'ordered', expectedDate: '2026-12-30' }]
    const t = incomingAnswer(vs, os, { today: T, model: 'S07', color: 'ดำ' }).text
    expect(t).toMatch(/S07 สีดำ ที่กำลังมา/); expect(t).toContain('ไม่มีรถว่างในสต็อก S07 สีดำ'); expect(t).not.toContain('S05')
    expect(incomingAnswer(vs, os, { today: T, model: 'S09' }).n).toBe(0)
    expect(salesPhraseRewrite('แผนงานพรุ่งนี้')).toBe('งานพรุ่งนี้')
    expect(salesPhraseRewrite('S07 ที่นั่งกี่ที่')).toBe('S07 กี่ที่นั่ง')
  })
  it('สลิปรอตรวจ', () => {
    const r = slipWaitAnswer([{ custName: 'วิภา', paymentVerifyStatus: 'รอการเงินยืนยัน', paymentVerifyRequestedAt: '2026-12-20', paymentSlip: { amount: 5000 }, slipsWait: [{ amount: 20000 }] }, { custName: 'เอ', paymentVerifyStatus: 'ยืนยันแล้ว' }], { today: T })
    expect(r.text).toBe('💸 สลิปรอการเงินตรวจ 2 ใบ (1 ลูกค้า) รวม ฿25,000\n• วิภา · ฿25,000 · รอ 3 วัน')
    expect(slipWaitAnswer([], { today: T }).n).toBe(0)
  })
})
