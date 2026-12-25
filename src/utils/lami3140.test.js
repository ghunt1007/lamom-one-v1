// (v1.0.3140) "คำขอที่รออนุมัติ" = รายการรออนุมัติ (เดิมได้คำขอของฉัน) · "คำขอฉันผ่านยัง" = คำขอของฉัน
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3140', () => {
  it('routes', () => {
    expect(parseOpsSpec(normalizeQuery('คำขอที่รออนุมัติ'))).toMatchObject({ kind: 'approvals' })
    expect(parseOpsSpec(normalizeQuery('คำขอค้างอนุมัติ'))).toMatchObject({ kind: 'approvals' })
    expect(parseOpsSpec(normalizeQuery('คำขอฉันผ่านยัง'))).toEqual({ kind: 'myreq' })
    expect(parseOpsSpec(normalizeQuery('คำขอของวิภาอนุมัติยัง'))).toEqual({ kind: 'myreq' })
  })
})
