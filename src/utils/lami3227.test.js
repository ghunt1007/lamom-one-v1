import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec, plateAnswer } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3227 เลขตัวถังของใคร', () => {
  it('LAMI และ LINE', () => {
    expect(parseOpsSpec(normalizeQuery('VIN LVTDB24B5RD000123 ของใคร'))).toEqual({ kind: 'plate', vin: 'LVTDB24B5RD000123' })
    expect(parseLineCommand('เลขตัวถัง 000123 ของใคร')).toEqual({ type: 'plate', vin: '000123' })
    expect(parseOpsSpec('ใครยังไม่มีเลขตัวถัง')).toMatchObject({ kind: 'prep' })
  })
  it('หาใบจองจากเลขท้าย ข้ามใบที่ถอนแล้ว', () => {
    const rows = [{ custName: 'ลูกค้า ก', vin: 'LVTDB24B5RD000123', status: 'รอส่งมอบ', salesName: 'เซลส์ ข' }, { custName: 'ลูกค้า ค', vin: 'XXXX000123', status: 'ถอนจอง' }]
    const r = plateAnswer(rows, { today: '2026-12-26', vin: '000123' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('ลูกค้า ก')
    expect(plateAnswer(rows, { today: '2026-12-26', vin: '999999' }).text).toContain('ไม่พบเลขตัวถัง')
  })
})
