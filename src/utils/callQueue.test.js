import { describe, it, expect } from 'vitest'
import { buildCallQueue, custName } from './callQueue.js'

const cs = [
  { id: 'a', firstName: 'ทดสอบ', lastName: 'หนึ่ง', phone: '081-000-0001' },
  { id: 'b', name: 'ทดสอบสอง', phone: '0810000002' },
  { id: 'c', firstName: 'ไม่มีเบอร์', phone: '' },
]

describe('buildCallQueue', () => {
  it('keeps page order, removes duplicates (first section wins) and customers without phone', () => {
    const q = buildCallQueue([{ cid: 'b', why: 'ลีดใหม่' }, { cid: 'a', why: 'ไม่ได้ติดตาม' }, { cid: 'b', why: 'Hot' }, { cid: 'c' }, { cid: 'zz' }], cs)
    expect(q.map(x => x.c.id)).toEqual(['b', 'a'])
    expect(q[0].why).toBe('ลีดใหม่')
  })
  it('handles empty input', () => {
    expect(buildCallQueue(null, cs)).toEqual([])
    expect(buildCallQueue([{ cid: 'a' }], null)).toEqual([])
  })
  it('names customers', () => {
    expect(custName(cs[0])).toBe('ทดสอบ หนึ่ง')
    expect(custName(cs[1])).toBe('ทดสอบสอง')
    expect(custName({})).toBe('ลูกค้า')
  })
})

import { callTalk } from './callQueue.js'
describe('callTalk (v1.0.2197)', () => {
  it('shows journey, next talk point and real sales signals', () => {
    const c = { id: 'a', firstName: 'ทดสอบ', phone: '0810000001', stage: 'prospect', lastContactAt: '2026-12-01' }
    const t = callTalk(c, { quotes: [{ customerId: 'a', status: 'sent' }], testDrives: [{ customerId: 'a', status: 'done' }], finApps: [], tradeIns: [] })
    expect(t.journey).toContain('✓ลองขับ')
    expect(t.next.label).toBe('ไฟแนนซ์')
    expect(t.next.talk).toContain('ไฟแนนซ์')
    expect(t.signals).toContain('🚗 ทดลองขับแล้ว')
  })
  it('returns null without context', () => {
    expect(callTalk({ id: 'a' }, null)).toBe(null)
  })
})

import { lastContactLine } from './callQueue.js'
describe('lastContactLine (v1.0.2202)', () => {
  it('shows the newest contact note with date and who', () => {
    const t = lastContactLine([
      { type: 'call', note: 'ไม่รับสาย', createdAt: '2026-12-01T03:00:00Z', createdBy: 'บี' },
      { type: 'line', note: 'ส่งโปรแล้ว', createdAt: '2026-12-05T03:00:00Z', createdBy: 'เอ' },
      { type: 'call', note: '', createdAt: '2026-12-09T03:00:00Z' },
    ], { dmy: v => String(v).slice(0, 10) })
    expect(t).toBe('🕘 ครั้งก่อน 💬 ส่งโปรแล้ว · 2026-12-05 (เอ)')
    expect(lastContactLine([])).toBe('')
  })
})

import { noAnswerStreak } from './callQueue.js'
describe('noAnswerStreak (v1.0.2204)', () => {
  it('counts consecutive no-answer calls from the newest', () => {
    const L = (note, day, type = 'call') => ({ type, note, createdAt: `2026-12-${day}T03:00:00Z` })
    expect(noAnswerStreak([L('ไม่รับสาย', '03'), L('ไม่รับสาย', '05'), L('คุยแล้ว สนใจ', '01'), L('ไม่รับสาย', '04')])).toBe(3)
    expect(noAnswerStreak([L('ไม่รับสาย', '03'), L('ส่งรูป', '05', 'line')])).toBe(0)
    expect(noAnswerStreak([])).toBe(0)
  })
})

import { queueSummary } from './callQueue.js'
describe('queueSummary (v1.0.2206)', () => {
  it('counts outcomes and lists each call', () => {
    const s = queueSummary([{ name: 'เอ', log: 'คุยแล้ว สนใจ — นัดเสาร์' }, { name: 'บี', log: 'ไม่รับสาย' }, { name: 'ซี', log: 'ไม่รับสาย' }])
    expect(s.head).toBe('😊 สนใจ 1 · 📵 ไม่รับ 2')
    expect(s.text.split('\n')[0]).toBe('📞 สรุปโทร 3 สาย — 😊 สนใจ 1 · 📵 ไม่รับ 2')
    expect(s.text).toContain('1. เอ: คุยแล้ว สนใจ — นัดเสาร์')
  })
})

import { orderByDone } from './callQueue.js'
describe('orderByDone (v1.0.2210)', () => {
  const q = ['a', 'b', 'c'].map(id => ({ c: { id } }))
  it('moves already-handled people to the end', () => {
    const r = orderByDone(q, new Set(['a']))
    expect(r.queue.map(e => e.c.id)).toEqual(['b', 'c', 'a'])
    expect(r.done).toBe(1)
  })
  it('keeps order when everyone or no one was handled', () => {
    expect(orderByDone(q, new Set(['a', 'b', 'c'])).queue.map(e => e.c.id)).toEqual(['a', 'b', 'c'])
    expect(orderByDone(q, new Set(['a', 'b', 'c'])).done).toBe(0)
    expect(orderByDone(q, new Set()).done).toBe(0)
  })
})

import { bestTimeLine } from './callQueue.js'
describe('bestTimeLine (v1.0.2211)', () => {
  it('finds the 2-hour window when the customer picks up (Bangkok time)', () => {
    const L = (iso, note = 'คุยแล้ว สนใจ') => ({ type: 'call', note, createdAt: iso })
    // 10:30Z = 17:30 ไทย · 09:40Z = 16:40 ไทย
    expect(bestTimeLine([L('2026-12-01T10:30:00Z'), L('2026-12-03T09:40:00Z'), L('2026-12-04T02:00:00Z'), L('2026-12-05T03:00:00Z', 'ไม่รับสาย')])).toBe('⏰ มักรับสายช่วง 16:00–18:00 (คุยได้ 2 จาก 3 สาย)')
  })
  it('needs at least 2 answered calls in one window', () => {
    expect(bestTimeLine([{ type: 'call', note: 'คุยแล้ว', createdAt: '2026-12-01T10:30:00Z' }])).toBe('')
    expect(bestTimeLine([{ type: 'call', note: 'คุยแล้ว', createdAt: '2026-12-01' }, { type: 'call', note: 'คุยแล้ว', createdAt: '2026-12-02' }])).toBe('')
  })
})
