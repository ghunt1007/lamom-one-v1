import { describe, it, expect } from 'vitest'
import { LINE_OPS, lineOpsAnswer } from './lineOps.js'
import { LINE_HELP_TEXT, parseLineCommand } from './daily-report.js'

describe('LINE_OPS', () => {
  it('every kind answers on empty and on sample data without throwing', () => {
    const today = '2026-11-30'
    const raw = {
      bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', salesName: 'A', custName: 'มานะ', bookingDate: '2025-11-30', cutDate: '2025-12-05', actualDeliveryDate: '2025-12-05', model: 'S07' }, { id: 'b2', status: 'ถอนจอง', salesName: 'A', custName: 'ปิติ', bookingDate: '2026-11-02', cancelDate: '2026-11-10' }],
      customers: [{ id: 'c1', firstName: 'ชูใจ', assignedTo: 'A', createdAt: '2026-11-20', stage: 'hot', source: 'walkin' }, { id: 'c2', firstName: 'วีระ', createdAt: '2026-11-01' }],
      test_drives: [], walk_ins: [], trade_ins: [], insurance_renewals: [], vehicles: [], vehicle_orders: [],
    }
    for (const kind of Object.keys(LINE_OPS)) {
      expect(() => lineOpsAnswer(kind, {}, {}, today, () => true), kind).not.toThrow()
      const t = lineOpsAnswer(kind, {}, raw, today, () => true, 'ใครครบรอบซื้อรถเดือนนี้')
      expect(t === null || typeof t === 'string', kind).toBe(true)
    }
  })
  it('filters to the seller', () => {
    const raw = { customers: [{ id: 'c1', firstName: 'ชูใจ', assignedTo: 'A', createdAt: '2026-11-29' }, { id: 'c2', firstName: 'วีระ', assignedTo: 'B', createdAt: '2026-11-29' }] }
    const t = lineOpsAnswer('newcust', { period: 'month' }, raw, '2026-11-30', (r, who) => r[who] === 'A')
    expect(t).toContain('ลูกค้าใหม่เดือนนี้ 1 คน')
  })
  it('apptday filters to the named seller and counts follow-ups (v1.0.1664)', () => {
    const raw = {
      appointments: [{ id: 'a1', date: '2026-12-01', time: '10:00', salesperson: 'วิภา', firstName: 'ชูใจ' }, { id: 'a2', date: '2026-12-01', time: '11:00', salesperson: 'สมชาย', firstName: 'วีระ' }],
      test_drives: [], customers: [{ id: 'c1', assignedTo: 'วิภา' }], followups: [{ id: 'f1', customerId: 'c1', status: 'pending', dueDate: '2026-12-01' }],
    }
    const t = lineOpsAnswer('apptday', { day: 'tomorrow', who: 'วิภา' }, raw, '2026-11-30', () => true, 'วิภามีนัดอะไรพรุ่งนี้')
    expect(t).toContain('วิภา'); expect(t).toContain('1 นัด'); expect(t).not.toContain('วีระ'); expect(t).toContain('อีก 1 ราย')
  })
  it('every quoted example in the LINE help gets an answer, not silence (v1.0.1667)', () => {
    const qs = [...LINE_HELP_TEXT.matchAll(/"([^"]+)"/g)].map(m => m[1])
    expect(qs.length).toBeGreaterThan(8)
    for (const q of qs) expect(parseLineCommand(q).type, q).not.toBe('none')
    for (const q of ['กำไรเดือนนี้', 'ค่าใช้จ่ายเดือนนี้', 'เงินเดือนรวมเดือนนี้', 'ค่าการตลาดเดือนนี้', 'ใบจองที่ข้อมูลไม่ครบ']) expect(parseLineCommand(q).type, q).toBe('ops')
  })
})

describe('LINE registration status (v1.0.1683)', () => {
  it('parses questions without registering a fake name, and lists who is missing', async () => {
    const { parseLineCommand, lineRegsText } = await import('./daily-report.js')
    expect(parseLineCommand('ลงทะเบียนครบยัง')).toEqual({ type: 'lineregs' })
    expect(parseLineCommand('ใครยังไม่ลงทะเบียน')).toEqual({ type: 'lineregs' })
    expect(parseLineCommand('ลงทะเบียน สมชาย')).toEqual({ type: 'register', name: 'สมชาย' })
    const t = lineRegsText([{ name: 'สมชาย' }], [{ salesName: 'สมชาย', bookingDate: '2026-11-01' }, { assignedTo: 'วิภา', createdAt: '2026-11-20' }, { salesName: 'เก่า', bookingDate: '2025-01-01' }], '2026-11-30')
    expect(t).toContain('ลงทะเบียน LINE รับงาน 9 โมงแล้ว 1 คน: สมชาย')
    expect(t).toContain('ยังไม่ลงทะเบียน 1 คน'); expect(t).toContain('วิภา'); expect(t).not.toContain('เก่า')
    expect(lineRegsText([{ name: 'สมชาย' }], [{ salesName: 'สมชาย', bookingDate: '2026-11-01' }], '2026-11-30')).toContain('ลงทะเบียนครบแล้ว')
  })
})

describe('LINE help per role (v1.0.1684)', () => {
  it('sellers do not see the owner section', async () => {
    const { lineHelpFor, LINE_HELP_TEXT } = await import('./daily-report.js')
    expect(lineHelpFor(true)).toBe(LINE_HELP_TEXT)
    const s = lineHelpFor(false)
    expect(s).not.toContain('👑'); expect(s).not.toContain('กำไรเดือนนี้'); expect(s).toContain('ลงทะเบียน ชื่อเซลส์'); expect(s).toContain('💬')
  })
})

