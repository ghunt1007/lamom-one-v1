import { it, expect } from 'vitest'
import { removeSlipPatch, slipFits, confirmSlipsPatch, waitingSlips, paidSlipsText, slipSum, confirmedSlips } from './paySlips.js'
import { slipBookingPlan } from './docReader.js'
const c = { id: 'c', firstName: 'ทดสอบ', phone: '0800000000' }
const B = { id: 'a', bookingNo: 'B1', customerId: 'c', status: 'ยอดจองคงค้าง', bookingDeposit: 5000, down: 150000 }
const S1 = { amount: 5000, ref: 'R1', paidAt: '2026-12-01T10:00' }, S2 = { amount: 150000, ref: 'R2', paidAt: '2026-12-10T10:00' }
const add = (b, s) => { const p = slipBookingPlan(s, c, [b], { today: '2026-12-23' }); return { p, b: p.booking ? { ...b, ...p.data } : b } }
it('เงินจองยืนยันแล้ว → สลิปเงินดาวน์เข้าคิวต่อ ยืนยันแล้วรวม 2 ครั้ง · ส่งซ้ำไม่เปิดคิว', () => {
  let b = add(B, S1).b
  b = { ...b, ...confirmSlipsPatch(b, '2026-12-02') }
  expect(confirmedSlips(b)).toHaveLength(1)
  const d = add(b, S2)
  expect(d.p.match).toBe('ตรงกับเงินดาวน์'); expect(waitingSlips(d.b).map(s => s.ref)).toEqual(['R2'])
  expect(d.p.before.paymentVerifyStatus).toBe('ยืนยันแล้ว')
  b = { ...d.b, ...confirmSlipsPatch(d.b, '2026-12-11') }
  expect(paidSlipsText(b)).toBe('รับแล้ว 155,000 บาท (2 ครั้ง)')
  expect(add(b, S1).p).toMatchObject({ booking: null, verified: true })
  expect(add(b, S2).p).toMatchObject({ booking: null, verified: true })
})
it('โอนสองครั้งก่อนการเงินตรวจ → เห็นทั้งสองใบ ไม่ทับ · ใบเดิมส่งซ้ำไม่เพิ่ม', () => {
  let b = add(add(B, S1).b, S2).b
  expect(slipSum(waitingSlips(b))).toBe(155000)
  b = add(b, S2).b
  expect(waitingSlips(b)).toHaveLength(2)
  b = add(b, S1).b
  expect(slipSum(waitingSlips(b))).toBe(155000)
})
it('ใบเก่าที่ยืนยันโดยไม่มี paidSlips', () => {
  const old = { ...B, paymentVerifyStatus: 'ยืนยันแล้ว' }
  expect(add(old, S1).p.verified).toBe(true)
  expect(add(old, S2).p.booking.id).toBe('a')
  expect(add({ ...old, paymentSlip: S1 }, S2).b.paidSlips).toEqual([S1])
})
it('ยกเลิกสลิป เอาออกเฉพาะใบนั้น', () => {
  const one = add(B, S1), two = add(one.b, S2)
  expect({ ...one.b, ...removeSlipPatch(one.b, S1, one.p.before) }.paymentVerifyStatus).toBeNull()
  expect(waitingSlips({ ...two.b, ...removeSlipPatch(two.b, S1, one.p.before) }).map(s => s.ref)).toEqual(['R2'])
  expect(removeSlipPatch({ ...one.b, ...confirmSlipsPatch(one.b, 'x') }, S1, one.p.before)).toBeNull()
  expect(slipFits(two.b, S2)).toBe(true); expect(slipFits(one.b, { amount: 7000 })).toBe(true); expect(slipFits(B, { amount: 7000 })).toBe(false)
})
it('paidTotal: ถอนจองหลังจ่ายดาวน์ ยอดคืนรวมทุกก้อน', async () => {
  const { paidTotal } = await import('./paySlips.js')
  expect(paidTotal(B)).toBe(5000)
  expect(paidTotal({ ...B, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [S1, S2] })).toBe(155000)
  expect(paidTotal({ ...B, ...add(B, S2).b })).toBe(5000)
})
it('การเงินไม่พบยอด → ออกจากคิว เงินที่ยืนยันแล้วยังอยู่ ส่งสลิปใหม่ได้', async () => {
  const { rejectSlipsPatch, rejectText } = await import('./paySlips.js')
  const { depositLine } = await import('./docReader.js')
  let b = add(B, S1).b
  b = { ...b, ...rejectSlipsPatch(b, '2026-12-23', 'ยอดไม่ตรง') }
  expect(b.paymentVerifyStatus).toBe('ไม่พบยอดโอน'); expect(confirmedSlips(b)).toEqual([]); expect(rejectText(b)).toContain('5,000 บาท (ยอดไม่ตรง)')
  expect(depositLine(b)).toContain('❌ การเงินไม่พบยอดโอน')
  b = add(b, S1).b
  expect(b.payReject).toBeNull(); expect(waitingSlips(b)).toHaveLength(1)
  b = { ...b, ...confirmSlipsPatch(b, 'x') }; b = add(b, S2).b; b = { ...b, ...rejectSlipsPatch(b, 'x') }
  expect(b.paymentVerifyStatus).toBe('ยืนยันแล้ว'); expect(slipSum(confirmedSlips(b))).toBe(5000)
})
it('(2853) สลิปยอดคงเหลือวันรับรถ / ดาวน์ที่หักเงินจองแล้ว = ยอดตรง', async () => {
  const { balanceFits } = await import('./saleDoc.js')
  const b = { ...B, price: 900000, financeCo: 'กสิกร', financeAmount: 750000, sale: { regFee: 3000, discount: 10000 } }
  expect(add(b, { amount: 145000, ref: 'D' }).p.match).toBe('ตรงกับเงินดาวน์ที่หักเงินจองแล้ว')
  expect(add(b, { amount: 138000, ref: 'E' }).p.match).toBe('ตรงกับยอดคงเหลือวันรับรถ')
  expect(add(b, { amount: 7000, ref: 'F' }).p.match).toContain('⚠️')
  expect(balanceFits({ price: 900000, finStatus: 'ซื้อสด', bookingDeposit: 5000 }, 895000)).toBe('balance')
  expect(balanceFits({}, 5000)).toBe('')
})
it('(2855) หา <ชื่อ> บอกยอดที่ต้องเก็บวันรับรถ', async () => {
  const { depositLine } = await import('./docReader.js')
  const b = { ...B, price: 900000, financeCo: 'กสิกร', financeAmount: 750000, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [S1, { amount: 50000, ref: 'Z' }] }
  expect(depositLine(b).split('\n')).toEqual(['💸 รับแล้ว 55,000 บาท (2 ครั้ง): ✅ การเงินยืนยันแล้ว', '💵 เก็บเงินวันรับรถ ฿95,000 (รับแล้ว ฿55,000)'])
  expect(depositLine({ ...b, status: 'ถอนจอง' })).toBe('')
})
it('(2857) ใบที่ถอนแล้วเปิดกลับ: เงินที่คืน/ย้ายไปแล้วไม่นับ เงินที่ยังไม่คืนยังอยู่', async () => {
  const { reopenPatch, paidTotal } = await import('./paySlips.js')
  const { sheetStatusExtra } = await import('./sheetStatusSync.js')
  const w = { ...B, status: 'ถอนจอง', paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [S1, S2] }, to = 'ยอดจองคงค้าง'
  expect(paidTotal({ ...w, ...reopenPatch({ ...w, refundStatus: 'รอคืนเงิน' }, to) })).toBe(155000)
  for (const x of [{ refundStatus: 'คืนเงินแล้ว' }, { depositRefunded: 'Y' }, { moveMoney: false, newBookingNo: 'B2' }]) {
    const p = reopenPatch({ ...w, ...x }, to)
    expect(p).toMatchObject({ paidSlips: [], refundStatus: '', newBookingNo: '' })
    expect(confirmedSlips({ ...w, ...x, ...p })).toEqual([])
  }
  expect(reopenPatch(w, 'ถอนจอง')).toEqual({}); expect(reopenPatch(B, 'รอรถ')).toEqual({})
  const s = sheetStatusExtra({ ...w, depositRefunded: 'Y' }, { status: to, depositRefunded: 'N' })
  expect(s.paidSlips).toEqual([]); expect('depositRefunded' in s).toBe(false)
})
it('(2858) สลิปโอนเข้าบัญชีบุคคล → เตือน', async () => {
  const { slipPayeeWarn } = await import('./paySlips.js')
  for (const t of ['นาย สมมติ ทดลอง', 'น.ส. สมมติ ท', 'MR. SOMMUT T', 'นางสาวสมมติ']) expect(slipPayeeWarn({ toName: t }, 'ทดสอบ ใจดี')).toContain('บัญชีบุคคล')
  for (const t of ['', 'บริษัท ทดลอง จำกัด', 'บจก. ทดลอง', 'TEST CO., LTD', 'นางสาว ทดสอบ ใ***']) expect(slipPayeeWarn({ toName: t }, 'น.ส.ทดสอบ ใจดี')).toBe('')
  expect(add(B, { ...S1, toName: 'นาย สมมติ ทดลอง' }).p.match).toMatch(/^ตรงกับเงินจอง · ⚠️/)
  expect(add(B, { ...S1, toName: 'บจก. ทดลอง' }).p.match).toBe('ตรงกับเงินจอง')
})
