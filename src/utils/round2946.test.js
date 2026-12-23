import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { custAskLine } from './custAsk.js'
import { howtoAsk } from './saleHowto.js'
import { docHelpText, DOC_GROUPS } from './docHelp.js'
import { DOC_CATEGORIES } from './docReader.js'
import { annivAnswer } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = parseLineCommand
describe('v1.0.2946 คำพูดของเซลส์', () => {
  it('เขียนใหม่เป็นคำสั่งที่มีอยู่', () => {
    for (const [q, r] of [
      ['วิภาเอกสารขาดอะไร', 'วิภาขาดเอกสารอะไร'], ['ตารางทดลองขับพรุ่งนี้', 'พรุ่งนี้ใครทดลองขับบ้าง'], ['ลีดเมื่อวานใครยังไม่โทร', 'ลีดที่ยังไม่ได้โทร'],
      ['ส่งใบเสนอวิภาไปแล้ว', 'ส่งใบเสนอวิภาแล้ว'], ['วิภาเลื่อนจองไปเดือนหน้า', 'จด วิภา ขอเลื่อนจอง ไปเดือนหน้า'], ['กันรถให้วิภา S05 ขาว', 'จด วิภา ขอกันรถ S05 ขาว'],
      ['ใครครบ 1 ปีบ้าง', 'ใครครบรอบซื้อรถเดือนนี้'], ['แจ้งวิภาว่าป้ายมาแล้ว', 'ร่างข้อความวิภา ป้ายมาแล้ว'],
    ]) expect(normalizeQuery(q), q).toBe(r)
  })
  it('คำสั่ง', () => {
    expect(T('ขออนุมัติลดให้วิภา 30000')).toEqual(T('ขอส่วนลด วิภา 30000'))
    expect(T('วิภาย้ายไปเบอร์ใหม่ 0899998888')).toEqual(T('เปลี่ยนเบอร์วิภาเป็น 0899998888'))
    expect(T('วิภาอยากได้ใบเสนอใหม่ เปลี่ยนเป็น 84 งวด')).toMatchObject({ type: 'quotecreate', words: 'วิภา', months: 84 })
    expect(T('S07 ลดได้อีกไหม')).toMatchObject({ type: 'promo' })
  })
  it('ถามครบรอบ ≠ วันเกิด · ป้ายแดงที่ยังใช้อยู่', () => {
    const cs = [{ firstName: 'นก', birthDate: '1990-12-24' }]
    expect(annivAnswer([], { today: '2026-12-24', range: 30, asked: 'ใครครบรอบซื้อรถเดือนนี้', customers: cs }).text).not.toContain('วันเกิด')
    expect(annivAnswer([], { today: '2026-12-24', range: 30, asked: 'วันเกิดลูกค้าเดือนนี้', customers: cs }).text).toContain('นก')
    expect(custAskLine('plate', { b: { whitePlate: 'กก 1', redPlate: 'ก-9' } })).toContain('ป้ายแดง ก-9')
    expect(custAskLine('plate', { b: { whitePlate: 'กก 1', redPlate: 'ก-9', whitePlateReceived: 'Y' } })).not.toContain('ป้ายแดง')
  })
  it('AI อ่านเอกสารอะไรได้บ้าง', () => {
    for (const q of ['อ่านเอกสารอะไรได้บ้าง', 'ส่งรูปอะไรให้อ่านได้บ้าง', 'AI อ่านอะไรได้บ้าง', 'โยนเอกสารอะไรได้บ้าง']) expect(T(q), q).toEqual({ type: 'howto', what: 'doc:' })
    expect(howtoAsk('โยนใบจองได้ไหม')).toBe('doc:ใบจอง'); expect(docHelpText('ใบจอง')).toContain('ใบจอง / สัญญาจอง')
    expect(howtoAsk('อ่านผิด')).toBe('doc:*bad'); expect(docHelpText('*bad')).toContain('อ่านใหม่')
    for (const q of ['วิภาส่งเอกสารอะไรบ้าง', 'ต้องส่งเอกสารอะไรบ้าง', 'ส่งใบเสนอให้วิภาได้ไหม', 'ส่งเอกสารไฟแนนซ์วิภา']) expect(howtoAsk(q), q).not.toMatch(/^doc:$/)
    // เพิ่มเอกสารชนิดใหม่แล้วลืมใส่ในรายการนี้ = ตก
    expect(DOC_GROUPS.flatMap(g => g[1]).sort()).toEqual(Object.keys(DOC_CATEGORIES).filter(k => k !== 'other').sort())
    expect(docHelpText().length).toBeLessThan(2500)
  })
})
