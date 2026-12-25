// (v1.0.3131) เบอร์ซ้ำ · ลีดที่เข้ามาเมื่อวาน · ลูกค้าที่มาแล้วยังไม่ได้ลองขับ
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
const p = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3131', () => {
  it('routes', () => {
    expect(normalizeQuery('เบอร์ซ้ำ')).toBe('เบอร์ซ้ำ')
    expect(p('เบอร์ซ้ำ')).toEqual({ kind: 'dup' })
    expect(p('ลีดที่เข้ามาเมื่อวาน')).toMatchObject({ kind: 'newcust', period: 'yesterday' })
    expect(p('ลูกค้าที่มาแล้วยังไม่ได้ลองขับ')?.kind).toBe('notd')
    expect(p('ลีดที่มาเดือนนี้')?.kind).toBe('newcust')
  })
})
