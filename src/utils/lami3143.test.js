// (v1.0.3143) ถามเรื่องการโทรแบบที่เซลส์พูด
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
const p = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3143', () => {
  it('routes', () => {
    expect(p('ลูกค้าที่โทรวันนี้แล้ว')).toMatchObject({ kind: 'calledwho' })
    expect(p('สถิติโทรของทีมสัปดาห์นี้')).toMatchObject({ kind: 'calls', day: 'week', team: true })
    expect(p('ลูกค้าที่ขอให้โทรกลับ')).toEqual({ kind: 'notesearch', term: 'โทรกลับ' })
    expect(p('ลูกค้าที่บอกให้ติดต่อเดือนหน้า')).toEqual({ kind: 'notesearch', term: 'เดือนหน้า' })
  })
})
