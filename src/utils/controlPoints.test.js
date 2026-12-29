import { describe, it, expect } from 'vitest'
import { controlPoints } from './controlPoints.js'
import { payBad, payWarnings, payLine } from './refundPay.js'
import { openJob } from './techBoard.js'
const keys = (d, ym = '2026-12') => controlPoints(d, ym, '2026-12-29').map(x => `${x.key}:${x.n}`)
describe('บัญชีรับเงินคืน', () => {
  it('ไม่กรอกเลยผ่าน กรอกไม่ครบไม่ผ่าน', () => {
    expect(payBad({ refundAccName: 'ก' })).toBe(''); expect(payBad({ refundBank: 'กสิกรไทย', refundAccNo: '123' })).toContain('หลัก')
    expect(payBad({ refundAccNo: '1234567890' })).toContain('ธนาคาร'); expect(payBad({ refundBank: 'กสิกรไทย', refundAccNo: '123-4-56789-0', refundAccName: 'ก' })).toBe('')
  })
  it('เตือนชื่อไม่ตรงและบัญชีซ้ำคนอื่น', () => {
    const a = { id: '1', custName: 'นายสมชาย ใจดี', refundBank: 'กสิกรไทย', refundAccNo: '123-4-56789-0', refundAccName: 'สมชาย ใจดี' }
    expect(payWarnings(a, [a])).toEqual([]); expect(payLine(a)).toBe('กสิกรไทย 123-4-56789-0 สมชาย ใจดี')
    expect(payWarnings({ ...a, refundAccName: 'วิภา' }, [])[0]).toContain('ไม่ตรง')
    expect(payWarnings(a, [{ id: '2', customer: 'คุณมานี', refundAccNo: '1234567890' }])[0]).toContain('คุณมานี')
    expect(payWarnings({ id: '3' })).toHaveLength(1)
  })
})
describe('จุดเสี่ยงก่อนปิดเดือน', () => {
  it('ไม่มีอะไรผิด = ว่าง', () => expect(controlPoints({}, '2026-12', '2026-12-29')).toEqual([]))
  it('นับเฉพาะเดือนนั้นและที่อนุมัติแล้ว', () => {
    const c = { id: '1', staffName: 'วิภา', approvedBy: 'วิภา', status: 'approved', date: '2026-12-03', amount: 500, receipt: false }
    expect(keys({ claims: [c, { ...c, status: 'pending' }, { ...c, date: '2026-11-03' }, { ...c, deleted: true }, { ...c, approvedBy: 'เอก', receipt: true }] })).toEqual(['self:1', 'receipt:1'])
  })
  it('ใบสั่งซื้อไม่มียอด คืนเงินไม่มีหลักฐาน งานค้าง', () => {
    expect(keys({
      pos: [{ requestDate: '2026-12-02T03:00:00Z', amount: 0, supplier: 'ก', status: 'pending' }, { requestDate: '2026-12-02T03:00:00Z', amount: 5, supplier: 'ก', status: 'pending' }],
      bookings: [{ status: 'ถอนจอง', refundStatus: 'คืนเงินแล้ว', refundAmount: 5000, refundedAt: '2026-12-05', custName: 'ก' }, { status: 'ถอนจอง', refundStatus: 'คืนเงินแล้ว', refundAmount: 5000, refundedAt: '2026-12-05', refundAccNo: '1234567890' }],
      jobs: [{ status: 'inprogress', createdAt: '2026-12-01T03:00:00Z' }, { status: 'delivered', createdAt: '2026-12-01T03:00:00Z' }, { status: 'done', createdAt: '2026-12-01T03:00:00Z' }, { status: 'waiting', createdAt: '2026-12-20T03:00:00Z' }],
    })).toEqual(['po:1', 'refund:1', 'jobs:1'])
  })
  it('รถที่ส่งคืนลูกค้าแล้วไม่ใช่งานค้าง', () => { expect(openJob({ status: 'delivered' })).toBe(false) })
  it('เคลมค่าย: ลืมเปิด และค้างนาน · อ่านเคลมไม่ได้ไม่เดา', () => {
    const jobs = [{ id: 1, jobNo: 'J1', plate: 'ก 1', type: 'warranty', status: 'delivered', doneAt: '2026-12-01', createdAt: '2026-12-01' }], warranty = [{ plate: 'ข 2', status: 'submitted', submitted: '2026-11-01' }]
    expect(controlPoints({ jobs, warranty }, '2026-12', '2026-12-29').map(x => x.key)).toEqual(['noclaim', 'claimlate'])
    expect(controlPoints({ jobs }, '2026-12', '2026-12-29')).toEqual([])
  })
  it('รถที่ขายต่ำกว่าทุน และยังไม่ลงค่าคอม', () => {
    const b = { status: 'ส่งมอบแล้ว', cutDate: '2026-12-10', price: 800000, cost: 750000, com70: 3000, salesName: 'บี', custName: 'เอ' }
    expect(keys({ bookings: [b, { ...b, cost: 820000 }, { ...b, com70: 0 }, { ...b, com70: 0, cutDate: '2026-11-10' }, { ...b, cost: 0 }] })).toEqual(['loss:1', 'nocom:1'])
  })
})
