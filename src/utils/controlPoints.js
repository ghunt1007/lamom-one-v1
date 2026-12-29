// (v1.0.3351) จุดเสี่ยงที่ควรดูก่อนปิดเดือน ตามแนวตรวจภายในของโชว์รูม: อนุมัติเอง · ไม่มีใบเสร็จ · ใบสั่งซื้อไม่ครบ · คืนเงินไม่มีหลักฐาน · งานซ่อมค้างนาน
// ชี้ให้ดูเท่านั้น ไม่ห้าม ไม่แก้ข้อมูล · ไฟล์ล้วน
import { ymdBangkok, toDate } from './format.js'
import { openJob } from './techBoard.js'
import { refundStatusOf, refundDue } from './financeQueue.js'
import { unclaimedJobs, claimWait, LATE_DAYS } from './warrantyMoney.js'
import { unpaidPayoffs } from './tradeClear.js'
import { hasPay } from './refundPay.js'
import { dropRisks } from './cashDrop.js'
import { isDelivered } from './bookingStatus.js'

const n = v => Number(v) || 0
const same = (a, b) => !!String(a || '').trim() && String(a).trim() === String(b || '').trim()
const ymd = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : ymdBangkok(v)
const OK = ['approved', 'paid', 'ordered', 'received', 'transferred']
export const OLD_JOB_DAYS = 14

