import { describe, it, expect } from 'vitest'
import { briefTarget, customerBrief, briefCommands } from './customerBrief.js'
import { parseLamiCommand } from './lamiCommands.js'

const today = '2026-11-11'
const iso = d => new Date(d + 'T05:00:00Z').toISOString()
const a = { id: 'a', firstName: 'สมชาย', lastName: 'รักไทย', stage: 'lead', temperature: 'hot', phone: '0811111111', interestedModel: 'S05', lastContactAt: iso('2026-11-01') }
const b = { id: 'b', firstName: 'มานี', stage: 'booked', bookingId: 'b1', phone: '' }
const cs = [a, b]

describe('briefTarget', () => {
  it('finds the customer asked about', () => {
    expect(briefTarget('สมชายถึงไหนแล้ว', cs)?.id).toBe('a')
    expect(briefTarget('สรุปมานี', cs)?.id).toBe('b')
    expect(briefTarget('สถานะสมชาย?', cs)?.id).toBe('a')
  })
  it('ignores commands and other questions', () => {
    for (const q of ['นัดสมชายพรุ่งนี้ 10 โมง', 'สมชาย hot', 'สรุปยอดขาย', 'สรุปวันนี้', 'ควรพูดกับสมชายยังไง', 'วิภาถึงไหนแล้ว', ''])
      expect(briefTarget(q, cs)).toBe(null)
    expect(parseLamiCommand('สมชายถึงไหนแล้ว', cs, today)).toEqual([])
  })
})

