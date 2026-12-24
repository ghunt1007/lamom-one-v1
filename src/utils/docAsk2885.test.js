import { describe, it, expect } from 'vitest'
import { docAskSpec as S, docAskAnswer as A } from './docAsk.js'
import { isRivalPromoQuestion, rivalPromoBrand, DOC_CATEGORIES as cats } from './docReader.js'
import { custAsk } from './custAsk.js'
describe('v1.0.2885 ถามเรื่องเอกสารที่โยนให้ AI', () => {
  it('เข้าใจคำถาม', () => {
    for (const [q, r] of [['ใบเสนอร้านอื่นเดือนนี้มีกี่ใบ', { mode: 'rival', day: 'month' }], ['ลูกค้าได้ราคาคู่แข่งเท่าไหร่', { mode: 'rival' }], ['เมื่อวานมีสลิปเข้ากี่ใบ', { mode: 'list', cat: 'payment_slip', day: 'yesterday' }],
      ['ใครโยนเอกสารเข้ามาบ้าง', { mode: 'list', day: 'today' }], ['อ่านเอกสารยังไง', { mode: 'help' }], ['โยนเอกสารตรงไหน', { mode: 'help' }], ['แคมเปญที่เพิ่งเข้ามา', { mode: 'latest', cat: 'campaign' }]]) expect(S(q), q).toMatchObject({ kind: 'docask', ...r })
    expect(S('ใครยังไม่ส่งบัตรประชาชน')).toEqual({ kind: 'findocswho', doc: 'บัตรประชาชน' })
    expect(custAsk('วิภามีบัตรประชาชนหรือยัง')).toMatchObject({ topic: 'docs' })
    for (const q of ['ใบเสนอเดือนนี้มีกี่ใบ', 'ใครส่งสลิปแล้วบ้าง', 'ส่งเอกสารให้วิภา', 'วิภาส่งเอกสารอะไรมาแล้ว']) expect(S(q)?.kind, q).not.toBe('docask')
  })
  it('โปรคู่แข่ง', () => {
    expect(isRivalPromoQuestion('คู่แข่งให้โปรอะไรอยู่')).toBe(true); expect(rivalPromoBrand('โปรคู่แข่ง byd')).toBe('byd'); expect(isRivalPromoQuestion('โปรคู่แข่ง')).toBe(true); expect(isRivalPromoQuestion('โปรอะไรอยู่')).toBe(false)
  })
  it('คำตอบ', () => {
    const docs = [{ category: 'rival_quote', status: 'saved', createdAt: '2026-12-10T03:00:00Z', customerName: 'ก ทดสอบ', rival: { dealer: 'ร้านทดสอบ', brand: 'BYD', price: 900000, discount: 50000 } },
      { category: 'payment_slip', status: 'saved', title: 'สลิป', createdAt: '2026-12-22T03:00:00Z' }, { category: 'rival_quote', status: 'saved', createdAt: '2026-11-10T03:00:00Z', rival: { price: 1 } }]
    const o = { today: '2026-12-23' }
    const r = A({ docs, cats }, S('ใบเสนอร้านอื่นเดือนนี้มีกี่ใบ'), o)
    expect(r.n).toBe(1); expect(r.text).toContain('฿900,000'); expect(r.text).toContain('ลดเฉลี่ย ฿50,000')
    expect(A({ docs, cats }, S('เมื่อวานมีสลิปเข้ากี่ใบ'), o).n).toBe(1)
    expect(A({ docs, cats }, S('โยนเอกสารตรงไหน'), o).text).toContain('LINE')
  })
})
