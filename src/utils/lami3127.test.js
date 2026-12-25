// (v1.0.3127) เงินเดือนออกวันไหน · ใครทำงานวันอาทิตย์นี้ · โพสต์ที่ต้องลงวันนี้ (แผนคอนเทนต์) · ลูกค้าฉันที่ต้องโทรวันนี้
import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { paydayAnswer } from './payDue.js'
import { dutyAsk } from './dutyAsk.js'
import { normalizeQuery } from './queryNormalize.js'

describe('v1.0.3127', () => {
  it('payday', () => {
    expect(parseOpsSpec('เงินเดือนออกวันไหน')).toEqual({ kind: 'payday' })
    expect(parseOpsSpec('อีกกี่วันเงินเดือนออก')).toEqual({ kind: 'payday' })
    expect(parseOpsSpec('เงินเดือนเดือนนี้รวมเท่าไหร่')?.kind).toBe('payroll')
    expect(paydayAnswer('last', '2026-12-25').text).toContain('31/12/2569 (อีก 6 วัน)')
    expect(paydayAnswer(25, '2026-12-26').text).toContain('25/01/2570')
    expect(paydayAnswer(25, '2026-12-25').text).toContain('(วันนี้)')
  })
  it('shift on a weekday / content plan', () => {
    expect(dutyAsk('ใครทำงานวันอาทิตย์นี้')).toEqual({ m: 'shift', day: { wd: 0 } })
    expect(dutyAsk('อาทิตย์นี้ใครเข้าเวร')).toEqual({ m: 'shift', day: { week: 1 } })
    expect(dutyAsk('โพสต์ที่ต้องลงวันนี้')).toEqual({ m: 'post', day: { add: 0 } })
  })
  it('my customers to call today', () => {
    expect(normalizeQuery('ลูกค้าฉันที่ต้องโทรวันนี้')).toBe('วันนี้ควรโทรหาใคร')
  })
})
