import { describe, it, expect } from 'vitest'
import { discountNotice, pendingDiscountText } from './discountApproval.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.1783 ขออนุมัติส่วนลด', () => {
  const n = { customer: 'สมชาย', model: 'S07', discount: 30000, discPct: 3.33, listPrice: 900000, offerPrice: 870000, sales: 'เอ', salesUid: 'u1' }
  it('ส่งขอ → ผู้จัดการ', () => {
    const m = discountNotice({ ...n, status: 'pending' })
    expect(m.title).toBe('💰 ขออนุมัติส่วนลด: สมชาย · S07 ส่วนลด ฿30,000 (3.3%)')
    expect(m.roles).toEqual(['manager'])
    expect(m.body).toContain('จาก เอ')
  })
  it('อนุมัติ/ปฏิเสธ → เซลส์ที่ขอ', () => {
    const a = discountNotice({ ...n, status: 'approved', approver: 'บอส' })
    expect(a.title.startsWith('✅ อนุมัติส่วนลด')).toBe(true)
    expect(a.names).toEqual(['เอ']); expect(a.uids).toEqual(['u1'])
    expect(discountNotice({ ...n, status: 'rejected' }).title.startsWith('❌ ไม่อนุมัติ')).toBe(true)
  })
  it('สรุปรออนุมัติ', () => {
    const t = pendingDiscountText([{ ...n, status: 'pending', date: '2026-12-05' }, { ...n, status: 'approved' }, { ...n, status: 'pending', deleted: true }])
    expect(t.split('\n')[0]).toBe('💰 รออนุมัติส่วนลด 1 รายการ')
    expect(pendingDiscountText([])).toBe('')
  })
  it('LINE route', () => {
    expect(parseLineCommand('รออนุมัติส่วนลด')).toEqual({ type: 'discpending' })
    expect(parseLineCommand('มีส่วนลดรออนุมัติไหม')).toEqual({ type: 'discpending' })
    expect(parseLineCommand('ส่วนลดรออนุมัติ')).toEqual({ type: 'discpending' })
  })
})

import { approvalCounts, approvalsText } from './approvals.js'
describe('v1.0.1786 รออนุมัติทั้งหมด', () => {
  it('นับเฉพาะ pending', () => {
    const c = approvalCounts({ discount: [{ status: 'pending' }, { status: 'approved' }], leave: [{ status: 'pending' }, { status: 'pending', deleted: true }], ot: [] })
    expect(c.map(x => [x.key, x.n])).toEqual([['discount', 1], ['leave', 1]])
    expect(approvalsText(c, 'https://x.dev/')).toBe('📥 รออนุมัติ 2 รายการ\n• 💰 ส่วนลด 1 — https://x.dev/crm/price-negotiation\n• 🏖 ลา 1 — https://x.dev/hr/leave')
    expect(approvalsText([])).toBe('')
  })
  it('LINE รออนุมัติ', () => {
    expect(parseLineCommand('รออนุมัติ')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('มีอะไรรออนุมัติบ้าง')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('รออนุมัติส่วนลด')).toEqual({ type: 'discpending' })
  })
})

import { buildMorningReminder } from '../../workers/daily-report.js'
describe('v1.0.1787 09:00 เจ้าของมีบรรทัดรออนุมัติ', () => {
  it('line', () => {
    const t = buildMorningReminder({ bookings: [], customers: [], followups: [], testDrives: [], approvals: approvalCounts({ leave: [{ status: 'pending' }], ot: [{ status: 'pending' }, { status: 'pending' }] }) }, { today: '2026-12-06' })
    expect(t).toContain('📥 รออนุมัติ 3: 🏖 ลา 1 · ⏱ OT 2')
  })
})

