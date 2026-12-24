import { it, expect } from 'vitest'
import { cleanDamage, damagePlan, damageLines, receivingRows, stockListPlan, stockListLines, stockMatchNotice } from './docReader.js'
import { monthVsAsk, carDamageAnswer, monthVsAnswer, depSumAnswer } from './monthVs.js'
import { matchDocNames, docsFor } from './finDocList.js'

const car = { brand: 'DEEPAL', model: 'S07', color: 'ขาว', vin: 'LVVDEEPAL00001234', arrived: true, damage: ['รอยขีดข่วนกันชนหน้า'] }
it('รอยในใบส่งรถ', () => {
  expect(cleanDamage(['ไม่มี', 'ปกติ', 'รอยบุบประตูซ้าย', 'รอยบุบประตูซ้าย'])).toEqual(['รอยบุบประตูซ้าย'])
  expect(cleanDamage('ขาดกุญแจสำรอง, สภาพดี')).toEqual(['ขาดกุญแจสำรอง'])
  expect(cleanDamage(null)).toEqual([])
  expect(damagePlan([car], [], { today: '2026-12-24' }).add[0]).toMatchObject({ vin: car.vin, defects: car.damage, status: 'inprogress' })
  expect(damagePlan([car], [{ id: 'p', vin: car.vin, status: 'inprogress', defects: ['ยางอ่อน'] }]).upd[0]).toMatchObject({ id: 'p', defects: ['ยางอ่อน', 'รอยขีดข่วนกันชนหน้า'], before: ['ยางอ่อน'] })
  expect(damagePlan([car], [{ id: 'p', vin: car.vin, status: 'passed' }])).toEqual({ add: [], upd: [] })
  expect(damagePlan([car], [{ id: 'p', vin: car.vin, status: 'inprogress', defects: car.damage }])).toEqual({ add: [], upd: [] })
  expect(receivingRows([car], { today: '2026-12-24' })[0].damage).toEqual(car.damage)
  const p = stockListPlan([car], { bookings: [{ id: 'b', custName: 'วิภา', model: 'S07', color: 'ขาว', status: 'รอรถ', bookingDate: '2026-12-01' }] })
  expect(stockListLines(p, [car]).join('\n')).toContain('มีรอย/ของขาด 1 คัน')
  if (p.matches.length) expect(stockMatchNotice(p.matches[0]).body).toContain('แก้ให้เสร็จก่อนนัด')
  expect(p.matches).toHaveLength(1)
  expect(damageLines([{ ...car, damage: undefined }])).toEqual([])
})
it('ถาม', () => {
  for (const q of ['รถคันไหนมีรอย', 'มีรถมีรอยไหม', 'คันไหนมีตำหนิบ้าง']) expect(monthVsAsk(q)?.kind, q).toBe('cardamage')
  for (const q of ['เดือนนี้เทียบเดือนก่อน', 'ทำไมยอดเดือนนี้ตก', 'ยอดเดือนนี้เทียบกับเดือนที่แล้วเป็นไง', 'เดือนนี้ขายดีกว่าเดือนก่อนไหม']) expect(monthVsAsk(q)?.kind, q).toBe('monthvs')
  expect(monthVsAsk('เดือนนี้รับมัดจำกี่ราย')).toEqual({ kind: 'depsum', prev: false })
  expect(monthVsAsk('รับเงินจองไปเท่าไหร่เดือนก่อน')).toEqual({ kind: 'depsum', prev: true })
  for (const q of ['เดือนนี้จองกี่คัน', 'ยอดเดือนนี้', 'รับมัดจำวิภา 5000', 'เดือนนี้ขายดี', 'รถมีรอยวิภา']) expect(monthVsAsk(q), q).toBe(null)
})
it('คำตอบ', () => {
  const o = { today: '2026-12-10' }, b = (d, x) => ({ bookingDate: d, status: 'รอรถ', model: 'S07', salesName: 'ก', ...x })
  const t = monthVsAnswer([b('2026-12-02'), b('2026-11-03'), b('2026-11-04', { model: 'S05' }), b('2026-11-25')], [], o).text
  expect(t).toContain('จอง 1 · เดือนก่อน 2 (📉 -1)'); expect(t).toContain('S05 1→0')
  expect(depSumAnswer([b('2026-12-02', { bookingDeposit: '5,000' }), b('2026-12-03')], o).text).toMatch(/1 ราย รวม ฿5,000[\s\S]*อีก 1 ใบ/)
  expect(carDamageAnswer([{ model: 'S07', vin: car.vin, defects: ['รอย'], status: 'inprogress' }], [{ vin: car.vin, custName: 'วิภา', status: 'รอรถ' }]).text).toContain('ของ วิภา')
  expect(carDamageAnswer([{ defects: ['รอย'], status: 'passed' }]).n).toBe(0)
})
it('เอกสารไฟแนนซ์ชื่ออื่น', () => {
  expect(matchDocNames('ภ.พ.20', docsFor('ธุรกิจส่วนตัว/เจ้าของกิจการ'))[0]).toContain('หนังสือรับรองบริษัท')
  expect(matchDocNames('หนังสือรับรองการหักภาษี ณ ที่จ่าย', docsFor('ฟรีแลนซ์/อาชีพอิสระ'))[0]).toContain('หลักฐานรายได้')
  expect(matchDocNames('น.ส.4', docsFor('เกษตรกร'))[0]).toContain('ทะเบียนเกษตรกร')
})
