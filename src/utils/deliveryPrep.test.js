import { describe, it, expect } from 'vitest'
import { deliveryPrepRows, afterDeliveryRows, deliveryPrepText, deliveryPrepMorningLines, usedSteps, PREP_STEPS } from './deliveryPrep.js'
import { parseOpsSpec } from './opsQuestions.js'
import { buildMyDay, topPriorities } from './myDay.js'

const today = '2026-11-28'
const bookings = [
  { id: 'a', status: 'รอส่งมอบ', custName: 'ก', brand: 'DEEPAL', model: 'S07', deliveryDate: '2026-11-29', salesName: 'เอ', allocated: 'Y', vin: 'V1', insuranceNotified: 'Y', noticeNo: '' },
  { id: 'b', status: 'รอส่งมอบ', custName: 'ข', deliveryDate: '2026-11-30', allocated: 'Y', vin: 'V2', insuranceNotified: 'Y', noticeNo: 'N123', checklistDone: 'Y' },
  { id: 'c', status: 'รอรถ', custName: 'ค', deliveryDate: '2026-12-20' },
  { id: 'd', status: 'ส่งมอบแล้ว', custName: 'ง', actualDeliveryDate: '2026-11-20', dmsDelivered: 'Y' },
  { id: 'e', status: 'ถอนจอง', custName: 'จ', deliveryDate: '2026-11-29' },
]

describe('ติดตามงานเตรียมส่งมอบ (v1.0.1557)', () => {
  it('only checks columns the shop actually fills', () => {
    expect(usedSteps(bookings, PREP_STEPS).map(s => s.label)).toEqual(['Allocate', 'เลขตัวถัง', 'แจ้งประกัน', 'เลขรับแจ้ง', 'เช็ครายการ'])
  })
  it('lists cars being prepared with what is missing', () => {
    const { rows, incomplete } = deliveryPrepRows(bookings, { today })
    expect(rows.map(r => r.b.id)).toEqual(['a', 'b'])
    expect(incomplete.map(r => r.b.id)).toEqual(['a'])
    expect(rows[0].missing).toEqual(['เลขรับแจ้ง', 'เช็ครายการ'])
    const t = deliveryPrepText(bookings, { today }).text
    expect(t).toContain('ครบทุกขั้น 1 · ยังขาด 1')
    expect(t).toContain('⛔ เลยกำหนด: เลขรับแจ้ง · ยังขาด: เช็ครายการ')
    expect(t).toContain('ส่งพรุ่งนี้')
  })
  it('focus on one step', () => {
    expect(deliveryPrepText(bookings, { today, focus: 'เลขรับแจ้ง' }).text).toContain('ยังไม่ได้เลขรับแจ้ง 1 จาก 2 คัน')
    expect(deliveryPrepText(bookings, { today, focus: 'แจ้งประกัน' }).text).toContain('ครบทุกคันแล้ว')
    expect(deliveryPrepText([{ status: 'รอส่งมอบ', deliveryDate: '2026-11-29' }], { today }).text).toContain('ยังไม่มีข้อมูลขั้นเตรียมส่งมอบ')
  })
  it('morning LINE lines', () => {
    const l = deliveryPrepMorningLines(bookings, today)
    expect(l[0]).toBe('🚗 เตรียมส่งมอบยังไม่ครบ 1 คัน · ⛔ เลยกำหนด 1 คัน')
    expect(l[1]).toContain('เลยกำหนด: เลขรับแจ้ง · ยังขาด: เช็ครายการ')
  })
  it('LAMI routes', () => {
    expect(parseOpsSpec('รถเตรียมส่งมอบถึงขั้นตอนไหนแล้ว')).toEqual({ kind: 'prep' })
    expect(parseOpsSpec('แจ้งประกันหรือยัง')).toEqual({ kind: 'prep', focus: 'แจ้งประกัน' })
    expect(parseOpsSpec('ได้เลขรับแจ้งหรือยัง')).toEqual({ kind: 'prep', focus: 'เลขรับแจ้ง' })
    expect(parseOpsSpec('ประกันใครใกล้หมด')?.kind).toBe('insurance')
  })
  it('My Day shows missing steps and a priority', () => {
    const d = buildMyDay({ bookings }, { today })
    const a = d.deliveries.find(b => b.id === 'a')
    expect(a.prepMissing).toEqual(['เลขรับแจ้ง', 'เช็ครายการ'])
    expect(topPriorities(d, 10).some(p => p.key === 'prep:a')).toBe(true)
  })
})

