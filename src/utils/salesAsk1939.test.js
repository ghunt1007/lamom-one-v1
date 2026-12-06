import { describe, it, expect } from 'vitest'
import { parseOpsSpec, wakeAnswer, noFollowupAnswer } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('short sales questions (v1.0.1939)', () => {
  it('parse', () => {
    expect(parseOpsSpec('ลูกค้าเงียบ')).toMatchObject({ kind: 'stale', silent: true })
    expect(parseOpsSpec('ปลุกลีดเก่า')).toEqual({ kind: 'wake' })
    expect(parseOpsSpec('ลีดเก่าที่ควรทัก')).toEqual({ kind: 'wake' })
    expect(parseOpsSpec('ลูกค้าที่ยังไม่มีนัด')).toEqual({ kind: 'nofu' })
    expect(parseOpsSpec('ใครยังไม่มีนัดติดตาม')).toEqual({ kind: 'nofu' })
    expect(parseOpsSpec('ใครยังไม่ได้ทดลองขับ')).toMatchObject({ kind: 'notd' })
    for (const q of ['ลูกค้าเงียบ', 'ปลุกลีดเก่า', 'ลูกค้าที่ยังไม่มีนัด']) expect(parseLineCommand(q).type).toBe('ops')
  })
  it('answers', () => {
    const today = '2026-12-06'
    const cs = [
      { id: 'a', firstName: 'ก', stage: 'lead', temperature: 'hot', phone: '0811111111', lastContactAt: '2026-10-01' },
      { id: 'b', firstName: 'ข', stage: 'pp', phone: '0822222222', lastContactAt: '2026-12-01' },
      { id: 'c', firstName: 'ค', stage: 'pp', isLost: true },
    ]
    expect(wakeAnswer(cs, { today }).text).toContain('• ก · เงียบ 66 วัน · 📞 โทร')
    const r = noFollowupAnswer(cs, [{ customerId: 'b', status: 'pending' }], { today })
    expect(r.n).toBe(1)
    expect(r.text).toContain('• ก 🔥')
    expect(r.text).toContain('นัด ก พรุ่งนี้')
  })
})

describe('LAMI ตัดคำลงท้าย (v1.0.1964)', () => {
  it('td result note', () => {
    expect(parseOpsSpec('ผลทดลองขับ วิภา สนใจมากค่ะ')).toMatchObject({ kind: 'tdresultcmd', result: 'interested', note: '' })
    expect(parseOpsSpec('ใบเสนอ วิภา ยังคิดอยู่ครับ')).toMatchObject({ kind: 'quoteresultcmd', act: 'think' })
  })
})

describe('LAMI ใบเสนอ <ชื่อ> (v1.0.1953)', () => {
  it('name only → show', () => {
    expect(parseOpsSpec('ใบเสนอ วิภา')).toMatchObject({ kind: 'quoteresultcmd', act: 'show', q: 'วิภา' })
    expect(parseOpsSpec('ใบเสนอ ค้าง')?.kind).not.toBe('quoteresultcmd')
    expect(parseOpsSpec('ใบเสนอ ราคา')?.kind).not.toBe('quoteresultcmd')
  })
})

describe('LAMI ขอส่วนลด (v1.0.1965)', () => {
  it('parses', () => {
    expect(parseOpsSpec('ขอส่วนลด วิภา S07 3หมื่น ครับ')).toMatchObject({ kind: 'discreqcmd', customer: 'วิภา', modelText: 'S07', amount: 30000 })
  })
})
