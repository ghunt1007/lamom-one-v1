import { describe, it, expect } from 'vitest'
import { staffDocsDue, staffDocsLine } from './staffDocsDue.js'

const docs = [{ staff: 'เอ ก', name: 'ใบขับขี่', expiry: '2026-12-20' }, { staff: 'บี ข', name: 'ใบอนุญาตทำงาน', expiry: '2026-12-28' }, { staff: 'ซี ค', name: 'สัญญา', expiry: '2027-01-20' }, { staff: 'ดี ง', name: 'สัญญา', expiry: '2026-12-01' }]
const staff = [{ firstName: 'ดี', lastName: 'ง', status: 'inactive' }]
describe('staffDocsDue', () => {
  it('splits expired / soon and skips inactive staff', () => {
    const r = staffDocsDue(docs, staff, '2026-12-25')
    expect(r.expired.map(d => d.staff)).toEqual(['เอ ก'])
    expect(r.soon.map(d => d.staff)).toEqual(['บี ข', 'ซี ค'])
  })
  it('LINE line only within 7 days', () => {
    expect(staffDocsLine(docs, staff, '2026-12-25')).toBe('📁 เอกสารพนักงาน หมดอายุ 1 ใกล้หมด (7 วัน) 1: เอ ก ใบขับขี่, บี ข ใบอนุญาตทำงาน')
    expect(staffDocsLine([], [], '2026-12-25')).toBe('')
  })
})
