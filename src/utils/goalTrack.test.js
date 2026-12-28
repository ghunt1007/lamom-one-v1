import { describe, it, expect } from 'vitest'
import { goalPeriod, goalState, isAuto } from './goalTrack.js'

const today = '2026-12-16'
const sales = [
  { id: 'a', delivered: true, date: '2026-12-02', soldDate: '2026-12-02', salePrice: 800000 },
  { id: 'b', delivered: true, date: '2026-12-10', soldDate: '2026-12-10', salePrice: 700000 },
  { id: 'c', delivered: true, date: '2026-10-10', soldDate: '2026-10-10', salePrice: 700000 },
  { id: 'd', delivered: false, date: '2026-12-11', salePrice: 900000 },
]
describe('เป้าหมายการเงิน', () => {
  it('ช่วงของเป้า', () => {
    expect(goalPeriod('รายเดือน', today).from).toBe('2026-12-01')
    expect(goalPeriod('รายไตรมาส', today).from).toBe('2026-10-01')
    expect(goalPeriod('รายปี', today).to).toBe('2026-12-31')
  })
  it('นับรถและยอดขายที่ส่งมอบจริงให้เอง', () => {
    expect(goalState({ cat: 'units', period: 'รายเดือน', target: 4, track: 'auto' }, { sales }, today).value).toBe(2)
    expect(goalState({ cat: 'units', period: 'รายไตรมาส', target: 4, track: 'auto' }, { sales }, today).value).toBe(3)
    expect(goalState({ cat: 'revenue', period: 'รายเดือน', target: 3e6, track: 'auto' }, { sales }, today)).toMatchObject({ value: 1500000, pct: 50, word: 'ตามแผน' })
  })
  it('เป้าเดิมใช้ค่าที่กรอกเอง และประเภทที่ระบบนับไม่ได้ไม่เป็นอัตโนมัติ', () => {
    expect(goalState({ cat: 'units', period: 'รายเดือน', target: 10, current: 1 }, { sales }, today)).toMatchObject({ value: 1, word: 'ช้ากว่าแผน' })
    expect(isAuto({ cat: 'cashflow', track: 'auto' })).toBe(false)
  })
  it('ถึงเป้า และไม่มีเป้า', () => {
    expect(goalState({ cat: 'profit', period: 'รายเดือน', target: 5, current: 6 }, {}, today).word).toBe('ถึงเป้าแล้ว')
    expect(goalState({ cat: 'profit', period: 'รายเดือน', target: 0, current: 6 }, {}, today).pct).toBe(null)
  })
})