import { myDiscountText } from './discountApproval.js'
describe('v1.0.1790 ส่วนลดของฉัน + สำนวนใหม่', () => {
  it('myDiscountText', () => {
    const rows = [{ sales: 'เอ', customer: 'ก', discount: 1000, status: 'approved', approver: 'บอส', date: '2026-12-01' }, { sales: 'เอ', customer: 'ข', discount: 2000, status: 'pending', date: '2026-11-30' }, { sales: 'บี', customer: 'ค', status: 'pending', date: '2026-12-01' }, { sales: 'เอ', customer: 'เก่า', status: 'pending', date: '2026-09-01' }]
    const t = myDiscountText(rows, 'เอ', '2026-12-06')
    expect(t.split('\n')).toEqual(['💰 ส่วนลดที่คุณขอ 30 วัน: 2 รายการ · รออนุมัติ 1', '• ข ฿2,000 — ⏳ รออนุมัติ', '• ก ฿1,000 — ✅ อนุมัติ (บอส)'])
  })
  it('routes', async () => {
    const cc = await import('./commandCenter.js')
    expect(parseLineCommand('ส่วนลดที่ขอไปอนุมัติยัง')).toEqual({ type: 'mydisc' })
    expect(parseLineCommand('ใบลารออนุมัติ')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ด่วนมีไหม')).toEqual({ type: 'ccstat', what: 'ccurgent' })
    expect(parseLineCommand('แจ้งฝ่ายแล้วมีใครรับยัง')).toEqual({ type: 'ccstat', what: 'ccmine' })
    expect(parseLineCommand('ที่ฉันแจ้งไป')).toEqual({ type: 'ccstat', what: 'ccmine' })
    expect(parseLineCommand('สรุปเช้า')).toEqual({ type: 'huddle' })
    expect(cc.commandSpec('ด่วน BK1028 ลูกค้ารอ')).toBe(null)
  })
})

import { discCode, parseDiscDecision, findByDiscCode } from './discountApproval.js'
describe('v1.0.1791 อนุมัติส่วนลดจาก LINE', () => {
  it('code + parse', () => {
    expect(discCode('Ab-12cXYZ')).toBe('ab12c')
    expect(parseDiscDecision('อนุมัติ ab12c')).toEqual({ ok: true, code: 'ab12c' })
    expect(parseDiscDecision('ไม่อนุมัติ AB12C')).toEqual({ ok: false, code: 'ab12c' })
    expect(parseDiscDecision('อนุมัติส่วนลด ab12c')).toEqual({ ok: true, code: 'ab12c' })
    expect(parseDiscDecision('อนุมัติแล้ว')).toBe(null)
    expect(parseLineCommand('อนุมัติ ab12c')).toEqual({ type: 'discdecide', ok: true, code: 'ab12c' })
  })
  it('find only pending unique', () => {
    const rows = [{ id: 'ab12cQ', status: 'pending' }, { id: 'zz999', status: 'approved' }]
    expect(findByDiscCode(rows, 'ab12c').id).toBe('ab12cQ')
    expect(findByDiscCode(rows, 'zz999')).toBe(null)
    expect(pendingDiscountText(rows)).toContain('↳ ตอบ: อนุมัติ ab12c / ไม่อนุมัติ ab12c')
  })
})

import { approvalsAnswer } from './opsQuestions.js'
describe('v1.0.1797 LAMI รออนุมัติครบทุกเรื่อง', () => {
  it('รวมส่วนลด/OT/เบิกเงิน/คืนเงิน', () => {
    const r = approvalsAnswer({ discounts: [{ status: 'pending', customer: 'สมชาย', discount: 30000, sales: 'เอ' }], ot: [{ status: 'pending', staff: 'บี', hours: 2 }], loans: [{ status: 'pending', staff: 'ซี', amount: 5000, date: '2026-12-05' }], refunds: [{ status: 'pending', customer: 'ดี', amount: 10000, date: '2026-12-04' }] })
    expect(r.n).toBe(4)
    expect(r.text).toContain('📥 รออนุมัติ 4 รายการ (ส่วนลด 1 · OT 1 · เบิก 2)')
    expect(r.text).toContain('• สมชาย · ฿30,000 · เซลส์ เอ')
    expect(r.text).toContain('⏱ OT 1 รายการ: บี 2 ชม.')
    expect(r.text).toContain('↩️ คืนเงินจอง')
    expect(approvalsAnswer({}).text).toBe('✅ ไม่มีรายการรออนุมัติ')
  })
})
