import { describe, it, expect } from 'vitest'
import { bankBooks, finArrived } from './bankBooks.js'
import { suggestMatches } from './bankMatch.js'

const T = '2026-12-29', bk = (id, x) => ({ id, custName: 'ลูกค้า ' + id, model: 'S07', financeCo: 'SCB', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-24', financeAmount: 600000, ...x })
describe('รายการที่ควรเห็นในบัญชีธนาคาร', () => {
  it('ค่ารถที่รอและที่โอนแล้ว เงินเดือน คืนจอง มัดจำ', () => {
    const b = bankBooks({ bookings: [bk('a'), bk('b', { financeAmount: 500000, finPaidAmount: 500000, finPaidDate: '2026-12-27' }), { id: 'c', custName: 'ถอน', status: 'ถอนจอง', bookingDeposit: 5000, bookingDate: '2026-12-01', refundStatus: 'คืนเงินแล้ว', refundedAt: '2026-12-20' }],
      payroll: [{ id: 'p', staffName: 'กมล', status: 'paid', paidAt: '2026-12-28', base: 20000, sso: 750 }], deposits: [{ id: 'd', amount: 3000, method: 'โอน', date: '2026-12-26' }, { id: 'e', amount: 900, method: 'เงินสด', date: '2026-12-26' }], manual: [{ id: 'm', type: 'expense', amount: 200, date: '2026-12-26' }, { id: 'x', poId: 'z', type: 'expense', amount: 1, date: '2026-12-26' }] }, T)
    expect(b.map(x => [x.kind, x.amount])).toEqual([['fin', 500000], ['finwait', 600000], ['refund', -5000], ['wage', -19250], ['dep', 3000], ['manual', -200]])
  })
  it('เงินก้อนใหญ่ที่ยอดตรงคันเดียว เสนอคู่ให้แม้ห่างหลายวัน · สองคันยอดเท่ากันให้เลือกเอง', () => {
    const t = [{ id: 't', date: '2026-12-29', desc: 'BULK CREDIT', amount: 600000 }]
    expect(suggestMatches(t, bankBooks({ bookings: [bk('a')] }, T)).sure).toHaveLength(1)
    expect(suggestMatches(t, bankBooks({ bookings: [bk('a'), bk('b')] }, T))).toMatchObject({ sure: [], unsure: [{ options: [{}, {}] }] })
    expect(finArrived(t[0])).toMatchObject({ finPaidAmount: 600000, finPaidDate: '2026-12-29' })
  })
})
