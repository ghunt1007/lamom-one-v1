// (v1.0.1048) ถามถึงลูกค้าคนเดียว: "สมชายถึงไหนแล้ว" / "สรุปมานี" / "สถานะปิติ" → LAMI สรุปจากข้อมูลจริงทันที
// (ขั้น ความสนใจ ติดต่อล่าสุด นัดถัดไป ใบจอง + คำแนะนำสั้นๆ) พร้อมปุ่มทำต่อในแตะเดียว · ฟังก์ชันล้วน ทดสอบได้
import { mentionedCustomers } from './aiActions.js'
import { pendingFollowupsFor } from './customerFollowups.js'
import { thaiNumerals, WHEN } from './lamiCommands.js'
import { dmy } from './format.js'
import { custAsk } from './custAsk.js'
import { custPrefLine } from './custPref.js'
import { finAppLine, finNextTip } from './finDocList.js'
import { tradeInLine, tradeInTip } from './tradeInQuote.js'
import { carOf } from './carLabel.js'
import { bookingFinanceLine } from './financeQueue.js'
import { latestNegFor, negLine, negQuoteTip } from './customerSalesLines.js'
import { journeyText } from './salesBoost.js'
export { journeyText }

const DAY = 86400e3
const dayNum = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY
const bkkDate = v => {
  const t = v?.toDate ? v.toDate() : v ? new Date(v) : null
  return t && !isNaN(t) ? new Date(t.getTime() + 7 * 3600e3).toISOString().slice(0, 10) : ''
}
const isDate = d => /^\d{4}-\d{2}-\d{2}/.test(d || '')
const STAGE = { lead: '🧲 Lead', pp: '📇 Prospect', booked: '📝 จองแล้ว', booking: '📝 จองแล้ว', delivered: '✅ ส่งมอบแล้ว' }
const TEMP = { hot: '🔥 HOT', warm: '🟡 WARM', cold: '🔵 COLD' }
const FIELD = /เซ็น\s*(?:สัญญา)?\s*(?:แล้ว)?\s*(?:หรือ|รึ)?\s*ยัง|อนุมัติ\s*(?:แล้ว)?\s*(?:หรือ|รึ)?\s*ยัง|ยื่น\s*(?:เคส|ไฟแนนซ์)?\s*(?:แล้ว)?\s*(?:หรือ|รึ)?\s*ยัง|สนใจ(?:รุ่น|รถ)?\s*(?:อะไร|ไหน|คันไหน)|เบอร์|ผู้ดูแล|ใครดูแล|อยู่กับ(?:ใคร|เซลส์)|เซลส์(?:คน)?ไหน|ใบจอง|ไฟแนนซ์|ทดลองขับ|ลองขับ|จองรุ่น|จองรถ(?:อะไร|รุ่น)|ส่งมอบ(?:เมื่อไหร่|วันไหน|ยัง)|รับรถ(?:เมื่อไหร่|วันไหน)|จอง\s*(?:แล้ว|ไป)?\s*(?:หรือ|รึ)?\s*ยัง|ซื้อ\s*(?:แล้ว|ไป)?\s*(?:หรือ|รึ)?\s*ยัง|ติดต่อล่าสุด|โทร(?:ไป)?ล่าสุด|คุยล่าสุด|นัด\s*(?:ไว้)?\s*(?:วัน)?\s*(?:ไหน|เมื่อไหร่)|มี\s*นัด\s*(?:ไว้)?\s*(?:ไหม|มั้ย|หรือยัง|รึยัง|ยัง)|^รถ\s*(?:ของ)?\s*\S.{0,30}(?:มา|ถึง)\s*(?:แล้ว)?\s*(?:หรือ|รึ)\s*ยัง|ได้\s*รถ\s*(?:เมื่อไหร่|วันไหน)/
const QMARK = /อะไร|ไหน|ไหม|มั้ย|ยัง|เท่าไหร่|เมื่อไหร่|ใคร|หรือเปล่า|รึเปล่า|^เบอร์|^ใบจอง|ของ|คือ/
const ASK = /ถึงไหน|เป็นยังไง|เป็นอย่างไร|เป็นไง|สรุป|ข้อมูล|สถานะ|ล่าสุด|ประวัติ|คืบหน้า|ว่าไง|ยังไงบ้าง|อยู่\s*ขั้น|ขั้น\s*(?:ไหน|อะไร)|สเตจ/

