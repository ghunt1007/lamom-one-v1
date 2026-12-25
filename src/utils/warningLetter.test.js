import { describe, it, expect } from 'vitest'
import { warningUntil } from './warningLetter.js'
describe('warningUntil (v1.0.3090)', () => {
  it('written warnings last 1 year minus a day; verbal none', () => {
    expect(warningUntil({ level: 'written', date: '2026-03-15' })).toBe('2027-03-14')
    expect(warningUntil({ level: 'final', date: '2024-02-29' })).toBe('2025-02-28')
    expect(warningUntil({ level: 'verbal', date: '2026-03-15' })).toBe('')
    expect(warningUntil({ level: 'written' })).toBe('')
  })
})
import { isWarningAsk, warningsText } from './hrAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
describe('warning questions (v1.0.3092)', () => {
  it('matches phrasing', () => {
    for (const q of ['ใครโดนใบเตือนบ้าง', 'มีใครติดใบเตือนอยู่บ้างครับ', 'ใบเตือนที่ยังมีผล', 'หนังสือเตือนที่ยังไม่หมดอายุมีใครบ้าง']) expect(isWarningAsk(q), q).toBe(true)
    expect(isWarningAsk('ออกใบเตือนวิภา')).toBe(false)
    expect(parseOpsSpec('ใครโดนใบเตือนบ้าง')?.kind).toBe('warnings')
  })
  it('lists live warnings only', () => {
    const t = warningsText([{ staff: 'วิภา', level: 'written', date: '2026-10-27' }, { staff: 'กมล', level: 'final', date: '2025-01-01' }, { staff: 'อนันต์', level: 'verbal', date: '2026-12-01' }], '2026-12-25')
    expect(t).toContain('วิภา — 1 ฉบับ'); expect(t).toContain('26/10/2570'); expect(t).not.toContain('กมล'); expect(t).not.toContain('อนันต์')
    expect(warningsText([], '2026-12-25')).toContain('ไม่มี')
  })
})
import { warningLetterBody } from './hrDocs.js'
describe('warningLetterBody (v1.0.3093)', () => {
  it('escapes and shows until', () => {
    const h = warningLetterBody({ org: { name: 'บริษัท ทดสอบ' }, r: { staff: '<b>วิภา</b>', reason: 'มาสาย', levelLabel: 'ใบเตือนครั้งที่ 1', date: '2026-10-27', until: '2027-10-26' } })
    expect(h).toContain('&lt;b&gt;วิภา'); expect(h).toContain('26 ตุลาคม 2570'); expect(h).toContain('27 ตุลาคม 2569'); expect(h).toContain('119 (4)')
  })
})
import { resignAskSpec, resignedText, isLoanAsk, loansText, isHrDueAsk } from './hrAsk.js'
describe('HR questions (v1.0.3096)', () => {
  it('routes', () => {
    expect(parseOpsSpec('ใครลาออกเดือนนี้')?.kind).toBe('resigned')
    expect(parseOpsSpec('ปีนี้มีคนลาออกกี่คน')).toMatchObject({ kind: 'resigned', period: 'year' })
    expect(parseOpsSpec('ใครลาวันนี้')?.kind).toBe('leave')
    expect(resignAskSpec('ขอลาออก')).toBe(null)
    expect(parseOpsSpec('สัญญาใครใกล้หมด')?.kind).toBe('hrdue')
    expect(isHrDueAsk('ใครสัญญาจ้างจะหมดบ้าง')).toBe(true)
    for (const q of ['ใครค้างเงินกู้', 'ใครเบิกเงินล่วงหน้าบ้าง', 'มีใครยังค้างเงินเบิกอยู่บ้าง', 'เงินกู้พนักงานค้างเท่าไหร่']) expect(isLoanAsk(q), q).toBe(true)
    expect(isLoanAsk('ใครกู้ไฟแนนซ์ไม่ผ่าน')).toBe(false)
    expect(parseOpsSpec('ใครค้างเงินกู้')?.kind).toBe('loans')
  })
  it('texts', () => {
    const t = resignedText([{ name: 'สมศรี', dept: 'บัญชี', lastDay: '2026-12-20', exitType: 'resign' }, { name: 'เก่า', lastDay: '2026-01-02' }], '2026-12-25', 'month')
    expect(t).toContain('สมศรี (บัญชี) — วันสุดท้าย 20/12/2569 · ลาออกเอง'); expect(t).not.toContain('เก่า')
    const l = loansText([{ staff: 'วิภา', status: 'approved', amount: 3000, installments: 3, paidInstallments: 1 }, { staff: 'กมล', status: 'pending', amount: 500 }, { staff: 'จบ', status: 'approved', amount: 100, installments: 1, paidInstallments: 1 }])
    expect(l).toContain('วิภา — เหลือ ฿2,000 (งวด 1/3'); expect(l).toContain('กมล ขอ ฿500'); expect(l).not.toContain('จบ')
  })
})
import { dutyAsk, dutyAnswer } from './dutyAsk.js'
describe('year target + staff birthdays (v1.0.3097)', () => {
  it('asks', () => {
    expect(dutyAsk('เป้าปีหน้าเท่าไหร่')).toEqual({ m: 'ytarget', year: 'next' })
    expect(dutyAsk('เป้าปี 2590 กี่คัน')).toEqual({ m: 'ytarget', year: 2047 })
    expect(dutyAsk('เป้าปี 2560')).toBe(null)
    expect(dutyAsk('ปีหน้าต้องขายกี่คัน')).toEqual({ m: 'ytarget', year: 'next' })
    expect(dutyAsk('เป้าเดือนหน้า')?.m).toBe('target')
    expect(dutyAsk('พนักงานวันเกิดเดือนนี้')).toEqual({ m: 'bday', next: false })
    expect(dutyAsk('ใครในทีมวันเกิดเดือนหน้า')).toEqual({ m: 'bday', next: true })
    expect(dutyAsk('ลูกค้าวันเกิดเดือนนี้')).toBe(null)
    expect(parseOpsSpec('พนักงานวันเกิดเดือนนี้')?.kind).toBe('staffbday')
    expect(parseOpsSpec('เป้าปีหน้าเท่าไหร่')?.kind).toBe('duty')
  })
  it('answers', () => {
    const y = dutyAnswer({ m: 'ytarget', year: 'next' }, { sales_budgets: [{ year: 2027, units: [8, 8, 9, 9, 10, 10, 10, 10, 10, 11, 12, 13] }] }, '2026-12-25')
    expect(y.text).toContain('เป้าทั้งปี 2570: 120 คัน'); expect(y.text).toContain('Q4 36')
    expect(dutyAnswer({ m: 'ytarget', year: 'next' }, {}, '2026-12-25').text).toContain('ยังไม่ได้ตั้งเป้า')
    const b = dutyAnswer({ m: 'bday', next: false }, { staff: [{ firstName: 'วิภา', birthDate: '1995-12-25' }, { firstName: 'กมล', birthDate: '1990-12-03' }, { firstName: 'อดีต', birthDate: '1990-12-01', status: 'inactive' }, { firstName: 'ไม่มี' }] }, '2026-12-25')
    expect(b.text).toContain('2 คน'); expect(b.text.indexOf('กมล')).toBeLessThan(b.text.indexOf('วิภา')); expect(b.text).toContain('🎉 วันนี้'); expect(b.text).not.toContain('อดีต'); expect(b.text).toContain('ยังไม่ได้ใส่วันเกิด 1 คน')
  })
})
describe('tenure + nobookseller (v1.0.3098)', () => {
  it('asks', () => {
    expect(dutyAsk('ใครใกล้ครบปีทำงาน')).toEqual({ m: 'tenure', rank: false })
    expect(dutyAsk('อายุงานใครนานสุด')).toEqual({ m: 'tenure', rank: true })
    expect(dutyAsk('ลูกค้าครบรอบซื้อรถ')).toBe(null)
    expect(parseOpsSpec('ใครยังไม่ปิดการขายเดือนนี้')?.kind).toBe('nobookseller')
    expect(parseOpsSpec('ลูกค้าใครยังไม่ปิดการขาย')?.kind).not.toBe('nobookseller')
  })
  it('answers', () => {
    const st = { staff: [{ firstName: 'วิภา', startDate: '2026-01-10' }, { firstName: 'กมล', startDate: '2020-03-01' }, { firstName: 'ใหม่', startDate: '2026-11-01' }] }
    const a = dutyAnswer({ m: 'tenure', rank: false }, st, '2026-12-25')
    expect(a.text).toContain('วิภา — ครบ 1 ปี 10/01/2570 (เริ่มได้สิทธิ์ลาพักร้อน)'); expect(a.text).not.toContain('กมล'); expect(a.text).not.toContain('ใหม่')
    const r = dutyAnswer({ m: 'tenure', rank: true }, st, '2026-12-25')
    expect(r.text.indexOf('กมล — 6 ปี')).toBeGreaterThan(0); expect(r.text).toContain('ใหม่ — ยังไม่ครบปี')
  })
})
import { payrollAnswer } from './opsQuestions.js'
describe('payroll SSO/WHT focus (v1.0.3099)', () => {
  it('routes + answers', () => {
    expect(parseOpsSpec('ประกันสังคมเดือนนี้จ่ายเท่าไหร่')).toMatchObject({ kind: 'payroll', focus: 'sso' })
    expect(parseOpsSpec('ภาษีหัก ณ ที่จ่ายเดือนนี้เท่าไหร่')).toMatchObject({ kind: 'payroll', focus: 'tax' })
    expect(parseOpsSpec('ยอดภาษีเงินเดือนเดือนที่แล้ว')).toMatchObject({ kind: 'payroll', focus: 'tax', prev: true })
    expect(parseOpsSpec('ใครยังไม่ได้แจ้งเข้าประกันสังคม')?.focus).toBeUndefined()
    expect(parseOpsSpec('ประกันสังคมยื่นเมื่อไหร่')?.focus).toBeUndefined()
    const recs = [{ month: '2026-12', ssf: 750, deduction: 450, status: 'paid' }, { month: '2026-12', ssf: 875, deduction: 0, status: 'pending' }]
    const a = payrollAnswer(recs, { month: '2026-12', focus: 'sso' }).text
    expect(a).toMatch(/ลูกจ้าง ฿1,625 \+ นายจ้าง ฿1,625 = นำส่ง ฿3,250 · 2 คน/); expect(a).toContain('ยอดอาจเปลี่ยน')
    expect(payrollAnswer(recs, { month: '2026-12', focus: 'tax' }).text).toContain('(ภ.ง.ด.1): ฿450 · 1 คน')
  })
})
import { normalizeQuery } from './queryNormalize.js'
describe('SSO not read as car insurance (v1.0.3099)', () => {
  it('keeps question', () => { expect(normalizeQuery('ประกันสังคมเดือนนี้จ่ายเท่าไหร่')).toBe('ประกันสังคมเดือนนี้จ่ายเท่าไหร่') })
})
import { lateAnswer } from './opsQuestions.js'
describe('check-out question (v1.0.3100)', () => {
  it('routes + answers; former staff not counted', () => {
    expect(parseOpsSpec('ใครลงเวลาออกแล้ว')).toMatchObject({ kind: 'late', out: true })
    expect(parseOpsSpec('ใครยังไม่ลงเวลาออก')).toMatchObject({ kind: 'late', out: true })
    expect(parseOpsSpec('ใครยังไม่ลงเวลา')?.out).toBeUndefined()
    const rows = [{ staffId: 'a', staffName: 'วิภา', date: '2026-12-25', checkIn: '08:30', checkOut: '17:35' }, { staffId: 'b', staffName: 'กมล', date: '2026-12-25', checkIn: '08:40' }]
    const t = lateAnswer(rows, [], [], { today: '2026-12-25', out: true }).text
    expect(t).toContain('ออกแล้ว 1 คน — วิภา 17:35'); expect(t).toContain('ยังไม่ลงเวลาออก 1 คน — กมล')
    const n = lateAnswer([], [{ id: 'x', firstName: 'อดีต', status: 'inactive' }, { id: 'y', firstName: 'ปัจจุบัน' }], [], { today: '2026-12-25' }).text
    expect(n).toContain('ปัจจุบัน'); expect(n).not.toContain('อดีต')
  })
})
import { noBookSellerAnswer, isCollectQuestion } from './opsQuestions.js'
describe('owed down + seller no delivery (v1.0.3101)', () => {
  it('routes', () => {
    expect(isCollectQuestion('ลูกค้าค้างจ่ายเงินดาวน์')).toBe(true)
    expect(parseOpsSpec('เซลส์คนไหนยังไม่ได้ส่งมอบเลย')).toMatchObject({ kind: 'nobookseller', dlv: true })
    expect(parseOpsSpec('ลูกค้าคนไหนยังไม่ได้ส่งมอบ')?.dlv).toBeUndefined()
  })
  it('answers', () => {
    const bookings = [{ salesName: 'วิภา', status: 'ส่งมอบแล้ว', cutDate: '2026-12-10', bookingDate: '2026-11-01' }, { salesName: 'กมล', status: 'รอส่งมอบ', bookingDate: '2026-12-01' }]
    const t = noBookSellerAnswer({ bookings, customers: [], today: '2026-12-25', dlv: true }).text
    expect(t).toContain('ยังไม่ได้ส่งมอบ 1 คน'); expect(t).toContain('กมล — ใบจองค้างส่งมอบ 1 ใบ'); expect(t).toContain('ส่งมอบแล้ว: วิภา 1')
  })
})
describe('owed gifts + 1-year (v1.0.3102)', () => {
  it('routes', () => {
    expect(parseOpsSpec('ใครยังไม่ได้รับของแถม')?.kind).toBe('owed')
    expect(parseOpsSpec('ลูกค้าครบ 1 ปีหลังซื้อ')?.kind).toBe('anniv')
  })
})
describe('weekly off when no shift table (v1.0.3108)', () => {
  it('lists weeklyOff for that weekday', () => {
    const t = dutyAnswer({ m: 'shift', day: { add: 0 } }, { staff: [{ id: 'a', firstName: 'วิภา', weeklyOff: [5] }, { id: 'b', firstName: 'กมล', weeklyOff: [1] }, { id: 'c', firstName: 'อดีต', weeklyOff: [5], status: 'inactive' }], shift_schedules: [], leave_requests: [] }, '2026-12-25').text
    expect(t).toContain('หยุดประจำสัปดาห์: วิภา'); expect(t).not.toContain('กมล'); expect(t).not.toContain('อดีต')
  })
})
import { isMyLeaveQuestion } from './leaveNotice.js'
describe('my leave phrasing (v1.0.3109)', () => {
  it('matches', () => { for (const q of ['ฉันเหลือวันลาเท่าไหร่', 'ผมเหลือพักร้อนกี่วัน', 'หนูยังเหลือลาป่วยไหม']) expect(isMyLeaveQuestion(q), q).toBe(true); expect(isMyLeaveQuestion('ฉันเหลือลูกค้ากี่คน')).toBe(false) })
})
describe('my tenure (v1.0.3110)', () => {
  it('asks + answers', () => {
    expect(dutyAsk('ฉันทำงานมากี่ปี')).toEqual({ m: 'tenure', me: true })
    expect(dutyAsk('อายุงานของผม')).toEqual({ m: 'tenure', me: true })
    const t = dutyAnswer({ m: 'tenure', me: true }, { staff: [{ firstName: 'วิภา', startDate: '2024-03-01' }] }, '2026-12-25').text
    expect(t).toContain('คุณทำงานมา 2 ปี 9 เดือน (เริ่ม 01/03/2567)'); expect(t).toContain('ครบ 3 ปี 01/03/2570')
    expect(dutyAnswer({ m: 'tenure', me: true }, { staff: [] }, '2026-12-25').text).toContain('ยังไม่พบ')
  })
})
describe('my days off (v1.0.3111)', () => {
  it('asks + answers', () => {
    expect(dutyAsk('ฉันหยุดวันไหน')).toEqual({ m: 'myoff' })
    expect(dutyAsk('วันหยุดของผม')).toEqual({ m: 'myoff' })
    const t = dutyAnswer({ m: 'myoff' }, { staff: [{ firstName: 'วิภา', lastName: 'ทดสอบ', weeklyOff: [3, 0] }], leave_requests: [{ staff: 'วิภา ทดสอบ', status: 'approved', from: '2026-12-30', to: '2027-01-02' }, { staff: 'วิภา ทดสอบ', status: 'approved', from: '2026-11-01' }] }, '2026-12-25').text
    expect(t).toContain('วันอาทิตย์, วันพุธ'); expect(t).toContain('30/12/2569–02/01/2570'); expect(t).not.toContain('01/11/2569')
  })
})
import { officeAsk } from './officeAsk.js'
describe('booth count questions (v1.0.3113)', () => {
  it('routes to events', () => { for (const q of ['มีบูธกี่งาน', 'บูธปีใหม่มีกี่งาน', 'งานบูธเดือนนี้']) expect(officeAsk(q), q).toBe('events'); expect(officeAsk('ลีดจากบูธเดือนนี้กี่คน')).not.toBe('events') })
})
import { withPii } from './dutyAsk.js'
describe('birthdays from staff_pii (v1.0.3114)', () => {
  it('merges by id', () => { expect(withPii([{ id: 'a', firstName: 'วิภา' }, { id: 'b' }], [{ id: 'a', birthDate: '1995-12-25' }])[0].birthDate).toBe('1995-12-25') })
})
