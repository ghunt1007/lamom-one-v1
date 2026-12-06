import { describe, it, expect } from 'vitest'
import { isMyDayDoneQuestion, myDayDoneText } from '../src/utils/myDayDone.js'
import { parseLineCommand, toBangkokDate, normSalesName, formatThaiDate } from './daily-report.js'

describe('my day done (v1.0.2040)', () => {
  it('detects', () => {
    for (const t of ['สรุปวันนี้ของฉัน', 'วันนี้ฉันทำอะไรไปบ้าง', 'ผลงานวันนี้', 'วันนี้ทำไปเท่าไหร่']) expect(isMyDayDoneQuestion(t), t).toBe('today')
    expect(parseLineCommand('สรุปวันนี้ของฉัน').type).toBe('mydone')
    expect(parseLineCommand('สรุปงานวันนี้').type).toBe('tasks')
  })
  it('summarises only mine', () => {
    const today = '2026-12-07'
    const r = myDayDoneText({
      logs: [
        { type: 'call', note: 'สนใจ S07', createdBy: 'บี', createdAt: '2026-12-07T03:00:00Z', customerId: 'a' },
        { type: 'call', note: 'ไม่รับสาย (บันทึกผ่าน LINE)', createdBy: 'บี', createdAt: '2026-12-07T04:00:00Z', customerId: 'b' },
        { type: 'call', note: 'x', createdBy: 'เอ', createdAt: '2026-12-07T04:00:00Z', customerId: 'c' },
        { type: 'call', note: 'old', createdBy: 'บี', createdAt: '2026-12-05T04:00:00Z', customerId: 'd' },
      ],
      quotes: [{ createdDate: '2026-12-07', salesperson: 'บี' }],
      customers: [{ assignedTo: 'บี', createdAt: '2026-12-07T02:00:00Z' }],
      followups: [{ status: 'pending', salesperson: 'บี', dueDate: '2026-12-08' }, { status: 'pending', salesperson: 'บี', dueDate: '2026-12-01' }],
    }, { name: 'บี', today, toDate: toBangkokDate, norm: normSalesName, fmtDate: formatThaiDate })
    expect(r).toContain('โทร 2 สาย (ไม่รับ 1)')
    expect(r).toContain('ออกใบเสนอ 1 ใบ')
    expect(r).toContain('ยังไม่ติดต่อ 1')
    expect(r).toContain('พรุ่งนี้มีนัดโทร 1 ราย')
    expect(r).toContain('ค้างถึงวันนี้ 1')
  })
})

describe('week mode (v1.0.2053)', () => {
  it('detects week + reordered today', () => {
    for (const t of ['ผลงานสัปดาห์นี้ของฉัน', 'สรุปสัปดาห์นี้ของฉัน', 'สัปดาห์นี้ฉันทำอะไรไปบ้าง']) expect(isMyDayDoneQuestion(t), t).toBe('week')
    expect(isMyDayDoneQuestion('ฉันทำอะไรไปแล้วบ้างวันนี้')).toBe('today')
  })
  it('counts from Monday', () => {
    const o = { name: 'เอ', today: '2026-12-09', toDate: v => String(v || '').slice(0, 10), norm: x => String(x || '').trim(), fmtDate: d => d, from: '2026-12-07' }
    const logs = [{ type: 'call', createdBy: 'เอ', createdAt: '2026-12-07T03:00:00Z', customerId: 'a' }, { type: 'call', createdBy: 'เอ', createdAt: '2026-12-09T03:00:00Z', customerId: 'b' }, { type: 'call', createdBy: 'เอ', createdAt: '2026-12-06T03:00:00Z', customerId: 'c' }]
    const r = myDayDoneText({ logs }, o)
    expect(r).toContain('📊 สรุปสัปดาห์นี้ของ เอ (2026-12-07–2026-12-09)')
    expect(r).toContain('📞 โทร 2 สาย')
  })
})
