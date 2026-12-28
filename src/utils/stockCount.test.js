import { describe, it, expect } from 'vitest'
import { countRows, countResult, clearPatch, LOST } from './stockCount.js'
const V = (id, x) => ({ id, model: 'S07', vin: 'V' + id, status: 'available', location: 'โชว์รูม', ...x })
describe('ตรวจนับรถ', () => {
  const rows = countRows([V('1', { auditChecked: true, auditFoundLoc: 'ลานหลัง' }), V('2', { auditChecked: true, auditFoundLoc: LOST }), V('3', { location: '-' }), V('4', { status: 'sold' }), V('5', { status: 'transit' }), V('6', { auditChecked: true, auditFoundLoc: 'โชว์รูม', status: 'reserved' })])
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  it('นับเฉพาะรถที่ควรอยู่ร้าน คันที่ยังไม่นับขึ้นก่อน', () => { expect(rows[0].id).toBe('3'); expect(rows.map(r => r.id).sort()).toEqual(['1', '2', '3', '6']); expect(by[3].systemLoc).toBe('') })
  it('ปิดรอบแยกยังไม่นับกับหาไม่เจอ', () => expect(countResult(rows, { date: 'd' })).toMatchObject({ total: 4, found: 2, moved: 1, skipped: 1, partial: true, missing: [{ vin: 'V2' }] }))
  it('เปลี่ยนที่จอดเฉพาะคันที่ย้าย', () => { expect(clearPatch(by[1]).location).toBe('ลานหลัง'); expect(countRows([V('7', { location: '-', auditChecked: true, auditFoundLoc: 'โชว์รูม' })])[0]).toMatchObject({ moved: false, place: true }); expect('location' in clearPatch(by[2])).toBe(false); expect('location' in clearPatch(by[3])).toBe(false) })
})
