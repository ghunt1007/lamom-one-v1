import { describe, it, expect } from 'vitest'
import { otherIncome, shopIncome } from './opex.js'
import { profitOf } from './moneyBook.js'
import { breakEvenFacts } from './breakEven.js'
import { budgetActuals, budgetRows, budgetView } from './budgetBook.js'

const jobs = [
  { id: 'j1', jobNo: 'JC-1', status: 'done', doneAt: '2026-12-10', labor: 1000, parts: [{ name: 'ผ้าเบรก', qty: 2, price: 600, cost: 400 }, { name: 'น้ำยา', qty: 1, price: 300 }] },
  { id: 'j2', status: 'waiting', createdAt: '2026-12-11', labor: 900, parts: [] },
]
const shop = [{ id: 's1', date: '2026-12-12', items: [{ price: 500, cost: 300, qty: 2 }, { price: 900, qty: 1 }], total: 1900 }, { id: 's2', date: '2026-12-12', cancelled: true, items: [{ price: 500, cost: 1, qty: 1 }] }]

describe('งานซ่อมและของแต่งเข้ากำไรของร้าน', () => {
  it('ค่าแรงบวกกำไรอะไหล่ที่รู้ต้นทุน เฉพาะงานที่ปิดแล้ว', () => {
    const p = profitOf({ jobs, shop, payroll: [] }, '2026-12')
    expect(p).toMatchObject({ service: 2500, svc: 1400, svcBlind: 300, other: 400, net: 1800 })
    expect(shopIncome(shop)).toHaveLength(1)
  })
  it('รายรับงานซ่อมที่กรอกเองในเดือนที่มีใบงาน ไม่นับซ้ำ', () => {
    const typed = [{ type: 'income', cat: 'service', date: '2026-12-31', amount: 1400, desc: 'รวมงานซ่อม' }, { type: 'income', cat: 'service', date: '2026-11-30', amount: 700 }]
    expect(otherIncome(typed, [], [], [], jobs).map(e => e.amt)).toEqual([1400, 700])
  })
  it('ปิดงบ จุดคุ้มทุน และงบประมาณ ได้กำไรงานซ่อมเท่ากัน', () => {
    expect(breakEvenFacts({ jobs, months: ['2026-12'] }).service).toBe(1400)
    const v = budgetView(budgetRows({}), budgetActuals({ jobs, shop }, 2026), 12, 12)
    expect(v.net).toBe(profitOf({ jobs, shop }, '2026-12').net)
  })
})