describe('customerBrief', () => {
  it('lead with overdue follow-up', () => {
    const txt = customerBrief({ customer: a, followups: [{ customerId: 'a', status: 'pending', dueDate: '2026-11-09', purpose: 'โทรตาม' }], today })
    expect(txt).toContain('สมชาย รักไทย — 🧲 Lead · 🔥 HOT · 🚗 S05')
    expect(txt).toContain('ติดต่อล่าสุด 01/11/2569 (10 วันก่อน)')
    expect(txt).toContain('นัดถัดไป 09/11/2569 — โทรตาม (เลยมา 2 วัน)')
    expect(txt).toContain('💡 นัดเลยกำหนดมา 2 วัน')
  })
  it('lead without follow-up', () => {
    const txt = customerBrief({ customer: a, today })
    expect(txt).toContain('⚠️ ยังไม่มีนัดติดตาม')
    expect(txt).toContain('เงียบมา 10 วันและไม่มีนัด')
  })
  it('booked customer waiting for delivery without a date', () => {
    const txt = customerBrief({ customer: b, booking: { id: 'b1', bookingNo: 'SKT1', status: 'รอส่งมอบ', bookingDate: '2026-11-01', brand: 'DEEPAL', model: 'S07' }, today })
    expect(txt).toContain('📝 ใบจอง SKT1: รอส่งมอบ')
    expect(txt).toContain('จองมา 10 วัน')
    expect(txt).toContain('ยังไม่ได้นัดวันส่งมอบ')
    expect(txt).not.toContain('ยังไม่มีนัดติดตาม')
  })
  it('lead quotation status (v1.0.1586)', () => {
    const sent = customerBrief({ customer: a, today, quotes: [{ status: 'sent', sentDate: '2026-11-08', vehicleLabel: 'DEEPAL S05', createdDate: '2026-11-08' }] })
    expect(sent).toContain('🧾 ใบเสนอราคา DEEPAL S05: ส่งแล้ว 08/11/2569 (3 วันก่อน) · รอลูกค้าตอบ')
    const none = customerBrief({ customer: a, today, quotes: [], drives: [{ phone: '0811111111', date: '2026-11-05', status: 'done' }] })
    expect(none).toContain('🧾 ยังไม่เคยทำใบเสนอราคา')
    expect(none).toContain('ทดลองขับแล้วแต่ยังไม่มีใบเสนอราคา')
    expect(customerBrief({ customer: a, today })).not.toContain('🧾')
  })
  it('hot lead with no quote gets a tip (v1.0.2498)', () => {
    const txt = customerBrief({ customer: { ...a, temperature: 'hot', firstName: 'วิภา', interestedModel: 'S07', stage: 'lead', isLost: false }, today, quotes: [] })
    expect(txt).toContain('ลูกค้า Hot แต่ยังไม่มีใบเสนอราคา')
    expect(txt).toContain('ออกใบเสนอ วิภา S07')
  })
  it('shows booking journey line under the booking (v1.0.1582)', () => {
    const txt = customerBrief({ customer: b, booking: { id: 'b1', status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01' }, today, journeyLine: '🧭 จอง 01/11 → ถัดไป: อนุมัติ' })
    expect(txt).toMatch(/📝 ใบจอง.*\n🧭 จอง 01\/11 → ถัดไป: อนุมัติ/)
  })
  it('flags an open booking past the risky age (v1.0.1460)', () => {
    const bk = { id: 'b1', status: 'รอรถ', bookingDate: '2026-09-01', model: 'S07' }
    expect(customerBrief({ customer: b, booking: bk, today, riskAge: 60 })).toContain('⚠️ เสี่ยงถอน: ใบจองค้างเกิน 60 วัน')
    expect(customerBrief({ customer: b, booking: bk, today, riskAge: 90 })).not.toContain('เสี่ยงถอน')
    expect(customerBrief({ customer: b, booking: { ...bk, status: 'ส่งมอบแล้ว' }, today, riskAge: 60 })).not.toContain('เสี่ยงถอน')
  })
  it('commands', () => {
    expect(briefCommands(a).map(c => c.kind)).toEqual(['tel', 'open'])
    expect(briefCommands(b).map(c => c.kind)).toEqual(['open'])
  })
})

describe('brief field questions (v1.0.1491)', () => {
  it('จองหรือยัง / นัดไว้วันไหน → brief', () => {
    const cs = [{ id: 'a', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111' }]
    expect(briefTarget('มานะจองหรือยัง', cs)?.id).toBe('a')
    expect(briefTarget('มานะนัดไว้วันไหน', cs)?.id).toBe('a')
    expect(briefTarget('ใครจองหรือยัง', cs)).toBeNull()
  })
})
describe('named car-arrival questions (v1.0.1604)', () => {
  it('routes to the one customer', () => {
    expect(briefTarget('รถของคุณสมชายมาหรือยัง', cs)?.id).toBe('a')
    expect(briefTarget('มานีได้รถเมื่อไหร่', cs)?.id).toBe('b')
    expect(briefTarget('รถของเรามาหรือยัง', cs)).toBeNull()
  })
})
describe('bookingNoIn (v1.0.1616)', () => {
  it('pulls a booking number out of the question', async () => {
    const { bookingNoIn } = await import('./customerBrief.js')
    expect(bookingNoIn('BK-1028 ถึงไหนแล้ว')).toBe('BK1028')
    expect(bookingNoIn('ใบจอง skt2605123 สถานะอะไร')).toBe('SKT2605123')
    expect(bookingNoIn('S07 เหลือกี่คัน')).toBe('')
    expect(bookingNoIn('สมชายถึงไหนแล้ว')).toBe('')
  })
})

describe('v1.0.1634 finance line in brief', () => {
  const c = { id: 'c1', firstName: 'ก', stage: 'booked' }
  it('shows finance company, status and dates', () => {
    const t = customerBrief({ customer: c, booking: { status: 'รอผลไฟแนนซ์', financeCo: 'KBANK', finStatus: 'ผ่าน', submitDate: '2026-11-01', approveDate: '2026-11-05' }, today: '2026-11-29' })
    expect(t).toContain('🏦 ไฟแนนซ์ KBANK · ✅ ผ่านแล้ว · ยื่น 01/11/2569 · อนุมัติ 05/11/2569')
  })
  it('cash and missing', () => {
    expect(customerBrief({ customer: c, booking: { status: 'ซื้อสดรอเบิกรถ', financeCo: 'ซื้อสด' }, today: '2026-11-29' })).toContain('💵 ซื้อสด')
    expect(customerBrief({ customer: c, booking: { status: 'รอรถ' }, today: '2026-11-29' })).not.toContain('🏦')
  })
})

describe('finance-status questions (v1.0.1649)', () => {
  it('routes sign/approve/submit questions to the brief', () => {
    expect(briefTarget('มานีเซ็นสัญญายัง', cs)?.id).toBe('b')
    expect(briefTarget('มานี อนุมัติยัง', cs)?.id).toBe('b')
    expect(briefTarget('มานียื่นไฟแนนซ์แล้วหรือยัง', cs)?.id).toBe('b')
  })
})

describe('customerBrief finance next step (v1.0.2137)', () => {
  it('approved app → book tip', async () => {
    const { customerBrief } = await import('./customerBrief.js')
    const t = customerBrief({ customer: { id: 'c1', firstName: 'วิภา', stage: 'pp' }, today: '2026-12-12', finApp: { status: 'approved', bank: 'KBank' } })
    expect(t).toContain('💡 ไฟแนนซ์ผ่านแล้ว → โทรนัดเซ็นใบจอง วิภา')
  })
})

// (v1.0.2476)
import { customerBrief as _cb } from './customerBrief.js'
describe('customer brief shows campaign end of open quote', () => {
  it('adds line and tip when ending soon', () => {
    const r = _cb({ customer: { id: 'c1', firstName: 'วิภา', stage: 'pp' }, quotes: [{ id: 'q', customerId: 'c1', status: 'sent', sentDate: '2026-12-20', createdDate: '2026-12-20', validUntil: '2027-01-19', promoUntil: '2026-12-31' }], today: '2026-12-28' })
    const txt = typeof r === 'string' ? r : JSON.stringify(r)
    expect(txt).toContain('🎯 แคมเปญในใบนี้ถึง')
  })
})

describe('rating in brief (v1.0.2598)', () => {
  it('shows score and low-score tip', () => {
    const r = customerBrief({ customer: { id: 'c1', firstName: 'วิภา' }, booking: { status: 'ส่งมอบแล้ว', rated: { score: 2, comment: 'รอนาน' } }, today: '2026-12-21' })
    const txt = typeof r === 'string' ? r : JSON.stringify(r)
    expect(txt).toContain('ให้คะแนนหลังรับรถ 2/5'); expect(txt).toContain('รอนาน'); expect(txt).toContain('คะแนนต่ำ')
  })
})
