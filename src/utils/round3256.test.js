import { describe, it, expect } from 'vitest'
import { parseOpsSpec, deliveryAnswer, finBankAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { bookingTargets } from './bookingQuestions.js'
import { parseAheadSpec } from './aheadBrief.js'
import { commRuleAnswer, soldThisMonth } from './moreAsk.js'

const spec = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-28'

describe('v1.0.3256 คำถามที่เคยตอบไม่ตรง', () => {
  it('ส่งมอบเลยวัน', () => {
    for (const q of ['ลูกค้าที่นัดส่งมอบแล้วเลยวัน', 'ส่งมอบเลยกำหนดกี่คัน', 'ใครเลยนัดรับรถ']) expect(spec(q)).toMatchObject({ kind: 'delivery', day: 'late' })
    const r = deliveryAnswer([
      { custName: 'เอ', status: 'รอส่งมอบ', deliveryDate: '2026-12-20' }, { custName: 'บี', status: 'รอรถ', deliveryDate: '2026-12-01' },
      { custName: 'ซี', status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-01' }, { custName: 'ดี', status: 'รอส่งมอบ', deliveryDate: today },
    ], { today, day: 'late' })
    expect(r.n).toBe(2)
    expect(r.text).toMatch(/บี.*เลยมา 27 วัน[\s\S]*เอ.*เลยมา 8 วัน/)
  })

  it('ขายได้อีก N คันได้คอมเท่าไหร่ คิดต่อจากขั้นบันไดของเดือนนี้', () => {
    expect(spec('ถ้าขายได้อีก 3 คันจะได้คอมเท่าไหร่')).toMatchObject({ kind: 'commrule', units: 3, more: true })
    expect(spec('ขาย 5 คันได้ค่าคอมเท่าไหร่')).not.toHaveProperty('more')
    const rules = [{ key: 'tiered_monthly', active: true, tiers: [{ from: 1, to: 2, amt: 1000 }, { from: 3, to: 99, amt: 3000 }] }]
    const mine = [{ salesName: 'เอ', status: 'ส่งมอบแล้ว', cutDate: '2026-12-03' }, { salesName: 'เอ', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-30' }]
    expect(soldThisMonth(mine, today)).toBe(1)
    expect(soldThisMonth([...mine, { salesName: 'บี', status: 'รอรถ' }], today)).toBeNull()
    const t = commRuleAnswer(rules, { units: 3, more: true, sold: 1 }).text
    expect(t).toContain('ได้ค่าคอมรถเพิ่ม ฿7,000')
    expect(t).toContain('รวมเป็น 4 คัน ฿8,000')
    expect(commRuleAnswer(rules, { units: 3, more: true, sold: null }).text).toContain('นับจากคันแรก')
  })

  it('ไฟแนนซ์ไหนไวสุด: ข้อมูลไม่พอต้องบอกตรงๆ', () => {
    expect(spec('ไฟแนนซ์เจ้าไหนอนุมัติไวสุด')).toMatchObject({ kind: 'finbank', speed: true })
    expect(finBankAnswer([{ financeCo: 'ก', bookingDate: '2026-12-01', finStatus: 'ผ่าน' }], { today, speed: true }).text).toContain('ยังเทียบความเร็วไม่ได้')
  })

  it('พูดอีกแบบแล้วได้คำตอบเดิม', () => {
    expect(spec('เงินมัดจำค้างคืนใคร')).toMatchObject({ kind: 'refund' })
    expect(spec('ทะเบียนใครยังไม่เสร็จ')?.kind).toBe(spec('ใครยังไม่ได้จดทะเบียน')?.kind)
    expect(spec('ทะเบียนใครยังไม่เสร็จ')).toBeTruthy()
  })

  it('ถามสต็อก เงิน ภาษี แบบพูดธรรมดา', () => {
    expect(spec('สั่งรถไปแล้วกี่คัน')).toMatchObject({ kind: 'incoming' })
    expect(spec('ภาษีเดือนนี้ต้องจ่ายเท่าไหร่')).toMatchObject({ kind: 'vat' })
    expect(spec('ยอดเงินที่ต้องเก็บวันรับรถ')).toMatchObject({ kind: 'collect' })
    expect(spec('ลูกค้ารอสีอะไรมากสุด')).toEqual(spec('สีไหนขายดี'))
    expect(parseAheadSpec('รถเข้าใหม่สัปดาห์นี้มีอะไร')).toBeNull()
    expect(spec('ของแถมใครยังไม่ได้')).toEqual(spec('ของแถมที่ต้องเตรียม'))
  })

  it('ใบจองที่ไม่ได้ผูกแฟ้มลูกค้าต้องไม่หายจากรายการ', () => {
    const bookings = [{ id: 'b1', customerId: 'c1', status: 'รอรถ' }, { id: 'b2', custName: 'ไม่มีแฟ้ม', status: 'รอรถ', salesName: 'เอ' }, { id: 'b3', status: 'รอรถ', salesName: 'บี' }]
    const o = { customers: [{ id: 'c1' }], bookings, today, spec: { statuses: ['รอรถ'] } }
    expect(bookingTargets(o).total).toBe(1)
    expect(bookingTargets({ ...o, canSee: b => b.salesName === 'เอ' }).list.map(x => x.b.id).sort()).toEqual(['b1', 'b2'])
  })
})
