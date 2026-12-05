import { commandSpec } from './commandCenter.js'
import { parseOpsSpec, opsFollowUps } from './opsQuestions.js'
import { describe, it, expect } from 'vitest'
import { bookingStages, commandRows, deptCounts, deptBriefText } from './commandCenter.js'

const today = '2026-12-01'
// ใบเก่าที่เคยติ๊ก จองDMS → ร้านนี้ใช้ขั้น "คีย์ระบบแบรนด์" (ใบนี้ส่งมอบนานแล้ว ไม่ขึ้นในรายการ)
const ref = { id: 'ref', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-01-01', dmsBooked: 'Y' }
const base = { custName: 'มานี ใจดี', phone: '0812345678', model: 'S05', price: 999000, salesName: 'เซลส์ หนึ่ง' }

describe('commandCenter', () => {
  it('walks the stages in order and points at the first unfinished department', () => {
    const fresh = { ...base, id: 'a', bookingNo: 'SK1', status: 'ยอดจองคงค้าง', bookingDate: '2026-11-30' }
    const [r] = commandRows([fresh, ref], { today })
    expect(r.current.key).toBe('brand')
    expect(r.dept).toBe('admin')
    expect(r.late).toBe(false)

    const keyed = { ...fresh, dmsBooked: 'Y', finStatus: 'รอผล', financeCo: 'KK' }
    expect(commandRows([keyed, ref], { today })[0].dept).toBe('finance')
    const fin = { ...keyed, finStatus: 'ผ่าน' }
    expect(commandRows([fin, ref], { today })[0].dept).toBe('stock')
    expect(commandRows([{ ...fin, vin: 'LVIN1', deliveryDate: '2026-12-10' }, ref], { today })[0].dept).toBe('sales')
  })

  it('skips the brand-system step when the shop never uses it, and trusts later statuses', () => {
    const r = commandRows([{ ...base, id: 'x', status: 'รอส่งมอบ', bookingDate: today, deliveryDate: '2026-12-20' }], { today })[0]
    expect(r.stages.map(s => s.key)).not.toContain('brand')
    expect(r.stages.find(s => s.key === 'finance').done).toBe(true)
    expect(r.stages.find(s => s.key === 'stock').done).toBe(true)
    expect(r.dept).toBe('sales')
  })

  it('marks late work: missing phone, finance stuck 14+ days, overdue delivery', () => {
    const s = bookingStages({ ...base, phone: '', bookingDate: '2026-11-01', status: 'รอผลไฟแนนซ์', deliveryDate: '2026-11-28' }, today)
    const by = Object.fromEntries(s.map(x => [x.key, x]))
    expect(by.sales.late).toBe(true)
    expect(by.sales.note).toBe('ยังไม่มีเบอร์ลูกค้า')
    expect(by.finance.late).toBe(true)
    expect(by.deliver.note).toBe('เลยนัดมา 3 วัน')
  })

  it('cash and dealer-portal sync count as done; cancelled and old delivered are left out', () => {
    const s = bookingStages({ ...base, finStatus: 'ซื้อสด', dealerPortalId: 'p1', dealerPortalStatus: 'approved', bookingDate: today }, today)
    expect(s.find(x => x.key === 'brand')).toMatchObject({ done: true })
    expect(s.find(x => x.key === 'finance')).toMatchObject({ done: true, label: 'ซื้อสด' })
    const rows = commandRows([
      { ...base, id: 'c', status: 'ถอนจอง' },
      { ...base, id: 'd', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-06-01', whitePlate: 'กข 1234' },
      { ...base, id: 'e', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20', dmsBooked: 'Y', whitePlate: '', registration: 'ยื่นแล้ว' },
    ], { today })
    expect(rows.map(r => r.b.id)).toEqual(['e'])
    expect(rows[0].dept).toBe('registration')
  })

  it('respects visibility, counts per department, and writes a LINE brief without phone numbers', () => {
    const bk = [
      { ...base, id: 'a', bookingNo: 'SK1', status: 'ยอดจองคงค้าง', bookingDate: '2026-11-20' },
      { ...base, id: 'b', bookingNo: 'SK2', status: 'ยอดจองคงค้าง', bookingDate: today, salesName: 'เซลส์ สอง' },
      ref,
    ]
    expect(commandRows(bk, { today, isMine: b => b.salesName === 'เซลส์ สอง' }).map(r => r.b.id)).toEqual(['b'])
    const rows = commandRows(bk, { today })
    expect(rows[0].b.id).toBe('a') // เลยกำหนดขึ้นก่อน
    expect(deptCounts(rows).admin).toEqual({ n: 2, late: 1 })
    const t = deptBriefText(rows, 'admin', { today })
    expect(t).toContain('งานค้างฝ่ายธุรการ/คีย์ระบบ (01/12) — 2 ใบ · ⚠️ เลยกำหนด 1')
    expect(t).toContain('⚠️ SK1 มานี · S05')
    expect(t).not.toContain('081')
  })
})

import { commandMorningLine, deptFromText } from './commandCenter.js'
describe('commandCenter LINE helpers', () => {
  it('morning line counts per department with a link', () => {
    const t = commandMorningLine([{ ...base, id: 'a', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01' }], today, 'https://app.example/')
    expect(t).toContain('🛰️ งานค้างรายฝ่าย 1 ใบ: 🏦 การเงิน/ไฟแนนซ์ 1 (⚠️1)')
    expect(t).toContain('https://app.example/crm/command')
    expect(commandMorningLine([], today)).toBe('')
  })
  it('reads department names typed in LINE', () => {
    expect(deptFromText('ไฟแนนซ์')).toBe('finance')
    expect(deptFromText('สต็อก')).toBe('stock')
    expect(deptFromText('')).toBe('')
    expect(deptFromText('อวกาศ')).toBe(null)
  })
})

import { businessFacts } from './bizFacts.js'
describe('LAMI facts', () => {
  it('include the department backlog', () => {
    const f = businessFacts({ bookings: [{ ...base, id: 'a', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01' }] }, today)
    const k = Object.keys(f).find(x => x.startsWith('งานค้างรายฝ่าย'))
    expect(f[k]).toContain('การเงิน/ไฟแนนซ์ 1')
  })
})

import { handoffTarget, handoffMessage, lastHandoffFor } from './commandCenter.js'
describe('handoff', () => {
  it('routes to the right people and builds a short message without phone numbers', () => {
    expect(handoffTarget('finance', { salesName: 'เซลส์ หนึ่ง' })).toEqual({ roles: ['finance'], names: ['เซลส์ หนึ่ง'] })
    expect(handoffTarget('stock', {})).toEqual({ roles: ['manager'], names: [] })
    const [r] = commandRows([{ ...base, id: 'a', bookingNo: 'SK9', status: 'รอผลไฟแนนซ์', bookingDate: today }], { today })
    const m = handoffMessage(r, 'ลูกค้าส่งสลิปแล้ว')
    expect(m.title).toBe('🏦 งานถึงฝ่ายการเงิน/ไฟแนนซ์: SK9 มานี')
    expect(m.body).toContain('📝 ลูกค้าส่งสลิปแล้ว')
    expect(m.body).not.toContain('081')
    expect(m.link).toBe('/crm/bookings?id=a')
    expect(lastHandoffFor(r)).toBe(null)
    r.b.lastHandoff = { dept: 'finance', at: 'x' }
    expect(lastHandoffFor(r)).toEqual({ dept: 'finance', at: 'x' })
  })
})

import { stageSince } from './commandCenter.js'
describe('stuck days in the current stage (v1.0.1710)', () => {
  it('counts from the last recorded step before the stage', () => {
    expect(stageSince({ bookingDate: '2026-11-01', submitDate: '2026-11-20' }, 'finance')).toBe('2026-11-20')
    expect(stageSince({ bookingDate: '2026-11-01', approveDate: '2026-11-25' }, 'stock')).toBe('2026-11-25')
    expect(stageSince({ bookingDate: '2026-11-01', stepDates: { allocated: '2026-11-28' } }, 'prep')).toBe('2026-11-28')
    const [r] = commandRows([{ ...base, id: 'a', status: 'รอผลไฟแนนซ์', bookingDate: '2026-10-01', submitDate: '2026-11-28' }], { today })
    expect(r.age).toBe(61)
    expect(r.stuck).toBe(3)
  })
})

import { sellerWaitingLines } from './commandCenter.js'
describe('seller LINE: waiting on other departments (v1.0.1711)', () => {
  it('lists only my bookings stuck at another department', () => {
    const bk = [
      { ...base, id: 'a', bookingNo: 'SK1', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01' },
      { ...base, id: 'b', bookingNo: 'SK2', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01', salesName: 'เซลส์ สอง' },
      { ...base, id: 'c', bookingNo: 'SK3', phone: '', status: 'ยอดจองคงค้าง', bookingDate: '2026-11-01' },
    ]
    const l = sellerWaitingLines(bk, today, b => b.salesName === 'เซลส์ หนึ่ง')
    expect(l[0]).toBe('🛰️ ใบจองของคุณที่รอฝ่ายอื่น 1 ใบ (ช่วยตาม):')
    expect(l[1]).toContain('SK1 มานี → การเงิน/ไฟแนนซ์')
    expect(l.join('\n')).not.toContain('SK2')
    expect(l.join('\n')).not.toContain('SK3')
    expect(sellerWaitingLines([], today)).toEqual([])
  })
})

import { commandExportRows } from './commandCenter.js'
describe('excel export rows (v1.0.1713)', () => {
  it('has Thai headers and no phone column', () => {
    const rows = commandRows([{ ...base, id: 'a', bookingNo: 'SK1', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01' }], { today })
    const [x] = commandExportRows(rows)
    expect(x['ค้างที่ฝ่าย']).toBe('การเงิน/ไฟแนนซ์')
    expect(x['เลยกำหนด']).toBe('ใช่')
    expect(JSON.stringify(x)).not.toContain('081')
  })
})

import { pendingHandoffs, pendingHandoffLine } from './commandCenter.js'
describe('pending handoffs (v1.0.1715)', () => {
  it('finds handoffs to the current department nobody acknowledged', () => {
    const now = Date.parse('2026-12-01T12:00:00Z')
    const bk = [
      { ...base, id: 'a', status: 'รอผลไฟแนนซ์', bookingDate: today, lastHandoff: { dept: 'finance', at: '2026-11-30T10:00:00Z' } },
      { ...base, id: 'b', status: 'รอผลไฟแนนซ์', bookingDate: today, lastHandoff: { dept: 'finance', at: '2026-11-30T10:00:00Z', ackAt: 'x' } },
      { ...base, id: 'c', status: 'รอผลไฟแนนซ์', bookingDate: today, lastHandoff: { dept: 'finance', at: '2026-12-01T11:00:00Z' } },
      { ...base, id: 'd', status: 'รอผลไฟแนนซ์', bookingDate: today, lastHandoff: { dept: 'stock', at: '2026-11-30T10:00:00Z' } },
    ]
    const rows = commandRows(bk, { today })
    expect(pendingHandoffs(rows).map(r => r.b.id).sort()).toEqual(['a', 'c'])
    expect(pendingHandoffs(rows, { now, hours: 12 }).map(r => r.b.id)).toEqual(['a'])
    expect(pendingHandoffLine(bk, today, { now })).toBe('📣 แจ้งฝ่ายแล้วยังไม่มีคนรับเรื่อง (เกิน 12 ชม.) 1 ใบ: การเงิน/ไฟแนนซ์ 1')
  })
})

describe('draft in dealer portal is not keyed (v1.0.1717)', () => {
  it('keeps the brand stage open while the portal booking is a draft', () => {
    const b = { ...base, id: 'a', status: 'ยอดจองคงค้าง', bookingDate: today, dealerPortalId: 'p1', dealerPortalStatus: 'draft' }
    expect(commandRows([b], { today })[0].current.key).toBe('brand')
    expect(commandRows([{ ...b, dealerPortalStatus: 'submitted' }], { today })[0].current.key).not.toBe('brand')
  })
})

import { deptMorningLines } from './commandCenter.js'
describe('deptMorningLines (v1.0.1719)', () => {
  const today = '2026-12-05'
  const bk = [
    { id: 'a', bookingNo: 'BK1', custName: 'สมชาย ใจดี', phone: '0810000000', model: 'S07', price: 1000000, salesName: 'เซลส์ หนึ่ง', bookingDate: '2026-11-01', finStatus: 'รอผล', financeCo: 'SCB' },
    { id: 'b', bookingNo: 'BK2', custName: 'สมหญิง', phone: '0810000001', model: 'S05', price: 900000, salesName: 'เซลส์ สอง', bookingDate: '2026-12-04', finStatus: 'ผ่าน' },
  ]
  it('finance role gets finance queue with link, no phone', () => {
    const l = deptMorningLines(bk, today, 'finance', { appUrl: 'https://x.dev/,https://y' })
    expect(l[0]).toMatch(/☀️ งานค้างฝ่ายการเงิน/)
    expect(l.join('\n')).toMatch(/BK1 สมชาย/)
    expect(l.join('\n')).not.toMatch(/081/)
    expect(l[l.length - 1]).toBe('👉 https://x.dev/crm/command')
  })
  it('roles without a department get nothing', () => {
    expect(deptMorningLines(bk, today, 'sales')).toEqual([])
    expect(deptMorningLines([], today, 'finance')).toEqual([])
  })
})

import { stageDurations, stageDurationText } from './commandCenter.js'
describe('stageDurations (v1.0.1720)', () => {
  const today = '2026-12-05'
  const mk = (id, bd, sd, ad, cd, dd, extra = {}) => ({ id, bookingDate: bd, submitDate: sd, approveDate: ad, cutDate: cd, actualDeliveryDate: dd, status: 'ส่งมอบแล้ว', ...extra })
  const bk = [
    mk('a', '2026-10-01', '2026-10-03', '2026-10-10', '2026-10-30', '2026-11-02'),
    mk('b', '2026-10-05', '2026-10-06', '2026-10-20', '2026-11-15', '2026-11-20'),
    mk('c', '2026-11-01', '2026-11-02', '', '', '2026-11-25'),
    mk('old', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-02-01'),
    mk('bad', '2026-11-10', '2026-11-05', '', '', '2026-11-30'),
  ]
  it('medians per phase from delivered bookings in window', () => {
    const r = stageDurations(bk, today)
    expect(r.delivered).toBe(4)
    const p = Object.fromEntries(r.phases.map(x => [x.key, x]))
    expect(p.submit.n).toBe(3) // bad ย้อนกลับ ไม่นับ
    expect(p.approve).toMatchObject({ n: 2, median: 11 })
    expect(p.cut).toMatchObject({ n: 2, median: 23 })
    expect(r.slowest.key).toBe('cut')
    expect(r.total.n).toBe(4)
  })
  it('text is empty without data and readable with data', () => {
    expect(stageDurationText([], today)).toBe('')
    const t = stageDurationText(bk, today)
    expect(t).toMatch(/ส่งมอบ 4 คัน/)
    expect(t).toMatch(/🐢 ช้าสุด: ไฟแนนซ์ผ่าน → ตัดตัวเลข/)
  })
})

import { commandSnapshot, prevDeptCounts, trendMark } from './commandCenter.js'
describe('dept trend (v1.0.1721)', () => {
  it('snapshot counts per dept', () => {
    const s = commandSnapshot([{ id: 'a', custName: 'ก', phone: '1', model: 'S07', price: 1, bookingDate: '2026-12-01', finStatus: 'รอผล', status: 'จองรอไฟแนนซ์' }], '2026-12-05')
    expect(s).toMatchObject({ cc_total: 1, cc_finance: 1, cc_stock: 0 })
  })
  it('prefers the log from a week ago', () => {
    const logs = [{ date: '2026-12-04', cc_total: 9, cc_finance: 4 }, { date: '2026-11-27', cc_total: 7, cc_finance: 2 }, { date: '2026-11-20', cc_total: 1 }, { date: '2026-12-03' }]
    const p = prevDeptCounts(logs, '2026-12-05')
    expect(p).toMatchObject({ date: '2026-11-27', weekAgo: true })
    expect(p.counts.finance).toBe(2)
    expect(prevDeptCounts([{ date: '2026-12-04', cc_total: 3 }], '2026-12-05')).toMatchObject({ weekAgo: false, date: '2026-12-04' })
    expect(prevDeptCounts([], '2026-12-05')).toBe(null)
    expect([trendMark(3, 1), trendMark(1, 3), trendMark(2, 2), trendMark(2, undefined)]).toEqual(['▲2', '▼2', '=', ''])
  })
})

import { appendHandoffLog, handoffHistory } from './commandCenter.js'
describe('handoff history (v1.0.1722)', () => {
  it('appends and caps', () => {
    let l = []
    for (let i = 0; i < 25; i++) l = appendHandoffLog(l, { t: 'send', dept: 'finance', at: '2026-12-01T0' + (i % 10) + ':00:00Z' })
    expect(l.length).toBe(20)
    expect(appendHandoffLog(undefined, { t: 'ack', at: 'x' })).toHaveLength(1)
  })
  it('history newest first, includes legacy lastHandoff once, Bangkok time', () => {
    const b = { handoffLog: [{ t: 'send', dept: 'stock', at: '2026-12-02T03:00:00Z', by: 'ก', note: 'ช่วยผูกรถ' }],
      lastHandoff: { dept: 'finance', at: '2026-12-01T01:00:00Z', by: 'ข', ackAt: '2026-12-01T02:30:00Z', ackBy: 'ค' } }
    const h = handoffHistory(b)
    expect(h.map(x => x.t)).toEqual(['send', 'ack', 'send'])
    expect(h[0].text).toBe('📣 แจ้งฝ่ายสต็อกรถ โดย ก: ช่วยผูกรถ')
    expect(h[1]).toMatchObject({ text: '✋ ฝ่ายการเงิน/ไฟแนนซ์รับเรื่อง (ค)', })
    expect(h[1].when).toMatch(/^01\/12\/(2026|2569) 09:30$/)
    expect(handoffHistory({})).toEqual([])
    const same = { handoffLog: [{ t: 'send', dept: 'stock', at: 'Z1' }], lastHandoff: { dept: 'stock', at: 'Z1' } }
    expect(handoffHistory(same)).toHaveLength(1)
  })
})

import { applyCommandSla, commandSla, bookingStages } from './commandCenter.js'
import { PREP_STEPS, AFTER_STEPS } from './deliveryPrep.js'
describe('command SLA (v1.0.1725)', () => {
  it('overrides deadlines and resets to defaults', () => {
    const b = { custName: 'ก', model: 'S07', price: 1, bookingDate: '2026-12-01', finStatus: 'รอผล' }
    expect(bookingStages(b, '2026-12-05')[0].late).toBe(true) // ไม่มีเบอร์ จอง 4 วัน ≥ 2
    applyCommandSla({ sla: { sales: 10, finance: 'x' }, prep: { allocated: 9, vin: '' }, after: { registration: 20 } })
    expect(commandSla()).toMatchObject({ sales: 10, finance: 14 })
    expect(bookingStages(b, '2026-12-05')[0].late).toBe(false)
    expect(PREP_STEPS.find(s => s.f === 'allocated').due).toBe(9)
    expect(PREP_STEPS.find(s => s.f === 'vin').due).toBe(5)
    expect(AFTER_STEPS.find(s => s.f === 'registration').dueAfter).toBe(20)
    applyCommandSla({})
    expect(commandSla().sales).toBe(2)
    expect(PREP_STEPS.find(s => s.f === 'allocated').due).toBe(7)
    expect(AFTER_STEPS.find(s => s.f === 'registration').dueAfter).toBe(30)
    expect('dueAfter' in AFTER_STEPS.find(s => s.f === 'customerNotified')).toBe(false)
  })
})

import { handoffTarget, deptsFor, deptOwners } from './commandCenter.js'
describe('dept owners (v1.0.1726)', () => {
  it('named owners get handoffs and morning queues', () => {
    applyCommandSla({ owners: { admin: 'น้องเอ, พี่บี', registration: ['คุณซี'], bogus: 'x' } })
    expect(deptOwners()).toEqual({ admin: ['น้องเอ', 'พี่บี'], registration: ['คุณซี'] })
    expect(handoffTarget('admin', { salesName: 'เซลส์ หนึ่ง' })).toEqual({ roles: [], names: ['เซลส์ หนึ่ง', 'น้องเอ', 'พี่บี'] })
    expect(deptsFor('sales', ['ซี'])).toEqual(['registration'])
    expect(deptsFor('finance', ['น้องเอ'])).toEqual(['admin', 'finance'])
    expect(deptsFor(undefined, [])).toEqual([])
    applyCommandSla({})
    expect(deptOwners()).toEqual({})
  })
})

import { commandMorningLine } from './commandCenter.js'
describe('commandMorningLine trend (v1.0.1728)', () => {
  it('adds ▲▼ vs last week when logs exist', () => {
    const bk = [{ id: 'a', custName: 'ก', phone: '1', model: 'S07', price: 1, bookingDate: '2026-12-01', finStatus: 'รอผล', status: 'จองรอไฟแนนซ์' }]
    const l = commandMorningLine(bk, '2026-12-05', '', [{ date: '2026-11-28', cc_total: 3, cc_finance: 0 }])
    expect(l).toMatch(/^🛰️ งานค้างรายฝ่าย 1 ใบ ▼2 จากสัปดาห์ก่อน: .*การเงิน\/ไฟแนนซ์ 1 ▲1/)
    expect(commandMorningLine(bk, '2026-12-05', '', [])).toMatch(/^🛰️ งานค้างรายฝ่าย 1 ใบ: /)
    expect(commandMorningLine(bk, '2026-12-05')).toMatch(/^🛰️ งานค้างรายฝ่าย 1 ใบ: /)
  })
})

import { bulkHandoffMessage } from './commandCenter.js'
describe('bulkHandoffMessage (v1.0.1729)', () => {
  it('lists rows of the dept only', () => {
    const rows = [
      { dept: 'finance', b: { bookingNo: 'B1', custName: 'สมชาย ใจดี' }, current: { label: 'ไฟแนนซ์ผ่าน', late: true }, stuck: 9 },
      { dept: 'finance', b: { bookingNo: 'B2', custName: 'สมหญิง' }, current: { label: 'ไฟแนนซ์ผ่าน', late: false }, stuck: 0 },
      { dept: 'stock', b: { bookingNo: 'B3' }, current: { label: 'x' } },
    ]
    const m = bulkHandoffMessage(rows, 'finance', 'ช่วยเร่ง')
    expect(m.title).toBe('🏦 งานถึงฝ่ายการเงิน/ไฟแนนซ์ 2 ใบ · ⚠️ เลยกำหนด 1')
    expect(m.body).toBe('⚠️ B1 สมชาย → ไฟแนนซ์ผ่าน (ค้าง 9 วัน)\n• B2 สมหญิง → ไฟแนนซ์ผ่าน\n📝 ช่วยเร่ง')
    expect(m).toMatchObject({ link: '/crm/command?dept=finance', count: 2 })
  })
})

import { ackSpeedByDept, ackSpeedText } from './commandCenter.js'
describe('ackSpeedByDept (v1.0.1730)', () => {
  it('pairs sends with the next ack of the same dept', () => {
    const now = Date.parse('2026-12-05T00:00:00Z')
    const bk = [
      { handoffLog: [{ t: 'send', dept: 'finance', at: '2026-12-01T01:00:00Z' }, { t: 'ack', dept: 'finance', at: '2026-12-01T03:00:00Z' }] },
      { handoffLog: [{ t: 'send', dept: 'finance', at: '2026-12-02T01:00:00Z' }, { t: 'ack', dept: 'finance', at: '2026-12-02T07:00:00Z' }, { t: 'send', dept: 'stock', at: '2026-12-03T00:00:00Z' }] },
      { lastHandoff: { dept: 'finance', at: '2026-10-01T00:00:00Z' } },
    ]
    const s = ackSpeedByDept(bk, { now })
    expect(s.finance).toEqual({ sent: 2, acked: 2, pending: 0, medianHours: 4 })
    expect(s.stock).toEqual({ sent: 1, acked: 0, pending: 1, medianHours: null })
    expect(ackSpeedText(bk, { now })).toBe('✋ การรับเรื่องแจ้งฝ่าย 30 วันล่าสุด: การเงิน/ไฟแนนซ์ แจ้ง 2 ครั้ง รับแล้ว 2 (ใช้เวลา ~4 ชม.) · สต็อกรถ แจ้ง 1 ครั้ง รับแล้ว 0 · ยังไม่รับ 1')
    expect(ackSpeedText([], { now })).toBe('')
  })
})

import { stageTransitions, autoHandoffMessages, autoHandoffHour } from './commandCenter.js'
describe('auto handoff (v1.0.1731)', () => {
  const today = '2026-12-05'
  const base = { custName: 'สมชาย ใจดี', phone: '1', model: 'S07', price: 1, bookingDate: '2026-12-01', status: 'จองรอไฟแนนซ์' }
  it('detects moves, inits silently, clears finished', () => {
    const bk = [
      { ...base, id: 'a', finStatus: 'รอผล' }, // finance, no ccStage → init
      { ...base, id: 'b', finStatus: 'ผ่าน', ccStage: 'finance:finance', bookingNo: 'B2' }, // moved to stock
      { ...base, id: 'c', finStatus: 'รอผล', ccStage: 'finance:finance' }, // same
      { ...base, id: 'd', status: 'ถอนจอง', ccStage: 'finance:finance' }, // cancelled → cleared
    ]
    const t = stageTransitions(bk, today)
    expect(t.init.map(x => x.b.id)).toEqual(['a'])
    expect(t.moved.map(x => [x.b.id, x.key, x.prevDept])).toEqual([['b', 'stock:stock', 'finance']])
    expect(t.cleared.map(x => x.key)).toEqual(['done'])
    const m = autoHandoffMessages(t.moved)
    expect(m).toHaveLength(1)
    expect(m[0].title).toBe('📥 งานเข้าฝ่ายสต็อกรถ 1 ใบ')
    expect(m[0].body).toMatch(/^• B2 สมชาย · S07 → ผูกรถ/)
  })
  it('quiet hours', () => {
    expect(autoHandoffHour(new Date('2026-12-05T02:00:00Z'))).toBe(true) // 09:00
    expect(autoHandoffHour(new Date('2026-12-04T18:00:00Z'))).toBe(false) // 01:00
  })
})

describe('commandSpec (v1.0.1732)', () => {
  it('routes command-center questions', () => {
    expect(commandSpec('ฝ่ายไหนรับเรื่องช้า')).toEqual({ kind: 'ccspeed' })
    expect(commandSpec('จองถึงส่งมอบกี่วัน')).toEqual({ kind: 'ccdur' })
    expect(commandSpec('แต่ละขั้นใช้เวลากี่วัน')).toEqual({ kind: 'ccdur' })
    expect(commandSpec('งานค้างฝ่ายการเงิน')).toEqual({ kind: 'ccdept', dept: 'finance' })
    expect(commandSpec('ฝ่ายทะเบียนค้างอะไรบ้าง')).toEqual({ kind: 'ccdept', dept: 'registration' })
    expect(commandSpec('ค้างที่ฝ่ายไหน')).toEqual({ kind: 'ccdept', dept: '' })
    expect(commandSpec('งานค้างทุกฝ่าย')).toBe(null)
    expect(commandSpec('ลีดค้างไหม')).toBe(null)
  })
  it('opsQuestions uses it', () => {
    expect(parseOpsSpec('ฝ่ายสต็อกมีงานค้างไหม')).toEqual({ kind: 'ccdept', dept: 'stock' })
    expect(parseOpsSpec('งานค้างทุกฝ่าย')?.kind).toBe('aiteam')
    expect(opsFollowUps({ kind: 'ccspeed' }).join(' ')).toMatch(/ค้างที่ฝ่ายไหน/)
  })
})

describe('mySentHandoffs (v1.0.1735)', () => {
  it('lists my recent handoffs, pending first', async () => {
    const { mySentHandoffs } = await import('./commandCenter.js')
    const now = Date.parse('2026-12-05T05:00:00Z')
    const bk = (id, h) => ({ id, bookingNo: id, lastHandoff: h })
    const l = mySentHandoffs([
      bk('a', { dept: 'finance', at: '2026-12-05T01:00:00Z', byUid: 'u1', ackAt: 'x', ackNote: 'ขอสลิป' }),
      bk('b', { dept: 'stock', at: '2026-12-04T01:00:00Z', byUid: 'u1' }),
      bk('c', { dept: 'stock', at: '2026-12-05T01:00:00Z', byUid: 'u2' }),
      bk('d', { dept: 'stock', at: '2026-12-05T01:00:00Z', by: 'เอ' }),
      bk('e', { dept: 'stock', at: '2026-11-20T01:00:00Z', byUid: 'u1' }),
      bk('f', { dept: 'stock', at: '2026-12-05T01:00:00Z', byUid: 'u1', auto: true }),
    ], { uid: 'u1', names: ['เอ'], now })
    expect(l.map(x => x.b.id)).toEqual(['d', 'b', 'a'])
    expect(l[1].hoursAgo).toBe(28)
  })
})

describe('deliveryRisks (v1.0.1736)', () => {
  it('flags near deliveries with unfinished stages', async () => {
    const { deliveryRisks, deliveryRiskText } = await import('./commandCenter.js')
    const st = (keys) => ['sales', 'finance', 'stock', 'prep', 'deliver'].map(k => ({ key: k, label: k === 'finance' ? 'ไฟแนนซ์ผ่าน' : k === 'prep' ? 'เตรียมส่งมอบ' : k, dept: k === 'prep' ? 'prep' : 'sales', done: !keys.includes(k), note: k === 'prep' ? 'ขาด: Allocate' : '' }))
    const r = (id, dd, keys, status = 'รอส่งมอบ') => ({ b: { id, bookingNo: id, custName: 'สมชาย ใจดี', deliveryDate: dd, status }, stages: st(keys) })
    const l = deliveryRisks([r('A', '2026-12-06', ['finance', 'prep', 'deliver']), r('B', '2026-12-05', ['deliver']), r('C', '2026-12-10', ['prep']), r('D', '2026-12-04', ['prep']), r('E', '2026-12-05', ['prep', 'deliver'])], '2026-12-05')
    expect(l.map(x => x.b.id)).toEqual(['E', 'A'])
    const t = deliveryRiskText(l)
    expect(t).toMatch(/ยังไม่พร้อม 2 คัน/)
    expect(t).toMatch(/E สมชาย ส่งมอบวันนี้ — ขาด: เตรียมส่งมอบ \(Allocate\)/)
    expect(t).toMatch(/A สมชาย ส่งมอบพรุ่งนี้ — ขาด: ไฟแนนซ์ผ่าน, เตรียมส่งมอบ/)
  })
})

describe('ccrisk question (v1.0.1737)', () => {
  it('parses', () => {
    for (const q of ['คันไหนส่งมอบไม่ทัน', 'รถที่ส่งมอบไม่พร้อม', 'นัดส่งมอบที่เสี่ยง', 'ทันส่งมอบไหม']) expect(parseOpsSpec(q), q).toEqual({ kind: 'ccrisk' })
    expect(parseOpsSpec('รถที่ส่งมอบวันนี้ขาดอะไร')?.kind).toBe('prep')
  })
})

describe('morningHuddleText (v1.0.1738)', () => {
  it('summarises the day', async () => {
    const { morningHuddleText } = await import('./commandCenter.js')
    const t = morningHuddleText([
      { id: '1', bookingNo: 'BK1', custName: 'สมชาย ใจดี', phone: '0', model: 'S07', price: 1, bookingDate: '2026-12-04', status: 'จองรอไฟแนนซ์', deliveryDate: '2026-12-05', salesName: 'เอ' },
      { id: '2', bookingNo: 'BK2', custName: 'สมหญิง', bookingDate: '2026-12-01', status: 'ส่งมอบแล้ว', cutDate: '2026-12-02' },
      { id: '3', bookingNo: 'BK3', custName: 'ก', bookingDate: '2026-12-04', status: 'ถอนจอง' },
    ], '2026-12-05')
    expect(t).toMatch(/^🗓️ ประชุมเช้า 05\/12\/25\d\d/)
    expect(t).toMatch(/จองเมื่อวาน 2 · จองเดือนนี้ 2 · ส่งมอบเดือนนี้ 1 คัน/)
    expect(t).toMatch(/นัดส่งมอบวันนี้ 1 · พรุ่งนี้ 0\n  • วันนี้ BK1 สมชาย · S07 · เอ/)
    expect(t).toMatch(/🚨 นัดส่งมอบใกล้ถึงแต่ยังไม่พร้อม 1 คัน/)
    expect(t).not.toMatch(/ใจดี|0\d{8}/)
  })
})

describe('ccUrgent (v1.0.1739)', () => {
  it('sorts urgent first and marks texts', async () => {
    const { commandRows, deptBriefText, handoffMessage } = await import('./commandCenter.js')
    const mk = (id, extra = {}) => ({ id, bookingNo: id, custName: 'ก', phone: '0', model: 'S07', price: 1, bookingDate: '2026-12-01', status: 'จองรอไฟแนนซ์', finStatus: 'รอผล', ...extra })
    const rows = commandRows([mk('A'), mk('B', { ccUrgent: true })], { today: '2026-12-05' })
    expect(rows[0].b.id).toBe('B')
    expect(deptBriefText(rows, '')).toMatch(/🔥 B ก/)
    expect(handoffMessage(rows[0]).title).toMatch(/^🔥 ด่วน · /)
  })
})

describe('cchuddle (v1.0.1744)', () => {
  it('parses', () => {
    for (const q of ['ประชุมเช้า', 'สรุปประชุมเช้า', 'สรุปสำหรับประชุม', 'ประชุมทีมวันนี้']) expect(parseOpsSpec(q), q).toEqual({ kind: 'cchuddle' })
    expect(parseOpsSpec('ประชุมกี่โมง')?.kind).not.toBe('cchuddle')
  })
})

describe('ccdept mine (v1.0.1749)', () => {
  it('parses', () => {
    for (const q of ['งานฝ่ายฉัน', 'คิวฝ่าย', 'คิวฝ่ายมีอะไร', 'งานค้างฝ่ายของฉัน']) expect(parseOpsSpec(q), q).toEqual({ kind: 'ccdept', dept: '', mine: true })
    expect(parseOpsSpec('งานค้างฝ่ายการเงิน')).toEqual({ kind: 'ccdept', dept: 'finance' })
  })
})

describe('deptTrendSeries (v1.0.1750)', () => {
  it('builds per-dept series oldest first', async () => {
    const { deptTrendSeries } = await import('./commandCenter.js')
    expect(deptTrendSeries([{ date: '2026-12-01', cc_total: 1 }], '2026-12-05')).toBe(null)
    const s = deptTrendSeries([{ date: '2026-12-03', cc_total: 3, cc_finance: 2 }, { date: '2026-12-01', cc_total: 1 }, { date: '2026-12-02', cc_total: 2 }, { date: '2026-12-09', cc_total: 9 }, { date: 'x', cc_total: 5 }], '2026-12-05')
    expect(s.total.map(p => p.n)).toEqual([1, 2, 3])
    expect(s.finance.map(p => p.n)).toEqual([0, 0, 2])
  })
})

describe('bookingMessage (v1.0.1751)', () => {
  it('targets dept + seller + last sender, history shows it', async () => {
    const { bookingMessage, handoffHistory } = await import('./commandCenter.js')
    const b = { id: 'b1', bookingNo: 'BK1', custName: 'สมชาย ใจดี', salesName: 'เอ', lastHandoff: { dept: 'finance', at: '2026-12-01T01:00:00Z', byUid: 'u9' } }
    const m = bookingMessage(b, 'เอกสารครบแล้ว', 'การเงิน')
    expect(m.title).toBe('💬 BK1 สมชาย: ข้อความจาก การเงิน')
    expect(m.roles).toEqual(['finance'])
    expect(m.names).toContain('เอ')
    expect(m.uids).toEqual(['u9'])
    const h = handoffHistory({ ...b, handoffLog: [{ t: 'send', dept: 'finance', at: '2026-12-01T01:00:00Z', by: 'เอ' }, { t: 'msg', dept: 'finance', at: '2026-12-01T02:00:00Z', by: 'ฟ้า', note: 'ขอสลิป' }] })
    expect(h[0].text).toBe('💬 ฟ้า: ขอสลิป')
  })
})

describe('deptMorningLines pending (v1.0.1755)', () => {
  it('adds pending ack line', async () => {
    const { deptMorningLines } = await import('./commandCenter.js')
    const b = { id: '1', bookingNo: 'BK1000', custName: 'ก', phone: '0', model: 'S07', price: 1, bookingDate: '2026-12-01', status: 'จองรอไฟแนนซ์', finStatus: 'รอผล', lastHandoff: { dept: 'finance', at: '2026-12-04T01:00:00Z' } }
    const l = deptMorningLines([b], '2026-12-05', 'finance')
    expect(l.join('\n')).toMatch(/⏳ แจ้งมาแล้วยังไม่มีคนรับ 1 ใบ: BK1000 — พิมพ์ "รับ BK1000"/)
  })
})

describe('ccDayText (v1.0.1757)', () => {
  it('counts today sends/acks/msgs in Thai time and lists unacked', async () => {
    const { ccDayText } = await import('./commandCenter.js')
    const bks = [
      { bookingNo: 'BK1001', lastHandoff: { dept: 'finance', at: '2026-12-04T02:00:00Z' }, handoffLog: [
        { t: 'send', dept: 'finance', at: '2026-12-04T02:00:00Z', by: 'ก' },
        { t: 'msg', dept: 'finance', at: '2026-12-04T03:00:00Z', by: 'ข', note: 'x' }] },
      { bookingNo: 'BK1002', lastHandoff: { dept: 'stock', at: '2026-12-04T01:00:00Z', ackAt: '2026-12-04T02:00:00Z' }, handoffLog: [
        { t: 'send', dept: 'stock', at: '2026-12-04T01:00:00Z', by: 'ระบบ' },
        { t: 'ack', dept: 'stock', at: '2026-12-04T02:00:00Z', by: 'ค' }] },
      { bookingNo: 'BK1003', handoffLog: [{ t: 'send', dept: 'stock', at: '2026-12-02T01:00:00Z' }] },
    ]
    const t = ccDayText(bks, '2026-12-04')
    expect(t).toContain('แจ้งฝ่าย 2 เรื่อง (อัตโนมัติ 1)')
    expect(t).toContain('รับเรื่องแล้ว 1')
    expect(t).toContain('💬 ข้อความ 1')
    expect(t).toContain('ยังไม่มีคนรับ 1 ใบ: BK1001')
    expect(ccDayText(bks, '2026-12-01')).toBe('')
    // 23:30 UTC = next day Thai
    expect(ccDayText([{ handoffLog: [{ t: 'send', dept: 'stock', at: '2026-12-03T23:30:00Z' }] }], '2026-12-04')).toContain('แจ้งฝ่าย 1')
  })
})

describe('ccGuideText (v1.0.1758)', () => {
  it('lists LINE commands and app link', async () => {
    const { ccGuideText } = await import('./commandCenter.js')
    const t = ccGuideText('https://x.dev/')
    expect(t).toContain('https://x.dev/crm/command')
    expect(t).toContain('รับ BK1234')
    expect(t).toContain('ด่วน BK1234')
    expect(ccGuideText()).not.toContain('/crm/command')
  })
})

describe('commandSpec ccday (v1.0.1761)', () => {
  it('maps today coordination questions', () => {
    expect(commandSpec('วันนี้ประสานงานไปกี่เรื่อง')).toEqual({ kind: 'ccday' })
    expect(commandSpec('วันนี้แจ้งฝ่ายอะไรบ้าง')).toEqual({ kind: 'ccday' })
    expect(commandSpec('ใครยังไม่รับเรื่อง')).toEqual({ kind: 'ccday' })
    expect(parseOpsSpec('สรุปการประสานงาน')?.kind).toBe('ccday')
  })
})

describe('mySentPendingLine (v1.0.1767)', () => {
  it('lists my unacked handoffs only', async () => {
    const { mySentPendingLine } = await import('./commandCenter.js')
    const now = Date.parse('2026-12-05T02:00:00Z')
    const bks = [
      { bookingNo: 'BK1', lastHandoff: { dept: 'finance', at: '2026-12-04T02:00:00Z', by: 'เอ', byUid: 'u1' } },
      { bookingNo: 'BK2', lastHandoff: { dept: 'stock', at: '2026-12-05T00:00:00Z', by: 'เอ' } },
      { bookingNo: 'BK3', lastHandoff: { dept: 'stock', at: '2026-12-05T00:00:00Z', by: 'เอ', ackAt: '2026-12-05T01:00:00Z' } },
      { bookingNo: 'BK4', lastHandoff: { dept: 'stock', at: '2026-12-05T00:00:00Z', by: 'บี' } },
    ]
    const t = mySentPendingLine(bks, { uid: 'u1', names: ['เอ'], now })
    expect(t).toContain('ยังไม่มีคนรับ 2 เรื่อง')
    expect(t).toContain('BK1 (การเงิน')
    expect(t).toContain('1 วัน')
    expect(t).toContain('BK2')
    expect(t).not.toContain('BK3')
    expect(t).not.toContain('BK4')
    expect(mySentPendingLine(bks, { names: ['ซี'], now })).toBe('')
  })
})

describe('morningHuddleText urgent (v1.0.1777)', () => {
  it('lists urgent bookings', async () => {
    const { morningHuddleText } = await import('./commandCenter.js')
    const t = morningHuddleText([{ id: 'a', bookingNo: 'BK9', custName: 'สมชาย ใจดี', status: 'จองรอไฟแนนซ์', bookingDate: '2026-12-01', ccUrgent: true, phone: '1', model: 'S07', price: 1 }], '2026-12-05')
    expect(t).toMatch(/🔥 งานด่วน 1 ใบ: BK9 สมชาย → /)
  })
})

describe('ccDailySeries (v1.0.1778)', () => {
  it('buckets sends/acks by Thai day', async () => {
    const { ccDailySeries } = await import('./commandCenter.js')
    const s = ccDailySeries([{ handoffLog: [{ t: 'send', dept: 'finance', at: '2026-12-04T17:30:00Z' }, { t: 'ack', dept: 'finance', at: '2026-12-05T02:00:00Z' }, { t: 'send', dept: 'finance', at: '2026-11-01T02:00:00Z' }] }], '2026-12-05', { days: 3 })
    expect(s.map(x => x.date)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05'])
    expect(s[2]).toMatchObject({ sent: 1, acked: 1 })
    expect(s[1].sent).toBe(0)
  })
})

describe('v1.0.1779 งานด่วน + เรื่องที่ฉันแจ้ง', async () => {
  const cc = await import('./commandCenter.js')
  it('commandSpec จับคำถามใหม่', () => {
    expect(cc.commandSpec('มีงานด่วนไหม')).toEqual({ kind: 'ccurgent' })
    expect(cc.commandSpec('งานด่วนมีอะไรบ้าง')).toEqual({ kind: 'ccurgent' })
    expect(cc.commandSpec('ด่วน BK1028 ลูกค้ารอ')).toBe(null)
    expect(cc.commandSpec('เรื่องที่ฉันแจ้งไปรับยัง')).toEqual({ kind: 'ccmine' })
    expect(cc.commandSpec('ที่ผมแจ้งฝ่ายไปแล้วถึงไหน')).toEqual({ kind: 'ccmine' })
    expect(cc.commandSpec('ฝ่ายไหนช้าสุด')).toEqual({ kind: 'ccspeed' })
  })
  it('ccUrgentText บอกฝ่ายและสถานะรับเรื่อง', () => {
    const now = Date.parse('2026-12-06T03:00:00Z')
    const rows = [
      { dept: 'finance', b: { bookingNo: 'BK1', custName: 'สมชาย ใจดี', model: 'S07', ccUrgent: true, lastHandoff: { dept: 'finance', at: '2026-12-06T00:00:00Z' } } },
      { dept: 'stock', b: { bookingNo: 'BK2', custName: 'วิภา', model: 'V', ccUrgent: true, lastHandoff: { dept: 'stock', at: '2026-12-05T00:00:00Z', ackAt: '2026-12-05T01:00:00Z', ackBy: 'ต้น' } } },
      { dept: 'admin', b: { bookingNo: 'BK3', ccUrgent: false } },
    ]
    const t = cc.ccUrgentText(rows, { now })
    expect(t).toContain('งานด่วนที่ยังค้าง 2 ใบ')
    expect(t).toContain('BK1 สมชาย · S07 → การเงิน/ไฟแนนซ์ · ⏳ ยังไม่มีคนรับ (3 ชม.)')
    expect(t).toContain('✋ ต้น')
    expect(t).not.toContain('BK3')
    expect(cc.ccUrgentText([rows[2]])).toBe('')
  })
  it('mySentText รวมที่รับแล้วพร้อมข้อความตอบกลับ', () => {
    const now = Date.parse('2026-12-06T03:00:00Z')
    const bks = [
      { bookingNo: 'BK1', lastHandoff: { dept: 'finance', at: '2026-12-06T01:00:00Z', byUid: 'u1' } },
      { bookingNo: 'BK2', lastHandoff: { dept: 'stock', at: '2026-12-05T01:00:00Z', byUid: 'u1', ackAt: '2026-12-05T02:00:00Z', ackBy: 'ต้น', ackNote: 'รถเข้า 10/12' } },
      { bookingNo: 'BK3', lastHandoff: { dept: 'stock', at: '2026-12-05T01:00:00Z', byUid: 'u2' } },
    ]
    const t = cc.mySentText(bks, { uid: 'u1', now })
    expect(t.split('\n')[0]).toBe('📣 เรื่องที่คุณแจ้งฝ่าย 7 วัน: 2 เรื่อง · ยังไม่มีคนรับ 1')
    expect(t.split('\n')[1]).toContain('⏳ BK1')
    expect(t).toContain('"รถเข้า 10/12"')
    expect(t).not.toContain('BK3')
    expect(cc.mySentText(bks, { uid: 'zz', now })).toBe('')
  })
})

describe('v1.0.1789 sellerProgressMessages', async () => {
  const cc = await import('./commandCenter.js')
  it('แจ้งเซลส์เมื่อฝ่ายหลังบ้านเสร็จ', () => {
    const mk = (no, prevDept, dept, seller) => ({ b: { id: no, bookingNo: no, custName: 'สมชาย ใจดี', salesName: seller }, prevDept, row: { dept, current: { label: 'ผูกรถ' } } })
    const out = cc.sellerProgressMessages([mk('BK1', 'finance', 'stock', 'เอ'), mk('BK2', 'sales', 'finance', 'เอ'), mk('BK3', 'prep', 'sales', 'บี'), mk('BK4', 'admin', 'finance', 'บี')])
    expect(out.map(o => o.seller)).toEqual(['เอ', 'บี'])
    expect(out[0].body).toBe('• BK1 สมชาย: การเงิน/ไฟแนนซ์ เสร็จแล้ว → ตอนนี้ ผูกรถ (ฝ่ายสต็อกรถ)')
    expect(out[1].body).toContain('BK4')
    expect(out[1].body).not.toContain('BK3')
  })
})

describe('v1.0.1795 ประกาศ', async () => {
  const cc = await import('./commandCenter.js')
  it('parse', () => {
    expect(cc.parseAnnounceCommand('ประกาศ ประชุม 10 โมง')).toEqual({ dept: 'all', note: 'ประชุม 10 โมง' })
    expect(cc.parseAnnounceCommand('ประกาศ ฝ่ายการเงิน ส่งเอกสารวันนี้')).toEqual({ dept: 'finance', note: 'ส่งเอกสารวันนี้' })
    expect(cc.parseAnnounceCommand('ประกาศถึงเซลส์ ลงข้อมูลลูกค้าให้ครบ')).toEqual({ dept: 'sales', note: 'ลงข้อมูลลูกค้าให้ครบ' })
    expect(cc.parseAnnounceCommand('ประกาศทุกคน พรุ่งนี้หยุด')).toEqual({ dept: 'all', note: 'พรุ่งนี้หยุด' })
    expect(cc.parseAnnounceCommand('ประกาศ')).toBe(null)
    expect(cc.parseAnnounceCommand('โปรประกาศ')).toBe(null)
  })
  it('message + target', () => {
    const m = cc.announceMessage('finance', 'ส่งเอกสาร', 'บอส')
    expect(m.title).toBe('📢 ประกาศถึงฝ่ายการเงิน/ไฟแนนซ์ จาก บอส')
    expect(m.roles).toEqual(['finance'])
    expect(cc.announceMessage('all', 'x').roles).toContain('sales')
  })
})