import { stepFlags, missingCounts } from './deliveryPrep.js'
describe('prep board helpers', () => {
  it('stepFlags marks each step and missingCounts tallies', () => {
    const steps = [{ f: 'allocated', label: 'Allocate', yn: true }, { f: 'noticeNo', label: 'เลขรับแจ้ง' }]
    expect(stepFlags({ allocated: 'Y', noticeNo: '' }, steps).map(s => s.done)).toEqual([true, false])
    expect(missingCounts([{ missing: ['เลขรับแจ้ง'] }, { missing: ['เลขรับแจ้ง', 'Allocate'] }])).toEqual({ 'เลขรับแจ้ง': 2, Allocate: 1 })
  })
})

import { lateSteps, prepMissingFor } from './deliveryPrep.js'
import { buildReport } from '../../workers/daily-report.js'
describe('prep deadlines (v1.0.1559)', () => {
  const today = '2026-11-28'
  const mk = (id, dd, extra = {}) => ({ id, status: 'รอส่งมอบ', deliveryDate: dd, custName: 'ลูกค้า' + id, model: 'S07', salesName: 'เอ', ...extra })
  it('lateSteps flags only missing steps within their deadline', () => {
    const steps = PREP_STEPS.filter(s => ['insuranceNotified', 'noticeNo', 'redPlateDone'].includes(s.f))
    expect(lateSteps({}, steps, 5)).toEqual([])
    expect(lateSteps({}, steps, 3)).toEqual(['แจ้งประกัน'])
    expect(lateSteps({ insuranceNotified: 'Y' }, steps, 1)).toEqual(['เลขรับแจ้ง', 'ทำป้ายแดง'])
    expect(lateSteps({}, steps, null)).toEqual([])
  })
  it('rows carry late, morning lines put late cars first with ⛔', () => {
    const bk = [mk('a', '2026-12-04', { insuranceNotified: '' }), mk('b', '2026-11-30', { insuranceNotified: '' }), mk('c', '2026-12-01', { insuranceNotified: 'Y' })]
    const { late } = deliveryPrepRows(bk, { today })
    expect(late.map(r => r.b.id)).toEqual(['b'])
    const lines = deliveryPrepMorningLines(bk, today)
    expect(lines[0]).toContain('⛔ เลยกำหนด 1 คัน')
    expect(lines[1]).toContain('⛔ ลูกค้าb')
    expect(lines[1]).toContain('เลยกำหนด: แจ้งประกัน')
    expect(deliveryPrepText(bk, { today }).text).toContain('แจ้งประกัน (ก่อนส่ง 3 วัน)')
  })
  it('evening report shows missing steps under tomorrow deliveries', () => {
    const bk = [mk('t', '2026-11-29', { insuranceNotified: '', noticeNo: '' }), mk('u', '2026-12-10', { insuranceNotified: 'Y', noticeNo: 'R1' })]
    expect(prepMissingFor(bk[0], bk)).toEqual(['แจ้งประกัน', 'เลขรับแจ้ง'])
    const txt = buildReport({ bookings: bk, customers: [], followups: [], testDrives: [], teamTargets: [] }, { today, time: '18:00' })
    expect(txt).toContain('⛔ ยังขาด: แจ้งประกัน, เลขรับแจ้ง')
  })
})

