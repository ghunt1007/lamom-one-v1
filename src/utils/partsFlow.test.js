import { describe, it, expect } from 'vitest'
import { jobParts, jobTotal, stockMoves, overdrawn, receiveMoves, partsAnalysis, averageCost, costJumps, samePrice } from './partsFlow.js'
const stock = [{ id: 'p1', sku: 'BRK-01', name: 'ผ้าเบรกหน้า', qty: 4, unitCost: 800, unitPrice: 1200, createdAt: '2026-06-01' }, { id: 'p2', sku: 'FLT-9', name: 'กรองแอร์', qty: 10, unitCost: 100, unitPrice: 0, createdAt: '2026-12-01' }]
describe('อะไหล่ครบวงจร (v1.0.3265)', () => {
  it('ใบงานเก่าที่อะไหล่เป็นข้อความยังอ่านได้ และรวมเงินถูก', () => {
    expect(jobParts({ parts: ['น้ำยาหล่อเย็น'] })[0]).toMatchObject({ name: 'น้ำยาหล่อเย็น', qty: 1, price: 0 })
    expect(jobTotal({ labor: 500, parts: [{ partId: 'p1', name: 'ผ้าเบรก', qty: 2, price: 1200 }] })).toBe(2900)
    expect(jobTotal({ labor: 500, partsCost: 300 })).toBe(800)
  })
  it('แก้ใบงาน → ตัด/คืนเฉพาะส่วนต่าง', () => {
    const p = (partId, qty) => ({ partId, name: partId, qty })
    expect(stockMoves([], [p('p1', 2)])).toEqual([{ partId: 'p1', delta: -2 }])
    expect(stockMoves([p('p1', 2)], [p('p1', 1), p('p2', 1)])).toEqual([{ partId: 'p1', delta: 1 }, { partId: 'p2', delta: -1 }])
    expect(stockMoves([p('p1', 2)], [p('p1', 2)])).toEqual([])
    expect(stockMoves(['ข้อความ'], [])).toEqual([])
    expect(overdrawn([{ partId: 'p1', delta: -5 }], stock)).toEqual([{ name: 'ผ้าเบรกหน้า', have: 4, need: 5 }])
  })
  it('รับของ: รหัสหรือชื่อตรงเพิ่มสต็อกเดิม ไม่ตรงสร้างใหม่ และไม่รับเกินที่สั่ง', () => {
    const items = [{ partNo: 'NEW-1', name: 'ผ้าเบรก หน้า', qty: 5, received: 3 }, { partNo: 'flt-9', name: 'x', qty: 2, received: 0 }, { partNo: 'NEW-3', name: 'ใบปัด', qty: 1, received: 0 }]
    const r = receiveMoves(items, [9, 1, 1], stock)
    expect(r.adds.map(a => [a.part.id, a.qty])).toEqual([['p1', 2], ['p2', 1]])
    expect(r.creates.map(c => c.item.name)).toEqual(['ใบปัด'])
  })
  it('วิเคราะห์จากการใช้จริง ไม่เดาวันค้างหรือกำไร', () => {
    const jobs = [{ createdAt: '2026-12-20T03:00:00Z', parts: [{ partId: 'p2', name: 'กรองแอร์', qty: 30, price: 250, cost: 100 }] }, { createdAt: '2026-01-01', parts: [{ partId: 'p1', qty: 9, price: 1 }] }]
    const [a, b] = partsAnalysis(stock, jobs, { today: '2026-12-28' })
    expect(a).toMatchObject({ used: 0, cls: 'dead', margin: 33, idle: 210 })
    expect(b).toMatchObject({ used: 30, revenue: 7500, profit: 4500, turn: 1, cls: 'fast', margin: null, idle: 8 })
  })
})

describe('ทุนอะไหล่ถัวเฉลี่ยและค่าส่ง', () => {
  const P = { id: 'p', name: 'ผ้าเบรก', qty: 6, unitCost: 800, unitPrice: 1200 }
  it('ถัวเฉลี่ยกับของเดิม และเฉลี่ยค่าส่งตามมูลค่า', () => {
    expect([averageCost(P, 2, 1000), averageCost({ ...P, qty: 0 }, 2, 1000), averageCost(P, 2, 0)]).toEqual([850, 1000, 800])
    const items = [{ partId: 'p', name: 'ผ้าเบรก', qty: 2, received: 0, unitCost: 1000 }, { name: 'ใหม่', qty: 1, received: 0, unitCost: 2000 }, { name: 'แถม', qty: 1, received: 0, unitCost: 0 }]
    const r = receiveMoves(items, [2, 1, 1], [P], 400)
    expect(r.adds[0]).toMatchObject({ cost: 1100, was: 800, newCost: 875 }); expect(r.creates.map(c => c.cost)).toEqual([2200, 0])
  })
  it('ตัวเดียวกันสองบรรทัดคิดต่อกัน และเตือนครั้งเดียว', () => {
    const it2 = c => ({ partId: 'p', name: 'x', qty: 2, received: 0, unitCost: c }), r = receiveMoves([it2(1000), it2(1000)], [2, 2], [P])
    expect(r.adds.map(a => a.newCost)).toEqual([850, 880]); expect(costJumps(r.adds)).toMatchObject([{ now: 880, before: 33, after: 27, suggest: 1320 }])
    expect(samePrice(50, 10, 11)).toBe(55)
  })
})
