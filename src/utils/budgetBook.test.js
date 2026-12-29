import { describe, it, expect } from 'vitest'
import { budgetRows, budgetDoc, budgetActuals, budgetView, budgetText } from './budgetBook.js'

const doc = { revenue: [{ name: 'ยอดขายรถยนต์', budgets: Array(12).fill(1000000), actuals: Array(12).fill(999) }], cogs: [], opex: [{ name: 'ค่าเช่าสำนักงาน', budgets: Array(12).fill(10000), actuals: Array(12).fill(0) }, { name: 'ค่าเสื่อมราคา', budgets: Array(12).fill(0), actuals: [500] }] }
const data = {
  sales: [{ delivered: true, date: '2026-02-05', salePrice: 900000, cost: 800000 }, { delivered: false, date: '2026-02-06', salePrice: 5 }],
  jobs: [{ status: 'delivered', doneAt: '2026-02-10', labor: 1000, partsCost: 400 }, { status: 'waiting', labor: 9, createdAt: '2026-02-10' }],
  approvals: [{ status: 'approved', submitDate: '2026-02-11T03:00:00Z', cat: 'repair', amount: 700 }],
  manual: [{ id: 'r', type: 'expense', cat: 'rent', date: '2026-02-01', amount: 25000 }],
}
describe('งบประมาณเทียบของจริง', () => {
  it('ของจริงมาจากระบบทุกหมวด ไม่ใช้ยอดเก่าที่ค้างในเอกสาร', () => {
    const v = budgetView(budgetRows(doc), budgetActuals(data, 2026), 1, 12, 2), row = n => v.cats.flatMap(c => c.rows).find(r => r.name === n)
    expect(row('ยอดขายรถยนต์').actual).toBe(900000); expect(row('รายได้บริการซ่อม').actual).toBe(1000); expect(row('รายได้อะไหล่').actual).toBe(400)
    expect(row('ค่าเช่าสำนักงาน')).toMatchObject({ actual: 25000, budget: 120000, due: 20000 }); expect(row('ค่าใช้จ่ายอื่นๆ').actual).toBe(700); expect(row('ค่าเสื่อมราคา').actual).toBe(500)
    expect(v.net).toBe(900000 + 1400 - 800000 - 25000 - 700 - 500)
    expect(budgetText(v, 2026)).toContain('ค่าเช่าสำนักงาน เกิน ฿5,000')
  })
  it('ไม่รู้ต้นทุนรถ ไม่บอกกำไร · เดือนที่เลือกนับเฉพาะเดือนนั้น', () => {
    const act = budgetActuals({ sales: [{ delivered: true, date: '2026-03-05', salePrice: 900000 }] }, 2026)
    expect(budgetView(budgetRows(doc), act, 3, 3).net).toBeNull(); expect(budgetView(budgetRows(doc), act, 4, 4).cats[0].actual).toBe(0)
  })
  it('ยังไม่ตั้งงบขายรถ ใช้เป้าขายแทนโดยไม่บันทึกทับ', () => {
    const rows = budgetRows(null, Array(12).fill(5)); expect(rows[0]).toMatchObject({ fromTarget: true }); expect(rows[0].budgets[0]).toBe(5)
    expect(budgetDoc(rows).revenue[0].budgets[0]).toBe(0); expect(budgetText(budgetView(rows, budgetActuals({}, 2026), 1, 12), 2026)).toContain('ยังไม่ได้ตั้งงบ')
  })
})

it('budgetOver เตือนเฉพาะเมื่อรวมใบนี้แล้วเกินงบเดือนนั้น', async () => {
  const { budgetOver } = await import('./budgetBook.js')
  const doc = { opex: [{ name: 'ค่าการตลาดโฆษณา', budgets: Array(12).fill(1000) }] }, raw = { claims: [{ status: 'approved', date: '2026-12-02', cat: 'marketing', amount: 800 }] }
  expect(budgetOver(doc, raw, { date: '2026-12-10', cat: 'marketing', amt: 500 })).toMatchObject({ spent: 800, over: 300 })
  expect(budgetOver(doc, raw, { date: '2026-12-10', cat: 'marketing', amt: 200 })).toBeNull()
  expect(budgetOver(doc, raw, { date: '2026-12-10', cat: 'fuel', amt: 9999 })).toBeNull()
  expect(budgetOver(null, raw, { date: '2026-12-10', cat: 'marketing', amt: 5000 })).toBeNull()
})
