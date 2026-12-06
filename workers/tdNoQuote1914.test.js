import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { lineOpsAnswer } from './lineOps.js'
import { parseOpsSpec, tdNoQuoteAnswer } from '../src/utils/opsQuestions.js'

describe('ทดลองขับแล้วยังไม่ออกใบเสนอ (v1.0.1914)', () => {
  it('routes in LAMI + LINE', () => {
    for (const q of ['ใครทดลองขับแล้วยังไม่ได้ออกใบเสนอ', 'ลูกค้าที่ลองขับแล้วยังไม่มีใบเสนอราคา', 'ทดลองขับแล้วยังไม่ได้ทำใบเสนอราคามีใครบ้าง']) {
      expect(parseOpsSpec(q)?.kind).toBe('tdnoquote')
      expect(parseLineCommand(q)).toMatchObject({ type: 'ops', kind: 'tdnoquote' })
    }
    expect(parseOpsSpec('ผลทดลองขับ วิภา สนใจมาก')?.kind).toBe('tdresultcmd')
    expect(parseOpsSpec('ลูกค้าคนไหนยังไม่ได้ทำใบเสนอราคา')?.kind).toBe('noquote')
  })
  it('answers with the same rule as 09:00', () => {
    const drives = [{ customerName: 'วิภา ทดสอบ', model: 'S07', date: '2026-12-05', result: 'interested', staff: 'เอ' }, { customerName: 'มานี', model: 'S05', date: '2026-12-04', result: 'maybe', staff: 'บี' }]
    const r = tdNoQuoteAnswer(drives, [{ customerName: 'มานี', createdDate: '2026-12-04' }], [], { today: '2026-12-06' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('• วิภา ทดสอบ (S07) · ขับ 05/12/2569 · สนใจมาก · เอ')
    expect(r.text).toContain('ออกใบเสนอ วิภา S07')
    const txt = lineOpsAnswer('tdnoquote', {}, { test_drives: drives, quotations: [], bookings: [], customers: [] }, '2026-12-06', (rec, who) => rec[who] === 'บี')
    expect(txt).toContain('มานี')
    expect(txt).not.toContain('วิภา')
  })
})

import { buildReport, tdNoQuoteLine } from './daily-report.js'
describe('18:00 tdNoQuoteLine (v1.0.1919)', () => {
  it('counts by seller', () => {
    const drives = [{ customerName: 'วิภา', model: 'S07', date: '2026-12-05', result: 'interested', staff: 'เอ' }, { customerName: 'มานี', date: '2026-12-04', result: 'maybe', staff: 'เอ' }, { customerName: 'ปิติ', date: '2026-12-04', result: 'maybe', staff: 'บี' }]
    expect(tdNoQuoteLine(drives, [], [], [], '2026-12-06')).toBe('  • 🧾 ทดลองขับแล้วสนใจ ยังไม่มีใบเสนอราคา: 3 ราย (เอ 2, บี 1)')
    expect(tdNoQuoteLine([], [], [], [], '2026-12-06')).toBe(null)
    const txt = buildReport({ bookings: [], customers: [], followups: [], testDrives: drives, quotes: [] }, { today: '2026-12-06', time: '18:00' })
    expect(txt).toContain('🧾 ทดลองขับแล้วสนใจ ยังไม่มีใบเสนอราคา: 3 ราย')
  })
})
