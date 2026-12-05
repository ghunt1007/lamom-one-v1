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
