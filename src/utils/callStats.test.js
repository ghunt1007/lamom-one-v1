import { describe, it, expect } from 'vitest'
import { callStats, callStatsLine, isMyLog } from './callStats.js'

describe('callStats (v1.0.2199)', () => {
  const logs = [
    { type: 'call', note: 'คุยแล้ว สนใจ — นัดเสาร์' },
    { type: 'call', note: 'ไม่รับสาย' },
    { type: 'call', note: 'ขอคิดดูก่อน' },
    { type: 'note', note: 'อื่นๆ' },
    { type: 'call', note: 'ไม่สนใจ', deleted: true },
  ]
  it('counts real call results', () => {
    expect(callStats(logs)).toEqual({ total: 3, talked: 2, interested: 1, noAnswer: 1 })
    expect(callStatsLine(callStats(logs))).toBe('📊 วันนี้โทรแล้ว 3 สาย · คุยได้ 2 · สนใจ 1 · ไม่รับ 1')
    expect(callStatsLine(callStats([]))).toBe('')
  })
  it('matches my logs by name/email', () => {
    expect(isMyLog({ createdBy: 'สมชาย ใจดี' }, { displayName: 'สมชาย  ใจดี' })).toBe(true)
    expect(isMyLog({ createdBy: 'a@b.co' }, { displayName: 'x', email: 'A@b.co' })).toBe(true)
    expect(isMyLog({ createdBy: '' }, { displayName: '' })).toBe(false)
  })
})

import { isCallStatsQuestion, callStatsAnswer } from './callStats.js'
describe('LAMI call stats question (v1.0.2200)', () => {
  it('detects questions', () => {
    for (const q of ['วันนี้โทรไปกี่สาย', 'โทรกี่สายแล้ว', 'ผลโทรวันนี้', 'วันนี้ผมโทรได้กี่คน', 'สรุปการโทร']) expect(isCallStatsQuestion(q), q).toBe(true)
    for (const q of ['โทรหาวิภา', 'เบอร์โทรวิภา', 'วันนี้มีนัดอะไร']) expect(isCallStatsQuestion(q), q).toBe(false)
  })
  it('answers', () => {
    expect(callStatsAnswer({ total: 4, talked: 3, interested: 1, noAnswer: 1 })).toContain('ติดต่อได้ 75%')
    expect(callStatsAnswer({ total: 0 })).toContain('ยังไม่มี')
  })
})

import { isCallWhoQuestion } from './callStats.js'
describe('isCallWhoQuestion (v1.0.2208)', () => {
  it('detects who-to-call questions', () => {
    for (const q of ['วันนี้ต้องโทรใคร', 'ต้องโทรหาใครบ้าง', 'โทรใครก่อนดี', 'เริ่มโทร', 'คิวโทร']) expect(isCallWhoQuestion(q), q).toBe(true)
    for (const q of ['โทรหาวิภา', 'วันนี้โทรไปกี่สาย', 'ใครโทรมา']) expect(isCallWhoQuestion(q), q).toBe(false)
  })
})
