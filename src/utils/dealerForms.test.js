import { describe, it, expect, vi } from 'vitest'

const printed = []
vi.mock('./print.js', async (orig) => ({ ...(await orig()), printDocument: (html, o) => printed.push({ html, title: o.title }) }))

import { saleOf, saleTotals, thaiDateParts, addrLine, DEFAULT_ITEMS, isCashBooking } from './saleDoc.js'
import * as F from './dealerForms.js'

// ข้อมูลสมมติล้วน (ห้ามใช้ข้อมูลลูกค้าจริง)
const fin = {
  id: 'b1', bookingNo: 'BK-T1', bookingDate: '2026-10-05', custName: 'ทดสอบ ใจดี', nid: '1111111111111', phone: '0800000000',
  brand: 'DEEPAL', model: 'S07', variant: 'Ultra', colorOut: 'ขาว', vin: 'TESTVIN0001', price: 1199000, down: 70990,
  bookingDeposit: 4000, financeCo: 'ธนาคารทดสอบ', financeAmount: 1128010, installments: 84, salesName: 'เซลส์ ทดสอบ', comFinance: 12000,
  sale: {
    carNo: '7', year: '2026', addr: { houseNo: '9/9', moo: '1', subdistrict: 'บางรักใหญ่', district: 'บางบัวทอง', province: 'นนทบุรี' },
    items: [{ name: 'ประกันภัยชั้น 1', giftValue: 8000 }, { name: 'พรบ', giftValue: 645 }, { name: 'ฟิล์ม', giftValue: 1000 }],
    redPlateDeposit: 3000, regFee: 9900, discount: 60000, giftBudget: 20000, accessoryCommission: 500,
  },
}
const cash = { id: 'b2', price: 899000, finStatus: 'ซื้อสด', bookingDeposit: 10000, sale: { cashBack: 50000 } }

describe('sale document numbers', () => {
  it('matches the sample sheet arithmetic (finance)', () => {
    const t = saleTotals(fin)
    expect(t.cash).toBe(false)
    expect(t.gross).toBe(83890)
    expect(t.balance).toBe(19890)
    expect(t.giftUsed).toBe(9645)
    expect(t.giftLeft).toBe(10355)
    expect(t.netCommission).toBe(10355 + 12000 + 500)
  })
  it('uses car price minus cash back for cash buyers', () => {
    expect(isCashBooking(cash)).toBe(true)
    const t = saleTotals(cash)
    expect(t.carPrice).toBe(849000)
    expect(t.balance).toBe(839000)
    expect(t.financeAmount).toBe(0)
  })
  it('fills defaults for a booking with no sale data', () => {
    const s = saleOf({ province: 'นนทบุรี' })
    expect(s.items.map(i => i.name)).toEqual(DEFAULT_ITEMS)
    expect(s.addr.province).toBe('นนทบุรี')
    expect(thaiDateParts('2026-11-02')).toMatchObject({ d: '2', m: 'พฤศจิกายน', y: '2569' })
    expect(addrLine(saleOf(fin))).toContain('ต.บางรักใหญ่')
  })
})

