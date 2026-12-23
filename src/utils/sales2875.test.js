// (v1.0.2875) ประโยคงานขายที่ LINE/LAMI เคยเข้าใจผิดหรือตอบไม่ได้
import { describe, it, expect } from 'vitest'
import { finResultFromText, parseFinDocsQuestion } from './finDocList.js'
import { parsePrefCmd } from './namePhrase.js'
import { deliveryWeekAnswer } from './deliveryWeek.js'
import { isShopLocationAsk, shopLocationText, salesPhraseRewrite } from './salesPhrase.js'
import { parseOpsSpec, noteSearchTerm } from './opsQuestions.js'
import { custAsk } from './custAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'

const T = '2026-12-23'
describe('งานขาย', () => {
  it('ผลกู้ = ผลไฟแนนซ์', () => {
    for (const q of ['กู้ไม่ผ่าน', 'จัดไม่ผ่าน', 'กู้ไฟแนนซ์ไม่ผ่าน', 'เคสตก']) expect(finResultFromText(q), q).toBe('rejected')
    for (const q of ['กู้ผ่านแล้ว', 'จัดไฟแนนซ์ผ่านแล้ว']) expect(finResultFromText(q), q).toBe('approved')
    for (const q of ['กลัวกู้ไม่ผ่าน', 'กู้ผ่านไหม', 'ถ้ากู้ผ่านแล้วจะมารับ', 'กู้ผ่านหรือเปล่า']) expect(finResultFromText(q), q).toBe('')
  })
  it('ไม่เอาสีขาว ≠ เลือกสีขาว', () => {
    expect(parsePrefCmd('วิภาไม่เอาสีขาวแล้ว')).toBe(null)
    expect(parsePrefCmd('วิภาเปลี่ยนใจไม่เอาสีขาว')).toBe(null)
    expect(parsePrefCmd('วิภาเอาสีขาว')).toMatchObject({ q: 'วิภา', color: 'ขาว' })
  })
  it('นัดส่งมอบเฉพาะวัน', () => {
    const b = (custName, deliveryDate) => ({ custName, deliveryDate, status: 'รอส่งมอบ', model: 'S07' })
    const bs = [b('วันนี้', T), b('พรุ่ง', '2026-12-24'), b('มะรืน', '2026-12-25'), b('เลย', '2026-12-20')]
    const tm = deliveryWeekAnswer(bs, T, { day: 'tomorrow' })
    expect(tm).toMatch(/^🚗 นัดส่งมอบพรุ่งนี้ 1 คัน/); expect(tm).not.toMatch(/มะรืน|เลย/)
    expect(deliveryWeekAnswer([], T, { day: 'today' })).toBe('📭 วันนี้ไม่มีนัดส่งมอบรถครับ')
    expect(deliveryWeekAnswer(bs, T)).toMatch(/7 วันข้างหน้า 3 คัน/)
    expect(parseLineCommand('พรุ่งนี้ส่งมอบใครบ้าง')).toEqual({ type: 'deliveries', day: 'tomorrow' })
    expect(parseLineCommand('ส่งมอบ')).toEqual({ type: 'deliveries' })
  })
  it('รายการใบจองตามเงื่อนไขใน LINE', () => {
    expect(parseLineCommand('ใบจองไหนยังไม่ได้มัดจำ')).toMatchObject({ type: 'ops', kind: 'booklist' })
    const spec = parseLineCommand('ใบจองไหนยังไม่ได้มัดจำ').spec
    const r = LINE_OPS.booklist.run({ bookings: [{ id: 'a', custName: 'วิภา', status: 'รอรถ', bookingDate: '2026-12-20' }, { id: 'b', custName: 'เอ', status: 'รอรถ', bookingDeposit: 5000 }] }, spec, T)
    expect(r.n).toBe(1); expect(r.text).toMatch(/1 ใบ\n• วิภา · รอรถ/)
  })
  it('โลเคชั่น / โบรชัวร์ / ค้ำ / ประกัน / โน้ตปีใหม่', () => {
    for (const q of ['ส่งโลเคชั่นร้าน', 'ร้านอยู่ไหน', 'ขอแผนที่โชว์รูม']) { expect(isShopLocationAsk(q), q).toBe(true); expect(parseOpsSpec(q)).toEqual({ kind: 'shoploc' }) }
    for (const q of ['วิภาอยู่ไหน', 'ที่อยู่วิภา', 'ร้าน']) expect(isShopLocationAsk(q), q).toBe(false)
    expect(shopLocationText({ name: 'ร้านทดสอบ', address: '1 ถนนทดสอบ', phone: '020000000', map: 'https://m' })).toBe('📍 ก๊อปส่งลูกค้าได้เลย\n\nร้านทดสอบ\n1 ถนนทดสอบ\nโทร 020000000\nแผนที่: https://m')
    expect(shopLocationText({})).toContain('ยังไม่ได้ใส่ที่อยู่')
    expect(salesPhraseRewrite('ขอโบรชัวร์ S07')).toBe('สเปค S07')
    expect(parseFinDocsQuestion('ค้ำประกันต้องใช้อะไร')).toEqual({ occupation: '' })
    expect(custAsk('วิภาทำประกันที่ไหน')).toEqual({ who: 'วิภา', topic: 'insurance' })
    expect(custAsk('วิภาไฟแนนซ์ติดอะไร')).toEqual({ who: 'วิภา', topic: 'fin' })
    expect(noteSearchTerm('ใครอยากได้รถก่อนปีใหม่')).toBe('ก่อนปีใหม่')
  })
})
