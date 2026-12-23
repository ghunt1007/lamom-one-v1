import { it, expect } from 'vitest'
import { tradeInPlan } from './docReader.js'
const c = { id: 'c', firstName: 'ทดสอบ' }
const T = { id: 't', customerId: 'c', status: 'offered', oldCar: 'Toyota Vios 2018', plate: '1กข 1234 กรุงเทพมหานคร', offerPrice: 300000, date: '2026-12-01' }
const f = (car, rows = [T]) => tradeInPlan(car, c, rows, { today: '2026-12-23' })
it('ทะเบียนเดิม → รายการเดิม · ทะเบียนอื่น → คันใหม่', () => {
  expect(f({ brand: 'Toyota', model: 'Vios', plate: '1กข1234', mileage: 90000 })).toMatchObject({ id: 't', patch: { mileage: 90000 } })
  expect(f({ brand: 'Honda', model: 'City', plate: '2ขค 99' }).create).toBeTruthy()
  expect(f({ brand: 'Honda', model: 'City' }).create).toBeTruthy()
})
it('รายการที่ยังไม่มีทะเบียน เติมได้เมื่อรุ่นไม่ขัดกัน', () => {
  const blank = { ...T, plate: '—', oldCar: '—', offerPrice: 0 }
  expect(f({ brand: 'Honda', model: 'City', plate: '2ขค 99' }, [blank]).id).toBe('t')
  expect(f({ brand: 'Honda', model: 'City', plate: '2ขค 99' }, [{ ...blank, oldCar: 'Toyota Vios' }]).create).toBeTruthy()
})
it('ราคาใหม่ไม่ตรงราคาเดิม → บอก ไม่ทับ', () => {
  const p = f({ brand: 'Toyota', model: 'Vios', plate: '1กข1234', offer: 280000 })
  expect(p.patch.offerPrice).toBeUndefined(); expect(p.note).toContain('280,000')
  expect(f({ brand: 'Toyota', model: 'Vios', plate: '1กข1234', offer: 300000 })).toBeNull()
})
it('ชื่อรถไทย/อังกฤษเทียบไม่ได้ → ไม่สร้างซ้ำ', () => { expect(f({ brand: 'โตโยต้า', model: 'วีออส', mileage: 5 }).id).toBe('t') })
