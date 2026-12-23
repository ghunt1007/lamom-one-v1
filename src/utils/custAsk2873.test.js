// (v1.0.2873) ถามเรื่องลูกค้าตรงๆ: คุยล่าสุด / โน้ต / เอกสาร / รถเก่า / งบ / ใครค้างเงิน
import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine } from './custAsk.js'
import { parseOpsSpec, custBudgetAnswer, collectAnswer } from './opsQuestions.js'
import { parseLamiCommand } from './lamiCommands.js'
import { lamiPhrase } from './queryNormalize.js'
import { parsePromoSpec } from './promoQuestions.js'
import { parseQuoteSpec } from './quoteQuestions.js'

const T = '2026-12-23', C = [{ id: 'a', firstName: 'วิภา', lastName: 'ใจดี', phone: '0811111111', stage: 'pp' }]
describe('ถามเจาะเรื่องเดียวของลูกค้า', () => {
  it('แยกชื่อกับเรื่องที่ถาม', () => {
    for (const [q, topic] of [['วิภาคุยกันล่าสุดเมื่อไหร่', 'last'], ['คุยกับวิภาล่าสุดเมื่อไหร่', 'last'], ['วิภาคุยเรื่องอะไรไว้', 'notes'], ['โน้ตวิภามีอะไรบ้าง', 'notes'], ['วิภาฝากบอกอะไรไว้', 'notes'],
      ['วิภาส่งเอกสารอะไรมาแล้วบ้าง', 'docs'], ['รถเก่าวิภาตีราคาได้เท่าไหร่', 'old'], ['ใบเสนอล่าสุดของวิภา', 'quote']]) expect(custAsk(q), q).toEqual({ who: 'วิภา', topic })
    for (const q of ['ลูกค้าถามอะไรบ่อย', 'วันนี้คุยอะไรไว้บ้าง', 'รถเก่าตีราคาได้เท่าไหร่']) expect(custAsk(q), q).toBe(null)
  })
  it('ถามไม่ใช่สั่งจด / ไม่ใช่ถามโปรทั้งร้าน / ไม่ใช่ใบเสนอทั้งหมด', () => {
    expect(parseLamiCommand('โน้ตวิภามีอะไรบ้าง', C, T)).toEqual([])
    expect(parsePromoSpec('วิภาได้ส่วนลดไปเท่าไหร่')).toBe(null)
    expect(parsePromoSpec('S07 มีของแถมอะไรบ้าง')).not.toBe(null)
    expect(parseQuoteSpec('ใบเสนอล่าสุดของวิภา')).toBe(null)
  })
  it('คำตอบ', () => {
    expect(custAskLine('last', { c: { lastContactAt: '2026-12-20T03:00:00Z' }, today: T })).toBe('📞 ติดต่อล่าสุด 20/12/2569 (3 วันก่อน)')
    expect(custAskLine('notes', { notes: [{ text: 'รอโบนัส', time: '2026-12-01T03:00:00Z' }, { text: 'ชอบสีขาว', time: '2026-12-20T03:00:00Z', staff: 'เอ' }] })).toBe('📝 ที่จดไว้ล่าสุด\n• 20/12/2569 ชอบสีขาว (เอ)\n• 01/12/2569 รอโบนัส')
    expect(custAskLine('docs', { docs: [{ icon: '🪪', what: 'บัตรประชาชน', date: '20/12/2569' }] })).toContain('บัตรประชาชน (20/12/2569)')
    expect(custAskLine('old', {})).toContain('ยังไม่มีรถเก่า')
    // ยังไม่จอง → ตอบจากใบเสนอราคาล่าสุด
    const quotes = [{ createdDate: '2026-12-01', discount: 5000 }, { createdDate: '2026-12-10', discount: 20000, vehicleLabel: 'S07', accessories: [{ name: 'ฟิล์ม', free: true }, { name: 'พรม', free: false }] }]
    expect(custAskLine('discount', { quotes })).toBe('💰 ส่วนลด ฿20,000 (ใบเสนอราคา S07 10/12/2569 · ยังไม่จอง)')
    expect(custAskLine('gift', { quotes })).toMatch(/^🎁 ของแถม: ฟิล์ม \(ใบเสนอราคา/)
    expect(custAskLine('discount', {})).toBe('ℹ️ ยังไม่มีใบจอง')
  })
})
describe('รายชื่อตามงบ / ต้องเก็บเงิน', () => {
  it('งบ', () => {
    expect(parseOpsSpec('ใครงบเกินล้าน')).toEqual({ kind: 'custbudget', min: 1e6, max: 0 })
    expect(parseOpsSpec('ลูกค้างบไม่เกิน 8 แสนมีใครบ้าง')).toEqual({ kind: 'custbudget', min: 0, max: 8e5 })
    expect(parseOpsSpec('ลูกค้างบ 7-9 แสน')).toEqual({ kind: 'custbudget', min: 7e5, max: 9e5 })
    const r = custBudgetAnswer([{ ...C[0], budget: '1,200,000' }, { firstName: 'เอ', stage: 'lead', budget: 700000 }, { firstName: 'บี', stage: 'lead' }], { min: 1e6 })
    expect(r.n).toBe(1); expect(r.text).toContain('วิภา ใจดี · ฿1,200,000'); expect(r.text).toContain('อีก 1 คนยังไม่ได้บันทึกงบ')
  })
  it('ต้องเก็บเงินวันรับรถ', () => {
    expect(parseOpsSpec('ใครค้างเงินวันรับรถ')).toEqual({ kind: 'collect' })
    expect(parseOpsSpec('วันนี้ต้องเก็บเงินใครบ้าง')).toEqual({ kind: 'collect', day: 'today' })
    const b = (o) => ({ custName: 'วิภา', model: 'S07', price: 1000000, down: 200000, financeAmount: 800000, bookingDeposit: 5000, status: 'รอส่งมอบ', deliveryDate: '2026-12-23', ...o })
    const rows = [b({}), b({ custName: 'เอ', deliveryDate: '2026-12-25' }), b({ custName: 'บี', status: 'ส่งมอบแล้ว' }), b({ custName: 'ซี', status: 'ถอนจอง' })]
    const r = collectAnswer(rows, { today: T })
    expect(r.n).toBe(2); expect(r.text).toContain('฿195,000 · รับรถ 23/12/2569'); expect(r.text.indexOf('วิภา')).toBeLessThan(r.text.indexOf('เอ ·'))
    expect(collectAnswer(rows, { today: T, day: 'today' }).n).toBe(1)
  })
})
describe('ประโยคเล่า / สั่งที่เคยไม่เข้าใจ', () => {
  it('LAMI', () => {
    const k = q => parseLamiCommand(lamiPhrase(q), C, T).map(x => x.kind)
    for (const q of ['วิภาขอเลื่อนรับรถ', 'วิภาขอรับรถเช้าๆ', 'เลื่อนรับรถวิภาเป็นเสาร์นี้', 'ยอดปิดบัญชีรถเก่าวิภา 312000']) expect(k(q), q).toEqual(['note'])
    expect(k('วิภาซื้อ BYD ไปแล้ว')).toEqual(['lost'])
    expect(k('เปลี่ยนเบอร์วิภาเป็น 089-999-8888')).toEqual(['phone'])
    expect(lamiPhrase('โปร S05 หมดเมื่อไหร่')).toBe('โปร S05')
    expect(lamiPhrase('ขอประวัติวิภา')).toBe('วิภาถึงไหนแล้ว')
  })
  it('ถอนจอง/ยกเลิกไม่กลายเป็นโน้ต', () => { expect(parseLamiCommand('ยกเลิกรับรถวิภา', C, T)).toEqual([]) })
})
