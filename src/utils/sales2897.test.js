import { describe, it, expect } from 'vitest'
import { VEHICLES as V } from '../data/vehicleList.js'
import { parseModelSpec, modelAnswer } from './modelQuestions.js'
import { variantIn } from './variantPick.js'
import { salesPhraseRewrite } from './salesPhrase.js'
import { parseLamiCommand, quotePrefill } from './lamiCommands.js'
import { reuseQuote } from './quoteCopy.js'
import { normalizeQuery } from './queryNormalize.js'
const S05 = V.filter(v => v.model === 'S05')
const ans = q => modelAnswer(parseModelSpec(q, V), V)
describe('v1.0.2897 เทียบรุ่นย่อย', () => {
  it('S05 max กับ plus', () => {
    const r = ans('S05 max กับ S05 plus ต่างกันยังไง')
    expect(r.ids).toEqual(['DPL-S05B2', 'DPL-S05B3']); expect(r.text).toContain('เทียบ BEV PLUS: เพิ่ม ฿50,000'); expect(r.text).toContain('Panoramic Roof')
  })
  it('แต่ละรุ่น เทียบกับตัวรองพลังงานเดียวกัน', () => { const r = ans('S05 แต่ละรุ่นต่างกันยังไง'); expect(r.text).toContain('เทียบ REEV PLUS: เพิ่ม ฿50,000'); expect(r.ids.length).toBe(3) })
  it('เทียบต่างรุ่นยังเหมือนเดิม', () => expect(parseModelSpec('S07 กับ S05 ต่างกันยังไง', V).variants).toBe(undefined))
  it('ตัวท็อป/ตัวเริ่มต้น', () => { expect(variantIn('S05 ตัวท็อป', S05).variant).toBe('BEV MAX Long Range'); expect(variantIn('S05 รุ่นเริ่มต้น', S05).variant).toBe('BEV LITE') })
  it.each([['S05 max มีของไหม', 'รถว่าง S05 max'], ['S07 เหลือรถกี่คัน', 'รถว่าง S07'], ['ใบเสนอวิภา เปลี่ยนเป็น 84 งวด', 'ออกใบเสนอ วิภา 84 งวด'], ['ใบเสนอวิภาเปลี่ยนเป็น S05 max', 'ออกใบเสนอ วิภา S05 max']])('%s', (a, b) => expect(salesPhraseRewrite(a)).toBe(b))
  it('LAMI แก้ใบเสนอ คงช่องเดิม เปลี่ยนเฉพาะที่พิมพ์', () => {
    const C = [{ id: 'a', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0820000000', interestedModel: 'DEEPAL S07' }]
    const old = { id: 'q1', status: 'draft', customerId: 'a', customerName: 'วิภา ทดสอบ', brand: 'Deepal', model: 'S07 (2026)', variant: 'New Standard (3C Charge)', basePrice: 1099000, discount: 10000, downPayment: 200000, term: 60 }
    const go = t => reuseQuote(old, quotePrefill(parseLamiCommand(normalizeQuery(t), C, '2026-12-23')[0]))
    expect(go('แก้ใบเสนอวิภา 84 งวด')).toMatchObject({ editId: 'q1', basePrice: 1099000, downPayment: 200000, discount: 10000, term: 84, interestedModel: 'Deepal S07 (2026) New Standard (3C Charge)' })
    expect(go('ใบเสนอวิภา เปลี่ยนเป็น S05 max')).toMatchObject({ editId: 'q1', basePrice: 0, interestedModel: 'S05 max', term: 60 })
    expect(go('แก้ใบเสนอวิภา ดาวน์ 25%')).toMatchObject({ downPct: 25, downPayment: 0, term: 60 })
  })
})
