import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { dutyAsk, dutyAnswer, futureMonth } from './dutyAsk.js'
import { parseOpsSpec, withdrawReasonsAnswer, newCustomerAnswer } from './opsQuestions.js'

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-25T05:00:00Z')) }) // คำตอบขึ้นกับวันนี้ ล็อกไว้ไม่ให้เทสพังเมื่อขึ้นปีใหม่
afterAll(() => vi.useRealTimers())

describe('v1.0.3115 เป้าเดือนข้างหน้า / เป้าของฉัน', () => {
  it('ชื่อเดือนที่ผ่านไปแล้ว = ปีหน้า · เดือนนี้ = null', () => {
    expect(futureMonth('มกรา', '', '2026-12-25')).toBe('2027-01')
    expect(futureMonth('ม.ค.', '', '2026-12-25')).toBe('2027-01')
    expect(futureMonth('ธันวา', '', '2026-12-25')).toBe(null)
    expect(futureMonth('มีนา', '', '2026-02-10')).toBe('2026-03')
    expect(futureMonth('มกรา', '2569', '2026-12-25')).toBe(null)
  })
  it('จับคำถาม', () => {
    expect(dutyAsk('เป้าเดือนหน้า')).toEqual({ m: 'target' })
    expect(dutyAsk('ฉันมีเป้าเดือนหน้ากี่คัน')).toEqual({ m: 'target', me: true })
    expect(dutyAsk('เป้าของฉันเดือนหน้า')).toEqual({ m: 'target', me: true })
    expect(dutyAsk('เป้าเดือนมกราคม 2570')).toEqual({ m: 'target', ym: '2027-01' })
    expect(dutyAsk('ยอดมกรา')).toBe(null)
  })
  const d = { sales_budgets: [{ year: 2027, units: [8, 9] }], sales_targets: [{ month: '2027-01', targets: { 'สมชาย ใจดี': 3, 'วิภา': 5 } }] }
  it('ตอบเป้าเดือนที่ระบุ', () => {
    expect(dutyAnswer({ m: 'target', ym: '2027-02' }, d, '2026-12-25').text).toContain('กุมภาพันธ์ 2570: 9 คัน')
  })
  it('เป้าของฉัน ตามชื่อ (ตัดคำนำหน้า)', () => {
    expect(dutyAnswer({ m: 'target', me: true }, { ...d, myNames: ['คุณสมชาย ใจดี'] }, '2026-12-25').text).toBe('🎯 เป้าของคุณ มกราคม 2570: 3 คัน (เป้าร้าน 8 คัน)')
    expect(dutyAnswer({ m: 'target', me: true }, { ...d, myNames: ['กมล'] }, '2026-12-25').text).toContain('ยังไม่ได้แบ่งเป้าให้คุณ — เป้าร้าน 8 คัน')
  })
})

describe('v1.0.3115 เงินจองรอโอนคืน · ช่องทางลีด · เหตุผลถอนจอง', () => {
  it('โอนคืน = refund', () => {
    expect(parseOpsSpec('เงินจองค้างโอนคืนใครบ้าง')?.kind).toBe('refund')
    expect(parseOpsSpec('โอนคืนเงินจองใครยังไม่ได้')?.kind).toBe('refund')
  })
  it('ช่องทางไหนเยอะสุด (ไม่บอกช่วง) = 90 วัน', () => {
    expect(parseOpsSpec('ลีดมาจากช่องทางไหนเยอะสุด')).toMatchObject({ kind: 'newcust', period: '90d' })
    expect(parseOpsSpec('ลูกค้าใหม่มาจากช่องทางไหนเดือนนี้')).toMatchObject({ kind: 'newcust', period: 'month' })
    const r = newCustomerAnswer([{ createdAt: '2026-11-01', source: 'facebook' }, { createdAt: '2026-08-01', source: 'line' }], { today: '2026-12-25', period: '90d', sourceLabel: { facebook: 'Facebook' } })
    expect(r.n).toBe(1); expect(r.text).toContain('Facebook 1 คน')
  })
  it('เหตุผลถอนจอง 180 วัน', () => {
    expect(parseOpsSpec('ลูกค้ายกเลิกจองเพราะอะไรบ่อยสุด')).toEqual({ kind: 'withdrawn', reasons: true })
    expect(parseOpsSpec('ถอนจองเพราะอะไร')).toEqual({ kind: 'withdrawn', reasons: true })
    expect(parseOpsSpec('ถอนจองเดือนนี้กี่ใบ')?.reasons).toBeUndefined()
    const bk = [
      { status: 'ถอนจอง', cancelDate: '2026-12-01', cancelCategory: 'price', cancelCompetitor: 'Toyota' },
      { status: 'ถอนจอง', cancelDate: '2026-11-01', cancelCategory: 'price' },
      { status: 'ถอนจอง', cancelDate: '2026-10-01', cancelCategory: 'finance' },
      { status: 'ถอนจอง', cancelDate: '2026-01-01', cancelCategory: 'finance' },
    ]
    const r = withdrawReasonsAnswer(bk, { today: '2026-12-25' })
    expect(r.n).toBe(3)
    expect(r.text).toMatch(/1\. .+ — 2 ใบ \(67%\)/)
    expect(r.text).toContain('🥊 ไปซื้อที่: Toyota 1')
  })
})
