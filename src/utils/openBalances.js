// (v1.0.3343) 📒 ยอดค้าง ณ สิ้นงวด ให้ผู้ทำบัญชีตั้งลูกหนี้ เจ้าหนี้ และเงินรับล่วงหน้า · ไฟล์ล้วน
// ย้อนถึงวันนั้นจากวันที่รับและจ่ายจริง: จ่ายหลังวันตัดยอด = วันนั้นยังค้างอยู่
import { ymdBangkok } from './format.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { refundStatusOf, refundDue } from './financeQueue.js'
import { FIN_PAY_SINCE } from './finPayDoc.js'
import { isCashBooking } from './finance.js'
import { finName } from './bookingQuestions.js'
import { hasBill } from './payables.js'
import { creditRows } from './vendorCredit.js'
import { plateDeposit } from './plateList.js'
import { carOf } from './carLabel.js'

const n = v => Number(v) || 0
const day = v => ymdBangkok(v)
const by = (d, D) => !!d && d <= D // เกิดขึ้นแล้ว ณ วันตัดยอด

/** → { rows: [{ kind, who, what, date, amt, note }], sums: { kind: บาท } } */
export function openBalances({ bookings = [], orders = [], claims = [], payroll = [], deposits = [] } = {}, D) {
  const rows = [], add = (kind, who, what, date, amt, note = '') => rows.push({ kind, who, what, date, amt: n(amt), note })
  for (const b of bookings) {
    if (!b || b.deleted) continue
    const sold = isDelivered(b) ? day(b.cutDate || b.actualDeliveryDate) : '', booked = day(b.bookingDate), no = b.bookingNo || ''
    if (sold && by(sold, D) && sold >= FIN_PAY_SINCE && !b.rightsOnly && !isCashBooking(b) && n(b.financeAmount) && !(n(b.finPaidAmount) && by(day(b.finPaidDate) || D, D)))
      add('ลูกหนี้ไฟแนนซ์', finName(b.financeCo) || 'ไฟแนนซ์', `ค่ารถ ${carOf(b)} ${b.custName || ''} ${no}`.trim(), sold, b.financeAmount)
    if (sold && by(sold, D) && plateDeposit(b) && !(day(b.redDepositBackDate) && by(day(b.redDepositBackDate), D))) add('มัดจำป้ายแดงที่ต้องคืนลูกค้า', b.custName || '', `ป้าย ${b.redPlate || '-'} ${carOf(b)} ${no}`.trim(), sold, plateDeposit(b), 'ยังไม่ได้บันทึกว่าคืน')
    if (!by(booked, D)) continue
    const off = isCancelled(b) ? day(b.cancelDate) : ''
    if (isCancelled(b) && (!off || by(off, D))) {
      if (b.status !== 'ถอนจอง') continue
      const st = refundStatusOf(b), at = day(b.refundedAt)
      if (st === 'รอคืนเงิน' || (st === 'คืนเงินแล้ว' && at && at > D)) add('เงินจองรอคืนลูกค้า', b.custName || '', `ใบจอง ${no}`, off || booked, refundDue(b), off ? '' : 'ไม่มีวันที่ถอนจอง')
    } else if (!(isDelivered(b) && (!sold || by(sold, D))) && n(b.bookingDeposit) && !b.rightsOnly) add('เงินจองรับล่วงหน้า', b.custName || '', `${carOf(b)} ${no}`.trim(), booked, b.bookingDeposit)
  }
  for (const d of deposits || []) if (d && !d.deleted && d.status !== 'applied' && by(day(d.date), D) && !(d.status === 'refunded' && by(day(d.refundDate) || D, D))) add('เงินจองรับล่วงหน้า', d.customer || '', `มัดจำ ${d.model || ''}`.trim(), day(d.date), d.amount)
  // (v1.0.3392) ใบลดหนี้ที่ยังไม่ได้หักบิลหรือได้เงินคืน ณ วันนั้น ลดยอดเจ้าหนี้
  for (const c of creditRows(orders)) if (by(day(c.date), D) && !(c.used && by(day(c.used.paidDate), D)) && !(c.backDate && by(day(c.backDate), D))) add('เจ้าหนี้ผู้ขาย', c.po.supplier || 'ผู้ขาย', `ใบลดหนี้ ${c.no || ''}`.trim(), day(c.date), -c.amt)
  for (const p of orders) {
    if (!p || p.deleted || p.status === 'cancelled') continue
    const paid = day(p.paidDate), at = day(p.billDate) || day(p.requestDate || p.createdDate)
    if (paid && by(paid, D)) continue
    if (hasBill(p)) { if (by(at, D)) add('เจ้าหนี้ผู้ขาย', p.supplier || 'ผู้ขาย', `${p.title || ''}${p.billNo ? ` บิล ${p.billNo}` : ''}`.trim(), at, p.billAmount) }
    else if (p.status === 'received' && p.cat !== 'vehicle' && by(day(p.receivedDate || p.receivedAt) || at, D)) add('รับของแล้วยังไม่มีบิล', p.supplier || 'ผู้ขาย', p.title || '', day(p.receivedDate || p.receivedAt) || at, p.amount, 'ใช้ยอดที่สั่ง')
  }
  for (const c of claims) {
    if (!c || c.deleted || !['approved', 'paid'].includes(c.status) || !by(day(c.date), D)) continue
    if (c.status === 'paid' && by(day(c.paidDate) || D, D)) continue
    add('ใบเบิกค้างจ่ายพนักงาน', c.staffName || '', c.desc || '', day(c.date), c.amount)
  }
  const unpaid = payroll.filter(r => r && !r.deleted && r.month && r.month <= D.slice(0, 7) && !(r.status === 'paid' && by(day(r.paidAt) || D, D)))
  for (const r of unpaid) add('เงินเดือนค้างจ่าย', r.staffName || '', `เดือน ${r.month.slice(5)}/${+r.month.slice(0, 4) + 543}`, '', n(r.base) + n(r.ot) + n(r.allowance) - n(r.deductions), 'ก่อนหักประกันสังคมและภาษี')
  const sums = {}
  for (const r of rows) sums[r.kind] = (sums[r.kind] || 0) + r.amt
  return { rows, sums }
}

/** แผ่น Excel: แยกตามประเภท มียอดรวมต่อท้ายแต่ละประเภท */
export const balanceSheet = b => Object.keys(b.sums).flatMap(k => {
  const l = b.rows.filter(r => r.kind === k)
  return [...l.map(r => ({ 'ประเภท': k, 'ชื่อ': r.who, 'รายการ': r.what, 'วันที่': r.date, 'บาท': r.amt, 'หมายเหตุ': r.note })), { 'ประเภท': `รวม${k}`, 'ชื่อ': '', 'รายการ': `${l.length} รายการ`, 'วันที่': '', 'บาท': b.sums[k], 'หมายเหตุ': '' }]
})
