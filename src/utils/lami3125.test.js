// (v1.0.3125) ภาพรวมร้านวันนี้ = ประชุมเช้า · ใครเบิกเงินยังไม่เคลียร์ = ใบเบิกรออนุมัติ
import { describe, it, expect } from 'vitest'
import { commandSpec } from './commandCenter.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3125', () => {
  it('owner overview phrasing', () => {
    for (const q of ['ภาพรวมร้านวันนี้', 'วันนี้ร้านเป็นไง', 'สรุปให้เจ้าของ', 'ปัญหาที่ต้องรู้วันนี้']) expect(commandSpec(q)).toEqual({ kind: 'cchuddle' })
    expect(commandSpec('สรุปร้านค้าที่ลูกค้าชอบ')).not.toEqual({ kind: 'cchuddle' })
  })
  it('unsettled claims', () => {
    expect(parseOpsSpec('ใครเบิกเงินยังไม่เคลียร์')).toEqual({ kind: 'approvals', only: 'money' })
  })
})
