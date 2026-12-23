// (v1.0.2907) ยืนยันรับเงินของใบจองที่ตรงกับ Statement + แจ้งเซลส์ (ใช้ในหน้าโยนเอกสาร และหน้ากระทบยอดธนาคาร)
import { readDoc, updateDocData } from '../core/db.js'
import { readFresh } from './freshEdit.js'
import { waitingSlips, confirmSlipsPatch, slipSum } from './paySlips.js'
import { notifyTeam } from './teamNotify.js'

/** ok = bankSlipMatch().ok → { done: [{ b, id, before, patch, txns }], failed: n } · มีสลิปใหม่เข้ามาระหว่างนี้ = ข้าม */
export async function confirmBankSlips(ok = [], today = '') {
  const done = []; let failed = 0
  for (const x of ok) {
    try {
      const now = await readFresh(() => readDoc('bookings', x.b.id)) || x.b
      if (now.deleted || !waitingSlips(now).length) continue
      if (waitingSlips(now).length > x.slips.length) { failed++; continue }
      const patch = { ...confirmSlipsPatch(now, today), verifiedVia: 'statement' }
      await updateDocData('bookings', x.b.id, patch)
      done.push({ b: x.b, id: x.b.id, before: Object.fromEntries(Object.keys(patch).map(k => [k, now[k] ?? null])), patch, txns: x.txns })
      Object.assign(x.b, patch)
      if (x.b.salesName) notifyTeam({ type: 'finance', title: '✅ การเงินยืนยันยอดโอนแล้ว', body: `ใบจอง ${x.b.bookingNo || ''} — ${x.b.custName || ''} ยอด ${slipSum(x.slips).toLocaleString('en-US')} บาท มีเงินเข้าบัญชีจริง (เทียบกับ Statement)`, link: '/crm/bookings', names: [x.b.salesName] }).catch(() => {})
    } catch { failed++ }
  }
  return { done, failed }
}
/** ยกเลิก: คืนค่าเดิมเฉพาะใบที่ยังเป็นสถานะที่ระบบยืนยันให้ */
export async function undoBankSlips(list = []) {
  for (const u of list || []) {
    try {
      const cur = await readDoc('bookings', u.id)
      if (cur?.verifiedVia === 'statement' && cur.paymentVerifyStatus === 'ยืนยันแล้ว') await updateDocData('bookings', u.id, u.before)
    } catch { /* ข้าม */ }
  }
}