import { prepBriefLine, prepForQuestion } from './deliveryPrep.js'
import { customerBrief } from './customerBrief.js'
describe('prep per customer (v1.0.1560)', () => {
  const today = '2026-11-28'
  const bk = [
    { id: 'p', custName: 'คุณปิติ ใจดี', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-11-30', allocated: 'Y', insuranceNotified: '', noticeNo: '' },
    { id: 'm', custName: 'มานะ รักเรียน', model: 'L07', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20', registration: '', whitePlate: '' },
    { id: 'x', custName: 'ชูใจ', status: 'รอส่งมอบ', insuranceNotified: 'Y', noticeNo: 'R9', registration: 'Y', whitePlate: 'กข1' },
  ]
  it('prepBriefLine shows done/total with late steps, and after-delivery work', () => {
    expect(prepBriefLine(bk[0], bk, today)).toBe('🧾 เตรียมส่งมอบ 1/3 ขั้น · ⛔ เลยกำหนด: แจ้งประกัน, เลขรับแจ้ง')
    expect(prepBriefLine(bk[1], bk, today)).toBe('📄 หลังส่งมอบ 0/2 ขั้น · ยังค้าง: จดทะเบียน, ป้ายขาว')
    expect(prepBriefLine({ status: 'รอรถ' }, bk, today)).toBe('')
  })
  it('prepForQuestion answers for a named customer only', () => {
    expect(prepForQuestion(bk, 'รถคุณปิติแจ้งประกันหรือยัง', { today }).text).toContain('⛔ เลยกำหนด: แจ้งประกัน')
    expect(prepForQuestion(bk, 'ใครยังไม่ได้แจ้งประกัน', { today })).toBeNull()
  })
  it('customer brief includes the prep line', () => {
    const t = customerBrief({ customer: { id: 'c', firstName: 'ปิติ', stage: 'booking' }, booking: bk[0], today, prepLine: '🧾 เตรียมส่งมอบ 1/3 ขั้น' })
    expect(t).toContain('🧾 เตรียมส่งมอบ 1/3 ขั้น')
  })
})

describe('keep filter (v1.0.1561)', () => {
  it('limits rows but keeps steps from whole shop', () => {
    const bk = [
      { id: 'a', status: 'รอส่งมอบ', salesName: 'เอ', deliveryDate: '2026-11-30', insuranceNotified: '' },
      { id: 'b', status: 'รอส่งมอบ', salesName: 'บี', deliveryDate: '2026-11-30', insuranceNotified: 'Y' },
    ]
    const r = deliveryPrepRows(bk, { today: '2026-11-28', keep: b => b.salesName === 'เอ' })
    expect(r.rows.map(x => x.b.id)).toEqual(['a'])
    expect(r.rows[0].missing).toEqual(['แจ้งประกัน'])
  })
})

import { allocatedAging, allocatedAgingText } from './deliveryPrep.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('allocate aging (v1.0.1563)', () => {
  const today = '2026-11-28'
  const bk = [
    { id: 'a', custName: 'ก', status: 'รอส่งมอบ', allocated: 'Y', allocateDate: '2026-11-01' },
    { id: 'b', custName: 'ข', status: 'รอส่งมอบ', allocated: 'Y', allocateDate: '2026-11-25', deliveryDate: '2026-12-01' },
    { id: 'c', custName: 'ค', status: 'ส่งมอบแล้ว', allocated: 'Y', allocateDate: '2026-10-01' },
    { id: 'd', custName: 'ง', status: 'รอส่งมอบ', allocated: 'Y' },
  ]
  it('sorts longest first and skips delivered', () => {
    expect(allocatedAging(bk, { today }).map(r => [r.b.id, r.days])).toEqual([['a', 27], ['b', 3], ['d', null]])
    const t = allocatedAgingText(bk, { today }).text
    expect(t).toContain('Allocate แล้วยังไม่ส่งมอบ 3 คัน · เฉลี่ยค้าง 15 วัน')
    expect(t).toContain('⚠️ ก')
    expect(t).toContain('1 คันไม่มี "วันที่ Allocate"')
    expect(allocatedAgingText([{ status: 'รอส่งมอบ' }], { today }).text).toContain('ยังไม่มีใบจองไหนกรอกช่อง Allocate')
  })
  it('routes LAMI + LINE', () => {
    expect(parseOpsSpec('รถที่ Allocate แล้วค้างนานสุด')).toEqual({ kind: 'allocage' })
    expect(parseOpsSpec('ใบไหนยังไม่ได้ allocate')?.kind).not.toBe('allocage')
    expect(parseLineCommand('allocate')).toEqual({ type: 'prep', alloc: true })
  })
})