/** → [{ key, icon, text, sub, link }] */
export function controlPoints({ claims = [], petty = [], approvals = [], jobs = [], bookings = [], refunds = [], pos = [], warranty = null, trades = [], removed = [], drops = [] } = {}, ym, today) {
  const live = l => (l || []).filter(r => r && !r.deleted), inM = d => !!d && String(ymd(d) || '').startsWith(ym), sum = l => l.reduce((a, r) => a + n(r.amount), 0)
  const c = live(claims).filter(r => OK.includes(r.status) && inM(r.date)), p = live(petty).filter(r => r.type === 'out' && OK.includes(r.status) && inM(r.time))
  const a = live(approvals).filter(r => OK.includes(r.status) && inM(r.submitDate || r.createdAt)), o = live(pos).filter(r => inM(r.requestDate || r.date || r.createdAt) && !['rejected', 'cancelled'].includes(r.status))
  const rf = live(refunds).filter(r => OK.includes(r.status) && inM(r.date))
  const back = live(bookings).filter(b => b.status === 'ถอนจอง' && b.refundStatus === 'คืนเงินแล้ว' && refundStatusOf(b) === 'คืนเงินแล้ว' && refundDue(b) > 0 && inM(b.refundedAt))
  const names = (l, f) => [...new Set(l.map(f).filter(Boolean))].slice(0, 3).join(', ')
  const out = [], add = (key, icon, l, text, sub, link) => { if (l.length) out.push({ key, icon, n: l.length, text, sub, link }) }

  const self = [[c, r => r.staffName, '/hr/expense'], [p, r => r.by, '/finance/petty-cash'], [a, r => r.submittedBy, '/finance/expenses'], [rf, r => r.requestedBy, '/finance/refund'], [o.filter(r => OK.includes(r.status)), r => r.requestedBy, '/finance/po']]
    .flatMap(([l, f, link]) => l.filter(r => same(r.approvedBy, f(r))).map(r => ({ ...r, link })))
  add('self', '👤', self, `คนยื่นกับคนอนุมัติเป็นคนเดียวกัน ${self.length} รายการ`, `รวม ${sum(self).toLocaleString('en-US')} บาท · ${names(self, r => r.approvedBy)}`, self[0]?.link)
  add('removed', '🗑️', removed, `รายการเงินถูกลบหรือยกเลิก ${removed.length} รายการ`, `รวม ${sum(removed).toLocaleString('en-US')} บาท · ${removed.slice(0, 4).map(r => `${r.kind} ${r.text ? `${r.text} ` : ''}${n(r.amount).toLocaleString('en-US')} บาท (${r.by || 'ไม่ทราบคนลบ'})`).join(', ')}${removed.length > 4 ? ` และอีก ${removed.length - 4}` : ''}`, removed[0]?.link)
  const noc = c.filter(r => r.receipt === false), nop = p.filter(r => r.receipt === false), bare = [...noc, ...nop]
  add('receipt', '🧾', bare, `จ่ายแล้วแต่ยังไม่มีใบเสร็จ ${bare.length} รายการ`, `รวม ${sum(bare).toLocaleString('en-US')} บาท · ${names(bare, r => r.staffName || r.by)}`, noc.length ? '/hr/expense' : '/finance/petty-cash')
  const zero = o.filter(r => n(r.amount) <= 0 || !String(r.supplier || r.supplierName || r.vendor || '').trim())
  add('po', '📦', zero, `ใบสั่งซื้อไม่มียอดเงินหรือชื่อผู้ขาย ${zero.length} ใบ`, names(zero, r => r.title || r.poNo || r.no), '/finance/po')
  const nobody = [...back.filter(b => !hasPay(b) && !b.refundSlipUrl), ...rf.filter(r => r.status === 'transferred' && !hasPay(r) && !r.refundSlipUrl)]
  add('refund', '💸', nobody, `คืนเงินแล้วแต่ไม่มีบัญชีผู้รับหรือสลิป ${nobody.length} ราย`, names(nobody, r => r.custName || r.customer), '/finance/refund')
  // (v1.0.3381) เงินสดที่นำฝาก: คนนับกับคนฝากควรเป็นคนละคน และยอดต้องตรงกับที่รับ
  const dr = dropRisks(drops, ym)
  add('dropdiff', '🏦', dr.diff, `นำเงินสดฝากไม่ตรงยอดที่รับ ${dr.diff.length} ครั้ง`, dr.diff.slice(0, 3).map(d => `ควรฝาก ${n(d.expected).toLocaleString('en-US')} ฝาก ${n(d.amount).toLocaleString('en-US')}${d.note ? ` (${d.note})` : ''}`).join(', '), '/finance/cashier')
  add('dropsame', '👤', dr.same, `คนนับเงินกับคนนำฝากเป็นคนเดียวกัน ${dr.same.length} ครั้ง`, names(dr.same, d => d.by), '/finance/cashier')
  // (v1.0.3397) ทบทวนรถที่ขายทีละคันก่อนปิดเดือน ตามแนวของผู้ควบคุมบัญชีดีลเลอร์: ขายต่ำกว่าทุน และยังไม่ลงค่าคอมคนขาย
  const cars = live(bookings).filter(b => isDelivered(b) && String(b.cutDate || b.actualDeliveryDate || '').startsWith(ym)), who = b => b.custName || b.bookingNo
  const loss = cars.filter(b => n(b.cost) > 0 && n(b.price) > 0 && n(b.cost) > n(b.price)).sort((x, y) => (n(y.cost) - n(y.price)) - (n(x.cost) - n(x.price)))
  add('loss', '📉', loss, `ขายต่ำกว่าต้นทุน ${loss.length} คัน`, `${loss.slice(0, 3).map(b => `${who(b)} ${(n(b.cost) - n(b.price)).toLocaleString('en-US')} บาท`).join(', ')} · ตรวจว่าพิมพ์ทุนถูกไหม หรือมีเงินคืนแคมเปญชดเชย`, `/crm/bookings?id=${loss[0]?.id}`)
  const nocom = cars.filter(b => b.salesName && !(n(b.com70) + n(b.comFinance)))
  add('nocom', '🏅', nocom, `ส่งมอบแล้วแต่ยังไม่ลงค่าคอมคนขาย ${nocom.length} คัน`, `${names(nocom, who)} · ลงก่อนทำเงินเดือน`, `/crm/bookings?id=${nocom[0]?.id}`)
  const age = j => { const d = toDate(j.createdAt); return d ? Math.floor((Date.parse(today) - Date.parse(ymdBangkok(d))) / 864e5) : 0 }
  const old = ym >= String(today).slice(0, 7) || new Date(Date.parse(today)).getUTCDate() <= 10 ? live(jobs).filter(j => openJob(j) && j.status !== 'done' && age(j) > OLD_JOB_DAYS).sort((x, y) => age(y) - age(x)) : []
  add('jobs', '🔧', old, `งานซ่อมเปิดค้างเกิน ${OLD_JOB_DAYS} วัน ${old.length} งาน`, old.slice(0, 3).map(j => `${j.jobNo || j.plate || j.custName || 'งานซ่อม'} ${age(j)} วัน`).join(', '), '/service/jobs')
  const owe = unpaidPayoffs(trades, today), gone = owe.filter(t => t.status === 'sold').length
  add('payoff', '🔄', owe, `รับรถเทิร์นมาแล้วแต่ยังไม่บันทึกว่าปิดหนี้ ${owe.length} คัน${gone ? ` (ขายต่อไปแล้ว ${gone})` : ''}`, `รวม ${owe.reduce((a, t) => a + n(t.outstandingLoan), 0).toLocaleString('en-US')} บาท · ${names(owe, t => t.plate && t.plate !== '—' ? t.plate : t.oldCar)}`, '/dms/tradein')
  // warranty = null คืออ่านเคลมไม่ได้ ห้ามเดาว่ายังไม่เคลม
  if (warranty) {
    const miss = unclaimedJobs(live(jobs), live(warranty), today)
    add('noclaim', '🛡️', miss, `ซ่อมในประกันเสร็จแล้วแต่ยังไม่เปิดเคลมค่าย ${miss.length} งาน`, miss.slice(0, 3).map(m => m.job.plate || m.job.jobNo).join(', '), '/service/warranty-claim')
    const slow = live(warranty).filter(c => claimWait(c, today) >= LATE_DAYS)
    add('claimlate', '⏳', slow, `เคลมค่ายค้างเกิน ${LATE_DAYS} วัน ${slow.length} เรื่อง`, slow.slice(0, 3).map(c => c.plate).filter(Boolean).join(', '), '/service/warranty-claim')
  }
  return out
}
