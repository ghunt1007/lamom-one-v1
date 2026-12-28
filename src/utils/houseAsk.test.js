import { describe, it, expect } from 'vitest'
import { houseAsk, partsValueText, partnerTopText, loanerText, leaseText, kpiAskText, voiceText, praiseText, contestText, bonusText } from './houseAsk.js'
import { challengeView } from './challenge.js'

describe('LAMI เรื่องในร้าน', () => {
  it('รู้จักคำถาม', () => {
    const t = { budget: 'งบประมาณเหลือเท่าไหร่', partsvalue: 'สต็อกอะไหล่มูลค่าเท่าไหร่', partnertop: 'พาร์ทเนอร์รายไหนส่งลูกค้าเยอะสุด', loaner: 'รถสำรองว่างไหม', lease: 'รถเช่าให้ใครอยู่บ้าง', kpi: 'KPI เดือนนี้เป็นไง', voice: 'ความพอใจได้กี่คะแนน', praise: 'ลูกค้าชมอะไรเราบ้าง', contest: 'แข่งขันยอดขายใครนำ', bonus: 'โบนัสปีนี้จ่ายเท่าไหร่' }
    for (const [k, q] of Object.entries(t)) expect(houseAsk(q)?.kind, q).toBe(k)
  })
  it('ไม่แย่งคำถามอื่น', () => {
    for (const q of ['งบแถมเหลือเท่าไหร่', 'มาลีงบเท่าไหร่', 'KPI ช่างเดือนนี้', 'อะไหล่ตัวไหนใกล้หมด', 'ตั้งงบประมาณยังไง', 'โบนัสฉันเท่าไหร่', 'รถว่างกี่คัน', 'ลูกค้าคนไหนมีงบ 8 แสน']) expect(houseAsk(q), q).toBeNull()
  })
  it('ไม่เดาตัวเลขที่ไม่มี', () => {
    expect(partsValueText([{ name: 'กรอง', qty: 2, unitCost: 100 }, { name: 'สายพาน', qty: 1 }])).toContain('อีก 1 รายการยังไม่ได้ใส่ราคาทุน')
    expect(kpiAskText([{ label: 'รถที่ขายได้', text: '3 คัน', score: null }], 'เดือนนี้')).toContain('ยังไม่ได้ตั้งเป้า')
    expect(voiceText({ n: 0 })).toContain('ยังไม่มีคะแนน'); expect(praiseText([{ score: 2, comment: 'แย่' }])).toContain('ยังไม่มีคำชม')
  })
  it('รถสำรอง · รถเช่า · พาร์ทเนอร์ · โบนัส', () => {
    const t = loanerText([{ id: 'a', model: 'S05', plate: '1กข', status: 'available' }, { id: 'b', plate: '2กข', status: 'loaned' }], [{ status: 'active', carId: 'b', carPlate: '2กข', custName: 'มาลี', returnDate: '2026-12-20' }], '2026-12-29')
    expect(t).toContain('ว่าง 1'); expect(t).toContain('เลยกำหนด')
    expect(leaseText([{ company: 'ก', qty: 2, monthlyRate: 100, endDate: '2027-01-01' }, { company: 'ข', endDate: '2025-01-01' }], '2026-12-29')).toContain('1 ฉบับ · 2 คัน')
    expect(partnerTopText([{ name: 'ก', deals: 1, value: 5, talking: 0, owed: 0 }, { name: 'ข', deals: 3, value: 1, talking: 0, owed: 0 }])).toContain('มากสุด ข 3 ดีล')
    expect(bonusText([{ month: '2026-12', bonus: 5000, status: 'paid', staffName: 'กมล' }, { month: '2026-12', bonus: 100 }, { month: '2025-12', bonus: 9, status: 'paid' }], '2026', 'ปี 2569')).toMatch(/จ่ายแล้ว ฿5,000[\s\S]*รอจ่าย ฿100/)
  })
  it('การแข่งนับจากรถที่ขายจริง เสมอกันบอกทุกคน', () => {
    const c = { name: 'แข่งธันวา', type: 'sales', target: 3, startDate: '2026-12-01', endDate: '2026-12-31', status: 'active', participants: [{ name: 'กมล' }, { name: 'วิภา' }] }
    const s = n => ({ delivered: true, soldDate: '2026-12-05', salesName: n })
    expect(contestText([{ c, v: challengeView(c, [s('กมล'), s('วิภา')], '2026-12-29') }])).toContain('กมล และ วิภา นำอยู่ 1 จากเป้า 3')
  })
})
