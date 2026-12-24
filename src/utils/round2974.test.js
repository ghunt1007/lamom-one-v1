import { describe, it, expect } from 'vitest'
import { bossAsk, discSumAnswer, collectSumAnswer, modelSalesAnswer, sellerVsAnswer } from './bossAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
import { docNextAsk } from './docNextAsk.js'
import { DOC_CATEGORIES } from './docReader.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'

const today = '2026-12-24'
const bks = [
  { custName: 'ก', model: 'S07', brand: 'DEEPAL', salesName: 'วิภา', status: 'รอส่งมอบ', bookingDate: '2026-12-02', deliveryDate: '2026-12-26', price: 1000000, down: 200000, bookingDeposit: 5000, extraDiscount: 10000, financeCo: 'TTB', finStatus: 'อนุมัติ' },
  { custName: 'ข', model: 'S07', brand: 'DEEPAL', salesName: 'สมชาย ใจดี', status: 'ส่งมอบแล้ว', bookingDate: '2026-11-02', cutDate: '2026-12-10', extraDiscount: '-5,000' },
  { custName: 'ค', model: 'S05', brand: 'DEEPAL', salesName: 'วิภา', status: 'ถอนจอง', bookingDate: '2026-12-03', extraDiscount: 90000 },
  { custName: 'ง', model: 'S05', brand: 'DEEPAL', salesName: 'วิภา', status: 'รอรถ', bookingDate: '2026-12-05', deliveryDate: '2026-12-27' },
  { custName: 'จ', model: 'L07', salesName: 'อื่น', status: 'รอรถ', bookingDate: '2026-10-05', deliveryDate: '2026-12-27', price: 900000 },
]
describe('v1.0.2974 คำถามผู้จัดการ', () => {
  it('เข้าใจคำถาม และไม่แย่งคำถามเดิม', () => {
    for (const [q, k] of [['ส่วนลดเดือนนี้', 'discsum'], ['เดือนนี้ลดไปเท่าไหร่', 'discsum'], ['เงินที่ต้องเก็บเดือนนี้', 'collectsum'], ['พรุ่งนี้ต้องเก็บเงินเท่าไหร่', 'collect'], ['S07 ขายได้กี่คัน', 'modelsales'], ['เทียบวิภากับสมชาย', 'sellervs'], ['เทียบยอดวิภากับสมชาย', 'sellervs']]) {
      expect(parseOpsSpec(q)?.kind, q).toBe(k)
      expect(LINE_OPS[k], k).toBeTruthy()
    }
    expect(bossAsk('อาทิตย์นี้ต้องเก็บเงินเท่าไหร่')).toEqual({ kind: 'collectsum', range: 'week' })
    for (const q of ['เทียบ S05 กับ S07', 'เทียบค่าไฟกับน้ำมัน', 'เทียบเงินสดกับไฟแนนซ์', 'เดือนนี้ขายได้กี่คัน', 'มาลีต้องจ่ายอีกเท่าไหร่', 'ขอส่วนลด มาลี 10000']) expect(bossAsk(q), q).toBeNull()
    expect(LINE_OPS.sellervs.ownerOnly && LINE_OPS.discount.ownerOnly).toBe(true)
    expect(parseLineCommand('S07 ขายได้กี่คันปีนี้')).toMatchObject({ kind: 'modelsales' })
  })
  it('ตัวเลขถูก: ไม่นับใบที่ถอน · ยอดติดลบอ่านเป็นส่วนลด', () => {
    const d = discSumAnswer(bks, { today }); expect(d.text).toContain('รวม ฿10,000 · ให้ 1 จาก 2 ใบ')
    expect(discSumAnswer(bks, { today, prev: true }).text).toContain('฿5,000')
    const c = collectSumAnswer(bks, { today, range: 'week' }); expect(c.text).toContain('฿195,000 · 1 คัน'); expect(c.text).toContain('อีก 1 คันยังไม่ได้ใส่ราคารถ'); expect(c.text).toContain('อีก 1 คันยังไม่ได้ระบุว่าผ่อนหรือซื้อสด')
    const m = modelSalesAnswer(bks, { today, model: 'S07' }).text; expect(m).toContain('เดือนนี้: ส่งมอบ 1 คัน · จองใหม่ 1 ใบ'); expect(m).toContain('รอส่งมอบอยู่ 1 คัน')
    const v = sellerVsAnswer(bks, [{ assignedTo: 'วิภา', temperature: 'hot' }], { today, a: 'วิภา', b: 'สมชาย' }).text
    expect(v).toContain('ส่งมอบเดือนนี้: 0 | 1'); expect(v).toContain('ลูกค้า Hot: 1 | 0')
    expect(sellerVsAnswer(bks, [], { today, a: 'วิภา', b: 'ไม่มีจริง' }).text).toContain('ไม่พบเซลส์ชื่อ "ไม่มีจริง"')
  })
  it('ปุ่มถามต่อหลังอ่านเอกสาร ตรงกับเอกสารนั้น', () => {
    expect(docNextAsk('customer_doc', 'มาลี ใจดี').text).toBe('มาลียังขาดเอกสารอะไร')
    expect(docNextAsk('payment_slip', 'มาลี').text).toBe('มาลีต้องจ่ายอีกเท่าไหร่')
    expect(docNextAsk('delivery_form', 'มาลี').text).toBe('ขอรีวิว มาลี')
    expect(docNextAsk('vendor_bill', '', { boss: false })).toBeNull()
    for (const k of Object.keys(DOC_CATEGORIES)) { const a = docNextAsk(k, 'มาลี'); if (a) expect([...a.label].length, a.label).toBeLessThanOrEqual(20) }
  })
})
