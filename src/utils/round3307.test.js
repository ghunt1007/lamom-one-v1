import { describe, it, expect } from 'vitest'
import { modelYearView } from './modelYear.js'
import { moodBoard } from './moodBoard.js'
describe('รุ่นปีและความรู้สึกทีม', () => {
  it('นับรถปีเก่าจากสต็อกจริง ไม่ว่าจะลงปี พ.ศ. หรือ ค.ศ.', () => {
    const v = (id, x) => ({ id, brand: 'DEEPAL', model: 'S07', status: 'available', year: 2026, cost: 100, ...x })
    const g = modelYearView({ changes: [{ id: 'c', model: 'DEEPAL S07', oldYear: 2569, newYear: 2570, effectiveDate: '2027-01-15', oldPrice: 10, newPrice: 15 }], vehicles: [v('1'), v('2', { status: 'reserved' }), v('3', { status: 'sold' }), v('4', { year: 2027 }), v('5', { model: 'L07', year: 2025, cost: 0 }), v('6', { model: 'S05', year: 2026 })], today: '2026-12-29' })
    expect(g.rows[0].old.map(x => x.id)).toEqual(['1', '2']); expect(g.rows[0]).toMatchObject({ free: 1, live: false, days: 17, gap: 5 })
    expect(g.other.map(x => x.id)).toEqual(['5']); expect([g.oldCars, g.oldCost, g.noCost]).toEqual([3, 200, 1])
  })
  it('ตอบซ้ำนับครั้งล่าสุด ไม่มีคนตอบไม่มีค่าเฉลี่ย', () => {
    const r = (uid, date, score, createdAt = '') => ({ uid, staff: uid, date, score, dept: 'ขาย', createdAt })
    const rows = [r('a', '2026-12-29', 1, '1'), r('a', '2026-12-29', 4, '2'), r('b', '2026-12-29', 2), r('b', '2026-12-28', 1), r('b', '2026-12-27', 2)]
    expect(moodBoard(rows, { date: '2026-12-29', people: 4 })).toMatchObject({ avg: 3, count: 2, rate: 50, care: ['b'] })
    expect(moodBoard(rows, { date: '2026-12-01' }).avg).toBeNull()
  })
})
