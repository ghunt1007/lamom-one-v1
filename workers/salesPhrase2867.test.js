// (v1.0.2867) ประโยคพูดของเซลส์: ถามเจาะเรื่องเดียว · เซ็นสัญญา/PO · ลูกค้าใหม่ · เลขบัญชี · จองแล้วได้รถเมื่อไหร่
import { describe, it, expect } from 'vitest'
import { parseLineCommand, pickTouchTarget } from './daily-report.js'
import { custAsk, custAskLine } from '../src/utils/custAsk.js'
import { finStageFromText } from '../src/utils/finDocList.js'
import { leadTimeText, newCustText, bankAccountText, salesPhraseRewrite, withdrawAsk, thaiHours } from '../src/utils/salesPhrase.js'
import { briefTarget } from '../src/utils/customerBrief.js'
import { reminderToPlan } from '../src/utils/planPhrase.js'

const T = '2026-12-23'
describe('ถามเจาะเรื่องเดียว', () => {
  it('จับชื่อ + เรื่อง', () => {
    const Q = { 'วิภาจองสีอะไร': 'car', 'วิภารับรถวันไหน': 'delivery', 'วิภาดาวน์เท่าไหร่': 'loan', 'ของแถมวิภามีอะไรบ้าง': 'gift', 'วิภาได้ส่วนลดเท่าไหร่': 'discount', 'ใครเป็นเซลส์ของวิภา': 'seller', 'ป้ายวิภามายัง': 'plate', 'ประกันวิภาหมดเมื่อไหร่': 'insurance', 'วิภาเกิดวันไหน': 'birthday', 'ใบเสนอราคาวิภาอยู่ไหน': 'quote', 'วิภาจะเอารถก่อนปีใหม่ทันไหม': 'delivery', 'วิภาต้องจ่ายอีกเท่าไหร่': 'pay' }
    for (const [q, topic] of Object.entries(Q)) { expect(custAsk(q), q).toEqual({ who: 'วิภา', topic }); expect(parseLineCommand(q), q).toMatchObject({ type: 'find', q: 'วิภา' }) }
  })
  it('ถามภาพรวม/ชื่อรุ่น ไม่ใช่ชื่อลูกค้า', () => {
    for (const q of ['S07 ดาวน์เท่าไหร่', 'เงินดาวน์เฉลี่ยเท่าไหร่', 'ลูกค้าจองสีอะไรเยอะสุด', 'เดือนนี้ส่งมอบวันไหนเยอะสุด', 'ใครเปิดใบเสนอราคาแล้วบ้าง', 'ใครรอป้ายขาว', 'ค่าคอมเท่าไหร่', 'ดีพอลดาวน์เท่าไหร่']) expect(custAsk(q), q).toBe(null)
  })
  it('ตอบตรงคำถาม', () => {
    const b = { brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', price: 1000000, down: 200000, financeAmount: 800000, monthly: 13000, installments: 60, status: 'รอส่งมอบ', deliveryDate: '2026-12-28', deliveryTime: '10:00', sale: { discount: '20000', items: [{ name: 'ฟิล์ม', giftValue: 5000 }, { name: 'ชุดแต่ง', salePrice: 9000 }] } }
    expect(custAskLine('car', { b })).toContain('สีขาว')
    expect(custAskLine('delivery', { b, today: T })).toBe('📅 นัดรับรถ 28/12/2569 เวลา 10:00 น.')
    expect(custAskLine('delivery', { b: { ...b, deliveryDate: '' }, today: T })).toContain('มีรถแล้ว')
    expect(custAskLine('loan', { b })).toContain('฿200,000 (20%)')
    expect(custAskLine('gift', { b })).toBe('🎁 ของแถม: ฟิล์ม\n🛠 ของแต่งที่ซื้อเพิ่ม: ชุดแต่ง')
    expect(custAskLine('discount', { b })).toContain('20,000')
    expect(custAskLine('plate', { b: { ...b, redPlate: 'ก-1' } })).toContain('ป้ายแดง ก-1')
    expect(custAskLine('car', { b: null, c: { interestedModel: 'S05' } })).toContain('สนใจ S05')
    expect(custAskLine('delivery', { b: { ...b, status: 'ถอนจอง' } })).toContain('ถอนจอง')
  })
  it('LAMI ในแอปรู้ว่าถามถึงใคร', () => expect(briefTarget('วิภาได้ของแถมอะไรบ้าง', [{ id: 'c1', firstName: 'วิภา' }])?.id).toBe('c1'))
})
describe('เล่าว่าเซ็นแล้ว / ได้ PO แล้ว', () => {
  it('แยกขั้น + วันที่', () => {
    expect(finStageFromText('เซ็นสัญญาแล้ว', T)).toEqual({ result: 'approved', stage: 'signed', signDate: T })
    expect(finStageFromText('เซ็นไฟแนนซ์แล้วเมื่อวาน', T).signDate).toBe('2026-12-22')
    expect(finStageFromText('เซ็นสัญญาแล้ว 20/12', T).signDate).toBe('2026-12-20')
    expect(finStageFromText('ไฟแนนซ์ออก PO แล้ว', T)).toEqual({ result: 'approved', stage: 'po', signDate: '' })
    for (const x of ['เซ็นสัญญาแล้วหรือยัง', 'ยังไม่เซ็นสัญญา', 'นัดเซ็นสัญญาพรุ่งนี้', 'จะเซ็นสัญญา', 'ไฟแนนซ์ผ่านแล้ว']) expect(finStageFromText(x, T), x).toBe(null)
  })
  it('ไม่กลายเป็นค้นลูกค้า', () => {
    expect(parseLineCommand('วิภาเซ็นสัญญาแล้ว').type).toBe('none')
    expect(parseLineCommand('วิภาเซ็นสัญญายัง')).toMatchObject({ type: 'find', q: 'วิภา' })
    expect(salesPhraseRewrite('PO วิภามาแล้ว')).toBe('วิภาไฟแนนซ์ออก PO แล้ว')
    expect(salesPhraseRewrite('ไฟแนนซ์ออก PO วิภาแล้ว')).toBe('วิภาไฟแนนซ์ออก PO แล้ว')
  })
})
describe('ประโยคอื่น', () => {
  it('คำสั่ง', () => {
    expect(parseLineCommand('S07 มีรถพร้อมส่งไหม')).toEqual({ type: 'stock', q: 'S07' })
    expect(parseLineCommand('รถขาวพร้อมส่งมีกี่คัน')).toEqual({ type: 'stock', q: 'สีขาว' })
    expect(parseLineCommand('วันนี้มีลูกค้าใหม่กี่คน')).toEqual({ type: 'newcust', back: 0 })
    expect(parseLineCommand('ขอเลขบัญชีบริษัท')).toEqual({ type: 'bankacct' })
    expect(parseLineCommand('จองวันนี้ได้รถเมื่อไหร่')).toEqual({ type: 'leadtime', model: '' })
    expect(parseLineCommand('S07 รอรถกี่วัน')).toEqual({ type: 'leadtime', model: 'S07' })
    expect(parseLineCommand('วิภายกเลิกจอง')).toEqual({ type: 'withdrawlink', q: 'วิภา' })
    expect(parseLineCommand('ถอนจองเดือนนี้').type).toBe('ops')
    expect(parseLineCommand('ถอนจอง')).toEqual({ type: 'refund' })
    expect(withdrawAsk('ลูกค้ายกเลิกจอง')).toBe('')
    expect(thaiHours('บ่ายสอง')).toBe('บ่าย 2')
    expect(reminderToPlan(thaiHours('เตือนโทรหาวิภาพรุ่งนี้บ่ายสอง'))).toBe('นัด วิภา บ่าย 2 พรุ่งนี้')
    expect(reminderToPlan('โทรหาวิภา 10 โมง')).toBe('นัด วิภา 10 โมง วันนี้')
    expect(salesPhraseRewrite('โทรหาวิภาอีกหน่อย')).toBe(null)
  })
  it('คำตอบ', () => {
    const mk = (d, i) => ({ status: 'ส่งมอบแล้ว', brand: 'DEEPAL', model: 'S07', bookingDate: '2026-11-01', actualDeliveryDate: `2026-11-${String(1 + d).padStart(2, '0')}`, id: i })
    const t = leadTimeText([10, 12, 20, 25].map(mk), { model: 'S07', today: T, stock: [{ status: 'available', brand: 'DEEPAL', model: 'S07' }] })
    expect(t).toContain('ค่ากลาง S07 · 4 คัน'); expect(t).toContain('S07 1 คัน')
    expect(leadTimeText([], { today: T })).toContain('ไม่พอคำนวณ')
    const n = newCustText([{ firstName: 'วิภา', phone: '081', createdAt: '2026-12-23T01:00:00Z' }, { firstName: 'เก่า', createdAt: '2026-12-20T01:00:00Z' }], T)
    expect(n).toContain('ลูกค้าใหม่วันนี้ 1 คน'); expect(n).toContain('ยังไม่โทร')
    expect(bankAccountText([{ bankName: 'กสิกรไทย', bankAccount: '111', name: 'ร้านทดสอบ' }])).toContain('เลขที่บัญชี 111')
  })
  it('ชื่อต้นตรงเป๊ะคนเดียว = คนนั้น', () => {
    const cs = [{ id: '1', firstName: 'นิด' }, { id: '2', firstName: 'นิดา' }]
    expect(pickTouchTarget(cs, 'นิด').customer.id).toBe('1')
    expect(pickTouchTarget([...cs, { id: '3', firstName: 'นิด' }], 'นิด').customer).toBeUndefined()
  })
})
