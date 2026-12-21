import { describe, it, expect } from 'vitest'
import { parseOpsSpec, accQuestion, accAnswer } from './opsQuestions.js'

const LIST = [{ id: 'A001', name: 'ฟิล์มกันรอย Full Body', price: 18000, priceByVehicle: { TY007: 35000 } }, { id: 'A007', name: 'ฟิล์มกรองแสง 4 ประตู', price: 7800, priceByVehicle: {} }, { id: 'A003', name: 'Wall Charger 7kW (ติดตั้ง)', price: 8500 }]
describe('v1.0.2722 accessory price questions', () => {
  it('routes price questions, not promo/gift ones', () => {
    expect(parseOpsSpec('ฟิล์มราคาเท่าไหร่').kind).toBe('acc')
    expect(parseOpsSpec('ของแต่งมีอะไรบ้าง').kind).toBe('acc')
    expect(parseOpsSpec('Wall Charger กี่บาท').kind).toBe('acc')
    expect(accQuestion('โปรนี้แถมฟิล์มไหม')).toBeNull()
    expect(accQuestion('ฟิล์มดีไหม')).toBeNull()
  })
  it('answers matching items with price', () => {
    const r = accAnswer(LIST, accQuestion('ฟิล์มราคาเท่าไหร่'))
    expect(r.n).toBe(2); expect(r.text).toMatch(/ฟิล์มกันรอย Full Body — 18,000 บาท \(บางรุ่นราคาต่าง/); expect(r.text).not.toMatch(/Wall/)
    expect(accAnswer(LIST, accQuestion('ของแต่งมีอะไรบ้าง')).n).toBe(3)
    expect(accAnswer(LIST, accQuestion('สปอยเลอร์ ของแต่ง ราคา')).text).toMatch(/ไม่เจอ/)
    expect(accAnswer([], { all: true }).n).toBe(0)
  })
})
