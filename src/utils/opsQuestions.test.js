import { describe, it, expect } from 'vitest'
import { parseOpsSpec, testDriveAnswer, showroomAnswer, lineWaitingAnswer, complaintAnswer, newCustomerAnswer, annivAnswer, opsFollowUps, deliveryAnswer, incomeMissingAnswer, lostAnswer, serviceAnswer, unassignedAnswer, reminderAnswer, overdueAnswer, insuranceAnswer, warrantyAnswer, walkinAnswer } from './opsQuestions.js'

const T = '2026-11-12'

describe('parseOpsSpec', () => {
  it('routes common daily questions', () => {
    expect(parseOpsSpec('นัดทดลองขับวันนี้มีใครบ้าง')).toEqual({ kind: 'testdrive', day: 'today' })
    expect(parseOpsSpec('นัดทดลองขับพรุ่งนี้มีใครบ้าง')).toEqual({ kind: 'testdrive', day: 'tomorrow' })
    expect(parseOpsSpec('พรุ่งนี้มีใครนัดเข้าโชว์รูม')).toEqual({ kind: 'showroom', day: 'tomorrow' })
    expect(parseOpsSpec('มีลูกค้าทัก LINE รอตอบไหม').kind).toBe('line')
    expect(parseOpsSpec('ลูกค้าร้องเรียนค้างอยู่ไหม').kind).toBe('complaint')
    expect(parseOpsSpec('ลูกค้าใหม่เดือนนี้กี่คน')).toEqual({ kind: 'newcust', period: 'month' })
    expect(parseOpsSpec('ลีดใหม่สัปดาห์นี้กี่คน')).toEqual({ kind: 'newcust', period: 'week' })
    expect(parseOpsSpec('ใครเกิดวันนี้')).toEqual({ kind: 'anniv', range: 0 })
    expect(parseOpsSpec('ใครครบรอบซื้อรถเดือนนี้')).toEqual({ kind: 'anniv', range: 30 })
  })
  it('leaves commands and unrelated questions alone', () => {
    expect(parseOpsSpec('นัดทดลองขับสมชายพรุ่งนี้ 10 โมง')).toBeNull()
    expect(parseOpsSpec('ลูกค้าใหม่วันนี้มีใครบ้าง')).toBeNull()
    expect(parseOpsSpec('ราคา S07 เท่าไหร่')).toBeNull()
  })
})

