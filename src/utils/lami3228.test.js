import { describe, it, expect } from 'vitest'
import { followUpAsk } from './lamiFollow.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3228 ถามต่อ', () => {
  it('เปลี่ยนช่วงเวลา', () => {
    expect(followUpAsk('แล้วเดือนก่อนล่ะ', 'ยอดจองเดือนนี้')).toBe('ยอดจองเดือนก่อน')
    expect(followUpAsk('แล้ววันนี้', 'นัดพรุ่งนี้มีใคร')).toBe('นัดวันนี้มีใคร')
    expect(followUpAsk('เมื่อวานล่ะ', 'walk in')).toBe('walk inเมื่อวาน')
  })
  it('เปลี่ยนดาวน์/งวด', () => {
    expect(followUpAsk('ดาวน์ 30% ล่ะ', 'ค่างวด S07')).toBe('ค่างวด S07 ดาวน์ 30%')
    expect(followUpAsk('แล้ว 72 งวด', 'ค่างวด S07 ดาวน์ 30% 60 งวด')).toBe('ค่างวด S07 ดาวน์ 30% 72 งวด')
  })
  it('คำถามใหม่ไม่ถูกต่อ', () => {
    for (const q of ['ยอดจองเดือนก่อน', 'วันนี้', 'ดาวน์ 30%', 'แล้วใครขายดี', 'มาลีล่ะ']) expect(followUpAsk(q, 'ยอดจองเดือนนี้'), q).toBe('')
    expect(followUpAsk('แล้วเดือนก่อนล่ะ', '')).toBe('')
  })
  it('ผลลัพธ์ตอบได้ในเครื่อง', () => {
    for (const [q, p] of [['แล้ววันนี้', 'นัดพรุ่งนี้มีใคร'], ['แล้วเดือนหน้า', 'ใครลาเดือนนี้']]) expect(parseOpsSpec(normalizeQuery(followUpAsk(q, p))), q).toBeTruthy()
  })
})
