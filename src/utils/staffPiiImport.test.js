import { describe, it, expect } from 'vitest'
import { piiTemplateRows, piiImportPlan, parseStartDate } from './staffPiiImport.js'

// เลขบัตรทดสอบ (ผ่าน checksum) — ไม่ใช่ของคนจริง
const NID = '1101700203450'
describe('staffPiiImport', () => {
  const staff = [{ id: 's1', firstName: 'วิภา', lastName: 'ทดสอบ', startDate: '2024-06-01' }, { id: 's2', firstName: 'กมล', lastName: 'ลองดู' }, { id: 's3', firstName: 'ออก', status: 'inactive' }]
  it('template lists active staff with current values', () => {
    const t = piiTemplateRows(staff, { s1: { bankName: 'กสิกร' } })
    expect(t.map(r => r['รหัส'])).toEqual(['s1', 's2'])
    expect(t[0]['ธนาคาร']).toBe('กสิกร')
    expect(t[0]['วันเริ่มงาน (วว/ดด/ปปปป)']).toBe('01/06/2567')
  })
  it('parses BE/CE dates', () => {
    expect(parseStartDate('01/06/2567')).toBe('2024-06-01')
    expect(parseStartDate('1/6/2024')).toBe('2024-06-01')
    expect(parseStartDate('')).toBe('')
    expect(parseStartDate('31/02/2567')).toBe(null)
  })
  it('plans updates by id or unique name, skips unchanged, reports bad rows', () => {
    const plan = piiImportPlan([
      { 'รหัส': 's1', 'ชื่อ': 'วิภา', 'เลขบัตรประชาชน': NID, 'ธนาคาร': 'กสิกร', 'เลขบัญชี': '123-4-56789-0', 'วันเริ่มงาน (วว/ดด/ปปปป)': '01/06/2567' },
      { 'ชื่อ': 'กมล', 'นามสกุล': 'ลองดู', 'วันเริ่มงาน (วว/ดด/ปปปป)': '15/01/2568' },
      { 'รหัส': 'zz', 'ชื่อ': 'ไม่มี', 'นามสกุล': 'คนนี้' },
      { 'รหัส': 's2', 'เลขบัตรประชาชน': '1234567890123' },
    ], staff, { s1: { bankName: 'กสิกร' } })
    expect(plan.updates).toEqual([
      { id: 's1', name: 'วิภา ทดสอบ', pii: { nationalId: NID, bankAccount: '123-4-56789-0' }, startDate: '', companyId: null },
      { id: 's2', name: 'กมล ลองดู', pii: {}, startDate: '2025-01-15', companyId: null },
    ])
    expect(plan.unknown).toEqual(['ไม่มี คนนี้'])
    expect(plan.invalid).toEqual(['กมล ลองดู: เลขบัตรไม่ถูกต้อง'])
  })
})

describe('salary column (v1.0.3065)', () => {
  it('template adds salary only when allowed; plan picks changed salary, rejects text', () => {
    const staff = [{ id: 's1', firstName: 'เอ', lastName: 'บี', salary: 15000 }, { id: 's2', firstName: 'ซี', lastName: 'ดี' }]
    expect(piiTemplateRows(staff, {})[0]).not.toHaveProperty('เงินเดือน')
    expect(piiTemplateRows(staff, {}, { withSalary: true })[0]['เงินเดือน']).toBe(15000)
    const plan = piiImportPlan([{ 'รหัส': 's1', 'เงินเดือน': '15,000' }, { 'รหัส': 's2', 'เงินเดือน': '18,500 บาท' }, { 'รหัส': 's1', 'เงินเดือน': 'สองหมื่น' }], staff, {})
    expect(plan.updates).toEqual([{ id: 's2', name: 'ซี ดี', pii: {}, startDate: '', companyId: null, salary: 18500 }])
    expect(plan.invalid).toEqual(['เอ บี: เงินเดือนไม่ใช่ตัวเลข'])
  })
})
