// (v1.0.3139) คำถามไฟแนนซ์: เซ็นสัญญา · อนุมัติแล้วยังไม่จอง · ไม่อนุมัติ · รอผลเกิน N วัน · มีเงื่อนไข
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3139', () => {
  it('rewrites', () => {
    expect(normalizeQuery('ลูกค้าที่ต้องเซ็นสัญญาพรุ่งนี้')).toBe('ใครเซ็นสัญญาพรุ่งนี้')
    expect(parseOpsSpec(normalizeQuery('นัดเซ็นสัญญาวันนี้'))).toEqual({ kind: 'signday', day: 'today' })
    expect(normalizeQuery('ใบอนุมัติไฟแนนซ์ที่ยังไม่ได้จอง')).toBe('ไฟแนนซ์ผ่านแล้วยังไม่จอง')
    expect(normalizeQuery('ลูกค้าที่กู้ไม่ผ่าน')).toBe('ใครไฟแนนซ์ไม่ผ่าน')
    expect(normalizeQuery('รอผลไฟแนนซ์เกิน 3 วัน')).toBe('รอผลไฟแนนซ์นานเกิน 3 วัน')
    expect(parseOpsSpec(normalizeQuery('อนุมัติแบบมีเงื่อนไข'))).toMatchObject({ kind: 'condfin' })
  })
})
