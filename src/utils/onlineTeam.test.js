import { describe, it, expect } from 'vitest'
import { isOnlineLead, unassignedOnline, planDistribute, waitingFirstContact, memberStats, bySource, waitText, onlineSummary, loadOf } from './onlineTeam.js'

const NOW = Date.parse('2026-12-29T10:00:00Z')
const iso = minsAgo => new Date(NOW - minsAgo * 60000).toISOString()
const C = [
  { id: 'a', source: 'Facebook', createdAt: iso(30) },
  { id: 'b', source: 'เพจ', createdAt: iso(300) },
  { id: 'c', source: 'walk-in', createdAt: iso(10) },
  { id: 'd', source: 'line', assignedTo: 'คุณแอน', createdAt: iso(90), stage: 'lead' },
  { id: 'e', source: 'tiktok', assignedTo: 'แอน', createdAt: iso(2000), firstContactAt: iso(1990), stage: 'booking' },
  { id: 'f', source: 'website', assignedTo: 'บี', createdAt: iso(500), firstContactAt: iso(300), stage: 'delivered' },
  { id: 'g', source: 'facebook', isLost: true, createdAt: iso(5) },
  { id: 'h', source: 'other', sourceAccountId: 'acc1', createdAt: iso(1) },
]

describe('online team', () => {
  it('detects online leads', () => {
    expect(C.filter(isOnlineLead).map(c => c.id)).toEqual(['a', 'b', 'd', 'e', 'f', 'g', 'h'])
  })
  it('unassigned oldest first, skips lost and walk-in', () => {
    expect(unassignedOnline(C).map(c => c.id)).toEqual(['b', 'a', 'h'])
  })
  it('round-robin by open load', () => {
    expect([...loadOf(['แอน', 'บี'], C).values()]).toEqual([2, 0])
    const plan = planDistribute(unassignedOnline(C), ['แอน', 'บี', 'ซี'], C)
    expect(plan.map(p => p.to)).toEqual(['บี', 'ซี', 'บี'])
    expect(planDistribute([C[0]], [], C)).toEqual([])
  })
  it('waiting for first contact', () => {
    const w = waitingFirstContact(C, ['แอน', 'บี'], NOW)
    expect(w.map(x => [x.c.id, x.mins])).toEqual([['d', 90]])
    expect(waitText(90)).toBe('1 ชม.'); expect(waitText(5)).toBe('5 นาที'); expect(waitText(3000)).toBe('2 วัน')
  })
  it('member stats in month', () => {
    const st = memberStats(['แอน', 'บี'], C, '2026-12', NOW)
    expect(st.find(r => r.name === 'แอน')).toMatchObject({ leads: 2, contacted: 1, fast: 1, none: 1, booked: 1, avgMins: 10 })
    expect(st.find(r => r.name === 'บี')).toMatchObject({ leads: 1, fast: 0, avgMins: 200, sold: 1, closeRate: 100 })
  })
  it('by source + summary', () => {
    const s = bySource(C, '2026-12')
    expect(s[0]).toMatchObject({ key: 'facebook', leads: 3 })
    const sum = onlineSummary(C, ['แอน', 'บี'], '2026-12', NOW)
    expect(sum).toMatchObject({ leads: 7, booked: 2, sold: 1, unassigned: 3, waiting: 1 })
  })
})

import { onlineDayLines } from './onlineTeam.js'
describe('18:00 lines', () => {
  it('online + freelance today', () => {
    const now = Date.parse('2026-12-29T11:00:00Z')
    const rows = [
      { firstName: 'ก', source: 'facebook', createdAt: '2026-12-29T09:00:00Z' },
      { firstName: 'ข', source: 'line', assignedTo: 'แอน', createdAt: '2026-12-29T08:00:00Z' },
      { firstName: 'ค', source: 'tiktok', assignedTo: 'บี', createdAt: '2026-12-29T07:00:00Z', firstContactAt: '2026-12-29T07:30:00Z' },
      { firstName: 'ง', source: 'referral', referralCode: 'F1', createdAt: '2026-12-29T07:00:00Z' },
    ]
    expect(onlineDayLines(rows, ['แอน', 'บี'], '2026-12-29', now, ['f1'])).toEqual([
      '  • 💻 ลีดออนไลน์วันนี้ 3 ราย · มีคนดูแล 2 · โทรแล้ว 1 (ใน 1 ชม. 1) · ⚠️ ยังไม่มีคนดูแล 1',
      '    ⏰ ยังไม่โทร: ข (แอน)',
      '  • 🧑‍💼 ลูกค้าจากฟรีแลนซ์วันนี้ 1 ราย',
    ])
    expect(onlineDayLines([], [], '2026-12-29', now, [])).toEqual([])
  })
})

describe('v1.0.3420 นัดเข้าโชว์รูมต่อคน', async () => {
  const { memberStats } = await import('./onlineTeam.js')
  it('นับนัดและมาจริง จับด้วยรหัสลูกค้าหรือเบอร์', () => {
    const cs = [
      { id: 'a', source: 'facebook', assignedTo: 'วิภา', phone: '0811111111', createdAt: '2026-12-05T03:00:00Z' },
      { id: 'b', source: 'tiktok', assignedTo: 'วิภา', phone: '0822222222', createdAt: '2026-12-06T03:00:00Z' },
      { id: 'c', source: 'line', assignedTo: 'วิภา', phone: '0833333333', createdAt: '2026-12-07T03:00:00Z' },
    ]
    const appts = [{ customerId: 'a', status: 'arrived' }, { phone: '+66 82-222-2222', status: 'scheduled' }, { phone: '0833333333', status: 'cancelled' }]
    const [r] = memberStats(['วิภา'], cs, '2026-12', Date.parse('2026-12-30T00:00:00Z'), { appts })
    expect([r.appt, r.came]).toEqual([2, 1])
    expect(memberStats(['วิภา'], cs, '2026-12', 0)[0].appt).toBe(0)
  })
})

describe('v1.0.3422 แชตรอตอบ', async () => {
  const { chatWaiting } = await import('./onlineTeam.js')
  it('นับแชตรอตอบ แยกผู้ดูแล', () => {
    const now = Date.parse('2026-12-30T03:00:00Z')
    const c = chatWaiting([
      { id: 1, name: 'เอ', lastDirection: 'in', lastAt: '2026-12-30T02:00:00Z' },
      { id: 2, name: 'บี', lastDirection: 'in', owner: 'คุณวิภา', lastAt: '2026-12-30T02:50:00Z' },
      { id: 3, name: 'ซี', lastDirection: 'out', lastAt: '2026-12-30T02:50:00Z' },
      { id: 4, name: 'ดี', lastDirection: 'out', needsHuman: true, owner: 'วิภา', lastAt: '2026-12-30T02:55:00Z' },
    ], now)
    expect([c.total, c.unowned, c.oldest, c.countOf('วิภา')]).toEqual([3, 1, 60, 2])
  })
})
describe('v1.0.3422 แชตเก่าเกิน 3 วันไม่นับ', async () => {
  const { chatWaiting } = await import('./onlineTeam.js')
  it('ตัดแชตเก่า', () => {
    expect(chatWaiting([{ id: 1, lastDirection: 'in', lastAt: '2026-12-20T00:00:00Z' }], Date.parse('2026-12-30T00:00:00Z')).total).toBe(0)
  })
})
