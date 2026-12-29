import { describe, it, expect } from 'vitest'
import { floorInterest, floorIssues, bankDiff, totalAt, floorMorningLine, soldDates } from './floorPlan.js'
import { floorPlanAnswer } from './opsQuestions.js'

const T = '2026-12-29', V = 'LS6A2E0F1RA000001'
const u = (x = {}) => ({ id: 'a', status: 'active', model: 'S07', vin: V, principal: 1000000, drawDate: '2026-12-01', ...x })
const bk = (x = {}) => ({ vin: V.toLowerCase(), status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-20', custName: 'ก', ...x })
describe('v1.0.3367 สินเชื่อสต็อก', () => {
  it('ดอกเบี้ยหักช่วงปลอดดอกเบี้ย ยังไม่ตั้งอัตราไม่คิดให้', () => {
    expect(floorInterest(u(), { rate: 3.65 }, '2026-12-11')).toBeCloseTo(1000)
    expect(floorInterest(u(), { rate: 3.65, freeDays: 5 }, '2026-12-11')).toBeCloseTo(500)
    expect(floorInterest(u(), { rate: 3.65, freeDays: 60 }, T)).toBe(0)
    expect(floorInterest(u(), {}, T)).toBeNull(); expect(floorInterest(u(), { rate: 0 }, T)).toBe(0)
  })
  it('ขายแล้วยังไม่ปิดยอด: จับด้วยเลขตัวถัง และรู้ว่าเลยกำหนดกี่วัน', () => {
    const f = floorIssues([u(), u({ id: 'b', vin: '' }), u({ id: 'c', vin: 'LS6A2E0F1RA000002' })], { payDays: 3 }, [bk(), bk({ vin: 'LS6A2E0F1RA000002', status: 'รอส่งมอบ' })], T)
    expect(f.soldOpen).toHaveLength(1); expect(f.soldOpen[0]).toMatchObject({ due: '2026-12-23', late: 6 })
    expect(f.total).toBe(3000000)
    expect(floorIssues([u({ status: 'paid' })], {}, [bk()], T).soldOpen).toEqual([])
    expect(floorIssues([u(), u({ id: 'z' })], {}, [], T).twice).toHaveLength(1)
    expect(soldDates([bk({ deleted: true })]).size).toBe(0)
  })
  it('เทียบยอดแบงก์ และบรรทัดเช้า', () => {
    const l = [u({ drawDate: '2026-12-01' }), u({ drawDate: '2026-12-20' }), u({ status: 'paid', paidDate: '2026-12-10' }), u({ status: 'paid' })]
    expect([totalAt(l, '2026-12-05'), totalAt(l, '2026-12-10'), totalAt(l, T)]).toEqual([2000000, 1000000, 2000000])
    expect(bankDiff({}, 5)).toBeNull(); expect(bankDiff({ bankBal: 0 }, 5)).toBe(5); expect(bankDiff({ bankBal: 8 }, 5)).toBe(-3)
    expect(floorMorningLine([u(), { kind: 'settings', payDays: 3 }], [bk()], T)).toContain('1 คัน 1,000,000 บาท: S07 (ขาย 20/12/2569 เลยกำหนดปิดยอด 6 วัน)')
    expect(floorMorningLine([u()], [], T)).toBe('')
  })
  it('LAMI บอกคันที่ขายแล้วยังไม่ปิดยอด และหักช่วงปลอดดอกเบี้ย', () => {
    const t = floorPlanAnswer([u(), { kind: 'settings', rate: 3.65, freeDays: 18 }], { today: T, bookings: [bk()] }).text
    expect(t).toContain('ขายแล้วยังไม่ปิดยอด 1 คัน'); expect(t).toContain('ถึงวันนี้ ฿1,000')
  })
})
import { monthInterest } from './floorPlan.js'
describe('ดอกเบี้ยของเดือน', () => {
  const cfg = { rate: 3.65, freeDays: 10 }, u = (o = {}) => ({ status: 'active', drawDate: '2026-11-01', principal: 1000000, ...o }) // วันละ 100 บาท
  it('นับเฉพาะวันของเดือนนั้น หลังช่วงปลอดดอกเบี้ย และหยุดที่วันปิดยอด', () => {
    expect(monthInterest([u()], cfg, '2026-11', '2026-12-29')).toBe(2000); expect(monthInterest([u()], cfg, '2026-12', '2026-12-29')).toBe(2800)
    expect(monthInterest([u({ status: 'paid', paidDate: '2026-12-11' })], cfg, '2026-12', '2026-12-29')).toBe(1000); expect(monthInterest([u({ status: 'paid', paidDate: '2026-11-20' })], cfg, '2026-12', '2026-12-29')).toBe(0)
    expect(monthInterest([u()], {}, '2026-12', '2026-12-29')).toBe(null)
  })
})
