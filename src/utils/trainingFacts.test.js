import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { VEHICLES, DEALER_BRANDS } from '../data/vehicleList.js'
import { shopModels, productQA, objectionQA, productQuiz, SKILL_QA } from './trainingFacts.js'

describe('เนื้อหาฝึกอบรม (v1.0.3277)', () => {
  it('ยกเฉพาะรุ่นที่ร้านขาย', () => {
    const m = shopModels(VEHICLES)
    expect(m.length).toBeGreaterThan(3); expect(m.every(x => DEALER_BRANDS.includes(x.brand.toLowerCase()))).toBe(true)
  })
  it('ตัวเลขมาจากฐานข้อมูลรถ เปลี่ยนตามข้อมูล', () => {
    const v = [{ brand: 'Deepal', model: 'S05', variant: 'A', year: 2026, fuel: 'BEV', price: 812345, battery: '50 kWh', range: 400, chargeAC: 7, warranty: '5 ปี (Battery 8 ปี/123,000 km)' }]
    const t = JSON.stringify([productQA(v), objectionQA(v)])
    expect(t).toContain('812,345'); expect(t).toContain('123,000')
    expect(productQA([])).toEqual([]); expect(objectionQA([]).every(o => !/ตัวอย่าง/.test(o.response))).toBe(true)
  })
  it('เนื้อหาที่เขียนไว้ไม่มีราคา สเปค หรือคำรับปากที่ร้านไม่ได้ให้', () => {
    const src = JSON.stringify(SKILL_QA) + ['src/pages/crm/DealCoach.js', 'src/pages/ai/SalesCoach.js', 'src/pages/training/TrainingBot.js'].map(f => fs.readFileSync(f, 'utf8')).join('')
    for (const bad of [/Wallbox ฟรี/, /\d+ ?kWh/, /Atto 3/, /เหลือแค่ \d+ คัน/, /รับประกันแบตเตอรี่ \d/]) expect(src).not.toMatch(bad)
  })
  it('แบบทดสอบ: คำตอบถูกตรงกับข้อมูลรถ ตัวเลือกไม่ซ้ำ', () => {
    const qs = productQuiz(VEHICLES, 200)
    expect(qs.length).toBeGreaterThan(20)
    for (const x of qs) { expect(new Set(x.choices).size).toBe(4); expect(x.answer).toBeGreaterThanOrEqual(0) }
    const s05 = qs.find(x => x.q === 'ราคาเริ่มต้นของ Deepal S05 คือข้อไหน'), min = Math.min(...VEHICLES.filter(v => v.brand === 'Deepal' && v.model === 'S05').map(v => v.price))
    expect(s05.choices[s05.answer]).toBe('฿' + min.toLocaleString('en-US'))
    expect(productQuiz([])).toEqual([])
  })
})