describe('answers', () => {
  it('lists today and tomorrow test drives by time', () => {
    const rows = [
      { customerName: 'บี', date: T, time: '14:00', model: 'S07', staff: 'เอ', status: 'scheduled' },
      { customerName: 'เอ', date: T, time: '09:30', status: 'confirmed' },
      { customerName: 'ซี', date: T, status: 'done' },
      { customerName: 'ดี', date: '2026-11-13', status: 'scheduled' },
      { customerName: 'อี', date: T, status: 'scheduled', deleted: true },
    ]
    const r = testDriveAnswer(rows, { today: T })
    expect(r.n).toBe(2)
    expect(r.text.indexOf('09:30 เอ')).toBeLessThan(r.text.indexOf('14:00 บี'))
    expect(testDriveAnswer(rows, { today: T, day: 'tomorrow' }).text).toContain('ดี')
    expect(testDriveAnswer([], { today: T }).text).toContain('ไม่มีนัดทดลองขับ')
  })
  it('lists showroom appointments', () => {
    const r = showroomAnswer([{ custName: 'สมชาย', date: T, time: '10:00', salesperson: 'เอ' }], { today: T })
    expect(r.text).toContain('10:00 สมชาย')
  })
  it('lists LINE chats waiting for a reply', () => {
    const r = lineWaitingAnswer([
      { platform: 'line', unread: true, lastDirection: 'in', userId: 'U1', lastText: 'สนใจ S07' },
      { platform: 'line', unread: false, lastDirection: 'in', userId: 'U2' },
      { platform: 'line', unread: true, lastDirection: 'out', userId: 'U3' },
    ], [{ id: 'c1', firstName: 'มานี', lineUserId: 'U1', assignedTo: 'เอ' }])
    expect(r.n).toBe(1)
    expect(r.text).toContain('มานี: "สนใจ S07"')
    expect(lineWaitingAnswer([], []).text).toContain('ไม่มี')
  })
  it('lists open complaints, critical first, flags unassigned', () => {
    const r = complaintAnswer([
      { custName: 'ก', subject: 'แอร์ไม่เย็น', status: 'open', openDate: '2026-11-10' },
      { custName: 'ข', subject: 'รถช้า', status: 'escalated', priority: 'critical', openDate: '2026-11-11', assignedTo: 'บี' },
      { custName: 'ค', status: 'closed' },
    ], { today: T })
    expect(r.n).toBe(2)
    expect(r.text).toContain('ยังไม่มีผู้รับผิดชอบ 1')
    expect(r.text.indexOf('🔴 ข')).toBeLessThan(r.text.indexOf('ก —'))
    expect(r.text).toContain('ค้าง 2 วัน')
  })
  it('counts new customers this month by source label', () => {
    const r = newCustomerAnswer([
      { createdAt: '2026-11-02T03:00:00Z', source: 'facebook', temperature: 'hot' },
      { createdAt: '2026-11-10T03:00:00Z', source: 'facebook', bookingId: 'b1' },
      { createdAt: '2026-11-11T03:00:00Z', source: 'walk-in' },
      { createdAt: '2026-10-30T03:00:00Z', source: 'walk-in' },
    ], { today: T, sourceLabel: { facebook: 'Facebook', 'walk-in': 'Walk-in' } })
    expect(r.n).toBe(3)
    expect(r.text).toContain('Hot 1 · 📝 จองแล้ว 1')
    expect(r.text).toContain('• Facebook 2 คน')
    expect(newCustomerAnswer([{ createdAt: '2026-10-30T03:00:00Z' }], { today: T, period: 'prevmonth' }).n).toBe(1)
  })
  it('explains birthdays are not stored and shows purchase anniversaries', () => {
    const b = [{ customerName: 'สมใจ', model: 'S05', status: 'ส่งมอบแล้ว', deliveryDate: '2025-11-12' }, { customerName: 'ใหม่', status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-01' }]
    const r = annivAnswer(b, { today: T, asked: 'ใครเกิดวันนี้' })
    expect(r.text).toContain('ระบบยังไม่ได้เก็บวันเกิด')
    expect(r.text).toContain('สมใจ · S05 · ครบ 1 ปี')
    expect(annivAnswer(b, { today: T, range: 30 }).n).toBe(1)
  })
  it('suggests follow-ups', () => {
    expect(opsFollowUps({ kind: 'testdrive', day: 'today' })[0]).toBe('นัดทดลองขับพรุ่งนี้มีใครบ้าง')
  })
})

describe('deliveries and missing income', () => {
  it('routes delivery, income and source questions', () => {
    expect(parseOpsSpec('มีนัดส่งมอบพรุ่งนี้ไหม')).toEqual({ kind: 'delivery', day: 'tomorrow' })
    expect(parseOpsSpec('นัดส่งมอบสัปดาห์นี้มีใครบ้าง')).toEqual({ kind: 'delivery', day: 'week' })
    expect(parseOpsSpec('ยอดส่งมอบเดือนนี้')).toBeNull()
    expect(parseOpsSpec('ใครยังไม่กรอกรายได้')).toEqual({ kind: 'income' })
    expect(parseOpsSpec('ลูกค้ามาจากช่องทางไหนมากสุด')).toEqual({ kind: 'newcust', period: 'month' })
  })
  it('lists deliveries in range, skips delivered and cancelled', () => {
    const b = [
      { customerName: 'ก', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-11-13', salesName: 'เอ' },
      { customerName: 'ข', status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-13' },
      { customerName: 'ค', status: 'ถอนจอง', deliveryDate: '2026-11-13' },
      { customerName: 'ง', status: 'รอรถ', deliveryDate: '2026-11-16' },
    ]
    expect(deliveryAnswer(b, { today: T, day: 'tomorrow' }).n).toBe(1)
    expect(deliveryAnswer(b, { today: T, day: 'week' }).n).toBe(2)
    expect(deliveryAnswer(b, { today: T }).text).toContain('ไม่มีนัดส่งมอบ')
  })
  it('groups delivered-without-income by salesperson for this month', () => {
    const r = incomeMissingAnswer([
      { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-03', salesName: 'เอ' },
      { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-05', salesName: 'เอ' },
      { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-05', salesName: 'บี', totalIncome: 5000 },
      { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-10-05', salesName: 'บี' },
    ], { today: T })
    expect(r.n).toBe(2)
    expect(r.text).toContain('• เอ — 2 คัน')
  })
})

describe('lost deals', () => {
  it('summarises this month lost deals by reason and seller', () => {
    expect(parseOpsSpec('เดือนนี้เสียดีลไปกี่ราย เพราะอะไร')).toEqual({ kind: 'lost', prev: false })
    const r = lostAnswer([
      { isLost: true, lostAt: '2026-11-05T03:00:00Z', lostReason: 'ราคา แพงไป', assignedTo: 'เอ' },
      { isLost: true, lostAt: '2026-11-06T03:00:00Z', lostReason: 'ซื้อคู่แข่ง', assignedTo: 'บี' },
      { isLost: true, lostAt: '2026-10-06T03:00:00Z', lostReason: 'ราคา', assignedTo: 'บี' },
    ], { today: T })
    expect(r.n).toBe(2)
    expect(r.text).toContain('• ราคา 1 ราย')
    expect(r.text).toContain('👤 รายเซลส์')
    expect(lostAnswer([], { today: T }).text).toContain('ยังไม่มี')
  })
})

describe('service + unassigned (v1.0.1082)', () => {
  it('parses service and unassigned questions', () => {
    expect(parseOpsSpec('รถเข้าศูนย์วันนี้กี่คัน')).toEqual({ kind: 'service', day: 'today' })
    expect(parseOpsSpec('งานซ่อมค้างอยู่กี่งาน').kind).toBe('service')
    expect(parseOpsSpec('ค่าซ่อมเท่าไหร่')).toBeNull()
    expect(parseOpsSpec('ลูกค้าที่ยังไม่มีผู้ดูแลมีใครบ้าง')).toEqual({ kind: 'unassigned' })
  })
  it('serviceAnswer lists today appointments and open jobs by status', () => {
    const r = serviceAnswer([{ date: T, time: '09:00', custName: 'ก', status: 'scheduled' }, { date: T, custName: 'ข', status: 'cancelled' }],
      [{ status: 'waiting_parts', custName: 'ค', createdAt: '2026-11-01' }, { status: 'delivered', custName: 'ง' }, { status: 'inprogress', custName: 'จ', createdAt: T }], { today: T })
    expect(r.text).toContain('นัดเข้าศูนย์วันนี้')
    expect(r.text).toContain('— 1 คัน')
    expect(r.text).toContain('งานซ่อมที่ยังไม่ส่งคืน 2 งาน')
    expect(r.text).toContain('📦 รออะไหล่ 1 งาน')
    expect(r.text).toContain('ค้างนานเกิน 3 วัน 1 งาน')
    expect(serviceAnswer([], [], { today: T }).text).toContain('ไม่มีงานซ่อมค้าง')
  })
  it('unassignedAnswer skips lost and assigned customers', () => {
    const r = unassignedAnswer([{ firstName: 'A', createdAt: T }, { firstName: 'B', assignedTo: 'x' }, { firstName: 'C', isLost: true }])
    expect(r.n).toBe(1)
    expect(r.text).toContain('• A')
    expect(unassignedAnswer([{ assignedTo: 'x' }]).n).toBe(0)
  })
})

describe('reminder + overdue (v1.0.1086)', () => {
  it('parses', () => {
    expect(parseOpsSpec('เตือนเข้าศูนย์เดือนนี้มีใครบ้าง')).toEqual({ kind: 'reminder', range: 30 })
    expect(parseOpsSpec('งานที่เลยกำหนดมีอะไรบ้าง')).toEqual({ kind: 'overdue' })
    expect(parseOpsSpec('ค่างวดเลยกำหนดผ่อน')).toBeNull()
  })
  it('reminderAnswer lists unbooked reminders due soon or recently late', () => {
    const r = reminderAnswer([{ customer: 'ก', dueDate: '2026-11-20' }, { customer: 'ข', dueDate: '2026-11-01', contacted: true }, { customer: 'ค', dueDate: '2026-11-15', booked: true }, { customer: 'ง', dueDate: '2027-03-01' }], { today: T })
    expect(r.n).toBe(2)
    expect(r.text).toContain('เลยกำหนดแล้ว 1')
    expect(r.text).toContain('✅ ติดต่อแล้ว')
  })
  it('overdueAnswer counts only overdue items', () => {
    const r = overdueAnswer([{ kind: 'task', title: 'โทรหา A', date: '2026-11-10', overdue: true }, { kind: 'task', title: 'B', date: '2026-11-13' }], { today: T, labels: { task: { icon: '✅', label: 'งาน' } } })
    expect(r.n).toBe(1)
    expect(r.text).toContain('เลย 2 วัน')
    expect(overdueAnswer([], { today: T }).text).toContain('ไม่มีงานที่เลยกำหนด')
  })
})

describe('insurance + warranty (v1.0.1087)', () => {
  it('parses', () => {
    expect(parseOpsSpec('ลูกค้าที่ประกันจะหมดเดือนนี้')).toEqual({ kind: 'insurance', range: 30 })
    expect(parseOpsSpec('รับประกันรถคันไหนใกล้หมด').kind).toBe('warranty')
    expect(parseOpsSpec('เคลมประกันค้างกี่เรื่อง')).toEqual({ kind: 'claim' })
  })
  it('insuranceAnswer: due soon + recently expired, renewed ปีก่อนใกล้หมดรอบใหม่ก็นับ (v1.0.2942)', () => {
    const r = insuranceAnswer([{ customerName: 'ก', expiryDate: '2026-11-20' }, { customerName: 'ข', expiryDate: '2026-11-02' }, { customerName: 'ค', expiryDate: '2026-11-25', status: 'renewed' }, { customerName: 'ง', expiryDate: '2027-05-01' }], { today: T })
    expect(r.n).toBe(3)
    expect(r.text).toContain('หมดไป 10 วัน')
    expect(r.text).toContain('อีก 8 วัน')
  })
  it('warrantyAnswer only future within range', () => {
    const r = warrantyAnswer([{ customerName: 'A', endDate: '2026-12-01' }, { customerName: 'B', endDate: '2026-10-01' }], { today: T })
    expect(r.n).toBe(1)
  })
})

describe('walk-in (v1.0.1087)', () => {
  it('counts today and groups outcomes', () => {
    expect(parseOpsSpec('วันนี้มีลูกค้า walk in กี่คน')).toEqual({ kind: 'walkin', day: 'today' })
    const r = walkinAnswer([{ name: 'A', visitTime: '2026-11-12T03:00:00Z', outcome: 'book', interest: 'hot' }, { name: 'B', visitTime: '2026-11-12T05:00:00Z', outcome: 'leave' }, { name: 'C', visitTime: '2026-11-10T05:00:00Z' }], { today: T })
    expect(r.n).toBe(2)
    expect(r.text).toContain('Hot 1')
    expect(r.text).toContain('📝 จอง 1')
    expect(walkinAnswer([], { today: T, day: 'week' }).text).toContain('ในรอบ 7 วัน')
  })
})

import { qrLeadsAnswer } from './opsQuestions.js'
describe('v1.0.1204 LAMI: leads from our QR/links', () => {
  it('parses QR lead questions, not "make me a QR"', () => {
    expect(parseOpsSpec('ลีดจาก QR เดือนนี้กี่คน')).toEqual({ kind: 'qrleads', period: 'month' })
    expect(parseOpsSpec('วันนี้มีใครสแกน QR บ้าง')).toEqual({ kind: 'qrleads', period: 'today' })
    expect(parseOpsSpec('ลูกค้าจากนามบัตรสัปดาห์นี้กี่คน')).toEqual({ kind: 'qrleads', period: 'week' })
    expect(parseOpsSpec('ขอ QR ของฉันหน่อย')?.kind).not.toBe('qrleads')
    expect(parseOpsSpec('ใครทักกลับมาบ้าง')).toEqual({ kind: 'back', days: 7 })
    expect(parseOpsSpec('วันนี้มีลูกค้าเดิมติดต่อมาอีกครั้งไหม')).toEqual({ kind: 'back', days: 1 })
    expect(parseOpsSpec('ลูกค้าเก่าที่กรอกฟอร์มเดือนนี้')).toEqual({ kind: 'back', days: 30 })
  })
  it('counts per entry point with names', () => {
    const customers = [
      { firstName: 'เอ', createdAt: '2026-11-16T03:00:00Z', eventId: 'e', eventName: 'บูธเซ็นทรัล', autoLead: true, assignedTo: 'นภา' },
      { firstName: 'บี', createdAt: '2026-11-10T03:00:00Z', utmSource: 'walk-in', utmMedium: 'namecard', autoLead: true, bookingId: 'b1' },
      { firstName: 'ซี', createdAt: '2026-11-10T03:00:00Z', source: 'facebook' },
      { firstName: 'ดี', createdAt: '2026-10-10T03:00:00Z', eventId: 'e', autoLead: true },
    ]
    const r = qrLeadsAnswer(customers, { today: '2026-11-16', period: 'month' })
    expect(r.n).toBe(2)
    expect(r.text).toContain('🎪 QR บูธ 1'); expect(r.text).toContain('📇 QR นามบัตรเซลส์ 1')
    expect(r.text).toContain('📝 จองแล้ว 1 · 📞 ยังไม่ได้ติดต่อ 2'); expect(r.text).toContain('• เอ · 🎪 บูธเซ็นทรัล · 👤 นภา')
    expect(qrLeadsAnswer(customers, { today: '2026-11-16', period: 'today' }).n).toBe(1)
    expect(qrLeadsAnswer([], { today: '2026-11-16' }).text).toContain('ยังไม่มี')
  })
})

describe('backAnswer (v1.0.1210)', () => {
  it('lists re-enquiries, not-called-back first', async () => {
    const { backAnswer } = await import('./opsQuestions.js')
    const ts = iso => ({ toMillis: () => Date.parse(iso), toDate: () => new Date(iso) })
    const r = backAnswer([
      { id: 'a', firstName: 'โทรแล้ว', reEnquiredAt: ts('2026-11-15T03:00:00Z'), lastContactAt: ts('2026-11-15T05:00:00Z') },
      { id: 'b', firstName: 'รออยู่', reEnquiredAt: ts('2026-11-14T03:00:00Z'), reEnquiredModel: 'Seal', assignedTo: 'เอ' },
      { id: 'c', firstName: 'นานแล้ว', reEnquiredAt: ts('2026-10-01T03:00:00Z') },
    ], { today: '2026-11-16', days: 7 })
    expect(r.n).toBe(2)
    expect(r.text).toContain('ยังไม่มีใครโทรกลับ 1')
    expect(r.text.indexOf('รออยู่')).toBeLessThan(r.text.indexOf('โทรแล้ว'))
    expect(r.text).toContain('Seal')
    expect(r.text).not.toContain('นานแล้ว')
    expect(backAnswer([], { today: '2026-11-16', days: 1 }).text).toContain('ยังไม่มี')
  })
})

describe('dlvfc (delivery forecast) parsing', () => {
  it('routes forecast-style delivery questions', async () => {
    const { parseOpsSpec } = await import('./opsQuestions.js')
    for (const q of ['เดือนนี้จะส่งมอบได้กี่คัน', 'คาดการณ์ส่งมอบเดือนนี้', 'ส่งมอบทันเป้าไหม', 'เดือนนี้น่าจะตัดตัวเลขได้กี่คัน'])
      expect(parseOpsSpec(q)?.kind, q).toBe('dlvfc')
    for (const q of ['ใครจะส่งมอบเดือนนี้', 'เมื่อวานส่งมอบกี่คัน', 'คาดการณ์สั่งรถเดือนหน้า'])
      expect(parseOpsSpec(q)?.kind, q).not.toBe('dlvfc')
  })
})

describe('sboard (booking status) questions (v1.0.1395)', () => {
  const B = [
    { id: '1', status: 'ผ่านไฟแนนซ์รอเบิก', bookingDate: '2026-11-01', custName: 'สมชาย', model: 'S07', salesName: 'กมล' },
    { id: '2', status: 'ซื้อสดรอเบิกรถ', bookingDate: '2026-11-10', custName: 'สมหญิง', model: 'L07', salesName: 'บี' },
    { id: '3', status: 'ได้รถแล้วรอสั่งแต่ง', bookingDate: '2026-11-05', custName: 'มานี', model: 'S05', salesName: 'กมล' },
    { id: '4', status: 'ส่งมอบแล้ว', bookingDate: '2026-10-01', cutDate: '2026-11-02' },
  ]
  it('parses status/group/summary questions without stealing delivery appointments', async () => {
    const { parseOpsSpec } = await import('./opsQuestions.js')
    expect(parseOpsSpec('ใบจองค้างกี่ใบ')).toEqual({ kind: 'sboard' })
    expect(parseOpsSpec('รอเบิกรถกี่คัน')).toEqual({ kind: 'sboard', group: 'release' })
    expect(parseOpsSpec('ได้รถแล้วรอสั่งแต่งกี่คัน')).toEqual({ kind: 'sboard', status: 'ได้รถแล้วรอสั่งแต่ง' })
    expect(parseOpsSpec('รอส่งมอบกี่คัน')).toEqual({ kind: 'sboard', status: 'รอส่งมอบ' })
    expect(parseOpsSpec('นัดส่งมอบวันนี้มีใคร')?.kind).toBe('delivery')
    expect(parseOpsSpec('เดือนนี้จะส่งมอบได้กี่คัน')?.kind).toBe('dlvfc')
    expect(parseOpsSpec('รอเบิกอะไหล่กี่ชิ้น')?.kind).not.toBe('sboard')
  })
  it('answers by status, group and summary', async () => {
    const { sboardAnswer } = await import('./opsQuestions.js')
    const T = '2026-11-20'
    const a = sboardAnswer(B, { today: T, status: 'ได้รถแล้วรอสั่งแต่ง' })
    expect(a.n).toBe(1); expect(a.text).toContain('มานี'); expect(a.text).toContain('15 วัน')
    const g = sboardAnswer(B, { today: T, group: 'release' })
    expect(g.n).toBe(2); expect(g.text).toContain('สมชาย'); expect(g.text).toContain('สมหญิง')
    const s = sboardAnswer(B, { today: T })
    expect(s.n).toBe(3); expect(s.text).toContain('ใบจองที่ค้างตอนนี้ 3 ใบ')
    expect(sboardAnswer(B, { today: T, status: 'ยอดจองคงค้าง' }).n).toBe(0)
    expect(sboardAnswer(B, { today: T, group: 'release', mine: b => b.salesName === 'กมล' }).n).toBe(1)
  })
})

describe('dlvfc extra phrasings (v1.0.1412)', () => {
  it('routes swing/what-if questions to dlvfc', () => {
    for (const q of ['เดือนนี้จะได้กี่คัน', 'ใบไหนลุ้นส่งทันเดือนนี้', 'ถ้าเร่งได้จะได้กี่คัน']) expect(parseOpsSpec(q)?.kind, q).toBe('dlvfc')
    expect(parseOpsSpec('เดือนหน้าลุ้นส่งทันกี่คัน')?.kind).not.toBe('dlvfc')
  })
})

describe('v1.0.1622 routes', () => {
  it('team-seller no-booking and tomorrow attendance', () => {
    expect(parseOpsSpec('ทีมขายใครยังไม่มีจองเดือนนี้')?.kind).toBe('nobookseller')
    expect(parseOpsSpec('พรุ่งนี้ใครเข้างานบ้าง')).toEqual({ kind: 'leave', day: 'tomorrow' })
    expect(parseOpsSpec('พรุ่งนี้ลูกค้าใครเข้ามาบ้าง')?.kind).not.toBe('leave')
  })
})

describe('v1.0.1628 newcust source period', () => {
  it('keeps today/yesterday when asking where leads came from', () => {
    expect(parseOpsSpec('ลูกค้าใหม่วันนี้มาจากไหน')?.period).toBe('today')
    expect(parseOpsSpec('ลีดเมื่อวานมาจากช่องทางไหน')?.period).toBe('yesterday')
    expect(parseOpsSpec('ลีดเดือนนี้มาจากไหน')?.period).toBe('month')
  })
})

import { apptDayAnswer } from './opsQuestions.js'
describe('v1.0.1630 seller appointments by name', () => {
  it('parses named and own asks', () => {
    expect(parseOpsSpec('วิภามีนัดอะไรพรุ่งนี้')).toEqual({ kind: 'apptday', day: 'tomorrow', who: 'วิภา' })
    expect(parseOpsSpec('พรุ่งนี้วิภามีนัดอะไร')?.who).toBe('วิภา')
    expect(parseOpsSpec('ฉันมีนัดอะไรพรุ่งนี้')).toEqual({ kind: 'apptday', day: 'tomorrow' })
    expect(parseOpsSpec('ใครมีนัดพรุ่งนี้')?.who).toBeUndefined()
  })
  it('header names the seller', () => {
    const t = apptDayAnswer([], [{ date: '2026-11-29', time: '10:00', customerName: 'ก', staff: 'วิภา' }], { today: '2026-11-29', seller: 'วิภา' }).text
    expect(t).toContain('· 👤 วิภา — 1 นัด')
  })
})

describe('v1.0.1636 delivered-this-month and LINE chats phrasing', () => {
  it('routes', () => {
    expect(parseOpsSpec('ใครส่งมอบรถเดือนนี้บ้าง')).toEqual({ kind: 'delivered', period: 'month' })
    expect(parseOpsSpec('คนที่ทักไลน์มาวันนี้')?.kind).toBe('line')
    expect(parseOpsSpec('ใครทักไลน์มาบ้าง')?.kind).toBe('line')
  })
})

describe('v1.0.1638 red plate expiry', () => {
  it('routes to plate list', () => { expect(parseOpsSpec('ป้ายแดงหมดอายุ')).toEqual({ kind: 'plate' }) })
})

import { annivAnswer as annivAnswer2652 } from './opsQuestions.js'
describe('v1.0.2652 birthdays in anniv answer', () => {
  it('lists real birthdays when customers have birthDate', () => {
    const cs = [{ id: 'c1', firstName: 'มานี', lastName: 'ใจดี', birthDate: '1990-12-22', assignedTo: 'วิภา' }, { id: 'c2', firstName: 'ปิติ', birthDate: '1985-03-01' }]
    const r = annivAnswer2652([], { today: '2026-12-22', asked: 'ใครเกิดวันนี้', customers: cs })
    expect(r.text).toContain('🎂 วันเกิดลูกค้า')
    expect(r.text).toContain('มานี ใจดี · อายุ 36 ปี')
    expect(r.text).not.toContain('ระบบยังไม่ได้เก็บวันเกิด')
    expect(r.n).toBe(1)
    expect(annivAnswer2652([], { today: '2026-12-22', asked: 'ใครเกิดวันนี้', customers: [] }).text).toContain('ระบบยังไม่ได้เก็บวันเกิด')
  })
})
