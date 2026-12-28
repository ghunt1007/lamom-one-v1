import { describe, it, expect } from 'vitest'
import { invoiceStatus, waitingRows, runState, payWrites, dayMoney } from './cashierFlow.js'
import { calcDoc, priceItems } from './invoiceTotal.js'
import { crc16, promptpayPayload } from './promptpay.js'
const today = '2026-12-29'
const inv = (o = {}) => ({ id: 'i1', type: 'invoice', no: 'INV-1', custName: 'บจก.', items: [{ desc: 'ฟิล์ม', qty: 1, price: 1000, vat: 7 }], status: 'draft', dueDate: '2026-12-20', ...o })

describe('พร้อมเพย์', () => {
  it('ตรงกับรหัสมาตรฐาน', () => {
    expect(crc16('123456789')).toBe('29B1')
    expect(promptpayPayload('000-000-0000')).toBe('')
    expect(promptpayPayload('0801234567')).toBe('00020101021129370016A000000677010111011300668012345675303764' + '5802TH6304' + crc16('000201010211293700' + '16A000000677010111011300668012345675303764' + '5802TH6304'))
    expect(promptpayPayload('0-1255-66041-27-1', 1234.5)).toMatch(/^000201010212.*02130125566041271.*54071234\.505802TH6304[0-9A-F]{4}$/)
  })
})
describe('รอบวางบิล', () => {
  const inv = (id, x = {}) => ({ id, type: 'invoice', custName: 'ก', items: [{ desc: 'x', qty: 1, price: 100, vat: 0 }], dueDate: '2026-12-31', ...x })
  const run = { id: 'r1', runNo: 'BR-1', customerName: 'ก', invoiceIds: ['a', 'b'], status: 'submitted', dueDate: '2026-12-20', paidSoFar: 50 }
  it('ใบในรอบขึ้นรวมแถวเดียว จ่ายครบแล้วปิดทั้งใบและรอบ', () => {
    const rows = waitingRows({ invoices: [inv('a'), inv('b'), inv('c')], runs: [run], today: '2026-12-28' })
    expect(rows.map(r => [r.key, r.amount, r.late])).toEqual([['run:r1', 150, true], ['invoice:c', 100, false]])
    expect(payWrites(rows[0], 150, '2026-12-28').map(w => [w.id, w.patch.status])).toEqual([['a', 'paid'], ['b', 'paid'], ['r1', 'collected']])
    expect(payWrites(rows[0], 100, '2026-12-28')).toEqual([{ col: 'billing_runs', id: 'r1', patch: { paidSoFar: 150 } }])
  })
  it('จ่ายแยกครบทุกใบ = รอบนั้นเก็บแล้ว', () => {
    expect(runState(run, [inv('a', { status: 'paid' }), inv('b', { status: 'paid' })], '2026-12-28')).toMatchObject({ left: 0, status: 'collected' })
  })
})
describe('งานแต่งรถ', () => {
  it('ขึ้นรอเก็บหลังหักส่วนลด ไม่นับรวมยอดค้าง จ่ายครบแล้วหาย', () => {
    const o = { id: 'o1', orderNo: 'CO-1', customerName: 'ก', status: 'new', items: [{ name: 'ฟิล์ม', qty: 2, unitPrice: 1000 }], discount: 500 }
    const [r] = waitingRows({ custom: [o, { ...o, id: 'o2', status: 'delivered' }, { ...o, id: 'o3', paidAt: '2026-12-01' }], today: '2026-12-28' })
    expect([r.id, r.amount, r.count]).toEqual(['o1', 1500, false])
    expect(payWrites(r, 500, '2026-12-28')[0].patch).toEqual({ paidSoFar: 500 })
    expect(payWrites(r, 1500, '2026-12-28')[0].patch).toEqual({ paidSoFar: 1500, paidAt: '2026-12-28' })
  })
})
describe('ราคาและ VAT', () => {
  it('รวม VAT แล้ว บวก VAT และไม่มี VAT', () => {
    const rows = [{ desc: 'ฟิล์ม', qty: 2, price: 1070 }]
    expect(calcDoc(priceItems(rows, 'incl'))).toEqual({ subtotal: 2000, vat: 140, total: 2140 })
    expect(calcDoc(priceItems(rows, 'add')).total).toBe(2289.8)
    expect(calcDoc(priceItems(rows, 'none'))).toMatchObject({ vat: 0, total: 2140 })
    expect(calcDoc({ ...priceItems(rows, 'add'), grossTotal: null }).total).toBe(2289.8)
  })
})
describe('จุดรับเงิน', () => {
  it('ใบแจ้งหนี้เก่าที่ค้างเป็นร่างนับเป็นรอชำระ ร่างจริงไม่นับ', () => {
    expect(invoiceStatus(inv(), today)).toBe('overdue')
    expect(invoiceStatus(inv({ dueDate: '2027-01-01' }), today)).toBe('sent')
    expect(invoiceStatus(inv({ isDraft: true }), today)).toBe('draft')
    expect(invoiceStatus(inv({ type: 'receipt' }), today)).toBe('issued')
  })
  it('รวมทุกที่ ไม่ซ้ำใบที่ส่งมาแคชเชียร์แล้ว', () => {
    const rows = waitingRows({ today, invoices: [inv(), inv({ id: 'i2' }), inv({ id: 'i3', status: 'paid' })], bills: [{ id: 'b1', customer: 'ก', amount: 500, invoiceId: 'i2' }],
      debts: [{ id: 'd1', customer: 'ข', amount: 300, status: 'current', col: 'debts' }, { id: 'd2', amount: 0, status: 'paid' }], txns: [{ id: 't1', status: 'pending', amount: 50, customer: 'ค' }, { id: 't2', status: 'success', amount: 9 }],
      jobs: [{ id: 'j1', status: 'done', doneAt: '2026-12-28', labor: 700 }, { id: 'j2', status: 'done', doneAt: '2026-12-01', labor: 700 }, { id: 'j3', status: 'done', doneAt: '2026-12-28', labor: 700, paidAt: '2026-12-28' }] })
    expect(rows.map(r => r.key).sort()).toEqual(['bill:b1', 'debt:d1', 'invoice:i1', 'job:j1', 'txn:t1'])
    expect(rows[0]).toMatchObject({ key: 'invoice:i1', amount: 1070, late: true })
    expect(rows.at(-1).src).toBe('job')
  })
  it('จ่ายไม่ครบ ยอดที่เหลือต้องยังรอเก็บ', () => {
    const [i] = waitingRows({ today, invoices: [inv()] })
    expect(payWrites(i, 70, today)).toEqual([{ col: 'invoices', id: 'i1', patch: { paidSoFar: 70 } }])
    expect(waitingRows({ today, invoices: [inv({ paidSoFar: 70 })] })[0].amount).toBe(1000)
    expect(payWrites(i, 1070, today)[0].patch).toEqual({ paidSoFar: 1070, status: 'paid', paidDate: today })
    const [b] = waitingRows({ today, bills: [{ id: 'b1', customer: 'ก', amount: 500, invoiceId: 'i2' }] })
    expect(payWrites(b, 200, today)).toEqual([{ col: 'cashier_pending_bills', id: 'b1', patch: { amount: 300, paidSoFar: 200 } }, { col: 'invoices', id: 'i2', patch: { paidSoFar: 200 } }])
    expect(payWrites(b, 500, today)).toEqual([{ col: 'cashier_pending_bills', id: 'b1', remove: true }, { col: 'invoices', id: 'i2', patch: { status: 'paid', paidDate: today } }])
  })
  it('ยอดวันนี้ไม่นับซ้ำ', () => {
    const m = dayMoney({ day: today, payments: [{ time: '2026-12-29T03:00:00Z', amount: 100, method: 'cash' }, { time: '2026-12-28T18:00:00Z', amount: 5, method: 'transfer' }, { time: '2026-12-28T10:00:00Z', amount: 999, method: 'cash' }],
      txns: [{ status: 'success', date: today, amount: 20, method: 'QR Code' }, { status: 'success', date: today, amount: 100, atCashier: true }, { status: 'pending', date: today, amount: 7 }] })
    expect([m.total, m.cash, m.by.transfer, m.rows.length]).toEqual([125, 100, 25, 3])
  })
})
