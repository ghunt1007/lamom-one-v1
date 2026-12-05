import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
describe('LAMI my requests (v1.0.1854)', () => {
  it('routes', () => {
    expect(parseOpsSpec('คำขอของฉัน')).toMatchObject({ kind: 'myreq' })
    expect(parseOpsSpec('ใบลาของฉัน')).toMatchObject({ kind: 'myleave' })
    expect(parseOpsSpec('เหลือวันลากี่วัน')).toMatchObject({ kind: 'myleave' })
    expect(parseOpsSpec('มีใบลารออนุมัติกี่ใบ')?.kind).toBe('approvals')
  })
})
