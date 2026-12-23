import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { howtoAsk, howtoText } from './saleHowto.js'
import { finResultFromText } from './finDocList.js'
import { parseQuoteSpec } from './quoteQuestions.js'
import { parseOpsSpec, annivAnswer } from './opsQuestions.js'
import { maybePromoQuestion } from './promoQuestions.js'
describe('v1.0.2885 ประโยคงานขาย', () => {
  it('ถามวิธี ≠ แจ้งผลไฟแนนซ์', () => {
    for (const q of ['วิภากู้ไม่ผ่านทำไงต่อ', 'วิภาติดบูโรทำยังไงดี', 'ลองธนาคารอื่นให้วิภา', 'วิภายื่นแบงก์อื่นได้ไหม']) expect(R(q), q).toBe('กู้ไม่ผ่านทำไงต่อ')
    expect(finResultFromText('วิภากู้ไม่ผ่านทำไงต่อ')).toBe(''); expect(finResultFromText('วิภาติดบูโร ไฟแนนซ์ไม่ผ่าน')).toBe('rejected') // (2944) ติดบูโรเฉยๆ ยังไม่ใช่ผล
    expect(howtoAsk('กู้ไม่ผ่านทำไงต่อ')).toBe('finfail'); expect(howtoText('finfail')).toContain('ธนาคารอื่น')
  })
  it('เขียนใหม่เป็นคำสั่งที่มีอยู่', () => {
    for (const [q, r] of [['วิภาเอาใบเสนอ BYD มา ลด 50000', 'จด วิภา ลูกค้าได้ใบเสนอ BYD มา ลด 50000'], ['ขอลดให้วิภาอีก 10000', 'วิภาขอส่วนลด 10000'], ['รถวิภาเข้าหรือยัง', 'รถวิภามาถึงวันไหน'], ['เดือนนี้เหลืออีกกี่วัน ขาดอีกกี่คัน', 'เป้าเดือนนี้'],
      ['ผ่อน 0% มีรุ่นไหนบ้าง', 'โปรดอกเบี้ยต่ำสุด'], ['ฟรีดาวน์มีรุ่นไหน', 'มีโปรอะไรบ้าง'], ['S07 มีของแถมอะไร', 'โปร S07'], ['ส่งโลเคชั่นให้วิภา', 'ขอโลเคชั่นร้าน'], ['วันนี้ลูกค้าเข้าร้านกี่คน', 'ลูกค้า walk-in วันนี้'], ['รถเก่าวิภาตีเท่าไหร่ดี', 'รถเก่าวิภาตีได้เท่าไหร่']]) expect(R(q), q).toBe(r)
    expect(R('นัดวิภาใหม่เสาร์นี้บ่าย 2')).toBe('นัดวิภา เสาร์นี้บ่าย 2')
    expect(R('รถใหม่เข้าหรือยัง')).toBeNull()
  })
  it('ไม่ปนกับใบเสนอของเรา/โปร', () => {
    expect(parseQuoteSpec('ใบเสนอร้านอื่นเดือนนี้มีกี่ใบ')).toBeNull(); expect(parseQuoteSpec('เดือนนี้ออกใบเสนอกี่ใบ')).not.toBeNull(); expect(maybePromoQuestion('วิภาขอของแถมเพิ่ม')).toBe(false); expect(maybePromoQuestion('มีของแถมอะไรบ้าง')).toBe(true)
  })
  it('วันเกิดพรุ่งนี้', () => {
    const s = parseOpsSpec('ใครวันเกิดพรุ่งนี้'); expect(s).toMatchObject({ kind: 'anniv', plus: 1 })
    const a = annivAnswer([], { today: '2026-12-22', plus: 1, asked: 'วันเกิด', customers: [{ firstName: 'ก', birthDate: '1990-12-23' }, { firstName: 'ข', birthDate: '1990-12-22' }] })
    expect(a.n).toBe(1); expect(a.text).toContain('พรุ่งนี้ 23/12/2569')
  })
})