describe('dealer forms', () => {
  const prints = ['printJobOrder', 'printContract', 'printContractAttachment', 'printExpenseNotice', 'printDeliveryNote', 'printRegistrationIntent', 'printCommissionSheet', 'printWithdrawRequest']
  it('renders all 8 forms with no undefined/NaN for full, cash and empty bookings', () => {
    for (const b of [fin, cash, { id: 'x' }]) {
      printed.length = 0
      for (const p of prints) F[p](b, { name: 'บริษัท ทดสอบ จำกัด', bankAccount: '000-0-00000-0' }, { reason: 'ทดสอบ' })
      expect(printed).toHaveLength(8)
      for (const p of printed) expect(p.html).not.toMatch(/undefined|NaN|\[object|null/)
    }
  })
  it('puts booking data into the forms', () => {
    printed.length = 0
    F.printJobOrder(fin, {}); F.printContract(fin, {}); F.printWithdrawRequest(fin, {}, { reason: 'ไฟแนนซ์ไม่ผ่าน' })
    expect(printed[0].html).toContain('ทดสอบ ใจดี')
    expect(printed[0].html).toContain('8,000')
    expect(printed[1].html).toContain('ต้นฉบับ')
    expect(printed[1].html).toContain('สำเนา')
    expect(printed[1].html).toContain('TESTVIN0001')
    expect(printed[2].html).toContain('ไฟแนนซ์ไม่ผ่าน')
    expect(printed[2].html).toMatch(/รุ่นที่สั่งจอง<\/span><span[^>]*>DEEPAL S07</)
    expect(printed[2].html).not.toContain('รุ่นอื่น')
  })
})

describe('showroom letterhead', () => {
  it('uses the showroom details from the sample forms when no company is set', () => {
    const c = F.companyOf({})
    expect(c.name).toBe('บริษัท เอส.เค.ออโต้ กรุ๊ป จำกัด')
    expect(c.bankAccount).toBe('284-248-163-4')
    expect(c.logoUrl).toBe('/forms/deepal-logo.png')
    expect(F.companyOf({ phone: '02-999-9999' }).phone).toBe('02-999-9999')
  })
  it('never mixes the showroom bank/signer into another company', () => {
    const c = F.companyOf({ name: 'บริษัท อื่น จำกัด' })
    expect(c.bankAccount).toBe('')
    expect(c.signerName).toBe('')
  })
})

describe('v1.0.2075 ใบคำขอยกเลิกการสั่งจอง', () => {
  it('splits the title, circles it and keeps the rest of the name', () => {
    expect(F.splitTitle('นางสาวทดสอบ ใจดี')).toEqual({ title: 'นางสาว', name: 'ทดสอบ ใจดี' })
    expect(F.splitTitle('น.ส. ทดสอบ')).toEqual({ title: 'นางสาว', name: 'ทดสอบ' })
    expect(F.splitTitle('นาย ก ข')).toEqual({ title: 'นาย', name: 'ก ข' })
    expect(F.splitTitle('ทดสอบ')).toEqual({ title: '', name: 'ทดสอบ' })
    const h = F.withdrawRequestHtml({ custName: 'นาง ทดสอบ', model: 'L07' }, {})
    expect(h).toMatch(/border-radius:50%[^>]*>นาง<\/span>/)
    expect(h).toMatch(/>DEEPAL L07</)
  })
  it('splits mobile and home phones', () => {
    expect(F.splitPhones('0812345678, 021234567')).toEqual({ mobile: '0812345678', home: '021234567' })
    expect(F.splitPhones('', '0912345678')).toEqual({ mobile: '0912345678', home: '' })
  })
  it('fills deposit in digits and Thai words, date DD/MM/YYYY, other model', () => {
    const h = F.withdrawRequestHtml({ custName: 'ทดสอบ', brand: 'BYD', model: 'ATTO 3', bookingDeposit: 5000, bookingDate: '2026-11-02', cancelDate: '2026-12-08', cancelReason: 'ไฟแนนซ์ไม่ผ่าน' }, {})
    expect(h).toContain('5,000')
    expect(h).toContain('ห้าพันบาทถ้วน')
    expect(h).toContain('08/12/2569')
    expect(h).toContain('02/11/2569')
    expect(h).toContain('ATTO 3')
  })
})

describe('v1.0.2075 เตือนข้อมูลไม่ครบก่อนพิมพ์ใบถอนจอง', () => {
  it('lists empty fields, none for a complete booking', () => {
    expect(F.withdrawMissing({ id: 'x' })).toEqual(['ชื่อลูกค้า', 'เลขที่ใบจอง', 'วันที่จอง', 'ที่อยู่ติดต่อ', 'เบอร์โทรศัพท์', 'รุ่นรถ', 'แบบรุ่น', 'สี', 'เงินมัดจำ', 'เหตุผลที่ยกเลิก', 'ที่ปรึกษาการขาย'])
    expect(F.withdrawMissing(fin, { reason: 'ไฟแนนซ์ไม่ผ่าน' })).toEqual([])
    expect(F.withdrawMissing(fin)).toEqual(['เหตุผลที่ยกเลิก'])
    expect(F.withdrawMissing({ ...fin, custName: 'นาย' }, { reason: 'x' })).toEqual(['ชื่อลูกค้า'])
  })
})

describe('ลูกค้าโอนเงินดาวน์มาแล้ว (v1.0.2852)', () => {
  const slip = (amount, ref) => ({ amount, ref })
  const paid = { ...fin, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [slip(4000, 'A'), slip(15000, 'B')], paymentSlip: slip(15000, 'B') }
  it('หักเงินที่การเงินยืนยันแล้วทุกก้อน ไม่เรียกเก็บซ้ำ', () => {
    expect(saleTotals(paid)).toMatchObject({ deposit: 4000, paidMore: 15000, paid: 19000, balance: 4890 })
    expect(saleTotals({ ...fin, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [slip(4000, 'A')] }).balance).toBe(19890)
    expect(saleTotals({ ...paid, paidSlips: [slip(4000, 'A')], paymentVerifyStatus: 'รอการเงินยืนยัน' }).balance).toBe(19890) // ยังไม่ยืนยัน = ยังไม่หัก
  })
  it('ทุกแผ่นบอกยอดที่โอนเพิ่ม', () => {
    for (const h of [F.contractAttachmentHtml(paid, {}), F.expenseNoticeHtml(paid, {})]) { expect(h).toContain('เงินที่โอนเพิ่มแล้ว'); expect(h).toContain('4,890') }
    expect(F.contractAttachmentHtml(fin, {})).not.toContain('เงินที่โอนเพิ่มแล้ว')
  })
})

it('(2854) เก็บเงินวันรับรถในหน้าใบจอง', async () => {
  const { collectText } = await import('./saleDoc.js')
  const p = { ...fin, status: 'รอส่งมอบ', paymentVerifyStatus: 'ยืนยันแล้ว' }
  expect(collectText({ ...fin, status: 'รอส่งมอบ' })).toBe('฿19,890')
  expect(collectText({ ...p, paidSlips: [{ amount: 14000, ref: 'A' }] })).toBe('฿9,890 (รับแล้ว ฿14,000)')
  expect(collectText({ ...p, paidSlips: [{ amount: 23890, ref: 'A' }] })).toBe('✅ รับครบแล้ว ฿23,890')
  expect(collectText({ ...p, status: 'ส่งมอบแล้ว' })).toBe(''); expect(collectText({ price: 0 })).toBe('')
})

it('(2860) ข้อมูลเสียในใบจองไม่ทำให้รายงานล้ม', async () => {
  const { collectText, balanceFits } = await import('./saleDoc.js')
  for (const sale of [null, 'x', { items: [null, 'a', { name: 'พรม', salePrice: 'abc' }] }, { items: {} }]) {
    const b = { price: 900000, down: 150000, bookingDeposit: 5000, financeCo: 'ก', financeAmount: 750000, sale, paidSlips: [null, 'x'], paymentSlip: 'x' }
    expect(collectText(b)).toBe('฿145,000'); expect(balanceFits(b, 145000)).toBe('down')
  }
})
