import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3225', () => {
  it('เจ้าหนี้ → บิลค้างจ่าย ไม่ใช่ลูกหนี้', () => {
    for (const q of ['ยอดค้างจ่ายซัพพลายเออร์', 'เจ้าหนี้มีใครบ้าง', 'ยอดที่ต้องจ่ายซัพพลายเออร์'])
      expect(parseLineCommand(q), q).toMatchObject({ type: 'office', topic: 'bills' })
  })
  it('ยอดค่าไฟ → ค่าใช้จ่าย ไม่ใช่ยอดขาย', () => {
    expect(parseLineCommand('ยอดค่าไฟเดือนนี้')).toMatchObject({ type: 'ops', kind: 'expense' })
  })
  it('เงินเดือนของฉัน ไม่เปิดยอดรวมของทุกคน', () => {
    for (const q of ['เงินเดือนของฉันเท่าไหร่', 'ฉันได้เงินเดือนเท่าไหร่', 'สลิปของฉัน'])
      expect(parseOpsSpec(normalizeQuery(q)), q).toEqual({ kind: 'howto', what: 'myslip' })
    expect(parseOpsSpec(normalizeQuery('เงินเดือนรวมเดือนนี้'))).toMatchObject({ kind: 'payroll' })
  })
})
