import { describe, it, expect } from 'vitest'
import { insOfferAsk, insOfferAnswer, offersFromInsurance, insTypeOf } from './insOffer.js'
import { cleanLinks, linkPlan, linkCopy } from './docLinks.js'
import { faqUnanswered } from './shopFaq.js'
import { finDayAsk, finDayAnswer } from './finDay.js'
import { parseNameHandoff, bookingsByName } from '../../workers/handoffAck.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24'
const raw = [{ model: 'DEEPAL S07', year: 2569, insurer: 'วิริยะ', type: 'ชั้น 1', premium: '24,900', coverAmount: '1,000,000', repair: 'ซ่อมห้าง' }, { model: 'DEEPAL S07', insurer: 'ทิพย', type: '2+', premium: 9900 }]
describe('ใบเสนอเบี้ยประกัน', () => {
  const links = cleanLinks('ins_offer', raw)
  it('อ่านแล้วแยกแถว · ปี พ.ศ. → ค.ศ. · ส่งซ้ำ = ไม่เพิ่ม · เบี้ยเปลี่ยน = อัปเดต', () => {
    expect(links).toMatchObject([{ year: 2026, type: 'class1', premium: 24900, repair: 'ศูนย์' }, { type: 'class2plus', premium: 9900 }])
    const p = linkPlan({ category: 'ins_offer', links }, { today: T })
    expect(p.items).toHaveLength(2)
    const existing = { insurance_proposals: p.items.map((x, i) => ({ id: 'o' + i, ...x.data })) }
    expect(linkPlan({ category: 'ins_offer', links }, { today: T, existing })).toMatchObject({ items: [], dups: 2 })
    const up = linkPlan({ category: 'ins_offer', links: [{ ...links[0], premium: 23000 }] }, { today: T, existing })
    expect(up.updates[0]).toMatchObject({ id: 'o0', patch: { premium: 23000 }, before: { premium: 24900 } })
    expect(linkCopy({ category: 'ins_offer', links }).text).toContain('24,900 บาท/ปี')
  })
  it('ถามเบี้ยได้ทั้งทีม · ใบเก่าเกิน 180 วันไม่เอามาตอบ', () => {
    const docs = linkPlan({ category: 'ins_offer', links }, { today: T }).items.map(x => x.data)
    const r = insOfferAnswer({ model: 'S07' }, docs, T)
    expect(r.n).toBe(2); expect(r.text).toMatch(/🥇 ทิพย ชั้น 2\+ 9,900/)
    expect(insOfferAnswer({ model: 'S07', type: 'class1' }, docs, T).n).toBe(1)
    expect(insOfferAnswer({ model: 'S07' }, docs, '2027-09-01').text).toContain('ยังไม่มีเบี้ยประกัน')
    expect(insOfferAnswer({ model: 'S05' }, docs, T).n).toBe(0)
  })
  it('จับคำถาม', () => {
    for (const q of ['เบี้ยประกัน S07', 'ค่าประกัน S07 ปีละเท่าไหร่', 'ประกันชั้น 1 S07 กี่บาท']) expect(parseLineCommand(q), q).toMatchObject({ kind: 'insoffer', spec: { model: 'S07' } })
    expect(insOfferAsk('ประกันชั้น 2+ S05 เท่าไหร่').type).toBe('class2plus')
    for (const q of ['S07 ประกันแบตกี่ปี', 'มานะประกันหมดเมื่อไหร่', 'S07 รับประกันกี่ปี', 'ราคา S07']) expect(insOfferAsk(q), q).toBeNull()
  })
  it('ใบเสนอของลูกค้า → เก็บเบี้ยโดยไม่มีชื่อลูกค้า', () => {
    const l = offersFromInsurance({ isQuote: true, model: 'S07', offers: [{ insurer: 'วิริยะ', type: 'class1', premium: 24000 }, { insurer: '', premium: 1 }] })
    expect(l).toEqual([{ model: 'S07', year: 0, insurer: 'วิริยะ', type: 'class1', premium: 24000, coverAmount: 0, repair: '' }])
    expect(offersFromInsurance({ model: 'S07', premium: 1 })).toEqual([])
    expect(insTypeOf('พ.ร.บ.')).toBe('compulsory')
  })
  it('เวลาเปิดร้าน/ศูนย์ที่ยังไม่มีคำตอบ = บอกตรงๆ', () => { for (const q of ['โชว์รูมเปิดกี่โมงถึงกี่โมง', 'ศูนย์บริการอยู่ที่ไหน']) expect(faqUnanswered(q)).toBe(q) })
})

