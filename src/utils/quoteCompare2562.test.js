// (v1.0.2562) เทียบใบเสนอหลายรุ่นของลูกค้าคนเดียวกันในหน้าลิงก์
import { describe, it, expect } from 'vitest'
import { compareQuotes } from './quoteShare.js'

const Q = { id: 'q1', customerId: 'c1', phone: '081-234-5678', vehicleLabel: 'DEEPAL S07', finalPrice: 1149000, createdDate: '2026-12-20' }
const O = (x) => ({ id: 'q' + Math.random(), customerId: 'c1', vehicleLabel: 'DEEPAL S05', finalPrice: 899000, monthlyPayment: 9900, term: 72, downPayment: 150000, createdDate: '2026-12-18', ...x })
describe('compareQuotes', () => {
  it('same customer open quotes only, no internal data', () => {
    const rows = [Q, O({ shareToken: 'ABCDEFGHJKLMNPQRSTUVWX', notes: 'ภายใน', phone: '0812345678' }), O({ status: 'rejected' }), O({ bookingId: 'b1' }), O({ customerId: 'c2' }), O({ createdDate: '2026-10-01' }), O({ deleted: true })]
    const c = compareQuotes(Q, rows, '2026-12-21')
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ car: 'DEEPAL S05', total: 899000, monthly: 9900, term: 72, down: 150000 })
    expect(c[0].link).toMatch(/quote\.html\?t=ABCDEFGHJKLMNPQRSTUVWX$/)
    const all = JSON.stringify(c); expect(all).not.toContain('ภายใน'); expect(all).not.toContain('0812345678')
  })
  it('matches by phone when no customer id, dedupes, max 3', () => {
    const q = { ...Q, customerId: '' }
    const rows = [1, 2, 3, 4, 5].map(i => O({ customerId: '', phone: '0812345678', finalPrice: 800000 + i })).concat([O({ customerId: '', phone: '0812345678', finalPrice: 800001 })])
    expect(compareQuotes(q, rows, '2026-12-21')).toHaveLength(3)
    expect(compareQuotes({ ...q, phone: '' }, rows, '2026-12-21')).toHaveLength(0)
  })
})