describe('morning allocate line (v1.0.1565)', () => {
  it('lists cars allocated ≥14 days', () => {
    const l = deliveryPrepMorningLines([{ id: 'a', custName: 'ก', status: 'ได้รถแล้วรอสั่งแต่ง', allocated: 'Y', allocateDate: '2026-11-01' }, { id: 'b', custName: 'ข', status: 'รอส่งมอบ', allocated: 'Y', allocateDate: '2026-11-25' }], '2026-11-28')
    expect(l.some(x => x.startsWith('⏳ Allocate แล้วค้าง ≥14 วัน 1 คัน: ก 27 วัน'))).toBe(true)
  })
})

import { prepChipsHtml } from './deliveryPrep.js'
describe('prepChipsHtml (v1.0.1569)', () => {
  it('renders chips with late marker, empty when unused', () => {
    const bk = [{ id: 'a', status: 'รอส่งมอบ', deliveryDate: '2026-11-29', insuranceNotified: '', allocated: 'Y' }, { id: 'z', status: 'ส่งมอบแล้ว', insuranceNotified: 'Y' }]
    const h = prepChipsHtml(bk[0], bk, '2026-11-28')
    expect(h).toContain('ขั้นเตรียมส่งมอบ 1/2')
    expect(h).toContain('⛔ แจ้งประกัน')
    expect(h).toContain('✅ Allocate')
    expect(prepChipsHtml({ status: 'รอส่งมอบ' }, [{ status: 'รอส่งมอบ' }], '2026-11-28')).toBe('')
  })
})