describe('appPageLine (v1.0.1685)', () => {
  it('adds an app link only with an https origin', async () => {
    const { appPageLine } = await import('./daily-report.js')
    expect(appPageLine({ ALLOWED_ORIGIN: 'https://lamom-one.pages.dev/' }, '/analytics/seller-deliveries')).toBe('\n\n📱 ดูแยกปี/เดือนในแอป: https://lamom-one.pages.dev/analytics/seller-deliveries')
    expect(appPageLine({}, '/x')).toBe('')
  })
})

describe('LINE warranty (v1.0.1687)', () => {
  it('lists factory warranties ending soon; sellers see only their own cars', async () => {
    const { lineOpsAnswer } = await import('./lineOps.js')
    const raw = {
      bookings: [
        { id: 'b1', status: 'ส่งมอบแล้ว', salesName: 'สมชาย', custName: 'ลูกค้า ก', brand: 'BYD', model: 'Seal', actualDeliveryDate: '2023-12-10' },
        { id: 'b2', status: 'ส่งมอบแล้ว', salesName: 'วิภา', custName: 'ลูกค้า ข', model: 'Dolphin', actualDeliveryDate: '2023-12-20' },
        { id: 'b3', status: 'จอง', salesName: 'สมชาย', custName: 'ลูกค้า ค', actualDeliveryDate: '2023-12-11' },
      ],
      vehicle_warranties: [{ id: 'w1', sourceBookingId: 'b2', customerName: 'ลูกค้า ข', endDate: '2026-12-25', status: 'active' }],
    }
    expect(lineOpsAnswer('warranty', { range: 30 }, raw, '2026-11-30', () => true)).toContain('อีก 1 คันยังไม่รู้วันหมด') // ยังไม่ตั้งเงื่อนไขยี่ห้อ = ไม่เดา 3 ปี
    raw.service_settings = [{ id: 'warranty_terms', brands: [{ brand: 'byd', years: 3, km: 100000 }] }]
    const all = lineOpsAnswer('warranty', { range: 30 }, raw, '2026-11-30', () => true)
    expect(all).toContain('2 คัน'); expect(all).toContain('ลูกค้า ก'); expect(all).toContain('10/12/2569'); expect(all).not.toContain('ลูกค้า ค')
    const mine = lineOpsAnswer('warranty', { range: 30 }, raw, '2026-11-30', (r, who) => r[who] === 'สมชาย')
    expect(mine).toContain('1 คัน'); expect(mine).not.toContain('ลูกค้า ข')
  })
})

describe('LINE mylink (v1.0.1688)', () => {
  it('returns the seller lead-form link only for a single exact user match', async () => {
    const { myLinkLineText, parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ขอ QR ของฉันหน่อย')).toEqual({ type: 'mylink' })
    const users = [{ id: 'u1', displayName: 'สมชาย' }, { id: 'u2', displayName: 'วิภา', active: false }, { id: 'u3', displayName: 'มานี' }, { id: 'u4', displayName: 'มานี' }]
    const ok = myLinkLineText('สมชาย', users)
    expect(ok).toContain('lead.html?s=u1'); expect(ok).toContain('สมชาย'); expect(ok).not.toContain('📋')
    expect(myLinkLineText('วิภา', users)).toContain('ไม่พบผู้ใช้')
    expect(myLinkLineText('มานี', users)).toContain('มากกว่า 1 คน')
  })
})

describe('LINE metachat (v1.0.1689)', () => {
  it('answers honestly that FB/IG chats are not stored', async () => {
    const { lineOpsAnswer } = await import('./lineOps.js')
    expect(lineOpsAnswer('metachat', {}, {}, '2026-11-30', () => true)).toContain('Facebook/IG')
  })
})

describe('LINE hotlist + aliases (v1.0.1691)', () => {
  it('lists HOT not-booked customers, quietest first; seller sees own', async () => {
    const { lineOpsAnswer } = await import('./lineOps.js')
    const raw = { customers: [
      { id: 'c1', firstName: 'ก', temperature: 'hot', assignedTo: 'สมชาย', lastContactAt: '2026-11-25' },
      { id: 'c2', firstName: 'ข', temperature: 'hot', assignedTo: 'วิภา', lastContactAt: '2026-11-10' },
      { id: 'c3', firstName: 'ค', temperature: 'hot', assignedTo: 'สมชาย', bookingId: 'b1' },
      { id: 'c4', firstName: 'ง', temperature: 'warm', assignedTo: 'สมชาย' },
    ] }
    const all = lineOpsAnswer('hotlist', {}, raw, '2026-11-30', () => true)
    expect(all).toContain('2 คน'); expect(all.indexOf('• ข')).toBeLessThan(all.indexOf('• ก')); expect(all).toContain('20 วันก่อน')
    const mine = lineOpsAnswer('hotlist', {}, raw, '2026-11-30', (r, who) => r[who] === 'สมชาย')
    expect(mine).toContain('1 คน'); expect(mine).not.toContain('• ข')
  })
  it('parses seller commission/booking questions', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ค่าคอมของวิภา')).toMatchObject({ type: 'sellerbrief', who: 'วิภา' })
    expect(parseLineCommand('วิภาได้ค่าคอมเท่าไหร่')).toMatchObject({ type: 'sellerbrief', who: 'วิภา' })
    expect(parseLineCommand('ค่าคอมของฉัน')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('ใครยังไม่ได้ป้าย')).toEqual({ type: 'plate' })
    expect(parseLineCommand('ลูกค้ายังไม่ได้รับรถ')).toEqual({ type: 'deliveries' })
  })
})
