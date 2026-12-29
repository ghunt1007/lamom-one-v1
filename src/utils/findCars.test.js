import { it, expect } from 'vitest'
import { findCars } from '../pages/dms/VinDecoder.js'
const cars = [{ vin: 'LSCAB1234567', plate: '1กข-1234' }, { vin: 'LSCAB9994567', plate: '' }, { vin: '', plate: '9กก 99' }]
it('ค้นรถ: ตรงเป๊ะก่อน แล้วค่อยบางส่วน', () => {
  expect(findCars(cars, '1กข 1234')).toEqual([cars[0]])
  expect(findCars(cars, '4567')).toHaveLength(2)
  expect(findCars(cars, '1234567')).toEqual([cars[0]])
  expect(findCars(cars, '')).toEqual([])
  expect(findCars(cars, 'ไม่มี')).toEqual([])
})