describe('after-delivery deadlines (v1.0.1570)', () => {
  it('flags registration > 30 days and DMS > 2 days', () => {
    const today = '2026-11-28'
    const bk = [
      { id: 'a', custName: 'ก', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-10-20', registration: '', whitePlate: '', dmsDelivered: 'Y' },
      { id: 'b', custName: 'ข', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-24', dmsDelivered: '', registration: 'Y', whitePlate: 'กข1' },
    ]
    const rows = afterDeliveryRows(bk, { today }).rows
    expect(rows.find(r => r.b.id === 'a').late).toEqual(['จดทะเบียน', 'ป้ายขาว'])
    expect(rows.find(r => r.b.id === 'b').late).toEqual(['ส่งมอบใน DMS'])
    expect(prepBriefLine(bk[0], bk, today)).toBe('📄 หลังส่งมอบ 1/3 ขั้น · ⛔ เกินกำหนด: จดทะเบียน · ยังค้าง: ป้ายขาว')
    expect(deliveryPrepMorningLines(bk, today).join('\n')).toContain('⛔ เกินกำหนด 2 คัน')
  })
})

import { deliveryPrepBySellerText } from './deliveryPrep.js'
describe('prep by seller (v1.0.1573)', () => {
  it('ranks sellers by late then incomplete', () => {
    const bk = [
      { id: 'a', salesName: 'เอ', status: 'รอส่งมอบ', deliveryDate: '2026-11-29', insuranceNotified: '' },
      { id: 'b', salesName: 'บี', status: 'รอส่งมอบ', deliveryDate: '2026-12-04', insuranceNotified: '' },
      { id: 'c', salesName: 'บี', status: 'รอส่งมอบ', deliveryDate: '2026-12-04', insuranceNotified: 'Y' },
    ]
    const t = deliveryPrepBySellerText(bk, { today: '2026-11-28' }).text
    const lines = t.split('\n')
    expect(lines[1]).toBe('• เอ — 1 คัน · ยังขาด 1 · ⛔ เลยกำหนด 1 (แจ้งประกัน 1)')
    expect(lines[2]).toBe('• บี — 2 คัน · ยังขาด 1')
    expect(parseLineCommand('เตรียมส่งมอบรายเซลส์')).toEqual({ type: 'prep', bySeller: true })
  })
})

describe('My Day plate call (v1.0.1574)', () => {
  it('adds a call item for own delivered car with white plate not notified', () => {
    const bookings = [
      { id: 'p', custName: 'ปิติ', salesName: 'เอ', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-01', whitePlate: '1กข 99', customerNotified: '', phone: '0812345678' },
      { id: 'q', custName: 'มานะ', salesName: 'เอ', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-01', whitePlate: '2กข 1', customerNotified: 'Y' },
    ]
    const d = buildMyDay({ bookings }, { today: '2026-11-28' })
    expect(d.plateCall.map(b => b.id)).toEqual(['p'])
    expect(topPriorities(d, 10).find(x => x.key === 'plate:p').phone).toBe('0812345678')
  })
})

import { deliveryPrepWeekLine } from './deliveryPrep.js'
describe('สรุปจันทร์ งานเตรียมส่งมอบ (v1.0.1576)', () => {
  it('counts late cars and top late steps', () => {
    expect(deliveryPrepWeekLine(bookings, today)).toBe('🧾 งานเตรียมส่งมอบ: ก่อนส่งมอบเลยกำหนด 1 คัน (เลขรับแจ้ง 1) — พิมพ์ "เตรียมส่งมอบ" ดูรายคัน')
    const post = [...bookings, { id: 'f', status: 'ส่งมอบแล้ว', custName: 'ฉ', actualDeliveryDate: '2026-11-20', dmsDelivered: '' }]
    expect(deliveryPrepWeekLine(post, today)).toContain('หลังส่งมอบเกินกำหนด 1 คัน (ส่งมอบใน DMS 1)')
  })
  it('nothing late → null', () => {
    expect(deliveryPrepWeekLine([{ status: 'รอส่งมอบ', deliveryDate: '2026-11-29' }], today)).toBeNull()
  })
})

import { prepCopyText } from './deliveryPrep.js'
describe('คัดลอกส่งกลุ่ม (v1.0.1577)', () => {
  it('formats only incomplete cars', () => {
    const { rows } = deliveryPrepRows(bookings, { today })
    const t = prepCopyText(rows, { today })
    expect(t).toContain('🧾 รถเตรียมส่งมอบที่ยังไม่ครบ 1 คัน · ข้อมูล 28/11/2569')
    expect(t).toContain('1. ก · DEEPAL S07 · ส่งพรุ่งนี้ · เอ\n   ⛔ เลยกำหนด: เลขรับแจ้ง · ยังขาด: เช็ครายการ')
    expect(t).not.toContain('ข ·')
    expect(prepCopyText([], { today, title: 'เลยกำหนด' })).toContain('(เลยกำหนด) 0 คัน · ข้อมูล 28/11/2569\n✅ ครบทุกคันแล้ว')
  })
})

describe('LAMI เจาะขั้นเลขตัวถัง/ป้ายแดง (v1.0.1578)', () => {
  it('routes', () => {
    expect(parseOpsSpec('ใบไหนยังไม่ได้เลขตัวถัง')).toEqual({ kind: 'prep', focus: 'เลขตัวถัง' })
    expect(parseOpsSpec('คันไหนยังไม่ทำป้ายแดง')).toEqual({ kind: 'prep', focus: 'ทำป้ายแดง' })
    expect(parseOpsSpec('ทำป้ายแดงครบหรือยัง')).toEqual({ kind: 'prep', focus: 'ทำป้ายแดง' })
    expect(parseOpsSpec('ป้ายแดงยังไม่คืนกี่ป้าย')).toEqual({ kind: 'plate' })
    expect(parseOpsSpec('ป้ายแดงเหลือกี่ป้าย')).toEqual({ kind: 'redplates' }) // (v1.0.2972) ตอบจำนวนแผ่นที่ว่างจริง
  })
  it('vin focus answer', () => {
    const bk = [...bookings, { id: 'x', status: 'รอส่งมอบ', custName: 'ซ', deliveryDate: '2026-11-30', allocated: 'Y', vin: '' }]
    expect(deliveryPrepText(bk, { today, focus: 'เลขตัวถัง' }).text).toContain('ยังไม่ได้เลขตัวถัง 1 จาก 3 คัน')
  })
})

import { sellerPrepLines } from './deliveryPrep.js'
describe('LINE ส่วนตัวเซลส์ (v1.0.1579)', () => {
  it('only my cars', () => {
    const l = sellerPrepLines(bookings, today, b => b.salesName === 'เอ')
    expect(l[0]).toBe('🚗 รถของคุณที่เตรียมส่งมอบยังไม่ครบ 1 คัน · ⛔ เลยกำหนด 1')
    expect(l[1]).toContain('⛔ ก DEEPAL S07 · ส่งพรุ่งนี้')
    expect(sellerPrepLines(bookings, today, b => b.salesName === 'บี')).toEqual([])
  })
})

import { parseBookingListSpec } from './bookingQuestions.js'
describe('LAMI ติดอะไร / ยังไม่เซ็นสัญญา (v1.0.1581)', () => {
  it('routes', () => {
    expect(parseOpsSpec('คันไหนติดอะไรอยู่')).toEqual({ kind: 'prep' })
    expect(parseOpsSpec('รถติดไฟแนนซ์กี่คัน')).not.toEqual({ kind: 'prep' })
    expect(parseBookingListSpec('อนุมัติแล้วยังไม่เซ็นสัญญา').noSign).toBe(true)
  })
})

import { newStepDates, stepFlags as sf, prepChipsHtml as pch } from './deliveryPrep.js'
import { planBookingImport } from './bookingImport.js'
describe('stepDates (v1.0.1595)', () => {
  it('records the day a step flips to done', () => {
    expect(newStepDates({ insuranceNotified: 'N' }, { insuranceNotified: 'Y' }, '2026-11-29')).toEqual({ insuranceNotified: '2026-11-29' })
    expect(newStepDates({ insuranceNotified: 'Y' }, { insuranceNotified: 'Y' }, '2026-11-29')).toBeNull()
    expect(newStepDates({ stepDates: { vin: '2026-11-01' } }, { noticeNo: 'RN1' }, '2026-11-29')).toEqual({ vin: '2026-11-01', noticeNo: '2026-11-29' })
  })
  it('flags carry the date and chips show it', () => {
    const b = { status: 'รอส่งมอบ', insuranceNotified: 'Y', stepDates: { insuranceNotified: '2026-11-25' } }
    expect(sf(b, [PREP_STEPS[2]])[0].at).toBe('2026-11-25')
    expect(pch(b, [b], '2026-11-29')).toContain('แจ้งประกัน 25/11')
  })
})

describe('afterDeliveryText (v1.0.1612)', () => {
  it('lists delivered cars with after-delivery steps missing, and focus', async () => {
    const { afterDeliveryText } = await import('./deliveryPrep.js')
    const bks = [
      { id: 'a', custName: 'ก', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20', dmsDelivered: 'Y', chargerGiven: 'Y' },
      { id: 'b', custName: 'ข', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-25', chargerGiven: 'Y' },
      { id: 'c', custName: 'ค', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-06-01' },
    ]
    const all = afterDeliveryText(bks, { today: '2026-11-29' })
    expect(all.text).toContain('งานหลังส่งมอบที่ยังค้าง')
    expect(all.text).not.toContain('ค ·')
    const dms = afterDeliveryText(bks, { today: '2026-11-29', focus: 'ส่งมอบใน DMS' })
    expect(dms.n).toBe(1)
    expect(dms.text).toContain('⛔ ข')
    expect(afterDeliveryText([], { today: '2026-11-29' }).text).toContain('ยังไม่มีข้อมูล')
  })
})

describe('prepForQuestion by booking number (v1.0.1616)', () => {
  it('finds the booking by its number', async () => {
    const { prepForQuestion } = await import('./deliveryPrep.js')
    const bks = [{ id: 'a', bookingNo: 'BK-1055', custName: 'คุณทดสอบ', status: 'รอส่งมอบ', insuranceNotified: 'Y' }, { id: 'b', bookingNo: 'BK-1056', custName: 'คุณอื่น', status: 'รอส่งมอบ' }]
    const r = prepForQuestion(bks, 'ใบจอง BK-1055 แจ้งประกันหรือยัง', { today: '2026-11-29' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('คุณทดสอบ')
  })
})

import { prepForQuestion as pfq1632, prepNoBookingText } from './deliveryPrep.js'
describe('v1.0.1632 per-customer prep via customer name', () => {
  const bookings = [{ id: 'b5', custName: 'คุณสมหญิง ดีมาก', status: 'รอส่งมอบ', deliveryDate: '2026-11-30', insuranceNotified: 'Y', noticeNo: 'RN5', allocated: 'Y' }]
  const customers = [{ id: 'c5', firstName: 'หญิงลี', bookingId: 'b5' }, { id: 'c6', firstName: 'มานพ', stage: 'pp', assignedTo: 'วิภา' }]
  it('follows customer → booking and answers the asked step', () => {
    const r = pfq1632(bookings, 'หญิงลี ได้เลขรับแจ้งยัง', { today: '2026-11-29', customers, focus: 'เลขรับแจ้ง' })
    expect(r.text).toContain('✅ ได้เลขรับแจ้งแล้ว: RN5')
    expect(pfq1632(bookings, 'หญิงลี แจ้งประกันหรือยัง', { today: '2026-11-29', customers, focus: 'แจ้งประกัน' }).text).toContain('✅ แจ้งประกันแล้ว')
  })
  it('customer without booking says so', () => {
    const t = prepNoBookingText([customers[1]], 'มานพ แจ้งประกันหรือยัง').text
    expect(t).toContain('ยังไม่มีใบจองในระบบ')
    expect(prepNoBookingText([customers[1]], 'มานพ แจ้งประกันหรือยัง', { sellers: ['มานพ'] })).toBe(null)
  })
})

import { stepFlags as sf1642, PREP_STEPS as PS1642 } from './deliveryPrep.js'
describe('v1.0.1642 chip shows keyed value', () => {
  it('noticeNo and vin values', () => {
    const f = sf1642({ noticeNo: 'RN55', vin: 'LGXCE4CB0P1234567', insuranceNotified: 'Y' }, PS1642)
    expect(f.find(x => x.f === 'noticeNo').val).toBe('RN55')
    expect(f.find(x => x.f === 'vin').val).toBe('…234567')
    expect(f.find(x => x.f === 'insuranceNotified').val).toBe('')
  })
})

describe('ขั้นที่ทำแล้ว (v1.0.1643)', () => {
  it('parses "done" questions', () => {
    expect(parseOpsSpec('คันไหนได้เลขรับแจ้งแล้ว')).toEqual({ kind: 'prep', focus: 'เลขรับแจ้ง', done: true })
    expect(parseOpsSpec('แจ้งประกันไปแล้วกี่คัน')).toEqual({ kind: 'prep', focus: 'แจ้งประกัน', done: true })
    expect(parseOpsSpec('ได้เลขรับแจ้งหรือยัง')).toEqual({ kind: 'prep', focus: 'เลขรับแจ้ง' })
  })
  it('lists cars with the step done', () => {
    const t = deliveryPrepText(bookings, { today, focus: 'เลขรับแจ้ง', done: true }).text
    expect(t).toContain('ได้เลขรับแจ้งแล้ว 1 จาก 2')
    expect(t).toContain('N123')
    const t2 = deliveryPrepText(bookings, { today, focus: 'แจ้งประกัน', done: true }).text
    expect(t2).toContain('แจ้งประกันแล้ว 2 จาก 2')
  })
})

describe('Allocate wording (v1.0.1644)', () => {
  const bk = [{ id: 'a', status: 'รอส่งมอบ', custName: 'ก', deliveryDate: '2026-11-30', allocated: '' }, { id: 'b', status: 'รอส่งมอบ', custName: 'ข', deliveryDate: '2026-11-30', allocated: 'Y' }]
  it('spaces Latin step names', () => {
    expect(deliveryPrepText(bk, { today, focus: 'Allocate' }).text).toContain('ยังไม่ได้ Allocate 1 จาก 2')
    expect(deliveryPrepText(bk, { today, focus: 'Allocate', done: true }).text).toContain('✅ Allocate แล้ว 1 จาก 2')
  })
})

describe('แจ้งประกันวันไหน (v1.0.1646)', () => {
  it('routes when-questions to prep', () => {
    expect(parseOpsSpec('คุณสมชายแจ้งประกันวันไหน')).toEqual({ kind: 'prep', focus: 'แจ้งประกัน' })
    expect(parseOpsSpec('แจ้งประกันเมื่อไหร่')).toEqual({ kind: 'prep', focus: 'แจ้งประกัน' })
    expect(parseOpsSpec('ต่อประกันเมื่อไหร่')?.focus).toBeUndefined()
  })
})

describe('ถามขั้นรายคัน (v1.0.1647)', () => {
  it('routes per-car step questions', () => {
    expect(parseOpsSpec('คุณสมชาย ป้ายแดงได้ยัง')).toEqual({ kind: 'prep', focus: 'ทำป้ายแดง' })
    expect(parseOpsSpec('คุณสมชาย เลขตัวถังอะไร')).toEqual({ kind: 'prep', focus: 'เลขตัวถัง' })
    expect(parseOpsSpec('คุณสมชาย สายชาร์จเบิกยัง')).toEqual({ kind: 'prep', focus: 'เบิกสายชาร์จ' })
    expect(parseOpsSpec('รถคุณสมชาย allocate ยัง')).toEqual({ kind: 'prep', focus: 'Allocate' })
    expect(parseOpsSpec('ชุดขายมีอะไรบ้าง')).toBeNull()
    expect(parseOpsSpec('ป้ายแดงคืนยัง')?.kind).toBe('plate')
  })
})

import { prepForQuestion } from './deliveryPrep.js'
describe('ถามรายคันหลังส่งมอบ (v1.0.1648)', () => {
  it('routes registration / white plate questions', () => {
    expect(parseOpsSpec('คุณสมชาย จดทะเบียนยัง')).toEqual({ kind: 'prep', after: true, focus: 'จดทะเบียน' })
    expect(parseOpsSpec('คุณสมชาย ได้ป้ายขาวยัง')).toEqual({ kind: 'prep', after: true, focus: 'ป้ายขาว' })
    expect(parseOpsSpec('ใครยังไม่ได้ป้ายขาว')?.kind).toBe('plate')
  })
  it('answers the one car without printing Y', () => {
    const bk = [{ id: 'z', status: 'ส่งมอบแล้ว', custName: 'สมชาย ใจดี', actualDeliveryDate: '2026-11-20', registration: 'Y', whitePlate: 'กข 1234' }]
    expect(prepForQuestion(bk, 'สมชาย จดทะเบียนยัง', { today, focus: 'จดทะเบียน' }).text).toContain('✅ จดทะเบียนแล้ว\n')
    expect(prepForQuestion(bk, 'สมชาย ได้ป้ายขาวยัง', { today, focus: 'ป้ายขาว' }).text).toContain('✅ ได้ป้ายขาวแล้ว: กข 1234')
  })
})

describe('เตรียมส่งมอบเฉพาะวัน (v1.0.1651)', () => {
  it('parses day and filters to that day', () => {
    expect(parseOpsSpec('รถที่ส่งมอบวันนี้ขาดอะไร')).toEqual({ kind: 'prep', day: 'today' })
    expect(parseOpsSpec('ส่งมอบพรุ่งนี้ครบทุกขั้นยัง')).toEqual({ kind: 'prep', day: 'tomorrow' })
    expect(parseOpsSpec('ใครค้างเตรียมส่งมอบเยอะสุด')).toEqual({ kind: 'prep', bySeller: true })
    const t = deliveryPrepText(bookings, { today, day: 'tomorrow' }).text
    expect(t).toContain('รถส่งมอบพรุ่งนี้ (29/11/2569) 1 คัน')
    expect(t).not.toContain(' ข ·')
    expect(deliveryPrepText(bookings, { today, day: 'today' }).text).toBe('🚗 ไม่มีนัดส่งมอบวันนี้ 28/11/2569')
  })
})
