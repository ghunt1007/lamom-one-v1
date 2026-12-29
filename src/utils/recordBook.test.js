import { describe, it, expect } from 'vitest'
import { bookValue } from './bookValue.js'
import { readFields } from './recordForm.js'
const F = [{ key: 'name', label: 'ชื่อ', required: true }, { key: 'cost', label: 'ราคา', type: 'number', required: true }, { key: 'n', label: 'จำนวน', type: 'number' }]
const read = o => readFields(F, k => o[k])
describe('ทะเบียนกลาง', () => {
  it('ช่องจำเป็นต้องกรอก ราคา 0 ไม่ผ่าน', () => { expect(read({ cost: '5' }).bad).toBe('ใส่ชื่อ'); expect(read({ name: 'ก', cost: '0' }).bad).toBe('ใส่ราคา'); expect(read({ name: 'ก', cost: '5', n: '-1' }).bad).toBe('จำนวนไม่ถูกต้อง') })
  it('เว้นว่างได้เป็นค่าว่าง ไม่ใช่ศูนย์', () => expect(read({ name: ' ก ', cost: '5' })).toEqual({ row: { name: 'ก', cost: 5, n: null }, bad: '' }))
  it('ค่าเสื่อมรายเดือน: เดือนที่ซื้อคิดตามวัน ก่อนซื้อและหมดอายุแล้วไม่คิด', async () => {
    const { depreciationOf } = await import('./bookValue.js'), a = { cost: 60000, usefulLife: 5, purchaseDate: '2026-11-16' }, of = ym => depreciationOf([a], ym)[0]?.amt || 0
    expect(of('2026-10')).toBe(0); expect(Math.abs(of('2026-11') - 493)).toBeLessThan(5); expect(Math.abs(of('2026-12') - 1018)).toBeLessThan(5); expect(of('2032-01')).toBe(0)
    const y = Array.from({ length: 12 }, (_, m) => of(`2027-${String(m + 1).padStart(2, '0')}`)).reduce((p, v) => p + v, 0); expect(Math.abs(y - 12000)).toBeLessThan(20)
  })
  it('ค่าเสื่อม', () => {
    const a = { cost: 10000, usefulLife: 5, purchaseDate: '2024-12-29' }
    expect(Math.abs(bookValue(a, '2026-12-29') - 6000)).toBeLessThan(10)
    expect(Math.abs(bookValue({ ...a, depMethod: 'db' }, '2026-12-29') - 3600)).toBeLessThan(10)
    expect(bookValue(a, '2040-01-01')).toBe(0); expect(bookValue(a, '2024-01-01')).toBe(10000)
  })
})
