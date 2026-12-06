import { describe, it, expect } from 'vitest'
import { isMyDayDoneQuestion, myDayDoneText } from './myDayDone.js'
import { parseLineCommand, toBangkokDate, normSalesName, formatThaiDate } from './daily-report.js'

describe('my day done (v1.0.2040)', () => {
  it('detects', () => {
    for (const t of ['สรุปวันนี้ของฉัน', 'วันนี้ฉันทำอะไรไปบ้าง', 'ผลงานวันนี้', 'วันนี้ทำไปเท่าไหร่']) expect(isMyDayDoneQuestion(t), t).toBe(true)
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
