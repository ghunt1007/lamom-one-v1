import { describe, it, expect } from 'vitest'
import { askedBy, askedQuestion, offerQuestion, offerMissing } from './askedBy.js'
import { salesAlias } from './salesPhrase.js'
import { faqUnanswered } from './shopFaq.js'
import { parseBudgetAsk } from './budgetPick.js'

const car = { model: 'S07', name: 'มาลี' }
const say = (t, o = car) => { const a = askedBy(t); return a && !a.offer ? askedQuestion(a.q, o) : a }

describe('v1.0.2957 ลูกค้าถามว่า… → เติมรุ่นที่เขาสนใจแล้วตอบเลย', () => {
  it('เติมรุ่นให้คำถามเรื่องรถ', () => {
    for (const [t, want] of [
      ['มาลีถามว่ามีสีขาวไหม', 'S07 สีขาวมีไหม'], ['มาลีถามราคา', 'ราคา S07 เท่าไหร่'], ['มาลีถามว่าแถมอะไรบ้าง', 'S07 มีโปรอะไร'],
      ['คุณมาลีถามว่ารับประกันแบตกี่ปีคะ', 'S07 รับประกันแบตกี่ปี'], ['มาลีถามว่าเมื่อไหร่ได้รถ', 'จอง S07 วันนี้ได้รถเมื่อไหร่'],
      ['มาลีถามว่าผ่อนเดือนละเท่าไหร่', 'มาลีผ่อนเดือนละเท่าไหร่'], ['มาลีถามว่าดอกเบี้ยเท่าไหร่', 'ดอกเบี้ย S07 เท่าไหร่'],
      ['มาลีถามว่าต่างจาก S05 ยังไง', 'เทียบ S07 กับ S05'],
    ]) expect([t, say(t)]).toEqual([t, want])
  })
  it('บอกรุ่นมาเอง หรือเรื่องของร้าน = ไม่เติม', () => {
    expect(say('มาลีถามว่า S05 ราคาเท่าไหร่')).toBe('S05 ราคาเท่าไหร่')
    expect(say('มาลีถามว่ารับเทิร์นรถเก่าไหม')).toBe('รับเทิร์นรถเก่าไหม')
    expect(say('มาลีถามว่าแถมที่ชาร์จบ้านไหม')).toBe('แถมที่ชาร์จบ้านไหม')
    expect(say('มาลีถามว่ามีสีขาวไหม', { name: 'มาลี' })).toBe('มีสีขาวไหม')
  })
  it('จองแล้วถามว่าได้รถเมื่อไหร่ → สถานะรถของเขาเอง', () => expect(say('มาลีถามว่าเมื่อไหร่ได้รถ', { ...car, booked: true })).toBe('มาลีถึงไหนแล้ว'))
  it('ไม่ใช่ชื่อลูกค้า = ไม่ยุ่ง', () => { for (const t of ['ใครถามว่าราคาเท่าไหร่', 'ลูกค้าควรซื้อรุ่นไหน', 'แนะนำรถให้ครอบครัว', 'S07 กับ S05 ซื้อรุ่นไหนดี', 'งบ 8 แสน ซื้อรุ่นไหนได้']) expect([t, askedBy(t)]).toEqual([t, null]) })
  it('แนะนำรถให้ลูกค้า: คิดจากงบ/รายได้/ภาระที่บันทึกไว้', () => {
    for (const t of ['แนะนำรถให้มาลี', 'มาลีควรเสนอรุ่นไหน', 'เลือกรุ่นให้คุณมาลีหน่อย']) expect(askedBy(t)).toEqual({ name: 'มาลี', offer: true })
    for (const c of [{ budget: '900,000' }, { monthlyIncome: 30000 }, { monthlyIncome: 30000, monthlyDebt: 5000 }, { budget: 12000 }]) expect([c, !!parseBudgetAsk(offerQuestion(c))]).toEqual([c, true])
    expect(offerQuestion({})).toBe('')
    expect(offerMissing('มาลี')).toContain('มาลีเงินเดือน 30000')
  })
  it('คำถามเงื่อนไขร้านที่เซลส์พูดหลายแบบ → ข้อที่เจ้าของตอบไว้', () => {
    for (const q of ['ผ่อนกับร้านได้ไหม', 'ส่งรถถึงบ้านได้ไหม', 'ลูกค้าอยากดูรถที่บ้าน', 'ศูนย์บริการใกล้บางบัวทอง', 'อะไหล่แพงไหม', 'ค่าเช็คระยะเท่าไหร่']) expect([q, !!faqUnanswered(salesAlias(q))]).toEqual([q, true])
    expect(salesAlias('มีรถให้ลองขับไหม')).toBe('รถทดลองขับในสต็อก')
    expect(salesAlias('ใครรับรถครบเดือนแล้วบ้าง')).toBe('ใครควรโทรหลังส่งมอบ')
    expect(salesAlias('ใครรับรถเดือนนี้บ้าง')).not.toBe('ใครควรโทรหลังส่งมอบ')
  })
})

