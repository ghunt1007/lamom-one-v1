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
