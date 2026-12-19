import { describe, it, expect } from 'vitest'
import { sellerDeliveries, deliveredRows, sellerDeliveriesText } from './sellerDeliveries.js'

const B = [
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2025-03-10' },
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว', cutDate: '2025-03-28' },
  { salesName: 'เซลส์ เอ', status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-01-05' },
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว' },
  { salesName: 'เซลส์ เอ', status: 'รอรถ', deliveryDate: '2026-02-01' },
  { salesName: 'เซลส์ บี', status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-02' },
  { salesName: 'เซลส์ บี', status: 'ยกเลิก', deliveryDate: '2026-11-02' },
]

// ปีที่แล้ว (พ.ศ.) ตามนาฬิกาจริง — 'ยอดปี X' รับเฉพาะปีนี้/ปีที่แล้ว เทสต์จึงต้องไม่ผูกกับ 2568
const LAST_BE = new Date(Date.now() + 7 * 36e5).getUTCFullYear() - 1 + 543

describe('sellerDeliveries', () => {
  it('groups delivered cars by seller, year, month and counts missing dates apart', () => {
    const r = sellerDeliveries(B)
    expect(r.total).toBe(5)
    expect(r.noDate).toBe(1)
    expect(r.years).toEqual([2026, 2025])
    const a = r.sellers[0]
    expect(a.name).toBe('เซลส์ เอ')
    expect(a.total).toBe(4)
    expect(a.years[2025].months[2]).toBe(2)
    expect(a.years[2026].total).toBe(1)
    expect(r.sellers[1].years[2026].months[10]).toBe(1)
  })
  it('lists rows for a seller/year/month', () => {
    expect(deliveredRows(B, { seller: 'เซลส์ เอ', year: 2025, month: 2 })).toHaveLength(2)
    expect(deliveredRows(B, { seller: 'เซลส์ เอ', year: 2026 })).toHaveLength(1)
    expect(deliveredRows(B, { seller: 'เซลส์ เอ' })).toHaveLength(4)
  })
  it('writes a Buddhist-era text answer', () => {
    const t = sellerDeliveriesText(B, { seller: 'เซลส์ เอ' })
    expect(t).toContain('ส่งมอบทั้งหมด 4 คัน')
    expect(t).toContain('ปี 2568: 2 คัน (มี.ค. 2)')
    expect(t).toContain('ไม่มีวันที่ส่งมอบ: 1 คัน')
    expect(sellerDeliveriesText(B, { seller: 'เซลส์ เอ', year: 2026 })).toContain('ส่งมอบปี 2569 1 คัน')
    expect(sellerDeliveriesText(B, { seller: 'ไม่มีคนนี้' })).toContain('ไม่พบยอดส่งมอบ')
    expect(sellerDeliveriesText([])).toContain('ยังไม่มีใบจอง')
  })
})

import { sellerDlvSpec } from './sellerDeliveries.js'
import { parseOpsSpec } from './opsQuestions.js'
import { periodSpec } from './monthBrief.js'
describe('sellerDlvSpec', () => {
  it('routes per-seller year/month delivery questions', () => {
    expect(parseOpsSpec('สมชาย ส่งมอบปีไหน เดือนไหน กี่คัน')).toEqual({ kind: 'sellerdlv', year: null })
    expect(parseOpsSpec('เซลส์แต่ละคนส่งมอบปี 2568 กี่คัน')).toEqual({ kind: 'sellerdlv', year: 2025 })
    expect(parseOpsSpec('ยอดส่งมอบของฉันรายเดือน')).toEqual({ kind: 'sellerdlv', year: null })
    expect(periodSpec('สมชายส่งมอบปี 2568 กี่คัน')).toBeNull()
  })
  it('leaves forecast, appointments and shop totals alone', () => {
    expect(sellerDlvSpec('เดือนนี้จะส่งมอบได้กี่คัน')).toBeNull()
    expect(sellerDlvSpec('นัดส่งมอบเดือนไหน')).toBeNull()
    expect(periodSpec(`ยอดส่งมอบปี ${LAST_BE}`)).toMatchObject({ period: 'year' })
  })
})

import { parseLineCommand } from '../../workers/daily-report.js'
describe('LINE sellerdlv', () => {
  it('answers per-seller delivery questions in LINE', () => {
    for (const q of ['ฉันจะดูแยกรายการว่าเซลล์คนนี้ส่งมอบปีไหน เดือนไหน กี่คัน', 'ส่งมอบรายเซลส์', 'ยอดส่งมอบสมชาย', 'สมชายส่งมอบกี่คัน', 'ยอดส่งมอบแต่ละเซลส์'])
      expect(parseLineCommand(q)).toMatchObject({ type: 'sellerdlv' })
    expect(parseLineCommand('สมชายส่งมอบปี 2568 กี่คัน')).toMatchObject({ type: 'sellerdlv', year: 2025 })
    expect(parseLineCommand('เตรียมส่งมอบรายเซลส์')).toEqual({ type: 'prep', bySeller: true })
    expect(parseLineCommand('วันนี้ส่งมอบกี่คัน').type).not.toBe('sellerdlv')
    expect(parseLineCommand('ส่งมอบเดือนนี้กี่คัน').type).not.toBe('sellerdlv')
  })
})

describe('LINE period questions', () => {
  it('answers year/quarter/month totals', () => {
    expect(parseLineCommand('ปีนี้ส่งมอบไปแล้วกี่คัน')).toMatchObject({ type: 'period', period: 'year', prev: false })
    expect(parseLineCommand('ยอดไตรมาสนี้')).toMatchObject({ type: 'period', period: 'quarter' })
    expect(parseLineCommand('ปีที่แล้วขายได้กี่คัน')).toMatchObject({ type: 'period', prev: true })
    expect(parseLineCommand(`ยอดส่งมอบปี ${LAST_BE}`)).toMatchObject({ type: 'period' })
    expect(parseLineCommand('เดือนนี้ส่งมอบกี่คัน')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('สมชายส่งมอบปี 2568 กี่คัน')).toMatchObject({ type: 'sellerdlv' })
  })
})

describe('dlvMonthSpec / dlvMonthText (v1.0.1669)', () => {
  it('reads named and numbered months, year defaults to the latest past one', async () => {
    const { dlvMonthSpec } = await import('./sellerDeliveries.js')
    expect(dlvMonthSpec('ตุลาคมส่งมอบกี่คัน', '2026-11-30')).toEqual({ kind: 'dlvmonth', year: 2026, month: 9 })
    expect(dlvMonthSpec('วิภาส่งมอบเดือน ธ.ค. กี่คัน', '2026-11-30')).toEqual({ kind: 'dlvmonth', year: 2025, month: 11 })
    expect(dlvMonthSpec('ส่งมอบเดือน 3 ปี 2568', '2026-11-30')).toEqual({ kind: 'dlvmonth', year: 2025, month: 2 })
    expect(dlvMonthSpec('ส่งมอบรถ มี.ค.', '2026-11-30').month).toBe(2)
    expect(dlvMonthSpec('ส่งมอบ ม.ค.', '2026-11-30').month).toBe(0)
    expect(dlvMonthSpec('ส่งมอบเดือนนี้', '2026-11-30')).toBe(null)
    expect(dlvMonthSpec('ตุลาคมนัดส่งมอบใครบ้าง', '2026-11-30')).toBe(null)
    expect(dlvMonthSpec('ยอดจองตุลาคม', '2026-11-30')).toBe(null)
  })
  it('lists the cars, per seller split when no seller named', async () => {
    const { dlvMonthText } = await import('./sellerDeliveries.js')
    const bks = [
      { status: 'ส่งมอบแล้ว', salesName: 'วิภา', custName: 'มานะ', brand: 'BYD', model: 'Seal', actualDeliveryDate: '2026-10-05' },
      { status: 'ส่งมอบแล้ว', salesName: 'สมชาย', custName: 'ปิติ', model: 'S07', actualDeliveryDate: '2026-10-20' },
      { status: 'ส่งมอบแล้ว', salesName: 'วิภา', custName: 'ชูใจ', actualDeliveryDate: '2026-09-20' },
      { status: 'จอง', salesName: 'วิภา', custName: 'วีระ', deliveryDate: '2026-10-25' },
    ]
    const all = dlvMonthText(bks, { year: 2026, month: 9 })
    expect(all).toContain('ส่งมอบ ต.ค. 2569 — 2 คัน'); expect(all).toContain('วิภา 1 · สมชาย 1'); expect(all).toContain('05/10/2569 มานะ — BYD Seal')
    expect(all).not.toContain('ชูใจ'); expect(all).not.toContain('วีระ')
    const one = dlvMonthText(bks, { year: 2026, month: 9, seller: 'วิภา' })
    expect(one).toContain('👤 วิภา — 1 คัน'); expect(one).not.toContain('ปิติ')
    expect(dlvMonthText(bks, { year: 2026, month: 0 })).toContain('ยังไม่มีรถที่ส่งมอบแล้ว')
  })
  it('LINE routes month questions to dlvmonth and owner per-seller period', async () => {
    const { parseLineCommand } = await import('../../workers/daily-report.js')
    expect(parseLineCommand('ตุลาคมส่งมอบกี่คัน').type).toBe('dlvmonth')
    expect(parseLineCommand('ยอดส่งมอบเดือนที่แล้ว').type).toBe('dlvmonth')
    expect(parseLineCommand('วิภาส่งมอบปีนี้กี่คัน')).toMatchObject({ type: 'period', q: 'วิภาส่งมอบปีนี้กี่คัน' })
    expect(parseLineCommand('ใครส่งมอบรถเดือนนี้บ้าง').type).toBe('ops')
  })
})

describe('namedMonthEnd (v1.0.1670)', () => {
  it('past named month questions → month end; this month / not a month question → null', async () => {
    const { namedMonthEnd } = await import('./monthBrief.js')
    expect(namedMonthEnd('ยอดจองตุลาคม', '2026-11-30')).toBe('2026-10-31')
    expect(namedMonthEnd('ตุลาคมขายได้กี่คัน', '2026-11-30')).toBe('2026-10-31')
    expect(namedMonthEnd('ยอด ก.ย. 2568', '2026-11-30')).toBe('2025-09-30')
    expect(namedMonthEnd('ยอดธันวาคม', '2026-11-30')).toBe('2025-12-31')
    expect(namedMonthEnd('ยอดพฤศจิกายน', '2026-11-30')).toBe(null)
    expect(namedMonthEnd('ลูกค้าใหม่เดือนตุลาคม', '2026-11-30')).toBe(null)
    expect(namedMonthEnd('ยอดเดือนนี้', '2026-11-30')).toBe(null)
  })
})

describe('newcust named month (v1.0.1671)', () => {
  it('uses that month, not this month', async () => {
    const { parseOpsSpec, newCustomerAnswer } = await import('./opsQuestions.js')
    expect(parseOpsSpec('ลูกค้าใหม่เดือนนี้').period).toBe('month')
    expect(parseOpsSpec('ลีดเดือน ก.ย. 2568')).toMatchObject({ kind: 'newcust', period: 'ym:2025-09' })
    const t = newCustomerAnswer([{ createdAt: '2025-09-03', firstName: 'ก' }, { createdAt: '2025-10-03', firstName: 'ข' }], { today: '2026-11-30', period: 'ym:2025-09' }).text
    expect(t).toContain('ลูกค้าใหม่เดือน ก.ย. 2568 1 คน (01/09/2568–30/09/2568)')
  })
})

describe('asOf for named past months (v1.0.1672)', () => {
  it('monthly kinds compute at that month end and relabel', async () => {
    const { parseOpsSpec, asOfText } = await import('./opsQuestions.js')
    const o = parseOpsSpec('ใครถอนจองเดือน ก.ย. 2568')
    expect(o).toMatchObject({ kind: 'withdrawn', asOf: '2025-09-30', asOfLabel: 'เดือน ก.ย. 2568' })
    expect(parseOpsSpec('ใครถอนจองเดือนนี้').asOf).toBeUndefined()
    expect(asOfText('ถอนจองเดือนนี้ 1 ใบ', o)).toBe('ถอนจองเดือน ก.ย. 2568 1 ใบ')
    const { lineOpsAnswer } = await import('../../workers/lineOps.js')
    const t = lineOpsAnswer('withdrawn', o, { bookings: [{ status: 'ถอนจอง', bookingDate: '2025-09-03', cancelDate: '2025-09-09', custName: 'มานะ' }, { status: 'ถอนจอง', bookingDate: '2026-11-03', cancelDate: '2026-11-09', custName: 'ปิติ' }] }, '2026-11-30', () => true)
    expect(t).toContain('มานะ'); expect(t).not.toContain('ปิติ'); expect(t).not.toContain('เดือนนี้')
  })
})

describe('named month: income + test drives (v1.0.1673)', () => {
  it('income for a named month and LINE routing', async () => {
    const { incomeStats, incomeBriefText } = await import('./incomeBrief.js')
    const t = incomeBriefText(incomeStats({ bookings: [{ status: 'ส่งมอบแล้ว', actualDeliveryDate: '2025-10-05', totalIncome: 12000, salesName: 'A' }, { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2025-11-05', totalIncome: 9000, salesName: 'A' }], today: '2026-11-30', month: '2025-10' }), {})
    expect(t).toContain('💰 รายได้เดือน ต.ค.'); expect(t).toContain('฿12,000'); expect(t).not.toContain('เดือนนี้')
    const { parseLineCommand } = await import('../../workers/daily-report.js')
    expect(parseLineCommand('ค่าคอมเดือนตุลาคม 2568')).toMatchObject({ type: 'incomemonth', ym: '2025-10' })
    expect(parseLineCommand('รายได้เดือน ก.ย. 2568')).toMatchObject({ type: 'incomemonth', ym: '2025-09' })
    expect(parseLineCommand('ค่าคอมเดือนนี้').type).toBe('mystats')
    expect(parseLineCommand('ทดลองขับเดือน ต.ค. 2568 กี่คน')).toMatchObject({ type: 'ops', kind: 'testdrive', spec: { day: 'month', asOf: '2025-10-31' } })
    expect(parseLineCommand('ทดลองขับพรุ่งนี้')).toEqual({ type: 'testdrive', day: 'tomorrow' })
  })
})

describe('current month by name (v1.0.1674)', () => {
  it('"ยอด <this month>" = this month brief', async () => {
    const { currentMonthAsk } = await import('./monthBrief.js')
    expect(currentMonthAsk('ยอด ต.ค.', '2026-10-15')).toBe('ยอด เดือนนี้')
    expect(currentMonthAsk('ยอด ก.ย.', '2026-10-15')).toBe(null)
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const { parseLineCommand } = await import('../../workers/daily-report.js')
    expect(parseLineCommand('ยอด ' + TH_MONTHS_[+today.slice(5, 7) - 1])).toEqual({ type: 'mystats' })
  })
})
const TH_MONTHS_ = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

describe('year compare + YoY month + best month (v1.0.1675)', () => {
  it('parses', async () => {
    const { periodSpec, isYoyMonthQuestion, yoyMonthText } = await import('./monthBrief.js')
    expect(periodSpec('ปีนี้เทียบปีที่แล้ว')).toEqual({ period: 'year', prev: false })
    expect(periodSpec('ส่งมอบปีนี้เทียบปีที่แล้ว')).toEqual({ period: 'year', prev: false })
    expect(periodSpec('ยอดปีที่แล้ว')).toEqual({ period: 'year', prev: true })
    expect(periodSpec('ยอดเดือนนี้เทียบปีที่แล้ว')).toBe(null)
    expect(isYoyMonthQuestion('ยอดเดือนนี้เทียบปีที่แล้ว')).toBe(true)
    expect(periodSpec('ปีนี้เดือนไหนส่งมอบเยอะสุด')).toMatchObject({ period: 'year', best: true })
    const t = yoyMonthText([{ status: 'ส่งมอบแล้ว', bookingDate: '2025-11-02', actualDeliveryDate: '2025-11-10' }, { status: 'ส่งมอบแล้ว', bookingDate: '2025-11-20', actualDeliveryDate: '2025-11-25' }, { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-03', actualDeliveryDate: '2026-11-05' }], '2026-11-15')
    expect(t).toContain('พ.ย. 2569 เทียบ พ.ย. 2568 (วันที่ 1–15')
    expect(t).toContain('ส่งมอบ 1 คัน · ปีที่แล้ว 1 คัน (เท่าเดิม)')
    expect(t).toContain('ทั้งเดือน: ส่งมอบ 2 คัน')
    const { parseLineCommand } = await import('../../workers/daily-report.js')
    expect(parseLineCommand('ยอดเดือนนี้เทียบปีที่แล้ว').type).toBe('yoy')
  })
})

describe('isSellerSummaryAsk more phrasings (v1.0.1682)', () => {
  it('accepts name-first and สรุป<name>', async () => {
    const { isSellerSummaryAsk } = await import('./monthBrief.js')
    for (const q of ['สรุปสมชาย', 'สมชายเป็นไงบ้าง', 'สมชายทำได้กี่คันแล้ว', 'ยอดสมชาย']) expect(isSellerSummaryAsk(q), q).toBe(true)
    for (const q of ['สรุปงานวันนี้', 'ทีมเป็นไงบ้าง', 'อากาศเป็นไงบ้าง']) expect(isSellerSummaryAsk(q), q).toBe(false)
  })
})