describe('ผลไฟแนนซ์รายวัน / รายคน', () => {
  it('จับคำถาม', () => {
    expect(finDayAsk('ผลไฟแนนซ์วันนี้')).toEqual({ back: 0 })
    expect(parseLineCommand('ผลไฟแนนซ์สัปดาห์นี้')).toMatchObject({ kind: 'finday', spec: { back: 7 } })
    for (const q of ['วันนี้ต้องยื่นไฟแนนซ์ใครบ้าง', 'ใครรอผลไฟแนนซ์วันนี้', 'ไฟแนนซ์ผ่านแล้วทำไง']) expect(finDayAsk(q), q).toBeNull()
    for (const q of ['ผลไฟแนนซ์มานะ', 'มานะไฟแนนซ์ผ่านไหม', 'มานะกู้ผ่านไหม', 'มานะผลออกยัง']) expect(parseLineCommand(q), q).toMatchObject({ type: 'find', q: 'มานะ', ask: 'fin' })
  })
  it('ใบยื่น + ใบจองคนเดียวกันนับครั้งเดียว', () => {
    const r = finDayAnswer({ back: 0 }, { apps: [{ custName: 'ก้อง', phone: '0800000001', bank: 'TTB', status: 'approved', approvedDate: T }, { custName: 'นก', phone: '0800000002', bank: 'SCB', status: 'rejected', rejectedDate: T }], bookings: [{ custName: 'ก้อง ท', phone: '080-000-0001', finStatus: 'ผ่าน', approveDate: T }, { custName: 'เก่า', phone: '0800000003', finStatus: 'ผ่าน', approveDate: '2026-12-01' }] }, T)
    expect(r.n).toBe(2); expect(r.text).toContain('ผ่าน 1 · ❌ ไม่ผ่าน 1')
  })
})
describe('แจ้งฝ่ายด้วยชื่อลูกค้า', () => {
  it('แยกฝ่าย ชื่อ ข้อความ', () => {
    expect(parseNameHandoff('แจ้งการเงิน มานะ โอนแล้ว')).toMatchObject({ who: 'มานะ', dept: 'finance', plain: true, note: 'โอนแล้ว' })
    expect(parseNameHandoff('แจ้งการเงิน BK-1005 โอนแล้ว')).toMatchObject({ bookingNo: 'BK-1005', dept: 'finance' })
    expect(parseNameHandoff('แจ้งฝ่าย คุณมานะ เอกสารครบ')).toMatchObject({ who: 'มานะ', note: 'เอกสารครบ' })
    expect(parseNameHandoff('ด่วน มานะ ขอรับรถศุกร์')).toMatchObject({ who: 'มานะ', on: true })
    expect(parseNameHandoff('แจ้งผู้จัดการ มานะขอคุยด้วย')).toEqual({ boss: true, note: 'มานะขอคุยด้วย' })
    for (const q of ['แจ้งประกันหรือยัง', 'แจ้งรับป้าย', 'แจ้งมานะรถมาแล้ว', 'ด่วน', 'มีงานด่วนไหม', 'แจ้งทะเบียน ยังค้าง กี่คัน']) expect(parseNameHandoff(q), q).toBeNull()
  })
  it('ชื่อตรงก่อนชื่อที่ขึ้นต้นเหมือนกัน', () => {
    const l = [{ bookingNo: 'A1', custName: 'มานะชัย ก' }, { bookingNo: 'A2', custName: 'คุณมานะ ข' }]
    expect(bookingsByName(l, 'มานะ').map(b => b.bookingNo)).toEqual(['A2'])
  })
})
