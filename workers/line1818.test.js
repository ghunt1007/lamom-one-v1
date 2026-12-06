import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
describe('LINE phrasing (v1.0.1818)', () => {
  it('routes coordination questions', () => {
    expect(parseLineCommand('มีอะไรต้องอนุมัติไหม')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ขออนุมัติอะไรค้างบ้าง')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('การเงินค้างกี่ใบ')).toEqual({ type: 'command', dept: 'finance' })
    expect(parseLineCommand('สต็อกค้างผูกรถกี่คัน')).toEqual({ type: 'command', dept: 'stock' })
    expect(parseLineCommand('ใบจองไหนยังไม่ได้คีย์ระบบ')).toEqual({ type: 'command', dept: 'admin' })
    expect(parseLineCommand('ใครยังไม่ได้รับเรื่อง')).toEqual({ type: 'ccstat', what: 'ccday' })
    expect(parseLineCommand('ขออนุมัติลา').type).not.toBe('discpending')
  })
})

describe('myleave parse (v1.0.1823)', () => {
  it('routes my-leave questions', () => {
    for (const q of ['ใบลาของฉัน', 'ฉันลาไปกี่วันแล้ว', 'เหลือวันลากี่วัน', 'ใบลาที่ขอไปอนุมัติยัง']) expect(parseLineCommand(q), q).toEqual({ type: 'myleave' })
    expect(parseLineCommand('ใบลารออนุมัติ')).toEqual({ type: 'discpending', all: true })
  })
})

import { myRequestsText } from '../src/utils/approvals.js'
describe('myreq (v1.0.1828)', () => {
  it('routes and summarises', () => {
    for (const q of ['คำขอของฉัน', 'ที่ฉันขอไปอนุมัติยัง', 'OT ที่ขอไปอนุมัติยัง', 'เบิกค่าน้ำมันที่ขอไปได้ยัง']) expect(parseLineCommand(q), q).toEqual({ type: 'myreq' })
    expect(parseLineCommand('ส่วนลดที่ขอไปอนุมัติยัง')).toEqual({ type: 'mydisc' })
    expect(parseLineCommand('ใบลาที่ขอไปอนุมัติยัง')).toEqual({ type: 'myleave' })
    const t = myRequestsText({
      leave: [{ staff: 'สมศรี ใจดี', type: 'sick', from: '2026-12-05', status: 'approved', createdAt: '2026-12-04T01:00:00Z' }],
      ot: [{ staff: 'สมศรี ใจดี', hours: 2, date: '2026-12-06', status: 'pending', createdAt: '2026-12-06T01:00:00Z' }, { staff: 'คนอื่น', hours: 3, date: '2026-12-06', status: 'pending' }],
      expense: [{ staffName: 'เอ', amount: 500, status: 'paid', date: '2026-10-01' }],
      discount: [{ sales: 'เอ', customer: 'ก', discount: 3000, status: 'rejected', date: '2026-12-01' }],
    }, ['เอ', 'สมศรี ใจดี'], '2026-12-06')
    expect(t).toContain('📨 คำขอของคุณ 30 วัน: 3 เรื่อง · รออนุมัติ 1')
    expect(t.split('\n')[1]).toContain('OT 2 ชม.')
    expect(t).toContain('❌ ไม่อนุมัติ')
    expect(t).not.toContain('฿500')
  })
})

import { parseTdBooking } from './daily-report.js'
describe('tdbook parse (v1.0.1832)', () => {
  it('parses test-drive bookings', () => {
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ 14:00')).toEqual({ q: 'สมชาย', when: 'พรุ่งนี้', time: '14:00' })
    expect(parseTdBooking('นัดลองขับ คุณสมชาย ใจดี 10/12 9.30น.')).toEqual({ q: 'สมชาย ใจดี', when: '10/12', time: '09:30' })
    expect(parseTdBooking('นัดทดลองขับ 0812345678 มะรืน')).toEqual({ q: '0812345678', when: 'มะรืน', time: '10:00' })
    expect(parseTdBooking('นัดทดลองขับ สมชาย')).toBe(null)
    expect(parseLineCommand('นัดทดลองขับ สมชาย พรุ่งนี้ 14:00')).toMatchObject({ type: 'tdbook', q: 'สมชาย' })
    expect(parseLineCommand('นัด สมชาย พรุ่งนี้')).toMatchObject({ type: 'plan' })
  })
})

describe('showroom appt parse (v1.0.1833)', () => {
  it('parses', () => {
    expect(parseTdBooking('นัดโชว์รูม สมชาย พรุ่งนี้ 14:00')).toEqual({ q: 'สมชาย', when: 'พรุ่งนี้', time: '14:00', kind: 'show', purpose: 'ดูรถ / สอบถาม' })
    expect(parseTdBooking('นัดเซ็นสัญญา สมชาย 10/12')).toMatchObject({ kind: 'show', purpose: 'ปิดดีล / เซ็นสัญญา', time: '10:00' })
    expect(parseTdBooking('นัดคุยไฟแนนซ์ 0812345678 มะรืน 13.30')).toMatchObject({ kind: 'show', purpose: 'พูดคุยไฟแนนซ์', time: '13:30' })
    expect(parseLineCommand('นัดเข้าโชว์รูม สมชาย พรุ่งนี้')).toMatchObject({ type: 'tdbook', kind: 'show' })
  })
})

describe('request phrasing (v1.0.1837)', () => {
  it('tolerates polite particles and guides partial requests', () => {
    expect(parseLineCommand('ขอลาป่วยครับ วันนี้ ไม่สบายครับ')).toMatchObject({ type: 'leavereq', leaveType: 'sick', reason: 'ไม่สบาย' })
    expect(parseLineCommand('ขอ OT วันนี้ 2 ชม.ค่ะ')).toMatchObject({ type: 'otreq', hours: 2 })
    expect(parseLineCommand('ขอลาครับ')).toEqual({ type: 'reqhelp', what: 'leave' })
    expect(parseLineCommand('ขอโอทีหน่อย')).toEqual({ type: 'reqhelp', what: 'ot' })
    expect(parseLineCommand('ขอเบิกเงินล่วงหน้า 5000')).toEqual({ type: 'reqhelp', what: 'claim' })
    expect(parseLineCommand('ขอลาออก')).not.toEqual({ type: 'reqhelp', what: 'leave' })
  })
})

describe('more request help (v1.0.1838)', () => {
  it('guides incomplete commands', () => {
    expect(parseLineCommand('ขอส่วนลด สมชาย')).toEqual({ type: 'reqhelp', what: 'disc' })
    expect(parseLineCommand('ลีดใหม่ สมชาย S07')).toEqual({ type: 'reqhelp', what: 'lead' })
    expect(parseLineCommand('นัดทดลองขับ สมชาย')).toEqual({ type: 'reqhelp', what: 'appt' })
    expect(parseLineCommand('ขอส่วนลด สมชาย S07 30000')).toMatchObject({ type: 'discreq' })
    expect(parseLineCommand('ลีดใหม่')).toEqual({ type: 'leads' })
  })
})

import { parseReqCancel, findMyPendingByCode } from '../src/utils/approvals.js'
describe('request cancel (v1.0.1839)', () => {
  it('parses and finds own pending only', () => {
    expect(parseReqCancel('ยกเลิกคำขอ AbC12')).toBe('abc12')
    expect(parseReqCancel('ถอนใบลา abc12')).toBe('abc12')
    expect(parseReqCancel('ยกเลิก')).toBe('')
    expect(parseLineCommand('ยกเลิกคำขอ abc12')).toEqual({ type: 'reqcancel', code: 'abc12' })
    expect(parseLineCommand('ยกเลิก')).toEqual({ type: 'unregister' })
    const data = { leave: [{ id: 'ABC12xyz', staff: 'เอ', status: 'pending' }], ot: [{ id: 'abc12qq', staff: 'บี', status: 'pending' }, { id: 'zzz99', staff: 'เอ', status: 'approved' }] }
    const r = findMyPendingByCode(data, ['เอ'], 'abc12')
    expect(r.mine.map(x => x.key)).toEqual(['leave'])
    expect(r.other).toBe(1)
    expect(findMyPendingByCode(data, ['เอ'], 'zzz99').mine).toEqual([])
  })
})

import { parseApptChange, pickUpcomingAppt } from './daily-report.js'
describe('appt change (v1.0.1841)', () => {
  it('parses move/cancel', () => {
    expect(parseApptChange('เลื่อนนัด สมชาย มะรืน 15:00')).toEqual({ act: 'move', kind: '', q: 'สมชาย', when: 'มะรืน', time: '15:00' })
    expect(parseApptChange('เลื่อนนัดทดลองขับ คุณสมชาย ใจดี เป็น 10/12')).toEqual({ act: 'move', kind: 'td', q: 'สมชาย ใจดี', when: '10/12', time: '' })
    expect(parseApptChange('ยกเลิกนัดโชว์รูม 0812345678')).toEqual({ act: 'cancel', kind: 'show', q: '0812345678' })
    expect(parseApptChange('เลื่อนนัด สมชาย')).toBe(null)
    expect(parseLineCommand('ยกเลิกนัด สมชาย')).toMatchObject({ type: 'apptchange', act: 'cancel' })
    expect(parseLineCommand('นัดทดลองขับ สมชาย พรุ่งนี้')).toMatchObject({ type: 'tdbook' })
  })
  it('picks only upcoming, matching', () => {
    const rows = [{ id: 'a', customerName: 'สมชาย ใจดี', date: '2026-12-07', status: 'scheduled' }, { id: 'b', customerName: 'สมชาย ใจดี', date: '2026-12-01', status: 'scheduled' }, { id: 'c', custName: 'วิภา', phone: '081-234-5678', date: '2026-12-08', status: 'cancelled' }]
    expect(pickUpcomingAppt(rows, 'สมชาย', '2026-12-06').map(r => r.id)).toEqual(['a'])
    expect(pickUpcomingAppt(rows, '0812345678', '2026-12-06')).toEqual([])
  })
})
describe('appt change help (v1.0.1841)', () => {
  it('guides', () => { expect(parseLineCommand('เลื่อนนัด สมชาย')).toEqual({ type: 'reqhelp', what: 'appt' }) })
})

import { lineUsageCounts, lineUsageText } from './daily-report.js'
describe('line usage (v1.0.1842)', () => {
  it('counts today via line', () => {
    const u = lineUsageCounts({ leads: [{ via: 'line', createdAt: '2026-12-05T20:00:00Z' }, { via: 'line', createdAt: '2026-12-04T10:00:00Z' }, { createdAt: '2026-12-05T20:00:00Z' }], testDrives: [{ via: 'line', createdAt: '2026-12-06T01:00:00Z' }], requests: [{ via: 'line', createdAt: '2026-12-06T02:00:00Z', deleted: true }] }, '2026-12-06')
    expect(u).toEqual({ leads: 1, appts: 1, requests: 0, updates: 0 })
    expect(lineUsageText(u)).toBe('📱 วันนี้ทีมทำงานผ่าน LINE: ลีดใหม่ 1 · ลงนัด 1')
    expect(lineUsageText({ leads: 0, appts: 0, requests: 0 })).toBe('')
  })
})
import { splitLineText } from './daily-report.js'
describe('splitLineText (v1.0.1844)', () => {
  it('splits long replies on line boundaries', () => {
    expect(splitLineText('สั้น')).toEqual(['สั้น'])
    const long = Array.from({ length: 300 }, (_, i) => 'บรรทัดที่ ' + i + ' ' + 'ก'.repeat(30)).join('\n')
    const parts = splitLineText(long)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every(p => p.length <= 4900)).toBe(true)
    expect(parts.join('\n')).toBe(long)
    expect(splitLineText('x\n'.repeat(20000)).length).toBe(5)
  })
})

