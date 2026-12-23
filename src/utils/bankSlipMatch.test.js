import { describe, it, expect } from 'vitest'
import { bankSlipMatch, bankSlipLines } from './bankSlipMatch.js'

const bk = (id, amount, paidAt, more = {}) => ({ id, bookingNo: 'BK-' + id, custName: 'ลูกค้า ' + id, status: 'ยอดจองคงค้าง', paymentVerifyStatus: 'รอการเงินยืนยัน', paymentVerifyRequestedAt: '2026-12-22', paymentSlip: { amount, paidAt }, ...more })
const tx = (date, amount, more = {}) => ({ date, amount, desc: 'โอน', ...more })

describe('bankSlipMatch', () => {
  it('ยอดตรง วันห่างไม่เกิน 1 วัน', () => {
    const m = bankSlipMatch([tx('2026-12-22', 5000), tx('2026-12-21', 10000), tx('2026-12-10', 7000), tx('2026-12-22', -3000)], [bk('1', 5000, '2026-12-21T23:50'), bk('2', 10000, '2026-12-21'), bk('3', 7000, '2026-12-21'), bk('4', 3000, '2026-12-22')])
    expect(m.ok.map(x => x.b.id)).toEqual(['1', '2']); expect(m.unsure).toEqual([])
    expect(bankSlipLines(m).join('\n')).toContain('ลูกค้า 1 (BK-1) · 5,000 บาท · เข้าบัญชี 22/12/2569')
  })
  it('สองคนโอนยอดเท่ากันวันเดียวกัน: เงินเข้าสองแถว = ผ่านทั้งคู่ · แถวเดียว = ไม่ยืนยันให้ใคร', () => {
    const two = [bk('1', 5000, '2026-12-22'), bk('2', 5000, '2026-12-22')]
    expect(bankSlipMatch([tx('2026-12-22', 5000), tx('2026-12-22', 5000)], two).ok).toHaveLength(2)
    const one = bankSlipMatch([tx('2026-12-22', 5000)], two)
    expect(one.ok).toHaveLength(0); expect(one.unsure).toHaveLength(2)
  })
  it('ใบที่มี 2 สลิป ต้องเจอครบทั้งสอง · ใบที่ถอน/ยืนยันแล้ว/แถวที่จับคู่แล้ว ไม่นับ', () => {
    const b = bk('1', 150000, '2026-12-22', { slipsWait: [{ amount: 5000, paidAt: '2026-12-20' }] })
    expect(bankSlipMatch([tx('2026-12-22', 150000)], [b])).toMatchObject({ ok: [], unsure: [b] })
    expect(bankSlipMatch([tx('2026-12-22', 150000), tx('2026-12-20', 5000)], [b]).ok).toHaveLength(1)
    expect(bankSlipMatch([tx('2026-12-22', 5000)], [bk('2', 5000, '2026-12-22', { status: 'ถอนจอง' }), bk('3', 5000, '2026-12-22', { paymentVerifyStatus: 'ยืนยันแล้ว' })]).wait).toBe(0)
    expect(bankSlipMatch([tx('2026-12-22', 5000, { matched: 'IV1' })], [bk('4', 5000, '2026-12-22')]).ok).toHaveLength(0)
  })
})
