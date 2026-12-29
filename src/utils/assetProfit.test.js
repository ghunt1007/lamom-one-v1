import { describe, it, expect } from 'vitest'
import { assetCosts, assetGains } from './bookValue.js'
import { profitOf } from './moneyBook.js'
import { journalOf } from './journalBook.js'
const a = { id: 'a1', name: 'แอร์', cost: 60000, usefulLife: 5, purchaseDate: '2026-10-01', depMethod: 'sl' }
describe('สินทรัพย์เข้ากำไร', () => {
  it('ค่าเสื่อมลงทีละเดือนถึงเดือนนี้ ไม่ลงอนาคต', () => {
    const r = assetCosts([a], '2026-12-29')
    expect(r.map(x => x.month)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(r[0].amt).toBeGreaterThan(900); expect(r[0].amt).toBeLessThan(1100)
  })
  it('ชิ้นที่ลงค่าใช้จ่ายเต็มแล้วหรือลบแล้ว ไม่คิดซ้ำ', () => {
    expect(assetCosts([{ ...a, expensed: 'yes' }, { ...a, deleted: true }], '2026-12-29')).toEqual([])
  })
  const sold = { ...a, disposeHow: 'sold', disposeDate: '2026-11-15', disposePrice: 70000 }
  it('ขายได้เท่าไร กำไรนับแค่ส่วนที่เกินมูลค่าคงเหลือ เงินที่ลงเข้าไม่นับซ้ำ', () => {
    const g = assetGains([sold])[0].amt; expect(g).toBeGreaterThan(10000); expect(g).toBeLessThan(13000)
    const p = profitOf({ assets: [sold], manual: [{ id: 'm', type: 'income', cat: 'asset_sale', date: '2026-11-15', amount: 70000 }] }, '2026-11')
    expect(p.other).toBe(g); expect(p.net).toBe(g - p.opex)
  })
  it('สมุดรายวันของการขายลงตัว', () => {
    const { docs } = journalOf({}, { ym: '2026-11', today: '2026-12-29', assets: [sold] })
    expect(docs.length).toBeGreaterThan(0)
    for (const d of docs) expect(Math.abs(d.lines.reduce((s, l) => s + (l.dr || 0) - (l.cr || 0), 0))).toBeLessThan(0.01)
  })
})