import { lineMessages, approvalCodesIn } from './daily-report.js'
describe('approval quick reply (v1.0.1846)', () => {
  it('adds buttons for codes only when asked', () => {
    const t = 'รอ\n   ↳ ตอบ: อนุมัติ ab12c / ไม่อนุมัติ ab12c\n   ↳ ตอบ: อนุมัติ zz9yy / ไม่อนุมัติ zz9yy'
    expect(approvalCodesIn(t)).toEqual(['ab12c', 'zz9yy'])
    const m = lineMessages(t, { quick: true })
    expect(m[0].quickReply.items.map(i => i.action.text)).toEqual(['อนุมัติ ab12c', 'ไม่อนุมัติ ab12c', 'อนุมัติ zz9yy', 'ไม่อนุมัติ zz9yy'])
    expect(m[0].quickReply.items.every(i => i.action.label.length <= 20)).toBe(true)
    expect(lineMessages(t)[0].quickReply).toBeUndefined()
    expect(lineMessages('สวัสดี', { quick: true })[0].quickReply).toBeUndefined()
  })
})
import { REPORT_QUICK } from './daily-report.js'
describe('report quick buttons (v1.0.1848)', () => {
  it('every button is a real command and fits LINE limits', () => {
    for (const t of [...REPORT_QUICK.seller, ...REPORT_QUICK.morning, ...REPORT_QUICK.evening]) { expect(parseLineCommand(t)).toBeTruthy(); expect(t.length).toBeLessThanOrEqual(20) }
    expect(parseLineCommand('ใครขายดีสุด')).toMatchObject({ type: 'board' })
    const m = lineMessages('รายงาน', { quickTexts: ['รออนุมัติ', ...REPORT_QUICK.morning] })
    expect(m[0].quickReply.items.map(i => i.action.text)).toEqual(['รออนุมัติ', 'ตารางวันนี้', 'งานด่วน', 'สถานะ', 'ใครขายดีสุด'])
  })
})

