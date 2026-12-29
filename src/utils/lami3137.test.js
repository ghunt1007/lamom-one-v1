// (v1.0.3137) ยอดโอนจากลูกค้าวันนี้ · รายรับวันนี้ · ค่าคอมไฟแนนซ์ที่ยังไม่ได้รับ · ต้นทุนต่อคัน
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3137', () => {
  it('rewrites', () => {
    expect(normalizeQuery('ยอดโอนจากลูกค้าวันนี้')).toBe('วันนี้รับเงินไปเท่าไหร่')
    expect(normalizeQuery('รายรับวันนี้')).toBe('วันนี้รับเงินไปเท่าไหร่')
    expect(parseOpsSpec(normalizeQuery('ค่าคอมไฟแนนซ์ที่ยังไม่ได้รับ'))).toEqual({ kind: 'finpay' })
    expect(parseOpsSpec(normalizeQuery('ต้นทุนต่อคัน'))?.kind).toBe('profit')
  })
})
