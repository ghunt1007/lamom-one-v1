import { describe, it, expect } from 'vitest'
import { journalOf, journalSheets, ACCOUNTS } from './journalBook.js'
import { moneyRows, profitOf } from './moneyBook.js'
import { salesRowsFromBookings } from './salesRows.js'

const T = '2026-12-31', bk = { status: 'ส่งมอบแล้ว', bookingDate: '2026-12-01', cutDate: '2026-12-26', actualDeliveryDate: '2026-12-26', price: 1070000, cost: 963000, bookingDeposit: 5000, financeCo: 'กสิกร', financeAmount: 750000, finStatus: 'ผ่าน', custName: 'วิชัย' }
const raw = {
  sales: salesRowsFromBookings([{ id: '1', ...bk }, { id: '2', ...bk, finPaidAmount: 749000, finPaidDate: '2026-12-28', commPaidDate: '2026-12-30', commPaidAmount: 20000, commWht: 600 }, { id: '3', ...bk, status: 'จอง', cutDate: '', actualDeliveryDate: '' }]),
  cancelled: [{ id: '4', status: 'ถอนจอง', bookingDate: '2026-12-02', cancelDate: '2026-12-04', bookingDeposit: 5000, refundAmount: 4000, refundDeduct: 1000, refundStatus: 'คืนเงินแล้ว', refundedAt: '2026-12-06' }],
  payments: [{ id: 'p', time: '2026-12-03T03:00:00Z', desc: 'ค่าซ่อม', method: 'cash', amount: 1500 }, { id: 'q', time: '2026-12-03T03:00:00Z', desc: 'เงินจอง', amount: 5000 }],
  claims: [{ id: 'c1', status: 'paid', date: '2026-12-05', paidDate: '2026-12-10', cat: 'fuel', amount: 500, staffName: 'วิภา' }, { id: 'c2', status: 'paid', date: '2026-12-06', paidDate: '2026-12-25', payrollMonth: '2026-12', cat: 'meals', amount: 300 }],
  petty: [{ id: 'k', type: 'out', status: 'approved', time: '2026-12-07', cat: 'postage', amount: 80 }],
  payroll: [{ staffName: 'วิภา', month: '2026-12', status: 'paid', base: 20000, ot: 500, allowance: 1000, deductions: 200, deduction: 100, ssf: 875, loan: 1000, reimburse: 300, paidAt: '2026-12-25T03:00:00Z' }],
  manual: [{ id: 'm1', type: 'expense', cat: 'rent', desc: 'ค่าเช่า', date: '2026-12-01', amount: 40000 }, { id: 'm2', type: 'expense', cat: 'other_exp', desc: 'จ่ายบิล', date: '2026-12-20', amount: 107, poId: 'o1' }],
}
const pos = [{ id: 'o1', status: 'received', cat: 'parts', supplier: 'ก', billNo: '9', billDate: '2026-12-15', billAmount: 107, billVat: 'yes', paidDate: '2026-12-20' }]
const j = journalOf(raw, { ym: '2026-12', today: T, pos, certs: [{ paymentDate: '2026-12-09', payeeName: 'ช่าง', taxWithheld: 30 }] })
const net = acc => Math.round(j.docs.flatMap(d => d.lines).filter(l => l.acc === acc).reduce((a, l) => a + l.dr - l.cr, 0) * 100) / 100

describe('สมุดรายวัน', () => {
  it('ทุกเอกสารเดบิตเท่ากับเครดิต แต่ละแถวมีข้างเดียว และเลขที่ไม่ซ้ำ', () => {
    for (const d of j.docs) { expect(Math.round(d.lines.reduce((a, l) => a + l.dr - l.cr, 0) * 100)).toBe(0); for (const l of d.lines) expect(l.dr > 0).toBe(!(l.cr > 0)); expect(d.lines.length).toBeGreaterThan(1) }
    expect(new Set(j.docs.map(d => d.ref)).size).toBe(j.docs.length)
  })
  it('ขายรถเช่าซื้อ: แยกเงินจอง ลูกหนี้ไฟแนนซ์ รายได้ก่อนภาษี และต้นทุน', () => {
    expect(net('car')).toBe(-2000000); expect(net('vatout')).toBe(-140000); expect(net('cogs')).toBe(1800000); expect(net('stock')).toBe(-1800000)
    expect(net('ar')).toBe(750000); expect(net('adv')).toBe(-5000) // เหลือคันที่ยังไม่โอน และเงินจองของคันที่ยังไม่ส่งมอบ
    expect(net('wait')).toBe(1000) // ไฟแนนซ์โอนขาดไป 1,000
    expect(net('whtin')).toBe(600); expect(net('comm')).toBe(-20000); expect(net('other')).toBe(-1000)
  })
  it('ใบเบิก เงินเดือน บิลผู้ขาย ล้างค้างจ่ายครบ', () => {
    expect(net('apemp')).toBe(0); expect(net('paywage')).toBe(0); expect(net('ap')).toBe(0); expect(net('ssopay')).toBe(-1750); expect(net('whtout')).toBe(-130); expect(net('loan')).toBe(-1000)
    expect(net('parts')).toBe(100); expect(net('vatin')).toBe(7); expect(net('wage')).toBe(21300)
  })
  it('เงินเข้าออกตรงกับกระแสเงินสด ยกเว้นต้นทุนรถและส่วนที่หักนำส่งไว้', () => {
    const cash = moneyRows(raw, T).filter(r => r.cat !== 'cogs').reduce((a, r) => a + (r.type === 'income' ? r.amount : -r.amount), 0)
    // กระแสเงินสดนับเงินเดือนเต็มรวมประกันสังคมบริษัท ส่วนสมุดรายวันนับเงินที่โอนจริง · ภาษีหัก ณ ที่จ่ายยังไม่นำส่ง
    expect(net('bank') + net('cash')).toBe(cash + 1750 + 100 + 1000 + 30); expect(profitOf(raw, '2026-12').revenue).toBe(2140000)
  })
  it('แผ่น Excel ใส่รหัสบัญชี แบ่งแผ่นไม่ตัดกลางใบ', () => {
    const s = journalSheets(j, { bank: '1112' }, 12), t = s.at(-1).data.find(r => r['ผังบัญชี'] === 'รวม')
    expect(s[0].data.some(r => r['ผังบัญชี'] === `1112 / ${ACCOUNTS.bank}`)).toBe(true); expect(t['เดบิต']).toBe(t['เครดิต']); expect(s.length).toBeGreaterThan(3)
    const refs = s.slice(0, -1).map(p => new Set(p.data.map(r => r['เลขที่อ้างอิง']))); expect([...refs[0]].some(r => refs[1].has(r))).toBe(false); expect(journalSheets({ docs: [] })).toEqual([])
  })
})

describe('มัดจำนอกใบจองในสมุดรายวัน', () => {
  it('รับเข้าเงินรับล่วงหน้า คืนแล้วหักออก', () => {
    const j = journalOf({ deposits: [{ id: 'd', amount: 3000, method: 'เงินสด', date: '2026-12-05', status: 'refunded', refundDate: '2026-12-09' }] }, { ym: '2026-12', today: T })
    expect(j.docs.map(d => d.lines.map(l => [l.acc, l.dr, l.cr]))).toEqual([[['cash', 3000, 0], ['adv', 0, 3000]], [['adv', 3000, 0], ['bank', 0, 3000]]])
  })
})
