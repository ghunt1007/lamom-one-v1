import { describe, it, expect } from 'vitest'
import { withActual, targetState, isAuto } from './teamTarget.js'
const T = '2026-12-15'
describe('เป้าทีม', () => {
  const sales = [{ id: 'a', delivered: true, soldDate: '2026-12-02', date: '2026-12-02', salePrice: 1000000 }, { id: 'b', delivered: true, soldDate: '2026-11-02', date: '2026-11-02', salePrice: 500000 }, { id: 'c', delivered: false, date: '2026-12-03', salePrice: 9 }]
  it('นับผลจริงตามเดือนของเป้า ข้ามที่ลบแล้ว', () => {
    const r = withActual([{ metric: 'units', period: '2026-12', target: 2, actual: 0 }, { metric: 'revenue', period: '2026-11', target: 1 }, { metric: 'units', period: '2026-12', team: 'A', actual: 7 }, { metric: 'csat', period: '2026-12' }, { metric: 'units', deleted: true }], { sales }, T)
    expect(r.map(x => [x.auto, x.actual])).toEqual([[true, 1], [true, 500000], [false, 7], [true, null]])
  })
  it('เทียบกับเวลาที่ผ่านไป', () => {
    expect(targetState({ metric: 'units', period: '2026-12', target: 10, actual: 5 }, T).word).toBe('ตามแผน')
    expect(targetState({ metric: 'units', period: '2026-11', target: 10, actual: 5 }, T).word).toBe('ไม่ถึงเป้า')
    expect(targetState({ metric: 'csat', period: '2026-12', target: 90, actual: null }, T).pct).toBe(null)
  })
  it('ทีมย่อยหรือเลือกกรอกเอง ไม่นับให้', () => { expect(isAuto({ metric: 'units', track: 'manual' })).toBe(false); expect(isAuto({ metric: 'other' })).toBe(false) })
})