describe('LINE otsum (v1.0.1856)', () => {
  it('parses without stealing requests', () => {
    expect(parseLineCommand('OT เดือนนี้')).toMatchObject({ type: 'otsum', prev: false })
    expect(parseLineCommand('ขอ OT วันนี้ 2 ชม.')).toMatchObject({ type: 'otreq' })
    expect(parseLineCommand('OT ที่ขอไปอนุมัติยัง')).toEqual({ type: 'myreq' })
  })
})

import { parseLineNote, pickNoteTarget } from './daily-report.js'
describe('LINE note (v1.0.1858)', () => {
  it('parses and picks', () => {
    expect(parseLineCommand('จด สมชาย ชอบสีขาว รอโบนัส')).toEqual({ type: 'note', words: ['สมชาย', 'ชอบสีขาว', 'รอโบนัส'] })
    expect(parseLineNote('จด สมชาย')).toBe(null)
    const cs = [{ id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', phone: '0811111111' }, { id: 'b', firstName: 'สมชาย', lastName: 'มั่นคง', phone: '0822222222' }, { id: 'c', firstName: 'วิภา', phone: '0833333333' }]
    expect(pickNoteTarget(cs, ['วิภา', 'รอไฟแนนซ์'])).toEqual({ customer: cs[2], text: 'รอไฟแนนซ์' })
    expect(pickNoteTarget(cs, ['สมชาย', 'มั่นคง', 'ชอบสีเทา'])).toEqual({ customer: cs[1], text: 'ชอบสีเทา' })
    expect(pickNoteTarget(cs, ['0811111111', 'โทรกลับ'])).toEqual({ customer: cs[0], text: 'โทรกลับ' })
    expect(pickNoteTarget(cs, ['สมชาย', 'ชอบ']).reply).toContain('พบ')
    expect(pickNoteTarget(cs, ['ไม่มี', 'x']).reply).toContain('ไม่พบ')
  })
})
import { lastNotesText } from './daily-report.js'
describe('find shows last notes (v1.0.1858)', () => {
  it('formats newest two', () => {
    const t = lastNotesText([{ text: 'เก่า', time: '2026-12-01T01:00:00Z' }, { text: 'ใหม่สุด', time: '2026-12-05T01:00:00Z', staff: 'เอ' }, { text: 'กลาง', time: '2026-12-03T01:00:00Z' }, { text: 'ลบ', time: '2026-12-06T01:00:00Z', deleted: true }])
    expect(t.split('\n')).toHaveLength(3)
    expect(t.split('\n')[1]).toContain('ใหม่สุด (เอ)')
    expect(lastNotesText([])).toBe('')
  })
})

import { parseTdResult, pickTdForResult } from './daily-report.js'
describe('LINE test-drive result (v1.0.1864)', () => {
  it('parses', () => {
    expect(parseLineCommand('ผลทดลองขับ สมชาย สนใจมาก ชอบช่วงล่าง')).toEqual({ type: 'tdresult', q: 'สมชาย', result: 'interested', status: 'done', note: 'ชอบช่วงล่าง' })
    expect(parseTdResult('ผลทดลองขับ สมชาย ใจดี ไม่สนใจ')).toMatchObject({ q: 'สมชาย ใจดี', result: 'notinterested' })
    expect(parseTdResult('บันทึกผลลองขับ 0812345678 ไม่มา')).toMatchObject({ q: '0812345678', result: null, status: 'no_show' })
    expect(parseTdResult('ผลทดลองขับ สมชาย จองแล้ว')).toMatchObject({ result: 'booked' })
    expect(parseTdResult('ผลทดลองขับ สมชาย')).toEqual({ bad: true })
    expect(parseTdResult('ผลทดลองขับ')).toEqual({ bad: true })
    expect(parseTdResult('ทดลองขับวันนี้')).toBe(null)
  })
  it('picks', () => {
    const rows = [{ id: 'a', customerName: 'สมชาย ใจดี', date: '2026-12-04', status: 'scheduled' }, { id: 'b', customerName: 'สมชาย ใจดี', date: '2026-11-01', status: 'scheduled' },
      { id: 'c', customerName: 'สมชาย ใจดี', date: '2026-12-05', status: 'done', result: 'maybe' }, { id: 'd', customerName: 'วิภา', date: '2026-12-07', status: 'scheduled' }]
    expect(pickTdForResult(rows, 'สมชาย', '2026-12-06').map(r => r.id)).toEqual(['a'])
    expect(pickTdForResult(rows, 'วิภา', '2026-12-06')).toEqual([])
  })
})

import { tdTodayLine } from './daily-report.js'
describe('evening test-drive line (v1.0.1865)', () => {
  it('summarises results', () => {
    const d = '2026-12-06'
    const rows = [{ date: d, status: 'done', result: 'booked' }, { date: d, status: 'done', result: 'interested' }, { date: d, status: 'scheduled' }, { date: d, status: 'no_show' }, { date: '2026-12-05', status: 'scheduled' }]
    expect(tdTodayLine(rows, d, 4)).toBe('  • ทดลองขับวันนี้: 4 ราย (📝 จอง 1 · 🔥 สนใจมาก 1 · 👻 ไม่มา 1 · ⏳ ยังไม่บันทึกผล 1)')
    expect(tdTodayLine([], d, 0)).toBe('  • ทดลองขับวันนี้: 0 ราย')
  })
})

import { parseApptArrive, pickOpenShowAppt } from './daily-report.js'
describe('LINE showroom arrived/no-show (v1.0.1869)', () => {
  it('parses commands, not questions', () => {
    expect(parseLineCommand('มาแล้ว สมชาย')).toEqual({ type: 'apptarrive', act: 'arrived', q: 'สมชาย' })
    expect(parseApptArrive('ลูกค้ามาถึงแล้ว คุณวิภา')).toEqual({ act: 'arrived', q: 'วิภา' })
    expect(parseApptArrive('ไม่มา 0812345678')).toEqual({ act: 'noshow', q: '0812345678' })
    expect(parseApptArrive('ลูกค้าไม่มาตามนัด สัปดาห์นี้')).toBe(null)
    expect(parseApptArrive('ไม่มา ใครบ้าง')).toBe(null)
    expect(parseLineCommand('ลูกค้าไม่มาตามนัดสัปดาห์นี้')?.type).not.toBe('apptarrive')
  })
  it('picks today (no-show also yesterday)', () => {
    const rows = [{ id: 'a', custName: 'สมชาย', date: '2026-12-06', status: 'scheduled' }, { id: 'b', custName: 'สมชาย', date: '2026-12-05', status: 'confirmed' }, { id: 'c', custName: 'สมชาย', date: '2026-12-06', status: 'arrived' }]
    expect(pickOpenShowAppt(rows, 'สมชาย', '2026-12-06', 'arrived').map(r => r.id)).toEqual(['a'])
    expect(pickOpenShowAppt(rows, 'สมชาย', '2026-12-06', 'noshow').map(r => r.id)).toEqual(['a', 'b'])
  })
})

import { MSG_SPLIT } from './daily-report.js'
describe('forced message split (v1.0.1871)', () => {
  it('splits into separate bubbles', () => {
    const m = lineMessages(`a${MSG_SPLIT}b${MSG_SPLIT}c`, { quickTexts: ['x'] })
    expect(m.map(x => x.text)).toEqual(['a', 'b', 'c'])
    expect(m[2].quickReply.items).toHaveLength(1)
    expect(lineMessages('a\nb').map(x => x.text)).toEqual(['a\nb'])
  })
})

describe('LINE expense summary (v1.0.1874)', () => {
  it('routes to ops expense, not my sales', () => {
    expect(parseLineCommand('สรุปเบิกเดือนนี้')).toMatchObject({ type: 'ops', kind: 'expense' })
    expect(parseLineCommand('เบิกเดือนนี้เท่าไหร่')).toMatchObject({ type: 'ops', kind: 'expense' })
    expect(parseLineCommand('ขอเบิกค่าน้ำมัน 500 ไปส่งรถ')).toMatchObject({ type: 'claimreq' })
    expect(parseLineCommand('เบิกที่ขอไปอนุมัติยัง')).toEqual({ type: 'myreq' })
    expect(parseLineCommand('สรุปเดือนนี้')).toEqual({ type: 'mystats' })
  })
})

describe('LINE phrasing (v1.0.1875)', () => {
  it('routes', () => {
    expect(parseLineCommand('เมนู')).toEqual({ type: 'help' })
    expect(parseLineCommand('ประวัติ คุณวิภา')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('โน้ตลูกค้า วิภา')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('รถที่จองแล้วยังไม่ได้ป้าย')).toEqual({ type: 'plate' })
    expect(parseLineCommand('โน้ต วิภา ชอบสีขาว')).toMatchObject({ type: 'note' })
  })
})

describe('LINE phrasing (v1.0.1876)', () => {
  it('routes', () => {
    expect(parseLineCommand('ลาป่วยวันนี้')).toMatchObject({ type: 'leavereq', leaveType: 'sick' })
    expect(parseLineCommand('ใครลาป่วยวันนี้')?.type).not.toBe('leavereq')
    expect(parseLineCommand('จด')).toEqual({ type: 'reqhelp', what: 'note' })
    expect(parseLineCommand('ยกเลิกคำขอ')).toEqual({ type: 'reqhelp', what: 'cancel' })
    expect(parseLineCommand('ใบจองของฉัน')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('รถลูกค้าฉันมาหรือยัง')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('ยกเลิกคำขอ ab12c')).toMatchObject({ type: 'reqcancel' })
  })
})
describe('line usage updates (v1.0.1879)', () => {
  it('counts result/arrival updates made today', () => {
    const u = lineUsageCounts({ testDrives: [{ resultVia: 'line', resultAt: '2026-12-06T05:00:00Z', startedVia: 'line', startedAt: '2026-12-06T03:00:00Z' }, { resultVia: 'line', resultAt: '2026-12-01T05:00:00Z' }], appointments: [{ noshowVia: 'line', noshowAt: '2026-12-06T09:00:00Z' }] }, '2026-12-06')
    expect(u.updates).toBe(3)
    expect(lineUsageText(u)).toBe('📱 วันนี้ทีมทำงานผ่าน LINE: อัปเดตนัด/ผลลองขับ 3')
  })
})

import { bareHelpText } from './daily-report.js'
describe('bare command help (v1.0.1885)', () => {
  it('maps bare words to help lines', () => {
    for (const w of ['หา', 'โทรแล้ว', 'นัด', 'ร้อน', 'ด่วน', 'รับเรื่อง', 'แจ้งฝ่าย', 'มาแล้ว', 'ราคา', 'ค่างวด', 'ใครสนใจ', 'จอง', 'ประกาศ']) {
      const c = parseLineCommand(w)
      expect(c.type, w).toBe('barehelp')
      expect(bareHelpText(c.kw), w).toMatch(/^พิมพ์แบบนี้ครับ:\n•/)
    }
    expect(parseLineCommand('ราคา S07')?.type).not.toBe('barehelp')
  })
})

import { withTdQuick } from './daily-report.js'
describe('morning quick for unrecorded test drives (v1.0.1886)', () => {
  it('adds a button only when the section is present', () => {
    expect(withTdQuick('x\n  📝 ทดลองขับแล้วยังไม่บันทึกผล: 1 ราย', ['งาน'])).toEqual(['งาน', 'ลองขับค้างผล'])
    expect(withTdQuick('x', ['งาน'])).toEqual(['งาน'])
    expect(parseLineCommand('ลองขับค้างผล')).toMatchObject({ type: 'ops', kind: 'tdpending' })
  })
})

describe('LINE HR phrasing (v1.0.1891)', () => {
  it('routes', () => {
    expect(parseLineCommand('สรุปการลาเดือนนี้')).toEqual({ type: 'leave', day: 'month' })
    expect(parseLineCommand('วันนี้ใครมาทำงาน')).toEqual({ type: 'late' })
    expect(parseLineCommand('ใครลาบ้างวันนี้')).toEqual({ type: 'leave', day: 'today' })
    expect(parseLineCommand('ลา')).toEqual({ type: 'leave', day: 'today' })
  })
})

describe('LINE สรุป<topic>เดือนนี้ (v1.0.1892)', () => {
  it('routes to the topic', () => {
    expect(parseLineCommand('สรุปทดลองขับเดือนนี้')).toEqual({ type: 'testdrive', day: 'month' })
    expect(parseLineCommand('สรุปลีดเดือนนี้')).toMatchObject({ type: 'ops', kind: 'newcust' })
    expect(parseLineCommand('สรุปเสียดีลเดือนนี้')).toMatchObject({ type: 'lost' })
    expect(parseLineCommand('สรุปงานซ่อมเดือนนี้')).toEqual({ type: 'service', day: 'month' })
    expect(parseLineCommand('สรุปเดือนนี้')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('สรุปยอดเดือนนี้')?.type).toBe('mystats')
  })
})
