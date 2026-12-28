import { describe, it, expect } from 'vitest'
import { getVehicles } from '../data/vehicleDatabase.js'
import { fuelOfSale, fuelMix, fuelGroup } from './fuelMix.js'
import { breakEvenFacts, breakEven } from './breakEven.js'
describe('ชนิดพลังงานที่ขายจริง (v1.0.3270)', () => {
  const cars = [{ brand: 'DEEPAL', model: 'S05', variant: 'Max BEV', fuel: 'BEV' }, { brand: 'DEEPAL', model: 'S05', variant: 'Pro REEV', fuel: 'REEV' }, { brand: 'DEEPAL', model: 'S07', variant: 'Pro', fuel: 'BEV' }, { brand: 'X', model: 'S', variant: '', fuel: 'Petrol' }]
  it('รุ่นที่มีหลายพลังงานและไม่บอกรุ่นย่อย = ไม่เดา', () => {
    expect(fuelOfSale({ brand: 'Deepal', model: 's 07' }, cars)).toBe('BEV')
    expect(fuelOfSale({ brand: 'DEEPAL', model: 'S05' }, cars)).toBe('')
    expect(fuelOfSale({ brand: 'DEEPAL', model: 'S05 Pro REEV' }, cars)).toBe('PLUG')
    expect(fuelOfSale({ model: 'DEEPAL S07' }, cars)).toBe('BEV')
    expect(fuelOfSale({ brand: 'ไม่มี', model: 'Z' }, cars)).toBe('')
    expect(['BEV', 'PHEV', 'HEV', 'Petrol', ''].map(fuelGroup)).toEqual(['BEV', 'PLUG', 'HEV', 'ICE', ''])
  })
  it('ทุกคันในแคตตาล็อกที่ใส่ชื่อรุ่นย่อยเต็ม จับพลังงานไม่ผิด', () => {
    const all = getVehicles(), wrong = all.filter(v => { const g = fuelOfSale({ brand: v.brand, model: `${v.model} ${v.variant || ''}` }, all); return g && g !== fuelGroup(v.fuel) })
    expect(wrong.map(v => `${v.brand} ${v.model} ${v.variant}`)).toEqual([])
  })
  it('รวมรายเดือน', () => {
    const r = fuelMix([{ date: '2026-12-01', brand: 'DEEPAL', model: 'S07' }, { date: '2026-11-01', brand: 'DEEPAL', model: 'S05' }, { date: '2020-01-01', brand: 'DEEPAL', model: 'S07' }], cars, ['2026-11', '2026-12'])
    expect(r.n).toBe(2); expect(r.total).toEqual({ BEV: 1, '': 1 }); expect(r.months[1]).toMatchObject({ n: 1, by: { BEV: 1 } })
  })
})
describe('จุดคุ้มทุนจากข้อมูลจริง (v1.0.3270)', () => {
  it('ไม่มีข้อมูล = null ไม่ใช่ตัวเลขตัวอย่าง', () => {
    const f = breakEvenFacts({ months: ['2026-11'], ym: '2026-12' })
    expect(f).toMatchObject({ fixed: null, gross: null, service: null, actual: 0 })
    expect(breakEven(f)).toEqual({ units: null, profit: null })
  })
  it('เฉลี่ยเฉพาะเดือนที่มีข้อมูล และคันที่กรอกทุนแล้ว', () => {
    const f = breakEvenFacts({ months: ['2026-10', '2026-11'], ym: '2026-12',
      sold: [{ date: '2026-12-02', salePrice: 1000000, cost: 950000 }, { date: '2026-12-03', salePrice: 900000, cost: 0 }],
      claims: [{ status: 'paid', date: '2026-11-05', amount: 100000, cat: 'office' }], pay: [{ status: 'paid', month: '2026-11', base: 200000 }],
      jobs: [{ status: 'done', doneAt: '2026-11-08', labor: 500, parts: [{ name: 'a', qty: 1, price: 300, cost: 200 }] }] })
    expect(f).toMatchObject({ fixed: 300000, fixedMonths: 1, noPayroll: false, gross: 50000, grossN: 1, service: 600, actual: 2 })
    expect(breakEven(f)).toEqual({ units: 6, profit: 100000 + 600 - 300000 })
  })
})

import { washPrice, normPrices } from './washPrices.js'
import { carbonPerCar, madeUpCert } from './carbonMath.js'
import { floorPlanAnswer } from './opsQuestions.js'
describe('v1.0.3270 ไม่แต่งตัวเลขแทนร้าน', () => {
  it('ราคาล้างรถ: ราคาในคิวก่อน ไม่ตั้ง = ไม่มีราคา', () => {
    const p = normPrices({ prices: { basic: '250', detail: 0 } })
    expect(p).toEqual({ basic: 250 })
    expect(washPrice({ service: 'basic', price: 300 }, p)).toBe(300)
    expect(washPrice({ service: 'basic' }, p)).toBe(250)
    expect(washPrice({ service: 'detail' }, p)).toBe(null)
    expect(washPrice({ service: 'basic', isFree: true }, p)).toBe(0)
  })
  it('คาร์บอนต่อคันคิดจากสมมติฐาน', () => {
    const c = carbonPerCar({ km: 10000, litre: 10, petrol: 2, kwh: 10, grid: 0.5 })
    expect(c.ice).toBeCloseTo(2); expect(c.ev).toBeCloseTo(0.5); expect(c.saved).toBeCloseTo(1.5)
    expect(madeUpCert('GS-2026-001')).toBe(true); expect(madeUpCert('GS-88421')).toBe(false)
  })
  it('ฟลอร์แพลนที่ยังไม่ตั้งดอกเบี้ย ไม่คิดดอกให้เอง', () => {
    const r = floorPlanAnswer([{ status: 'active', principal: 1000000, drawDate: '2026-01-01', model: 'X' }], { today: '2026-12-28' })
    expect(r.text).toContain('ยังไม่ได้ตั้งดอกเบี้ย')
    expect(r.text).not.toContain('NaN'); expect(r.text).not.toMatch(/ดอกเบี้ย ฿/)
  })
})

import { VEHICLES } from '../data/vehicleList.js'
import { fuelOfSale as fos } from './fuelMix.js'
describe('v1.0.3270 จับชนิดพลังงานกับแคตตาล็อกจริง', () => {
  it.each([
    [{ brand: 'DEEPAL', model: 'S07' }, 'BEV'], [{ brand: 'DEEPAL', model: 'DEEPAL L07' }, 'BEV'], [{ model: 'JAECOO 6' }, 'BEV'],
    [{ brand: 'AION', model: 'AION V' }, 'BEV'], [{ brand: 'AION', model: 'V' }, 'BEV'], [{ brand: 'JAECOO', model: '7 SHS' }, 'PLUG'],
    [{ brand: 'DEEPAL', model: 'S05' }, ''], [{ brand: 'DEEPAL', model: 'S05 REEV MAX' }, 'PLUG'], [{ brand: 'DEEPAL', model: 'S05 BEV PLUS' }, 'BEV'],
    [{ brand: 'JAECOO', model: '5 EV 2026' }, 'BEV'], [{ model: '6' }, ''], [{ model: '' }, ''],
  ])('%j → %s', (s, g) => expect(fos(s, VEHICLES)).toBe(g))
})
