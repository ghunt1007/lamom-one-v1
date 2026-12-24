import { describe, it, expect } from 'vitest'
import { giftPrepAsk, giftPrepAnswer } from './giftPrep.js'
import { insOfferAsk, insOfferAnswer } from './insOffer.js'
import { docNextAsk } from './docNextAsk.js'
import { DOC_CATEGORIES } from './docReader.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.2970 ของแถมที่ต้องเตรียม', () => {
  it('อ่านคำถาม', () => {
    expect(giftPrepAsk('ต้องเตรียมของแถมอะไรบ้าง')).toEqual({})
    expect(giftPrepAsk('พรุ่งนี้ต้องเตรียมของแถมอะไรบ้าง')).toEqual({ days: 1 })
    expect(giftPrepAsk('อาทิตย์นี้ต้องติดฟิล์มกี่คัน')).toEqual({ days: 7, item: 'ฟิล์ม' })
    for (const x of ['ติดฟิล์มเท่าไหร่', 'มาลีต้องเตรียมของแถมอะไร', 'ฟิล์มยี่ห้ออะไร', 'ติดฟิล์มราคาเท่าไหร่']) expect(giftPrepAsk(x)).toBeNull()
  })
  const b = (custName, deliveryDate, items, status = 'รอส่งมอบ') => ({ custName, deliveryDate, status, model: 'S07', sale: { items } })
  const rows = [b('ก', '2026-12-30', [{ name: 'ฟิล์ม' }, { name: 'กล้อง', salePrice: 3000 }]), b('ข', '2026-12-25', [{ name: 'ฟิล์ม' }]), b('ค', '2026-12-25', []), b('ง', '2026-12-20', [{ name: 'พรม' }], 'ส่งมอบแล้ว'), { custName: 'จ' }]
  it('เรียงตามวันส่ง รวมจำนวน ไม่นับคันที่ส่งแล้ว', () => {
    const r = giftPrepAnswer({}, rows, '2026-12-24')
    expect(r.n).toBe(2); expect(r.text).toContain('ฟิล์ม 2 · กล้อง 1'); expect(r.text.indexOf('• ข')).toBeLessThan(r.text.indexOf('• ก')); expect(r.text).toContain('กล้อง (ซื้อ)'); expect(r.text).not.toContain('พรม')
    const t = giftPrepAnswer({ days: 1 }, rows, '2026-12-24')
    expect(t.n).toBe(1); expect(t.text).toContain('อีก 1 คัน')
    expect(giftPrepAnswer({}, [], '2026-12-24').text).toContain('ไม่มีใบจอง')
  })
})
describe('v1.0.2970 เทียบเบี้ยทุกรุ่น + ปุ่มถามต่อ', () => {
  it('ไม่บอกรุ่น = ถูกสุดของแต่ละรุ่น · ชื่อลูกค้าไม่ใช่', () => {
    expect(insOfferAsk('เบี้ยประกันเจ้าไหนถูกสุด')).toEqual({ model: '', type: '' })
    expect(insOfferAsk('เบี้ยประกันชั้น 1 เท่าไหร่')).toEqual({ model: '', type: 'class1' })
    for (const x of ['เบี้ยประกันมาลีเท่าไหร่', 'ประกันใครใกล้หมด', 'เบี้ยประกันใครค้างจ่าย', 'บริษัทไหนดี']) expect(insOfferAsk(x)).toBeNull()
    const o = (model, insurer, premium, type = 'class1') => ({ kind: 'offer', model, insurer, premium, type, offeredAt: '2026-12-20' })
    const t = insOfferAnswer({}, [o('S07', 'ก', 20000), o('S07', 'ข', 18000), o('S05', 'ก', 15000)], '2026-12-24')
    expect(t.n).toBe(2); expect(t.text).toContain('S07 ชั้น 1: ข 18,000'); expect(t.text).not.toContain('20,000')
  })
  it('ทุกปุ่มสั้นพอสำหรับ LINE และ LINE เข้าใจคำถาม', () => {
    for (const k of Object.keys(DOC_CATEGORIES)) for (const boss of [true, false]) {
      const a = docNextAsk(k, '', { boss })
      if (!a || ['rival_promo', 'shop_faq'].includes(k)) continue // โปรคู่แข่งตอบในทางของเอกสาร (lineDoc) · คำถามที่ยังไม่มีคำตอบ ตอบใน lineFaq
      expect([...a.label].length, k).toBeLessThanOrEqual(20)
      expect(parseLineCommand(a.text).type, a.text).not.toBe('none')
    }
    expect(docNextAsk('ad_result', '', { boss: false })).toBeNull()
  })
})
