import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3224', () => {
  it('ไฟแนนซ์ผ่านแล้วยังไม่ออกรถ → รายการรอเบิก', () => {
    for (const q of ['อนุมัติแล้วยังไม่ออกรถ', 'ลูกค้าที่ไฟแนนซ์ผ่านแล้วยังไม่ออกรถ', 'ไฟแนนซ์ผ่านแล้วรอรถ'])
      expect(parseOpsSpec(normalizeQuery(q)), q).toEqual({ kind: 'sboard', status: 'ผ่านไฟแนนซ์รอเบิก' })
  })
  it('ลูกค้าวันนี้ · walk-in · สิ่งที่ต้องทำ', () => {
    expect(parseOpsSpec(normalizeQuery('ลูกค้าวันนี้มีกี่คน'))).toEqual({ kind: 'newcust', period: 'today' })
    expect(parseLineCommand('มีใครมาโชว์รูมวันนี้')).toMatchObject({ type: 'ops', kind: 'walkin', spec: { day: 'today' } })
    expect(parseLineCommand('walk in วันนี้')).toMatchObject({ type: 'ops', kind: 'walkin' })
    expect(parseLineCommand('สิ่งที่ต้องทำวันนี้')).toMatchObject({ type: 'tasks' })
  })
  it('บันทึกลูกค้า walk-in ยังทำงานเดิม', () => {
    expect(parseLineCommand('walk in มาลี 0812345678 สนใจ S05').type).toBe('addlead')
  })
})
