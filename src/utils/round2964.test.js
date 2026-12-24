import { describe, it, expect } from 'vitest'
import { maybePromoQuestion } from './promoQuestions.js'
import { salesAlias } from './salesPhrase.js'
import { parseQuoteCreate } from './quoteLineCmd.js'
import { docAskSpec, docAskAnswer } from './docAsk.js'
import { howtoAsk } from './saleHowto.js'
import { docHelpText } from './docHelp.js'
import { catFromWords } from './docReader.js'

describe('v1.0.2964', () => {
  it('ชื่อเอกสารที่พูดกันจริง', () => {
    for (const [w, c] of [['รายการเดินบัญชี', 'customer_doc'], ['รายการเดินบัญชีของร้าน', 'bank_statement'], ['ใบขับขี่', 'customer_doc'], ['50 ทวิ', 'customer_doc'], ['พ.ร.บ.', 'insurance_policy'], ['ใบโอนลอย', 'trade_in'], ['ใบตรวจ PDI', 'pdi_form'], ['ใบสั่งซื้อรถบริษัท', 'fleet_request'], ['ใบลดหนี้', 'car_invoice']]) expect(catFromWords(w), w).toBe(c)
  })
  it('ใบเสนอ + ดาวน์เดียว = ทำใบเสนอ ไม่ใช่ถามค่างวด', () => {
    expect(salesAlias('ใบเสนอ สมชาย S07 ดาวน์ 20%')).toBe('ใบเสนอ สมชาย S07 ดาวน์ 20%')
    expect(salesAlias('ใบเสนอ สมชาย S07 ดาวน์ 15% 20% 25%')).toBe('สมชายผ่อน S07 เท่าไหร่')
    expect(salesAlias('ออกใบเสนอสมชาย')).toBe('ออกใบเสนอ สมชาย')
    expect(salesAlias('ออกใบเสนอแล้ว')).toBe('ออกใบเสนอแล้ว')
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย S07 ดาวน์ 20 72 งวด')).toMatchObject({ words: 'สมชาย S07', downPct: 20, months: 72 })
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย S07 ดาวน์ 20 หมื่น')).toMatchObject({ downAmount: 200000 })
  })
  it('ใครส่งสลิปเงินเดือนมาแล้ว → จากเอกสารที่บันทึก ชื่อไม่ซ้ำ', () => {
    const spec = docAskSpec('ใครส่งสลิปเงินเดือนมาแล้ว'), d = (n, t, o = {}) => ({ status: 'saved', category: 'customer_doc', createdAt: '2026-12-23T03:00:00Z', customerName: n, savedTo: { docTypes: [t], customerName: n }, ...o })
    const r = docAskAnswer({ docs: [d('มานะ', 'สลิปเงินเดือน'), d('มานะ', 'สลิปเงินเดือน'), d('มานี', 'บัตรประชาชน'), d('ปิติ', 'สลิปเงินเดือน', { status: 'read' })] }, spec, { today: '2026-12-24' })
    expect(r.n).toBe(1); expect(r.text).toMatch(/มานะ · 23\/12\/2569/)
    expect(docAskSpec('ใครยังไม่ส่งสลิปเงินเดือน')).toMatchObject({ kind: 'findocswho' })
  })
  it('แนะนำเพื่อน · ต่อราคา · ไม่เอาของแถม', () => {
    expect(salesAlias('มาลีชอบมาก แนะนำเพื่อนมา 1 คน ชื่อปิติ 0891112222')).toBe('ลีดใหม่ ปิติ 0891112222 แนะนำโดย มาลี')
    expect(salesAlias('มาลีต่อขอลดอีก 5000')).toBe('มาลีขอส่วนลด 5000')
    expect(maybePromoQuestion('มาลีขอไม่เอาของแถม ขอเป็นส่วนลดแทน')).toBe(false)
    expect(maybePromoQuestion('S07 มีของแถมอะไรบ้าง')).toBe(true)
  })
  it('โยนผิดคน / หลายไฟล์', () => {
    expect(howtoAsk('โยนเอกสารผิดคนแก้ยังไง')).toBe('doc:*who'); expect(howtoAsk('โยนทีละหลายไฟล์ได้ไหม')).toBe('doc:*many')
    expect(docHelpText('*who')).toMatch(/บันทึกเอกสาร รหัส ของ/)
  })
})
