import { describe, it, expect } from 'vitest'
import { auditRows, auditScore, finishAudit } from './auditBook.js'
describe('การตรวจภายใน', () => {
  it('คะแนนไม่นับข้อที่ไม่เกี่ยว', () => { expect(auditScore([{ r: 'ok' }, { r: 'no' }, { r: 'na' }, { r: 'ok' }])).toBe(67); expect(auditScore([{ t: 'x' }])).toBeNull() })
  it('ข้อที่ไม่ผ่านกลายเป็นเรื่องที่ต้องแก้ ไม่สร้างซ้ำ', () => {
    const items = [{ t: 'ก', r: 'no', level: 'major', note: 'หมดอายุ' }, { t: 'ข', r: 'no' }, { t: 'ค', r: 'ok' }]
    const p = finishAudit({ findings: [{ id: 'z', item: 'ข', status: 'open' }] }, items, { today: '2026-12-29', id: i => 'f' + i })
    expect(p.findings.map(f => f.desc || f.item)).toEqual(['ข', 'ก · หมดอายุ']); expect(p).toMatchObject({ score: 33, status: 'completed' })
  })
  it('เลยกำหนดขึ้นก่อน เอกสารเก่าที่ไม่มีข้อบกพร่องไม่พัง', () => {
    const g = auditRows([{ id: '1', status: 'planned', endDate: '2026-12-30' }, { id: '2', status: 'planned', endDate: '2026-12-01' }, { id: '3', status: 'completed', score: 80, endDate: '2026-11-01', findings: [{ id: 'f', status: 'open', level: 'major' }] }, { id: '4', deleted: true }], '2026-12-29')
    expect(g.rows.map(r => r.id + r.state)).toEqual(['2late', '1plan', '3done']); expect([g.late, g.avg, g.open.length]).toEqual([1, 80, 1])
  })
})
