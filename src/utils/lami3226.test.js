import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3226', () => {
  it('ใครซื้อ/รับรถรุ่นไหน → ใบจองรุ่นนั้น', () => {
    for (const q of ['ใครซื้อ S05 บ้าง', 'ลูกค้าที่รับรถ S05 ไปแล้ว', 'ส่งมอบ S05 ไปกี่คัน'])
      expect(parseOpsSpec(normalizeQuery(q)), q).toMatchObject({ kind: 'bookmodel', model: 'S05' })
  })
  it('ลูกค้าเก่าที่ควรตาม → คิวโทร', () => {
    expect(parseLineCommand('ลูกค้าเก่าที่ควรตาม')).toMatchObject({ type: 'calllist' })
  })
})
