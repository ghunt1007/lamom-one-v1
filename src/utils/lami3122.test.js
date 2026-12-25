// (v1.0.3122) ใครยังไม่ได้อัปเดตลูกค้าวันนี้ · ทีมยังไม่มีใครโทร = บอกชื่อ · นัดทดลองขับที่เลยวันแล้ว
import { describe, it, expect } from 'vitest'
import { parseOpsSpec, callsAnswer } from './opsQuestions.js'
import { custAskLine } from './custAsk.js'

describe('v1.0.3122', () => {
  it('not-updated question = team calls', () => {
    expect(parseOpsSpec('ใครยังไม่ได้อัปเดตลูกค้าวันนี้')).toEqual({ kind: 'calls', day: 'today', team: true })
  })
  it('no calls at all lists the sellers', () => {
    const r = callsAnswer([], { today: '2026-12-25', team: true, staff: ['วิภา', 'สมชาย'] })
    expect(r.text).toContain('ยังไม่มีบันทึกโทร: วิภา, สมชาย')
    expect(callsAnswer([], { today: '2026-12-25' }).text).not.toContain('😶')
  })
  it('past scheduled test drive is not shown as upcoming', () => {
    const t = custAskLine('td', { drives: [{ status: 'scheduled', date: '2026-11-29', model: 'S07' }], today: '2026-12-25' })
    expect(t).toContain('เลยวันแล้ว')
    expect(custAskLine('td', { drives: [{ status: 'scheduled', date: '2026-12-29', model: 'S07' }], today: '2026-12-25' })).toContain('🚗 นัดไว้ S07')
  })
})

import { parseRankPick, rankPick } from './carPick.js'
describe('EV range without a model', () => {
  it('lists every model we sell, longest first', () => {
    const sp = parseRankPick('รถไฟฟ้าวิ่งได้กี่กิโล')
    expect(sp).toMatchObject({ by: 'range', list: true, all: false })
    const V = Array.from({ length: 8 }, (_, i) => ({ brand: 'Deepal', model: 'M' + i, price: 900000, range: 400 + i * 10, fuel: 'BEV' }))
    const t = rankPick(sp, V, { dealerRank: () => 0 }).text
    expect(t).toContain('8. ')
    expect(t).toMatch(/^🏁 วิ่งได้ไกลสุด[\s\S]*1\. .*M7/)
    expect(parseRankPick('S07 วิ่งได้กี่กิโล')).toBe(null)
  })
})
