import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseBudgetAsk, budgetText } from './budgetPick.js'
import { isStockCountAsk, stockCountAnswer, demoCarAnswer } from './stockCountAsk.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.2931', () => {
  it('ถามผลตรวจนับสต็อก', () => {
    for (const q of ['นับสต็อกล่าสุดเมื่อไหร่', 'นับสต็อกล่าสุดเป็นไง', 'รถหายกี่คัน', 'นับรถครบไหม']) expect(isStockCountAsk(q), q).toBe(true)
    for (const q of ['นับสต็อกยังไง', 'พรุ่งนี้นับสต็อก', 'รถเหลือกี่คัน', 'ลูกค้าหายไปกี่คน']) expect(isStockCountAsk(q), q).toBe(false)
    const t = stockCountAnswer([{ date: '2026-12-01', found: 5, total: 5 }, { date: '2026-12-20', found: 14, total: 15, by: 'ทดสอบ', missing: [{ model: 'S07', vin: 'TESTVIN000123456' }], extra: [{}] }], '2026-12-24').text
    expect(t).toContain('20/12/2569 (4 วันก่อน)'); expect(t).toContain('14/15'); expect(t).toContain('S07 …123456'); expect(t).toContain('ไม่มีในสต็อก 1 คัน')
    expect(stockCountAnswer([], '2026-12-24').n).toBe(0)
  })
  it('รถทดลองขับในสต็อก', () => {
    expect(parseOpsSpec(normalizeQuery('รถเดโมมีไหม')).kind).toBe('democar')
    expect(demoCarAnswer([{ status: 'demo', model: 'S07', color: 'ขาว' }, { status: 'available', model: 'S05' }])).toMatchObject({ n: 1 })
  })
  it('เงินเดือนเท่าไหร่ถึงออกรุ่นนี้ได้', () => {
    for (const q of ['S07 ต้องเงินเดือนเท่าไหร่', 'ซื้อ S07 ต้องมีเงินเดือนเท่าไหร่', 'เงินเดือนเท่าไหร่ถึงออก S07 ได้', 'ฐานเงินเดือนเท่าไหร่ถึงจัด S07 ผ่าน']) expect(parseBudgetAsk(q)?.needFor, q).toBe('S07')
    expect(parseBudgetAsk('เงินเดือน 30000 ออก S07 ได้ไหม').model).toBe('S07')
    expect(parseBudgetAsk('เงินเดือนเท่าไหร่')).toBeNull()
    const t = budgetText(parseBudgetAsk('S07 ต้องเงินเดือนเท่าไหร่'), [{ brand: 'Deepal', model: 'S07', price: 1000000, year: 2026 }])
    expect(t.match(/→ รายได้/g)).toHaveLength(5)
  })
  it('ประโยคที่ลูกค้าถามเรื่องกู้', () => {
    const m = { 'เงินเดือน 30000 กู้ได้เท่าไหร่': 'เงินเดือน 30000 ซื้อรุ่นไหนได้', 'รายได้ 40000 กู้ผ่านไหม': 'รายได้ 40000 ซื้อรุ่นไหนได้', 'ฟรีแลนซ์กู้ได้ไหม': 'เอกสารไฟแนนซ์ ฟรีแลนซ์', 'จัดเต็มได้ไหม': 'ออกรถดาวน์ 0 ได้ไหม', 'มานะส่งบัตรมาหรือยัง': 'เอกสารของมานะ', 'ใบเสนอร้านอื่นของมานะ': 'เอกสารของมานะ', 'มานะกู้ได้เท่าไหร่': 'มานะยอดจัดเท่าไหร่', 'ไฟแนนซ์รอผลกี่คน': 'ใครรอผลไฟแนนซ์' }
    for (const [q, a] of Object.entries(m)) expect(normalizeQuery(q), q).toBe(a)
  })
})
