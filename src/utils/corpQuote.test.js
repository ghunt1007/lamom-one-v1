import { describe, it, expect } from 'vitest'
import { corpModel, corpPrefill, corpQuoteHtml, corpQuoteText, corpTotal } from './corpQuote.js'
const names = ['DEEPAL S05', 'DEEPAL S07', 'DEEPAL S07 L', 'AVATR 11']
describe('corporate quote (v1.0.2903)', () => {
  it('model name from a document → list name, never a guess', () => {
    expect(corpModel('S05', names)).toBe('DEEPAL S05')
    expect(corpModel('DEEPAL S07 L รุ่นใหม่', names)).toBe('DEEPAL S07 L')
    expect(corpModel('รถกระบะ', names)).toBe('รถกระบะ'); expect(corpModel('', names)).toBe('')
  })
  it('customer budget is not used as our price; a typed deal price is', () => {
    const o = { names, startPrice: n => n === 'DEEPAL S05' ? 949000 : 0 }
    expect(corpPrefill({ model: 'S05', units: 5, unitPrice: 800000, source: 'ai-doc' }, o)).toMatchObject({ unitPrice: 949000, qty: 5, discount: 0 })
    expect(corpPrefill({ model: 'S05', units: 5, unitPrice: 900000, discount: 3 }, o)).toMatchObject({ unitPrice: 900000, discount: 3 })
    expect(corpPrefill({ model: 'ยังไม่ระบุรุ่น' }, o).model).toBe('')
  })
  it('paper and message show the same total, VAT included, escaped', () => {
    const q = { company: 'บริษัท <b>เอ</b>', contact: 'นก', model: 'DEEPAL S05', qty: 5, unitPrice: 949000, discount: 2, createDate: '2026-12-24', validUntil: '2027-01-23' }
    expect(corpTotal(q)).toMatchObject({ gross: 4745000, off: 94900, net: 4650100 })
    const h = corpQuoteHtml(q)
    expect(h).toContain('4,650,100'); expect(h).toContain('23/01/2570'); expect(h).not.toContain('<b>เอ</b>'); expect(h).not.toMatch(/undefined|NaN/)
    expect(corpQuoteText(q)).toContain('4,650,100 บาท'); expect(corpQuoteText(q)).toContain('คุณนก')
    expect(corpQuoteText({})).not.toMatch(/undefined|NaN/)
  })
})
