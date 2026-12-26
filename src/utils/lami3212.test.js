import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { periodSpec } from './monthBrief.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
describe('v1.0.3212', () => {
  it('route', () => {
    expect(ask('ยอดประกันปีนี้')).toMatchObject({ kind: 'addonsales', period: 'year', focus: 'ins' })
    expect(periodSpec('ยอดขายประกันปีนี้')).toBe(null)
    expect(periodSpec('ยอดปีนี้')).not.toBe(null)
    expect(ask('ประกันใกล้หมด')).toMatchObject({ kind: 'insurance' })
    expect(ask('ส่วนลดรวมเดือนนี้')).toMatchObject({ kind: 'discsum' })
    expect(ask('ยอดจัดไฟแนนซ์เดือนนี้')).toMatchObject({ kind: 'finbank' })
    expect(ask('ลูกค้าผ่อนกี่คน')).toMatchObject({ kind: 'downavg' })
    expect(normalizeQuery('รถคันไหนจอดนานสุด')).toBe('รถค้างสต็อก')
  })
})
