import { describe, it, expect } from 'vitest'
import { officeAsk, officeAllowed, officeAnswer, officeDeny, OFFICE_TOPICS } from './officeAsk.js'
import { LINK_SAMPLES } from './docLinks.samples.js'
import { linkPlan } from './docLinks.js'
import { parseDocReply } from './docReader.js'
import { parseLineCommand } from '../../workers/daily-report.js'
const today = '2026-12-24'
const rows = k => { const m = {}; for (const x of linkPlan(parseDocReply(JSON.stringify({ category: k, title: 't', summary: 's', link: LINK_SAMPLES[k] })), { today, now: today + 'T00:00:00Z', by: 'ก', staff: [] }).items) (m[x.col] ||= []).push({ id: '1', ...x.data }); return m }
const ask = (q, data) => { const t = officeAsk(q); const full = Object.fromEntries(OFFICE_TOPICS[t].cols.map(c => [c, data?.[c] || []])); return officeAnswer(t, full, { today, q }) }
describe('officeAsk (v1.0.2904)', () => {
  it('what a document saved can be asked right away', () => {
    expect(ask('บิลที่ต้องจ่าย', rows('vendor_bill'))).toMatch(/ร้านป้าย 3,211 บาท · 05\/01\/2570 \(อีก 12 วัน\) · รออนุมัติ/)
    expect(ask('บิลที่ต้องจ่ายอาทิตย์นี้', rows('vendor_bill'))).toContain('ไม่มีบิล')
    expect(ask('สัญญาไหนใกล้หมด', rows('contract_doc'))).toContain('เช่าที่จอดรถ (นายดำ) — 28/02/2570')
    expect(ask('ใบอนุญาตใกล้หมด', rows('license_doc'))).toContain('31/12/2570')
    expect(ask('ดีลองค์กร', rows('fleet_request'))).toContain('5 คัน · ยังไม่ส่งใบเสนอ')
    expect(ask('รีวิวที่ยังไม่ได้ตอบ', rows('review_capture'))).toContain('มีร่างข้อความตอบแล้ว')
    expect(ask('สรุปประชุมล่าสุด', rows('meeting_notes'))).toContain('โทรตามลูกค้า S05 — พี่บี (26/12/2569)')
    expect(ask('ผลโฆษณาเดือนนี้', rows('ad_result'))).toMatch(/ลีด 80[^]*คลิป TikTok[^]*S05 ผ่อนเบา/)
    expect(ask('มีบูธที่ไหนบ้าง', rows('event_plan'))).toContain('05/01/2570 – 11/01/2570 (อีก 12 วัน)')
    expect(ask('มีรถเรียกคืนไหม', { recall_campaigns: [{ id: 'r', title: 'เบรก', model: 'S07', status: 'open' }], recall_campaign_vehicles: [{ recallId: 'r', owner: 'เอ', vStatus: 'pending_contact' }] })).toContain('ยังไม่ได้แจ้ง 1: เอ')
    expect(ask('ใบสมัครงานใหม่', rows('resume'))).toContain('ก้อง')
  })
  it('empty shop: every topic still answers, no junk', () => {
    for (const [k, T] of Object.entries(OFFICE_TOPICS)) { const a = officeAnswer(k, Object.fromEntries(T.cols.map(c => [c, [{ id: 'x' }, null, { deleted: true }]])), { today, q: '' }); expect(a, k).not.toMatch(/undefined|NaN|Invalid/) }
  })
  it('does not take customer/sales questions', () => {
    for (const q of ['วิภาทำงานบริษัท', 'สัญญาจองวิภา', 'ประกันลูกค้าใกล้หมด', 'บูธไหนได้ลีดเยอะสุด', 'ลูกค้าค้างจ่ายกี่คน', 'บูธ B ได้ Lead ถูกสุด', 'รับประกันหมดเมื่อไหร่', 'ออกใบเสนอราคา S05', 'เขียนโฆษณา S05']) expect(officeAsk(q), q).toBe('')
    expect(parseLineCommand('บิลที่ต้องจ่ายครับ')).toMatchObject({ type: 'office', topic: 'bills' })
  })
  it('gates', () => {
    expect(officeAllowed('bills', 'sales')).toBe(false); expect(officeAllowed('bills', 'finance')).toBe(true); expect(officeAllowed('applicants', 'hr')).toBe(true); expect(officeAllowed('ads', 'manager')).toBe(true); expect(officeAllowed('fleet', 'sales')).toBe(true)
    for (const k of Object.keys(OFFICE_TOPICS)) if (OFFICE_TOPICS[k].gate) expect(officeDeny(k)).toMatch(/ผู้จัดการ$/)
  })
})

describe('ถามเรื่องเช็ค', () => {
  it('รู้จักคำถาม และไม่แย่งเรื่องเช็กระยะ', () => {
    for (const q of ['เช็คที่ยังไม่เข้าบัญชีมีใบไหน', 'มีเช็คค้างไหม', 'เช็คล่วงหน้าที่ออกให้ผู้ขาย']) expect(officeAsk(q), q).toBe('cheques')
    for (const q of ['เช็คระยะพรุ่งนี้กี่คัน', 'เช็คสต็อก S07 กี่คัน', 'เช็คยอดจองกี่ใบ', 'เช็คว่าใครยังไม่เข้างาน']) expect(officeAsk(q), q).not.toBe('cheques')
  })
  it('รวมที่รับและที่ออก', () => {
    const t = officeAnswer('cheques', { cashier_payments: [{ method: 'cheque', customer: 'เอ', amount: 5000, cheque: { no: '1', date: '2026-01-01' } }], purchase_orders: [{ supplier: 'บี', billAmount: 900, paidCut: 100, paidCheque: { no: '2' }, paidDate: '2099-01-01' }] }, { today: '2026-12-29', q: '' })
    expect(t).toContain('5,000 บาท เลขที่ 1'); expect(t).toContain('บี 800 บาท')
  })
})