// (v1.0.1616) เลขใบจองในคำถาม: "BK-1028 ถึงไหนแล้ว" · "SKT2605123" → คืนเลขแบบตัดขีด/ช่องว่าง ตัวพิมพ์ใหญ่ ('' = ไม่มี)
export const squashNo = v => String(v || '').toUpperCase().replace(/[\s\-_/]/g, '')
export function bookingNoIn(q) {
  const m = String(q || '').match(/(?:^|[^A-Za-z0-9])([A-Za-z]{2,6}\s*-?\s*\d{3,})(?![A-Za-z0-9])/)
  return m ? squashNo(m[1]) : ''
}

// คืนลูกค้าที่ถูกถามถึง (null = ไม่ใช่คำถามแบบนี้)
export function briefTarget(q, customers = []) {
  const s = thaiNumerals(String(q || '').trim()).replace(/[?？]+$/, '').trim()
  // (v1.0.1101) ถามเจาะเรื่องเดียวของลูกค้า: "มานะสนใจรุ่นอะไร" · "เบอร์มานะ" · "มานะอยู่กับเซลส์คนไหน" · "ใบจองของปิติ" · "มานะทดลองขับแล้วหรือยัง"
  const field = FIELD.test(s) && QMARK.test(s) && !/\d{9,}|\d{3}-\d{3}-\d{4}/.test(s.replace(/\s/g, '')) && !/^(?:นัด|ยกเลิก|เลื่อน|บันทึก|จด|แก้|ย้าย|มอบ|โทรหา|ส่ง|ให้)/.test(s)
  const ask = custAsk(s) // (v1.0.2862/2867) "วิภาต้องจ่ายอีกเท่าไหร่" · "วิภาจองสีอะไร"
  if (ask) { const hit = mentionedCustomers(ask.who, customers, 1)[0]; if (hit) return hit }
  { const f = s.match(/^(?:ช่วย)?\s*(?:หา|ค้นหา|ดู|เปิด)\s*(?:ลูกค้า)?\s*(?:ชื่อ)?\s*(?:คุณ)?\s*([ก-๙]{2,20}(?:\s[ก-๙]{2,24})?)$/), k = v => String(v || '').replace(/\s+/g, '')
    if (f) { const hit = customers.filter(c => c && !c.deleted && [c.firstName, c.nickname, `${c.firstName || ''}${c.lastName || ''}`].some(n => k(n) && k(n) === k(f[1]))); if (hit.length === 1) return hit[0] } } // (v1.0.2944) "หามาลี"
  if (!s || s.length > 80 || !(ASK.test(s) || field)) return null
  if (WHEN.test(s) || /ทุกคน|ทั้งหมด|ยอด|เป้า|ทีม|ควร|ทำไม|เพราะ|พูด|ปิดการขาย|แนะนำ/.test(s)) return null
  return mentionedCustomers(s, customers, 1)[0] || null
}


export { custPrefLine }

