import { describe, it, expect } from 'vitest'
import { sideJobCard, closeSideJob } from './sideJobs.js'
import { closedIn, serviceRevenue } from './serviceRev.js'
import { waitingRows } from './cashierFlow.js'
const now = '2026-12-28T05:00:00.000Z', src = { id: 'abcde12345', customer: 'มาลี', plate: '1กก 1', model: '—', price: 900 }
describe('งานเร็ว ตัวถัง ล้างรถ', () => {
  it('เสร็จแล้วนับเป็นรายได้ศูนย์และขึ้นรอเก็บเงิน', () => {
    const j = { id: 'j1', ...sideJobCard('quick', src, { amount: 900, desc: 'เปลี่ยนน้ำมันเครื่อง', now }) }
    expect(serviceRevenue(closedIn([j], '2026-12'))).toBe(900)
    expect(waitingRows({ jobs: [j], today: '2026-12-28' })[0]).toMatchObject({ customer: 'มาลี', amount: 900 })
    expect(j.model).toBe('')
  })
  it('ฟรีหรือเคยเปิดใบแล้ว ไม่เปิดซ้ำ', () => {
    expect(sideJobCard('wash', src, { amount: 0, now })).toBe(null)
    expect(sideJobCard('wash', { ...src, jobCardId: 'x' }, { amount: 100, now })).toBe(null)
  })
  it('เปิดใบงานไม่สำเร็จ งานต้องยังไม่ปิด', async () => {
    const log = [], db = { createDoc: async () => { throw new Error('x') }, updateDocData: async () => log.push(1) }
    await expect(closeSideJob(db, 'body', src, { status: 'completed' }, { amount: 5, now })).rejects.toThrow()
    expect(log).toEqual([])
  })
})
import { payWrites } from './cashierFlow.js'
import { oldReceipts } from './oldReceipts.js'
describe('งวดผ่อนที่จุดรับเงิน', () => {
  const p = { id: 'p1', customer: 'ก', model: 'S05', monthly: 5000, paid: 2, totalInst: 4, nextDate: '2026-12-20', paidHistory: [{ date: '2026-11-20', amount: 5000 }] }
  const today = '2026-12-28', row = x => waitingRows({ plans: [{ ...p, ...x }], today })[0]
  it('ถึงกำหนดแล้วขึ้น รับครบเลื่อนงวด รับบางส่วนยังค้าง', () => {
    expect(row()).toMatchObject({ amount: 5000, late: true, count: true, desc: 'งวด 3/4 S05' })
    expect(payWrites(row(), 5000, today)[0].patch).toMatchObject({ paid: 3, status: 'current', nextDate: '2027-01-20', paidSoFar: 0 })
    expect(payWrites(row(), 2000, today)[0].patch).toEqual({ paidSoFar: 2000 })
    expect(row({ paidSoFar: 2000 }).amount).toBe(3000)
    expect(payWrites(row({ paid: 3 }), 5000, today)[0].patch).toMatchObject({ paid: 4, status: 'completed', nextDate: '' })
  })
  it('ยังไม่ถึงกำหนด: 7 วันก่อนขึ้นแต่ไม่นับ ไกลกว่านั้นไม่ขึ้น เว้นแต่เปิดมารับ', () => {
    expect(row({ nextDate: '2027-01-02' })).toMatchObject({ count: false, late: false })
    expect(row({ nextDate: '2027-02-02' })).toBeUndefined()
    expect(waitingRows({ plans: [{ ...p, nextDate: '2027-02-02' }], want: 'inst:p1', today })).toHaveLength(1)
    expect(row({ status: 'completed' })).toBeUndefined()
  })
  it('ใบเสร็จเดิมย้ายครั้งเดียว ใบที่ปฏิเสธไม่ย้าย', () => {
    const r = { id: 'r', vendor: 'ปั๊ม', cat: 'ค่าน้ำมัน', amount: 800, date: '2026-12-01', status: 'approved', staff: 'ก' }
    expect(oldReceipts([r, { ...r, claimId: 'x' }, { ...r, status: 'rejected' }])).toHaveLength(1)
    expect(oldReceipts([r])[0].claim).toMatchObject({ cat: 'fuel', status: 'approved', amount: 800 })
  })
})
