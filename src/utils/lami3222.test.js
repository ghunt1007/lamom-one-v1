import { describe, it, expect } from 'vitest'
import { parseOpsSpec, withdrawnByModelAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'
const today = '2026-12-26'
describe('v1.0.3222', () => {
  it('รุ่นไหนถอนจองเยอะสุด', () => {
    expect(parseOpsSpec(normalizeQuery('รุ่นไหนถอนจองเยอะสุด'))).toMatchObject({ kind: 'withdrawn', byModel: true })
    expect(parseLineCommand('รุ่นไหนถอนจองเยอะสุด')).toMatchObject({ type: 'ops', kind: 'withdrawn', spec: { byModel: true } })
    const t = withdrawnByModelAnswer([{ model: 'S07', bookingDate: '2026-12-01', status: 'ถอนจอง' }, { model: 'S07', bookingDate: '2026-12-02', status: 'รอรถ' }, { model: 'L07', bookingDate: '2026-12-03', status: 'รอรถ' }], { today }).text
    expect(t).toContain('1. S07 — ถอน 1/2 ใบ (50%)'); expect(t).not.toContain('L07')
  })
  it('LINE ค่าคอม / ทะเบียน / เช็คระยะ', () => {
    for (const q of ['ใครได้ค่าคอมเยอะสุด', 'ค่าคอมรวมทั้งทีม', 'ค่าคอมวิภาเดือนนี้', 'ค่าคอมเดือนนี้ของวิภา']) expect(parseLineCommand(q), q).toMatchObject({ type: 'incomemonth' })
    expect(parseLineCommand('ค่าคอมฉันเดือนนี้')).toMatchObject({ type: 'mystats' })
    expect(parseLineCommand('ค่าคอมค้างจ่าย')).toMatchObject({ kind: 'booklist' })
    expect(parseLineCommand('เล่มทะเบียนมาหรือยัง')).toMatchObject({ type: 'plate' })
    expect(parseLineCommand('เล่มมาลีมาหรือยัง')).toMatchObject({ type: 'find', q: 'มาลี' })
    expect(parseLineCommand('ลูกค้าที่ต้องเช็คระยะเดือนหน้า')).toMatchObject({ type: 'ops', kind: 'svcfc' })
    expect(LINE_OPS.svcfc.ownerOnly).toBe(true)
  })
})