import { linkPlan, linkMore, linkNotices } from './docLinks.js'
import { parseDocReply, catFromWords } from './docReader.js'
import { waitingSlips, confirmedSlips } from './paySlips.js'
import { BASE_RULES } from '../pages/finance/CommissionRules.js'
const read = (category, link) => parseDocReply(JSON.stringify({ category, title: 'x', summary: 's', keyPoints: ['k'], link }))
const T = '2026-12-24', bk = o => ({ id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', status: 'รอรถ', bookingDeposit: 5000, ...o })
const rc = o => ({ no: 'RC-1', date: '2026-12-20', bookingNo: 'BK-9', custName: 'สมศรี', amount: 5000, for: 'deposit', by: 'cash', ...o })

describe('v1.0.2957 ใบเสร็จที่ร้านออกให้ลูกค้า', () => {
  const run = (rows, b) => { const r = read('shop_receipt', rows), c = { today: T, bookings: [b], existing: {} }; const p = linkPlan(r, c); return { p, r, c, after: { ...b, ...p.updates[0]?.patch } } }
  it('เงินสด: เข้าคิวให้การเงินยืนยัน + แจ้งการเงินครั้งเดียว', () => {
    const { p, r, c, after } = run([rc()], bk())
    expect(waitingSlips(after)).toMatchObject([{ amount: 5000, receiptNo: 'RC-1', by: 'cash' }])
    expect(p.items).toEqual([]); expect(linkNotices(r, p, c)).toHaveLength(1)
  })
  it('มีสลิปโอนก้อนเดียวกันแล้ว = ใส่เลขใบเสร็จ ไม่นับเงินซ้ำ', () => {
    const slip = { amount: 5000, paidAt: '2026-12-20T10:00', ref: '9911' }
    const a = run([rc({ by: 'transfer' })], bk({ paymentVerifyStatus: 'ยืนยันแล้ว', paymentSlip: slip, paidSlips: [slip] })).after
    expect(confirmedSlips(a)).toHaveLength(1); expect(a.paymentSlip.receiptNo).toBe('RC-1'); expect(a.paidSlips[0].receiptNo).toBe('RC-1'); expect(a.paymentVerifyStatus).toBe('ยืนยันแล้ว')
    const w = run([rc()], bk({ paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: slip })).after
    expect(waitingSlips(w)).toHaveLength(1)
    const bare = run([rc()], bk({ paymentVerifyStatus: 'ยืนยันแล้ว' })).after
    expect([confirmedSlips(bare).length, waitingSlips(bare).length]).toEqual([1, 0])
  })
  it('ใบเสร็จ 2 ใบของคนเดียวกัน เงินจอง + ดาวน์ ไม่ทับกัน และยกเลิกแล้วกลับเหมือนเดิม', () => {
    const { p, after } = run([rc(), rc({ no: 'RC-2', amount: 150000, for: 'down', by: 'transfer' })], bk())
    expect(p.updates).toHaveLength(1); expect(waitingSlips(after).map(s => s.amount)).toEqual([5000, 150000])
    expect(p.updates[0].before.paymentSlip).toBe(null)
    expect(run([rc()], after).p.dups).toBe(1)
  })
  it('ใบเสร็จยกเลิก/ค่าของแต่ง/ไม่พบใบจอง ไม่แตะเงินค่ารถ', () => {
    for (const o of [{ void: true }, { for: 'gear' }, { bookingNo: 'X', custName: 'ใครไม่รู้' }]) expect(run([rc(o)], bk()).p.updates).toEqual([])
    expect(run([rc({ bookingNo: 'X', custName: 'ใครไม่รู้' })], bk()).p.blocked).toHaveLength(1)
  })
})
describe('v1.0.2957 รถมือสอง + อัตราค่าคอม', () => {
  it('รับซื้อรถเก่า → สต็อกรถมือสอง ไม่เพิ่มซ้ำ', () => {
    const r = read('used_buy', [{ brand: 'Honda', model: 'City', year: 2561, plate: '1กข 1234 กทม', price: '290,000' }])
    const p = linkPlan(r, { today: T, existing: { used_cars: [] } })
    expect(p.items[0].data).toMatchObject({ year: 2018, appraisal: 290000, status: 'inspection', date: T })
    expect(linkPlan(r, { today: T, existing: { used_cars: [{ id: 'u', plate: '1กข1234', status: 'inspection' }] } }).dups).toBe(1)
    expect(linkPlan(read('used_buy', [{ model: 'City', plate: '1กข1' }]), { today: T, existing: {} }).blocked).toHaveLength(1)
  })
  it('กติกาค่าคอม: แก้ของเดิมด้วย key เดียวกับหน้ากติกา บอกเดิม → ใหม่', () => {
    const r = read('commission_rule', [{ rule: 'tiered', tiers: [{ from: 1, to: 3, amt: 4000 }, { from: 4, to: 99, amt: 6000 }], from: '2027-01-01' }, { rule: 'finance', value: '1.5%' }, { rule: 'finance', value: 900 }])
    expect(r.links).toHaveLength(2)
    const rows = BASE_RULES.map((x, i) => ({ ...x, id: 'r' + i })), c = { today: T, existing: { commission_rules: rows } }, p = linkPlan(r, c)
    expect(p.items).toEqual([]); expect(p.updates.map(u => rows.find(x => x.id === u.id).key)).toEqual(['tiered_monthly', 'finance_percent'])
    expect(p.notes.join()).toContain('2% → 1.5%'); expect(p.notes.join()).toContain('มีผลทันที')
    expect(linkMore(read('commission_rule', [{ rule: 'per_unit', value: 5000 }]), c).join()).toContain('ขั้นบันไดก่อน')
  })
  it('พิมพ์บอกชนิดเอกสารได้', () => { expect(['ใบเสร็จของลูกค้า', 'ใบรับซื้อรถ', 'ประกาศอัตราค่าคอม', 'ใบเสร็จ', 'ใบแจ้งค่าคอม'].map(catFromWords)).toEqual(['shop_receipt', 'used_buy', 'commission_rule', 'receipt', 'commission_list']) })
})
