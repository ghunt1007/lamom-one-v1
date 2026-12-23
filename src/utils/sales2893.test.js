import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as r } from './salesPhrase.js'
import { parseModelSpec, modelAnswer } from './modelQuestions.js'
import { parseBudgetAsk, budgetText } from './budgetPick.js'
import { parseCarPick, carPick, parseRankPick, maybeCarPick } from './carPick.js'
import { isTopColorQuestion, topColorAnswer } from './opsQuestions.js'
import { VEHICLES } from '../data/vehicleList.js'
describe('v1.0.2893', () => {
  it.each([['วิภาเปิดดูใบเสนอยัง', 'ลิงก์ใบเสนอวิภา'], ['วิภามีรถเก่า Vios 2018 จะเทิร์น', 'วิภาจะเทิร์น Vios 2018'], ['วิภาวันเกิด 5 มกราคม', 'จด วิภา วันเกิด 5 มกราคม'], ['S05 ออกรถวันแรกจ่ายเท่าไหร่', 'ผ่อน S05'], ['S05 ฟรีดาวน์ได้ไหม', 'ผ่อน S05 ดาวน์ 0%'], ['S05 กับ S07 เลือกอะไรดี', 'เทียบ S05 กับ S07'], ['อาชีพอิสระออกรถได้ไหม', 'เอกสารอาชีพอิสระ']])('%s', (a, b) => expect(r(a)).toBe(b))
  it('รายได้กับภาระ', () => {
    const a = parseBudgetAsk('เงินเดือน 30000 มีภาระ 8000 ผ่อนได้เท่าไหร่'); expect(a).toMatchObject({ income: 30000, debt: 8000, capOnly: true })
    const t = budgetText(a, VEHICLES, { brands: ['Deepal'] }); expect(t).toContain('฿12,000/เดือน'); expect(t).toContain('เหลือราว ฿4,000')
    expect(budgetText({ income: 20000, debt: 9000, capOnly: true }, VEHICLES)).toContain('เต็มวงเงินแล้ว'); expect(parseBudgetAsk('เงินเดือนพนักงานเดือนนี้เท่าไหร่')).toBeNull()
  })
  it('หารถจากระยะวิ่ง ไม่หยิบสเปคปีเก่า', () => {
    const s = parseCarPick('รถวิ่งได้เกิน 500 โลมีรุ่นไหน'); expect(s).toMatchObject({ minRange: 500, sort: 'range' })
    for (const g of carPick(s, VEHICLES).top) expect(Math.max(...g.vs.map(v => v.range))).toBeGreaterThanOrEqual(500)
    expect(parseRankPick('รถไฟฟ้าถูกสุด')).toMatchObject({ by: 'cheap' }); expect(maybeCarPick('รถวิภาวิ่งไป 500 กม. แล้ว')).toBe(false)
  })
  it('สีขายดี', () => {
    expect(isTopColorQuestion('สีไหนขายดี')).toBe(true); expect(isTopColorQuestion('S05 สีขาวมีกี่คัน')).toBe(false); expect(isTopColorQuestion('วิภาเปลี่ยนสีเป็นดำ')).toBe(false)
    const b = (colorOut, x = {}) => ({ brand: 'DEEPAL', model: 'S05', colorOut, bookingDate: '2026-12-10', status: 'จอง', ...x })
    const o = topColorAnswer([b('ขาว'), b('สีขาว'), b('ดำ'), b('แดง', { status: 'ถอนจอง' }), b('')], { today: '2026-12-23' }); expect(o.n).toBe(3); expect(o.text).toContain('🥇 ขาว: 2 คัน (67%)')
  })
  it('ค่าไฟ', () => { expect(modelAnswer(parseModelSpec('S05 ค่าไฟเดือนละเท่าไหร่', VEHICLES), VEHICLES).text).toContain('ค่าไฟราว'); expect(parseModelSpec('S05 ภาษีปีละเท่าไหร่', VEHICLES)).toBeNull() })
})