export function customerBrief({ customer: c, followups = [], booking = null, today, drives = null, callHint = '', riskAge = null, prepLine = '', journeyLine = '', quotes = null, negs = null, finApp = null, tradeInRows = null }) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
  const t = dayNum(today)
  const lines = [`👤 ${name} — ${[c.isLost ? '⬛ เสียดีล' : STAGE[c.stage] || c.stage || '', TEMP[c.temperature] || '', c.interestedModel ? '🚗 ' + c.interestedModel : ''].filter(Boolean).join(' · ')}`]
  // (v1.0.1101) เบอร์ + ผู้ดูแล (ถามเจาะได้ทันที)
  lines.push([c.phone ? `☎️ ${c.phone}` : '☎️ ยังไม่มีเบอร์', c.assignedTo ? `👤 ผู้ดูแล ${c.assignedTo}` : '👤 ยังไม่มีผู้ดูแล'].join(' · '))
  // (v1.0.2086) สิ่งที่ลูกค้าอยากได้ (สี / งบ / อาชีพ / รายได้) — บันทึกได้จาก LINE/LAMI "วิภาอยากได้สีขาว" / "วิภางบ 8 แสน"
  { const pl = custPrefLine(c); if (pl) lines.push(pl) }
  if (finApp) { const fl = finAppLine(finApp); if (fl) lines.push(fl) } // (v1.0.2101)
  if (tradeInRows) { const tl = tradeInLine(tradeInRows, c); if (tl) lines.push(tl) } // (v1.0.2113)
  const last = bkkDate(c.lastContactAt)
  const quiet = last ? t - dayNum(last) : null
  lines.push(last ? `📞 ติดต่อล่าสุด ${dmy(last)} (${quiet <= 0 ? 'วันนี้' : quiet + ' วันก่อน'})` : '📞 ยังไม่เคยบันทึกการติดต่อ')
  if (callHint) lines.push(callHint) // (v1.0.1448) เคยรับสายช่วงไหน / โทรไม่ติดติดกัน
  const pend = pendingFollowupsFor(followups, c.id, today)
  const next = pend[0]
  if (next) lines.push(`📅 นัดถัดไป ${dmy(next.dueDate.slice(0, 10))}${next.time ? ' ' + next.time : ''}${next.purpose ? ' — ' + next.purpose : ''}${next.late > 0 ? ` (เลยมา ${next.late} วัน)` : next.late === 0 ? ' (วันนี้)' : ''}${pend.length > 1 ? ` · อีก ${pend.length - 1} นัด` : ''}`)
  else if (!c.isLost && ['lead', 'pp'].includes(c.stage)) lines.push('⚠️ ยังไม่มีนัดติดตาม')
  let tip = ''
  if (booking) {
    const age = isDate(booking.bookingDate) ? t - dayNum(String(booking.bookingDate).slice(0, 10)) : 0
    const dd = isDate(booking.deliveryDate) ? String(booking.deliveryDate).slice(0, 10) : ''
    lines.push(`📝 ใบจอง${booking.bookingNo ? ' ' + booking.bookingNo : ''}: ${[booking.status, carOf(booking), age > 0 ? `จองมา ${age} วัน` : '', dd ? `ส่งมอบ ${dmy(dd)}${booking.deliveryTime ? ' ' + booking.deliveryTime : ''}` : ''].filter(Boolean).join(' · ')}`)
    // (v1.0.1634) ไฟแนนซ์ของใบนี้ ("ไฟแนนซ์ผ่านยัง")
    { const fl = bookingFinanceLine(booking); if (fl) lines.push(fl) }
    if (journeyLine) lines.push(journeyLine) // (v1.0.1582) ถึงขั้นไหนแล้ว
    if (prepLine) lines.push(prepLine) // (v1.0.1560) ขั้นเตรียมส่งมอบตามช่องใน Sheet
    // (v1.0.2582) ลูกค้าเลือกวันรับรถจากลิงก์ติดตามรถแล้ว → บอกวัน + คำสั่งยืนยัน
    const wish = !dd && isDate(booking.deliveryWish?.date) ? String(booking.deliveryWish.date).slice(0, 10) : ''
    if (wish && ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(booking.status)) tip = `ลูกค้าเลือกรับรถ ${dmy(wish)}${booking.deliveryWish.time ? ' ' + booking.deliveryWish.time : ''} จากลิงก์ — โทรยืนยันแล้วพิมพ์: ตกลงวันรับรถ ${String(booking.custName || c?.firstName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]}`
    else if (['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(booking.status) && !dd) tip = 'รถพร้อมส่งแล้วแต่ยังไม่ได้นัดวันส่งมอบ — โทรนัดวันได้เลย'
    else if (booking.status === 'รอผลไฟแนนซ์' && age >= 7) tip = `รอผลไฟแนนซ์มา ${age} วันแล้ว — ตามผลกับไฟแนนซ์`
    // (v1.0.2598) คะแนนที่ลูกค้าให้หลังรับรถ (หน้าติดตามรถ)
    { const sc = Number(booking.rated?.score); if (sc >= 1 && sc <= 5) { lines.push(`⭐ ให้คะแนนหลังรับรถ ${sc}/5${booking.rated.comment ? ` — "${String(booking.rated.comment).replace(/\s+/g, ' ').slice(0, 80)}"` : ''}`); if (sc <= 3 && !tip) tip = 'ลูกค้าให้คะแนนต่ำ — โทรถามว่าไม่พอใจเรื่องไหน แล้วแก้ให้ภายใน 24 ชม.' } }
    // (v1.0.1460) ค้างถึงช่วงอายุที่ร้านเคยถอนสูง (cancelRisk) — เฉพาะใบที่ยังเปิดอยู่
    if (riskAge && age >= riskAge && !['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(booking.status)) lines.push(`⚠️ เสี่ยงถอน: ใบจองค้างเกิน ${riskAge} วัน (ช่วงที่ร้านเคยถอนสูง) — โทรเช็กความตั้งใจ/อัปเดตกำหนดรถ`)
  }
  // (v1.0.1101) ทดลองขับ (เทียบเบอร์หรือชื่อเต็ม)
  if (drives) {
    const pk = v => { const d = String(v || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
    const nk = v => String(v || '').replace(/\s+/g, '').toLowerCase()
    const full = nk([c.firstName, c.lastName].filter(Boolean).join(''))
    const mine = drives.filter(d => d && !d.deleted && !['cancelled', 'no_show', 'noshow'].includes(d.status) && ((pk(c.phone).length >= 9 && pk(d.phone) === pk(c.phone)) || (full && nk(d.customerName) === full)))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    const d = mine[0]
    if (d) lines.push(`🚗 ${String(d.date || '').slice(0, 10) >= today && !['done', 'completed'].includes(d.status) ? 'นัดทดลองขับ' : ['scheduled', 'confirmed'].includes(d.status) ? 'นัดทดลองขับ (เลยวันแล้ว ยังไม่บันทึกผล)' : 'ทดลองขับแล้ว'} ${isDate(d.date) ? dmy(String(d.date).slice(0, 10)) : ''}${d.model ? ' · ' + d.model : ''}${mine.length > 1 ? ` (รวม ${mine.length} ครั้ง)` : ''}`.replace(/\s+·/g, ' ·'))
    else if (!c.isLost && ['lead', 'pp'].includes(c.stage)) lines.push('🚗 ยังไม่เคยทดลองขับ')
  }
  // (v1.0.1586) ใบเสนอราคาของลูกค้าคนนี้ (ลีด/Prospect) — ส่งไปแล้วหรือยัง ลูกค้าตอบหรือยัง
  if (quotes && !c.isLost && ['lead', 'pp'].includes(c.stage)) {
    const qs = quotes.filter(x => x && !x.deleted).sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
    const q0 = qs[0]
    if (q0) {
      const sd = isDate(q0.sentDate) ? String(q0.sentDate).slice(0, 10) : ''
      const st = q0.status === 'accepted' ? '✅ ลูกค้าตกลงแล้ว — ทำใบจองได้เลย' : q0.status === 'sent' ? `ส่งแล้ว${sd ? ' ' + dmy(sd) + (t - dayNum(sd) > 0 ? ` (${t - dayNum(sd)} วันก่อน)` : '') : ''} · รอลูกค้าตอบ` : q0.status === 'draft' ? 'ร่างไว้ ยังไม่ได้ส่ง' : q0.status === 'rejected' ? `❌ ลูกค้าไม่เอา${q0.rejectReason ? ' (' + q0.rejectReason + ')' : ''}` : (q0.status || '')
      lines.push(`🧾 ใบเสนอราคา${q0.vehicleLabel ? ' ' + q0.vehicleLabel : ''}: ${st}${qs.length > 1 ? ` (รวม ${qs.length} ใบ)` : ''}`)
      if (!tip && q0.status === 'draft') tip = 'ใบเสนอราคายังเป็นร่าง — ส่งให้ลูกค้าทาง LINE ได้เลย'
      // (v1.0.2476) แคมเปญในใบยังไม่หมด → บอกวันหมด · เหลือ ≤7 วันเป็นเหตุผลให้ลูกค้าตัดสินใจ
      if (['draft', 'sent'].includes(q0.status) && isDate(q0.promoUntil) && String(q0.promoUntil).slice(0, 10) >= today) {
        const pl = dayNum(String(q0.promoUntil).slice(0, 10)) - t
        lines.push(`🎯 แคมเปญในใบนี้ถึง ${dmy(String(q0.promoUntil).slice(0, 10))}${pl <= 7 ? (pl === 0 ? ' (วันสุดท้าย)' : ` (อีก ${pl} วัน)`) : ''}`)
        if (!tip && pl <= 7) tip = `แคมเปญในใบเสนอจะหมด${pl === 0 ? 'วันนี้' : `ในอีก ${pl} วัน`} — โทรชวนจองก่อนโปรหมด`
      }
      // (v1.0.1918) ใบที่ยังเปิดแต่หมดอายุแล้ว → บอกให้ต่ออายุ (คำสั่งเดียวกับ LINE)
      if (!tip && ['draft', 'sent', 'accepted'].includes(q0.status) && !q0.bookingId && isDate(q0.validUntil) && String(q0.validUntil).slice(0, 10) < today) tip = `ใบเสนอราคาหมดอายุแล้ว (${dmy(String(q0.validUntil).slice(0, 10))}) — ต่ออายุ: ใบเสนอ ${c.firstName || ''} ต่ออายุ`.replace(/\s+ต่ออายุ$/, ' ต่ออายุ')
    } else {
      lines.push('🧾 ยังไม่เคยทำใบเสนอราคา')
      if (!tip && lines.some(l => l.startsWith('🚗 ทดลองขับแล้ว'))) tip = 'ทดลองขับแล้วแต่ยังไม่มีใบเสนอราคา — ทำใบเสนอราคาส่งเลย'
      // (v1.0.2498) ลูกค้า Hot ยังไม่เห็นตัวเลข
      if (!tip && c.temperature === 'hot') tip = `ลูกค้า Hot แต่ยังไม่มีใบเสนอราคา — ส่งตัวเลขให้ก่อนคู่แข่ง (LINE: ออกใบเสนอ ${String(c.firstName || c.name || 'ชื่อ').trim().split(/\s+/)[0]}${c.interestedModel ? ' ' + c.interestedModel : ''})`
    }
  }
  // (v1.0.1928) คำขอส่วนลดล่าสุดของลูกค้าคนนี้ (ชื่อแรกตรงกัน · 60 วัน) — รออนุมัติ/อนุมัติแล้ว/ไม่อนุมัติ
  const ng = negs && !c.isLost && ['lead', 'pp'].includes(c.stage) ? latestNegFor(negs, c, today) : null
  if (ng) {
    lines.push(negLine(ng))
    if (!tip) tip = negQuoteTip(ng, quotes, c)
  }
  // (v1.0.2137) ขั้นต่อไปด้านไฟแนนซ์ (ผ่านแล้ว→นัดเซ็นจอง · ไม่ผ่าน→ธนาคารอื่น · ตกลงใบเสนอผ่อนแต่ยังไม่ยื่น) — มาก่อนคำแนะนำทั่วไป
  if (!tip && !c.isLost && (finApp || quotes)) { const ft = finNextTip(c, finApp, quotes || []); if (ft) tip = ft.replace(/^💡 /, '') }
  if (!tip && !c.isLost && tradeInRows) { const tt = tradeInTip(tradeInRows, c); if (tt) tip = tt.replace(/^💡 /, '') } // (v1.0.2140)
  if (!tip && !c.isLost && ['lead', 'pp'].includes(c.stage)) {
    if (next?.late > 0) tip = `นัดเลยกำหนดมา ${next.late} วัน — โทรวันนี้เลย`
    else if (!next && quiet !== null && quiet >= 7) tip = `เงียบมา ${quiet} วันและไม่มีนัด — โทรแล้วนัดครั้งถัดไปไว้`
    else if (!next) tip = 'นัดติดตามครั้งถัดไปไว้ จะได้ไม่หลุด'
    else if (c.temperature === 'hot') tip = 'ลูกค้า HOT — ชวนลองขับหรือเสนอเงื่อนไขปิดการขาย'
  }
  // (v1.0.2162) เส้นทางการขายบรรทัดเดียว (ลีด/Prospect) — ข้อมูลเดียวกับรายละเอียดลูกค้า
  if (!c.isLost && ['lead', 'pp'].includes(c.stage || 'lead') && (drives || quotes || finApp)) lines.push(journeyText(c, { testDrives: drives || [], quotes: quotes || [], finApps: finApp ? [finApp] : [], booking }))
  if (tip) lines.push('💡 ' + tip)
  return lines.join('\n')
}

export { latestNegFor } from './customerSalesLines.js'

// ปุ่มหลักใต้สรุป: โทร (ถ้ามีเบอร์) + เปิดหน้าลูกค้า
export function briefCommands(c) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า'
  const phone = String(c.phone || '').replace(/[^\d+]/g, '')
  return [
    ...(phone.length >= 9 ? [{ kind: 'tel', customer: c, phone, label: `📞 โทร ${name}`, desc: c.phone }] : []),
    { kind: 'open', customer: c, label: `👤 เปิดหน้า ${name}`, desc: 'ดูประวัติและแก้ข้อมูล' },
  ]
}

