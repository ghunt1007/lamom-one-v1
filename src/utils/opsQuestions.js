// (v1.0.1079) คำถามงานประจำวันที่ LAMI เคยตอบไม่ได้ (ได้แต่ลิงก์เปล่า หรือดึงรายการใบจองที่ไม่เกี่ยวมาตอบ):
//   "นัดทดลองขับวันนี้มีใครบ้าง" · "พรุ่งนี้มีใครเข้าโชว์รูม" · "มีลูกค้าทัก LINE รอตอบไหม"
//   "เรื่องร้องเรียนค้างอยู่ไหม" · "ลูกค้าใหม่เดือนนี้กี่คน" · "ใครเกิดวันนี้ / ครบรอบซื้อรถสัปดาห์นี้"
// ฟังก์ชันล้วน ทดสอบได้ · ตัวโหลดข้อมูลอยู่ใน lamiCommandCard.js (loadOpsAnswer)
import { normSource, sourceName } from './sourcePerformance.js'
import { floorRate, floorInterest, floorIssues, soldText } from './floorPlan.js'
import { extractVat, vatRows, vatYm } from './taxFigures.js'
import { finName } from './bookingQuestions.js'
import { modelOf } from './carLabel.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { knowsCost, costGapText } from './saleCost.js'
import { DEBT_STATUS, debtDays, debtRows, openDebts, toChase } from './debtRows.js'
import { isChatTopicsAsk } from './chatTopics.js'
import { waitingRows, dayMoney } from './cashierFlow.js'
import { depositPayments } from './depositRows.js'
import { downRankAsk, downRankAnswer } from './downRank.js'
import { giftSpendAsk } from './giftSpend.js'
import { partsSum } from './partsFlow.js'
import { dutyAsk } from './dutyAsk.js'
import { moreAsk } from './moreAsk.js'
import { reviewAskName } from './reviewAsk.js'
import { festivalAsk } from './festivalTemplates.js'
import { signDayAsk } from './signDay.js'
import { finDayAsk } from './finDay.js'
import { insOfferAsk } from './insOffer.js'
import { carQueueAsk } from './carQueue.js'
import { custGroupAsk } from './custGroupAsk.js'
import { parseTradeInPrice, parseTradeInResult } from './namePhrase.js'
import { isFinPayQuestion } from './finPayDoc.js'
import { custAsk } from './custAsk.js'
import { noReplyName } from './salesPhrase.js'
import { matchCustomers } from './customerPick.js'
import { howtoAsk } from './saleHowto.js'
import { giftPrepAsk } from './giftPrep.js'
import { shopLookAsk } from './shopLook.js'
import { bossAsk } from './bossAsk.js'
import { condFinAsk } from './finCond.js'
import { monthVsAsk } from './monthVs.js'
import { custIncomeAsk } from './custIncome.js'
import { docWorkAsk } from './docWork.js'
import { closedDayAsk } from './closedDay.js'
import { oldCarAsk } from './oldCarAsk.js'
import { calledWhoAsk } from './calledWho.js'
import { bookingColor } from './bookingFields.js'
import { parseBudgetAsk } from './budgetPick.js'
import { csatBySeller } from './csatStats.js'
import { sellerDlvSpec, dlvMonthSpec, monthMention, TH_MONTHS } from './sellerDeliveries.js'
import { modelKey } from './orderNeeds.js'
import { colorMatch } from './stockLeads.js'
import { orderNeeds, orderNeedsText, matchReadyCars, matchReadyText, etaForBookings, etaLabel, needsBooking, altColorText } from './orderNeeds.js'
import { orderForecast, orderForecastText } from './orderForecast.js'
import { dmy, toDate, ymdBangkok } from './format.js'
import { tdNeedQuote } from './quoteQuestions.js'
import { approvedNoQuote } from './quoteLineCmd.js'
import { pickWakeLeads } from './wakeLeads.js'
import { plateRows, deliveredOn, PLATE_LATE_DAYS } from './plateList.js'
import { prepMissingFor } from './deliveryPrep.js'
import { carOf } from './carLabel.js'
import { statusBoard, STATUS_GROUPS } from './statusBoard.js'
import { isDelivered, isOpenBooking, deliveredMonth } from './bookingStatus.js'
import { nextAnniversary } from './anniversary.js'
import { lostBySeller, classifyLostReason, LOST_REASON_LABELS } from './lostReason.js'
import { isRivalBrandQuestion } from './rivalBrands.js'
import { isDemoFleetAsk } from './stockCountAsk.js'
import { entryPointOf, ENTRY_INFO } from './entryPoints.js'
import { sourceConversion } from './leadScore.js'
import { refundStatusOf, refundDocsSent, refundDue } from './financeQueue.js'
import { testDriveConversion } from './testDriveConversion.js'
import { isOverviewForecastQuestion } from './forecastOverview.js'
import { commandSpec } from './commandCenter.js'
import { parseTdResult } from './tdResultCmd.js'
import { parseQuoteResult, parseQuoteNameOnly } from './quoteResultCmd.js'
import { custWorkAsk } from './custWork.js'
import { isStockCountAsk } from './stockCountAsk.js'
import { parseDiscRequest } from './discountApproval.js'
import { isMyRequestsQuestion, otSummarySpec } from './approvals.js'
import { isMyLeaveQuestion } from './leaveNotice.js'
import { isTaxDueAsk, isAnnualLeftAsk, isHrDueAsk, isWarningAsk, resignAskSpec, isLoanAsk } from './hrAsk.js'
import { bookingDataIssues, issueCount, rowLabel } from './bookingDataCheck.js'
import { bookingYnColumn } from './bookingYn.js'
import { thaiNumerals } from './thaiNumerals.js'
import { collectText, saleTotals } from './saleDoc.js'
import { docAskSpec } from './docAsk.js'
import { leadTimeAsk, isBankAccountAsk, isShopLocationAsk } from './salesPhrase.js'
import { waitingSlips, slipSum } from './paySlips.js'

const has = (s, re) => re.test(s)
// คำสั่งให้ทำ (นัด/บันทึก/สร้าง) ไม่ใช่คำถาม → ปล่อยให้ตัวสั่งงานจัดการ
const COMMAND = /^(นัด|บันทึก|สร้าง|เพิ่ม|ลบ|แก้|ย้าย|มอบ)(?!.*(มีใคร|กี่|ไหม|บ้าง|อะไร|เลยกำหนด|ค้าง|ที่))/

// (v1.0.1090) "ลูกค้าจากเฟสบุ๊คเดือนนี้กี่คน" → กรองตามช่องทาง (คีย์เดียวกับ quickLead QUICK_SOURCES)
const SOURCE_WORDS = [['facebook', /เฟส|เฟซ|facebook|\bfb\b/i], ['line', /ไลน์|\bline\b/i], ['tiktok', /ติ๊?ก\s*ต[็่]?[อ๊]*ก|tiktok/i], ['instagram', /ไอจี|instagram|\big\b/i],
  ['phone', /โทรเข้า/], ['referral', /แนะนำ|บอกต่อ/], ['event', /บูธ|อีเวนต์|event/i], ['website', /เว็บ|website/i], ['google', /กูเกิ[ล้]|google/i]] // (v1.0.3155) + เว็บไซต์ / Google
export function sourceOf(s) { const hit = SOURCE_WORDS.find(([, re]) => re.test(s)); return hit ? hit[0] : '' }

// (v1.0.1126) "ลูกค้าจากบูธที่ยังไม่ได้ตาม" → เฉพาะคนที่ยังไม่เคยบันทึกการติดต่อ
const NOFOLLOW = /ยัง\s*ไม่(?:ได้)?\s*(?:ตาม|โทร|ติดต่อ|คุย|ทัก)/
export function isMyLinkQuestion(s) {
  const t = String(s || '')
  if (/จาก|กี่|เยอะ|มาก|สถิติ|ยอด/.test(t)) return false
  return /(?:ลิงก์|ลิ้งค์|ลิงค์|link|qr|คิวอาร์)/i.test(t) && /(?:ฟอร์ม|ลงทะเบียน|ลีด|lead|ของ\s*(?:ฉัน|ผม|หนู|เรา)|ส่วนตัว|นามบัตร)/i.test(t) && !/line\s*oa|ไลน์\s*oa|โอเอ/i.test(t)
}
export function myLinkAnswer({ uid = '', name = '', url = '' } = {}) {
  if (!uid || !url) return { n: 0, text: 'ยังไม่รู้ว่าคุณคือใคร — ลองออกจากระบบแล้วเข้าใหม่ครับ' }
  return { n: 1, text: `🔗 ลิงก์ฟอร์มลงทะเบียนของ ${name || 'คุณ'}\n${url}\n\nลูกค้ากรอกผ่านลิงก์นี้ ลีดจะเข้าชื่อคุณอัตโนมัติ · กด 📋 คัดลอก แล้วส่งทาง LINE/SMS ได้เลย · ดู QR ได้ที่หน้า My Day`, copy: url }
}
// (v1.0.1540) สรุปเงินเดือนของเดือน — นับจาก payroll_records ที่บันทึกในหน้าเงินเดือนเท่านั้น (ไม่เดาตัวเลข)
export function payrollAnswer(records = [], { month = '', label = 'เดือนนี้', focus = '' } = {}) {
  const rows = (records || []).filter(r => r && !r.deleted && (!month || r.month === month))
  // (v1.0.3020) ตรงกับหน้าเงินเดือน: หักวันลา/วันไม่ได้ทำงาน + งวดเงินกู้ · บวกเงินเบิกคืน
  const net = r => (Number(r.base) || 0) + (Number(r.ot) || 0) + (Number(r.allowance) || 0) - (Number(r.deduction) || 0) - (Number(r.deductions) || 0) - (Number(r.loan) || 0) - (Number(r.ssf) || 0) - (Number(r.ewf) || 0) + (Number(r.reimburse) || 0)
  if (!rows.length) return { n: 0, text: `💳 เงินเดือน${label}: ยังไม่มีการบันทึกในหน้าเงินเดือน — เปิดหน้าเงินเดือนแล้วกดบันทึก/จ่าย ระบบจึงจะสรุปให้ได้` }
  const paid = rows.filter(r => r.status === 'paid'), pend = rows.filter(r => r.status !== 'paid')
  const sum = a => a.reduce((t, r) => t + net(r), 0)
  const fmt = n => '฿' + Math.round(n).toLocaleString('th-TH')
  // (v1.0.3099) "ประกันสังคมเดือนนี้เท่าไหร่" / "ภาษีหัก ณ ที่จ่ายเดือนนี้" → ยอดนำส่ง (deduction = ภาษีหัก ณ ที่จ่าย, ssf = ส่วนลูกจ้าง · นายจ้างสมทบเท่ากัน)
  // (v1.0.3156) "ใครได้โบนัสเดือนนี้" · "ใครเงินเดือนสูงสุด"
  if (focus === 'bonus') {
    const got = rows.filter(r => Number(r.bonus) > 0).sort((a, b) => Number(b.bonus) - Number(a.bonus))
    if (!got.length) return { n: 0, text: `🎁 โบนัส${label}: ยังไม่มีใครได้โบนัสในหน้าเงินเดือน (${rows.length} คนที่บันทึกแล้ว)` }
    return { n: got.length, text: [`🎁 โบนัส${label} ${got.length} คน รวม ${fmt(got.reduce((t, r) => t + Number(r.bonus), 0))}`, ...got.slice(0, 10).map(r => `• ${r.staffName || '—'} ${fmt(Number(r.bonus))}`), ...(got.length > 10 ? [`…และอีก ${got.length - 10} คน`] : [])].join('\n') }
  }
  if (focus === 'top') {
    const top = rows.filter(r => Number(r.base) > 0).sort((a, b) => Number(b.base) - Number(a.base)).slice(0, 5)
    if (!top.length) return { n: 0, text: `💳 เงินเดือน${label}: ยังไม่มีเงินเดือนพื้นฐานในหน้าเงินเดือน` }
    return { n: top.length, text: [`💳 เงินเดือนพื้นฐานสูงสุด${label}`, ...top.map((r, i) => `${i + 1}. ${r.staffName || '—'} ${fmt(Number(r.base))} (สุทธิ ${fmt(net(r))})`), 'ℹ️ ข้อมูลเงินเดือนเป็นความลับ ดูได้เฉพาะเจ้าของ/ผู้จัดการ'].join('\n') }
  }
  if (focus) {
    const ssf = rows.reduce((t, r) => t + (Number(r.ssf) || 0), 0), tax = rows.reduce((t, r) => t + (Number(r.deduction) || 0), 0)
    const lines = focus === 'sso'
      ? [`🛡 ประกันสังคม${label}: ลูกจ้าง ${fmt(ssf)} + นายจ้าง ${fmt(ssf)} = นำส่ง ${fmt(ssf * 2)} · ${rows.filter(r => Number(r.ssf) > 0).length} คน`, '📅 ยื่น สปส.1-10 และนำส่งภายในวันที่ 15 ของเดือนถัดไป']
      : [`🧾 ภาษีหัก ณ ที่จ่ายเงินเดือน${label} (ภ.ง.ด.1): ${fmt(tax)} · ${rows.filter(r => Number(r.deduction) > 0).length} คน`, '📅 ยื่นภายในวันที่ 7 ของเดือนถัดไป (ยื่นออนไลน์ได้ถึงวันที่ 15)']
    return { n: rows.length, text: [...lines, `ℹ️ จากหน้าเงินเดือน ${rows.length} คนที่บันทึกแล้ว${rows.some(r => r.status !== 'paid') ? ' (บางคนยังไม่กดจ่าย ยอดอาจเปลี่ยน)' : ''} · ไฟล์ยื่นกดได้ที่หน้าเงินเดือน`].join('\n') }
  }
  return { n: rows.length, text: [`💳 เงินเดือน${label} (สุทธิ) ${fmt(sum(rows))} · ${rows.length} คน`,
    `✅ จ่ายแล้ว ${paid.length} คน${paid.length ? ' ' + fmt(sum(paid)) : ''}`,
    `⏳ ยังไม่จ่าย ${pend.length} คน${pend.length ? ' ' + fmt(sum(pend)) + ' — ' + pend.slice(0, 8).map(r => r.staffName || '—').join(', ') + (pend.length > 8 ? ` และอีก ${pend.length - 8} คน` : '') : ''}`,
    'ℹ️ นับเฉพาะคนที่บันทึกในหน้าเงินเดือนแล้ว'].join('\n') }
}
// (v1.0.1545) นัดดูแลหลังการขาย (สร้างอัตโนมัติตอนส่งมอบ: +7 วันโทร, +30 วันขอรีวิว, +180 วันชวนเช็กระยะ)
const AFTER_PURPOSES = ['หลังส่งมอบรถ', 'ตรวจสอบความพึงพอใจ', 'แจ้งบริการถึงกำหนด']
export function afterSalesAnswer(followups = [], { today = '', ahead = 3 } = {}) {
  const end = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + ahead); return d.toISOString().slice(0, 10) })()
  const due = (followups || []).filter(f => f && !f.deleted && (f.afterSales || AFTER_PURPOSES.includes(f.purpose)) && (f.status || 'pending') === 'pending' && /^\d{4}-\d{2}-\d{2}/.test(f.dueDate || '') && f.dueDate.slice(0, 10) <= end)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  if (!due.length) return { n: 0, text: `✅ ไม่มีนัดดูแลหลังการขายที่ถึงกำหนดภายใน ${ahead} วันนี้ — ระบบสร้างนัดให้เองเมื่อเปลี่ยนใบจองเป็นส่งมอบแล้ว` }
  const late = due.filter(f => f.dueDate.slice(0, 10) < today).length
  return { n: due.length, text: [`🤝 นัดดูแลหลังการขาย ${due.length} ราย${late ? ` (เลยกำหนด ${late})` : ''}`,
    ...due.slice(0, 10).map(f => `• ${f.customerName || 'ลูกค้า'}${f.vehicleModel ? ' · ' + f.vehicleModel : ''} · ${f.purpose || 'หลังการขาย'} · ${f.dueDate.slice(0, 10) < today ? '⚠️ ' : ''}${dmy(f.dueDate.slice(0, 10))}${f.phone ? ' · ' + f.phone : ''}`),
    ...(due.length > 10 ? [`…และอีก ${due.length - 10} ราย`] : []), '💡 โทรแล้วกด ✓ ในหน้าติดตามลูกค้า'].join('\n') }
}
// (v1.0.2733) "ใครค้างของ" / "ของค้างส่งลูกค้ามีอะไรบ้าง" → นัด "ส่งของค้าง" ที่ยังไม่ปิด (มาจากใบส่งมอบที่ AI อ่าน)
export function isOwedQuestion(q = '') {
  const s = String(q || '').replace(/\s+/g, '')
  if (/^(?:มี)?งาน(?:ที่)?ค้าง(?:ของ)?(?:ฉัน|ผม|หนู|เรา|ตัวเอง|ทีม)?(?:มี)?(?:อะไร)?(?:บ้าง|ไหม|มั้ย|อยู่ไหม)?$/.test(s)) return false // (v1.0.3146) งานค้างของฉัน = งานที่ต้องทำ ไม่ใช่ของแถมค้างส่ง
  return /ค้างของ|ของค้าง|ค้างส่งของ|ยังไม่ได้ส่งของ|ส่งของไม่ครบ|ของแถมค้าง|ค้างของแถม|ยังไม่ได้(?:รับ)?ของแถม|ของแถม(?:ที่)?(?:ยัง)?ไม่(?:ได้)?(?:ส่ง|ให้|ครบ|แจก|มอบ)|ยังไม่(?:ได้)?(?:ให้|ส่ง|แจก|มอบ)ของแถม/.test(s) && !/สต็อก|สต๊อก|อะไหล่|ร้านค้า|ซัพ/.test(s)
}
export function owedAnswer(followups = [], { today = '' } = {}) {
  const rows = (followups || []).filter(f => f && !f.deleted && f.purpose === 'ส่งของค้าง' && (f.status || 'pending') === 'pending')
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
  if (!rows.length) return { n: 0, text: '✅ ไม่มีของค้างส่งลูกค้า — ถ่ายรูปใบส่งมอบรถที่มีของค้างให้ AI (📥 โยนเอกสาร หรือส่งใน LINE) ระบบจะลงนัด "ส่งของค้าง" ให้เอง' }
  const late = rows.filter(f => today && String(f.dueDate || '') < today).length
  const items = f => String(f.note || '').replace(/^🧾\s*นัดส่งของค้าง(?:หลังรับรถ)?:\s*/, '')
  return { n: rows.length, text: [`🧾 ของค้างส่งลูกค้า ${rows.length} ราย${late ? ` (เลยนัด ${late})` : ''}`,
    ...rows.slice(0, 10).map(f => `• ${f.customerName || 'ลูกค้า'}${f.vehicleModel ? ' · ' + f.vehicleModel : ''} · ${items(f)} · ${today && String(f.dueDate || '') < today ? '⚠️ ' : ''}นัด ${dmy(f.dueDate)}${f.salesperson ? ' · 👤 ' + f.salesperson : ''}`),
    ...(rows.length > 10 ? [`…และอีก ${rows.length - 10} ราย`] : []), '💡 ส่งของแล้วกด ✓ ในหน้าติดตามลูกค้า'].join('\n') }
}
// (v1.0.1651) "รถที่ส่งมอบวันนี้ขาดอะไร" / "ส่งมอบพรุ่งนี้ครบทุกขั้นยัง" → เตรียมส่งมอบเฉพาะคันที่นัดวันนั้น
// (v1.0.3192) "ทดลองขับวันที่ 28" / "นัดเข้าโชว์รูม 30/12" → วันนั้น (เดิมตอบของวันนี้)
export function parseOpsSpec(q) {
  const TM = { 'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6, 'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12, มกรา: 1, กุมภา: 2, มีนา: 3, เมษา: 4, พฤษภา: 5, มิถุนา: 6, กรกฎา: 7, สิงหา: 8, กันยา: 9, ตุลา: 10, พฤศจิกา: 11, ธันวา: 12 }
  const qd = String(q || '').replace(/(^|\s)(\d{1,2})\s*(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.|มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา)(?:คม|ยน|พันธ์)?/, (x, a, d, m) => `${a}${d}/${TM[m]}`) // "ส่งมอบ 30 ธ.ค. มีใคร"
  q = qd
  // (v1.0.3205) "ทดลองขับมะรืนมีใคร" เคยตอบของวันนี้ → แปลงเป็นวันที่จริง (เวลาไทย) ก่อนอ่าน
  if (/มะรืน/.test(q)) {
    const t = new Date(Date.now() + 7 * 3600e3 + 2 * 86400e3)
    q = q.replace(/มะรืน(?:นี้)?/, ` วันที่ ${t.getUTCDate()}/${t.getUTCMonth() + 1} `).replace(/\s+/g, ' ').trim()
  }
  // (v1.0.3203) "มาลีไม่ทดลองขับ" / "มาลียังไม่ได้ทดลองขับ" = สถานะของมาลี ไม่ใช่ถามนัดทดลองขับวันนี้
  { const m = String(q).trim().match(/^(?:คุณ)?([ก-๙]{2,15}?)\s*(?:ยัง)?\s*ไม่(?:ได้)?\s*(?:ทดลองขับ|ลองขับ|ตัดสินใจ)$/)
    if (m && !/^(?:ลูกค้า|ใคร|ทีม|เซลส์|คน|ฉัน|ผม|หนู|เรา|ทุกคน|พวก|รายชื่อ|รายการ)/.test(m[1])) return null }
  const r = parseOpsSpecRaw(q) || (/^(?:มี)?(?:นัด)?ส่ง\s*มอบ(?:รถ)?\s*วันที่\s*\d{1,2}(?:\s*\/\s*\d{1,2})?\s*(?:มี)?\s*(?:ใคร|กี่คัน|คันไหน|อะไร)?\s*(?:บ้าง)?$/.test(String(q || '').trim()) ? { kind: 'delivery', day: 'today' } : /^(?:มี)?\s*นัด\s*(?:ลูกค้า)?\s*(?:วันที่\s*\d{1,2}(?:\s*\/\s*\d{1,2})?|\d{1,2}\s*\/\s*\d{1,2})\s*(?:มี)?\s*(?:ใคร|กี่(?:คน|ราย|นัด)?|อะไร)?\s*(?:บ้าง)?$/.test(String(q || '').trim()) ? { kind: 'apptday', day: 'today' } : null) // (v1.0.3204) + "นัด วันที่ 30 มีใคร" / "นัด 30/12 มีใคร"
  // (v1.0.3207) "ใครลาเมื่อวาน" / "รถเข้าศูนย์เมื่อวาน" เคยตอบของวันนี้
  if (r && ['leave', 'service'].includes(r.kind) && (r.day || 'today') === 'today' && /เมื่อวาน/.test(q) && !r.parts && !r.slow) return { ...r, day: 'yesterday' }
  if (r && ['testdrive', 'showroom', 'delivery', 'service', 'apptday'].includes(r.kind) && (r.day || 'today') === 'today' && !r.model && !r.parts && !r.slow && !r.who) {
    const s = q
    // (v1.0.3206) "รถเข้าศูนย์วันจันทร์มีใคร" เคยตอบของวันนี้ → วันที่ของวันจันทร์ที่จะถึง (เวลาไทย)
    { const WD = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'], w = r.kind === 'service' && s.match(/วัน(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(นี้|หน้า)?/)
      if (w) { const now = new Date(Date.now() + 7 * 3600e3), want = WD.indexOf(w[1].replace('บดี', ''))
        let add = (want - now.getUTCDay() + 7) % 7; if (w[2] === 'หน้า') add += 7
        const t = new Date(now.getTime() + add * 86400e3); return { ...r, day: 'dom', dom: t.getUTCDate(), mon: t.getUTCMonth() + 1 } } }
    const dm = s.match(/วันที่\s*(\d{1,2})(?:\s*[/.-]\s*(\d{1,2}))?/) || s.match(/(?:^|\s|ขับ|รูม|มอบ|ศูนย์|นัด)(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/)
    if (dm && +dm[1] >= 1 && +dm[1] <= 31 && (!dm[2] || +dm[2] <= 12)) return { ...r, day: 'dom', dom: +dm[1], ...(dm[2] ? { mon: +dm[2] } : {}) }
  }
  return r
}
// (v1.0.3286) เงินรอเก็บ · รับเงินวันนี้ · งานแต่งรถค้าง
function cashAsk(q) {
  if (isChatTopicsAsk(q)) return { kind: 'chattopics' }
  const t0 = String(q || '').replace(/\s+/g, '')
  if (/^(?:(?:ตอนนี้|ร้าน)?(?:มี)?(?:เงิน|ยอด)(?:ที่)?(?:ยัง)?(?:รอ|ต้อง|ไม่ได้)เก็บ(?:จากลูกค้า)?(?:อีก)?(?:กี่บาท|เท่าไ(?:หร่|ร)|จากใครบ้าง|ใครบ้าง|กี่ราย|มีอะไรบ้าง)?|บิลรอเก็บ(?:เงิน)?.*)[?？]?$/.test(t0)) return { kind: 'debt' }
  { const m = t0.match(/^(วันนี้|เมื่อวาน(?:นี้)?)?(?:ร้าน)?(?:รับเงิน|เก็บเงิน|เงินเข้า(?:ร้าน)?|ยอดรับเงิน|ยอดเก็บเงิน)(?:ได้|ไป|มา)*(วันนี้|เมื่อวาน(?:นี้)?)?(?:ได้|ไป)*(?:กี่บาท|เท่าไ(?:หร่|ร)|กี่รายการ)?[?？]?$/)
    if (m && (m[1] || m[2])) return { kind: 'cashday', prev: /เมื่อวาน/.test(m[1] || m[2]) } }
  if (/(?:งาน|ออเดอร์|คำสั่ง|รถ)(?:ที่)?(?:สั่ง)?แต่ง(?:รถ)?.{0,12}(?:ค้าง|ยังไม่เสร็จ|ถึงไหน|กี่งาน|กี่คัน|เสร็จหรือยัง|มีอะไรบ้าง)/.test(t0)) return { kind: 'customopen' }
  return null
}
function parseOpsSpecRaw(q) {
  if (/^จด\s/.test(String(q || ''))) return null // (v1.0.2975) "จด มาลี ขอออกรถก่อนสิ้นปี" = จดโน้ต ไม่ใช่คำถาม
  // (v1.0.1964) "…ครับ/ค่ะ" ท้ายคำสั่งไม่ใช่ส่วนของคำสั่ง (เดิม "ผลทดลองขับ วิภา สนใจมากค่ะ" ได้หมายเหตุ "ค่ะ")
  q = String(q || '').trim().replace(/(?:\s*(?:ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ))+$/, '').trim() || String(q || '').trim()
  // (v1.0.1882) LAMI พิมพ์ "ผลทดลองขับ วิภา สนใจมาก" เหมือน LINE → เปิดฟอร์มบันทึกผลของคันนั้นที่เลือกผลไว้ให้
  { const tr = parseTdResult(q); if (tr && !tr.bad) return { kind: 'tdresultcmd', ...tr } }
  { const cg = custGroupAsk(q); if (cg) return cg } // (v1.0.2925)
  { const c = cashAsk(q); if (c) return c }
  if (/^(?:ปกติ)?\s*(?:ไฟแนนซ์|ไฟแนนท์|แบงก์|ธนาคาร)\s*(?:ปกติ)?\s*(?:ใช้เวลา|อนุมัติ|รอผล)\s*(?:อนุมัติ|ประมาณ|นาน)?\s*กี่\s*วัน/.test(String(q || '').trim())) return { kind: 'finbank', speed: true } // (v1.0.3272)
  if (isRivalBrandQuestion(q)) return { kind: 'rivalbrands' } // (v1.0.3116)
  { const m = moreAsk(q); if (m) return m } // (v1.0.2959)
  if (isFinPayQuestion(q)) return { kind: 'finpay' } // (v1.0.2909)
  if (/^จด\s/.test(q) || ['td', 'old', 'want', 'job', 'budget', 'email', 'birthday'].includes(custAsk(q)?.topic)) return null // (v1.0.2880) "วิภาทดลองขับเมื่อไหร่" = ถามของลูกค้าคนนี้ ไม่ใช่คิววันนี้
  // (v1.0.1901) "ใบเสนอ วิภา ตกลง/ไม่เอา ราคาสูง/ต่ออายุ" เหมือน LINE → เปิดใบนั้นแล้วกดปุ่มให้
  { const qr = parseQuoteResult(q) || parseQuoteNameOnly(q); if (qr) return { kind: 'quoteresultcmd', ...qr } }
  // (v1.0.1965) "ขอส่วนลด วิภา S07 30000" เหมือน LINE → เปิดฟอร์มขอส่วนลดที่กรอกชื่อ/รุ่น/ราคาไว้ให้
  if (/^รถทดลองขับในสต็อก$/.test(String(q).trim())) return { kind: 'democar' }
  if (isDemoFleetAsk(q)) return { kind: 'demofleet' } // (v1.0.3117)
  { const o = dutyAsk(q); if (o) return { kind: o.m === 'bankin' ? 'bankin' : o.m === 'bday' ? 'staffbday' : 'duty', ...o } } // (v1.0.3114) วันเกิด = ข้อมูลส่วนตัว (staff_pii) // (v1.0.2941)
  { const o = festivalAsk(q); if (o) return { kind: 'greeting', ...o } } // (v1.0.2939)
  { const o = signDayAsk(q); if (o) return { kind: 'signday', ...o } } // (v1.0.2942)
  { const o = finDayAsk(q); if (o) return { kind: 'finday', ...o } } // (v1.0.2938)
  { const o = shopLookAsk(q) || bossAsk(q) || condFinAsk(q) || monthVsAsk(q) || custIncomeAsk(q) || docWorkAsk(q) || closedDayAsk(q); if (o) return o } // (v1.0.2972, 2974)
  { const o = giftPrepAsk(q); if (o) return { kind: 'giftprep', ...o } } // (v1.0.2970)
  { const o = insOfferAsk(q); if (o) return { kind: 'insoffer', ...o } } // (v1.0.2938)
  { const c = carQueueAsk(q); if (c) return { kind: 'carqueue', ...c } } // (v1.0.2937)
  { const cust = reviewAskName(q); if (cust) return { kind: 'reviewask', cust } } // (v1.0.2936)
  { const w = custWorkAsk(q); if (w) return { kind: 'custwork', ...w } } // (v1.0.2932)
  if (isStockCountAsk(q)) return { kind: 'stockcount' }
  { const dr = parseDiscRequest(q); if (dr) return { kind: 'discreqcmd', ...dr } }
  // (v1.0.2722) "ฟิล์มราคาเท่าไหร่" / "ของแต่งมีอะไรบ้าง ราคา" → รายการของแต่งที่ใบเสนอราคาใช้ (ตอบทันที ไม่ใช้ AI)
  { const a = accQuestion(q); if (a) return { kind: 'acc', ...a } }
  if (isOwedQuestion(q)) return { kind: 'owed' } // (v1.0.2733)
  { const m = String(q || '').trim().match(/^(?:ย้าย|โอน|ส่งต่อ)\s*(?:ลูกค้า|ลีด)?\s*(?:ทั้งหมด)?\s*(?:ของ)?\s*(?:คุณ)?\s*([ก-๙]{2,20}?)\s*(?:ทั้งหมด|ทุกคน|ทั้งหมดทุกคน)\s*(?:ไป)?\s*ให้\s*(?:คุณ)?\s*([ก-๙]{2,20})\s*(?:ดูแล)?(?:ต่อ)?$|^(?:ย้าย|โอน|ส่งต่อ)\s*(?:ลูกค้า|ลีด)?\s*ทั้งหมด\s*ของ\s*(?:คุณ)?\s*([ก-๙]{2,20}?)\s*(?:ไป)?\s*ให้\s*(?:คุณ)?\s*([ก-๙]{2,20})\s*(?:ดูแล)?(?:ต่อ)?$/)
    if (m) return { kind: 'handover', from: m[1] || m[3], to: m[2] || m[4] } } // (v1.0.3128) โอนลูกค้าทั้งหมดของคนหนึ่ง (ลาออก/ย้ายงาน)
  { const d = docAskSpec(q); if (d) return d } // (v1.0.2874) เอกสารที่โยนให้ AI / สลิปรอตรวจ
  if (isBankAccountAsk(q)) return { kind: 'bankacct' } // (v1.0.2875) เหมือน LINE
  if (isShopLocationAsk(q)) return { kind: 'shoploc' }
  { const o = oldCarAsk(q); if (o) return { kind: 'oldcar', ...o } } // (v1.0.2918)
  { const w = calledWhoAsk(q); if (w) return { kind: 'calledwho', ...w } }
  { const h = howtoAsk(q); if (h) return { kind: 'howto', what: h } } // (v1.0.2884)
  { const m = modelEtaAsk(q); if (m) return { kind: 'incoming', ...m } }
  // (v1.0.2894) เรื่องรายได้ลูกค้า/ค่าไฟรถ ไม่ใช่เงินเดือนพนักงานหรือค่าไฟร้าน → ให้ตัวตอบงบ/รุ่นรถตอบ
  if (parseBudgetAsk(q) || (/ค่าไฟ/.test(q) && /[A-Za-z]{1,6}\s?\d{1,3}|aion|deepal|jaecoo|รถ/i.test(q))) return null
  if (isTopColorQuestion(q) && !/เดือน|ปี|สัปดาห์|วันนี้|เมื่อวาน/.test(q)) return { kind: 'topcolor', period: '90d' }
  { const lt = leadTimeAsk(q); if (lt) return { kind: 'leadtime', ...lt } } // (v1.0.2874) "จองวันนี้ได้รถเมื่อไหร่" เหมือน LINE
  // (v1.0.1914) "ใครทดลองขับแล้วยังไม่ได้ออกใบเสนอ" → ทดลองขับแล้วสนใจ แต่ยังไม่มีใบเสนอราคา (10 วัน)
  { const z = String(q || '').replace(/\s+/g, '')
    if (/ทดลองขับ|ลองขับ|testdrive/i.test(z) && /ใบเสนอ|quotation/i.test(z) && /ยังไม่|ไม่มี|ไม่ได้/.test(z) && !/^ผล/.test(z)) return { kind: 'tdnoquote' }
    // (v1.0.1938) "ส่วนลดที่อนุมัติแล้ว / ส่วนลดอนุมัติแล้วยังไม่ออกใบเสนอ" (เดิม LINE เข้าใจเป็นค้นหาลูกค้าชื่อนี้)
    // (v1.0.1940) "รุ่นไหนขายดี / ยอดขายรายรุ่น / ยอดจองแต่ละรุ่น" → อันดับรุ่นตามใบจอง (เดิม LINE ตอบเป็นยอดของฉัน)
    if (isTopModelQuestion(z)) return { kind: 'topmodel', period: /ปีนี้/.test(z) ? 'year' : /สัปดาห์นี้|อาทิตย์นี้|7\s*วัน/.test(z) ? 'week' : /เดือนก่อน|เดือนที่แล้ว/.test(z) ? 'prevmonth' : /เดือนนี้/.test(z) ? 'month' : '90d' }
    // (v1.0.1940) "จองวันนี้กี่คัน / จองเมื่อวานใครบ้าง"
    { const m = z.match(/^(?:ยอด)?(?:ใบ)?จอง(?:ใหม่)?(วันนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้)(?:มี|ได้)?(?:กี่|ใคร|บ้าง)/); if (m) return { kind: 'bookday', day: m[1] === 'เมื่อวาน' ? 'yesterday' : m[1] === 'วันนี้' ? 'today' : 'week' } }
    // (v1.0.1939) ถามสั้นๆ ที่เคยไม่มีคำตอบ: "ลูกค้าเงียบ" · "ปลุกลีดเก่า / ลีดเก่าที่ควรทัก" · "ลูกค้าที่ยังไม่มีนัด"
    if (z.length <= 30 && /^(?:มี)?(?:ลูกค้า|ลีด)(?:ที่)?เงียบ(?:ๆ|ไป|อยู่)?(?:ใคร)?(?:บ้าง|กี่คน|กี่ราย)?$/.test(z)) return { kind: 'stale', silent: true, min: 14 }
    if (z.length <= 40 && /ปลุกลีด|(?:ลีด|ลูกค้า)เก่า(?:ที่)?(?:ควร|ต้อง|น่า)?(?:ทัก|ปลุก)|ทักลีดเก่า|ลีดเงียบ(?:เกิน)?30วัน/.test(z)) return { kind: 'wake' }
    // (v1.0.2028) "ลูกค้า hot ที่ยังไม่มีนัด" → เฉพาะ HOT
    if (z.length <= 45 && /^(?:มี)?(?:ลูกค้า|ลีด)?(?:hot|ร้อน)(?:ที่|คนไหน)?(?:ยังไม่(?:ได้)?|ไม่)(?:มี)?นัด(?:ติดตาม)?(?:เลย|ต่อ|ไว้)?(?:บ้าง|กี่คน|กี่ราย)?$/i.test(z)) return { kind: 'nofu', hot: true }
    if (z.length <= 40 && /^(?:มี)?(?:ลูกค้า|ลีด|ใคร)(?:ที่|คนไหน)?(?:ยังไม่(?:ได้)?|ไม่)(?:มี)?นัด(?:ติดตาม)?(?:เลย|ต่อ|ไว้)?(?:บ้าง|กี่คน|กี่ราย)?$/.test(z)) return { kind: 'nofu' }
    if (z.length <= 45 && /ส่วนลด/.test(z) && /(?:ที่|ได้|ผ่าน)?อนุมัติแล้ว|ที่อนุมัติ|ได้อนุมัติ|อนุมัติผ่าน/.test(z) && !/^ขอส่วนลด/.test(z) && !/รอ(?:การ)?อนุมัติ/.test(z)) return { kind: 'discapproved' } }
  const o = parseOpsSpecBase(q)
  if (o?.kind === 'prep' && !o.after && !o.bySeller && !o.done && !o.alloc) {
    const t = String(q || '')
    const m = t.match(/ส่ง\s*มอบ\s*(?:ใน)?\s*(วันนี้|พรุ่งนี้)|(วันนี้|พรุ่งนี้)\s*(?:ที่)?\s*(?:จะ)?\s*(?:ต้อง)?\s*ส่ง\s*มอบ/)
    if (m) return { ...o, day: (m[1] || m[2]) === 'วันนี้' ? 'today' : 'tomorrow' }
  }
  // (v1.0.1671) "ลูกค้าใหม่เดือนตุลาคม" → เดือนนั้นจริง (เดิมตอบเดือนนี้)
  if (o?.kind === 'newcust' && (!o.period || o.period === 'month')) {
    const mm = monthMention(q)
    if (mm) { const ym = `${mm.year}-${String(mm.month + 1).padStart(2, '0')}`; if (ym < ymdBangkok(new Date()).slice(0, 7)) return { ...o, period: 'ym:' + ym } }
  }
  // (v1.0.1672) คำถามรายเดือนที่ระบุชื่อเดือนย้อนหลัง ("ใครถอนจองเดือนตุลาคม", "กำไรเดือน ก.ย.") → คำนวณ ณ สิ้นเดือนนั้น (asOf) แทนเดือนนี้
  if (o && ASOF_KINDS.has(o.kind) && (!['walkin', 'testdrive'].includes(o.kind) || ['month', 'today'].includes(o.day || 'today')) && !/เดือน\s*(?:ก่อน|ที่แล้ว|นี้)/.test(String(q || ''))) {
    const mm = monthMention(q)
    if (mm) {
      const ym = `${mm.year}-${String(mm.month + 1).padStart(2, '0')}`
      if (ym < ymdBangkok(new Date()).slice(0, 7)) return { ...o, ...(['walkin', 'testdrive'].includes(o.kind) ? { day: 'month' } : {}), prev: false, asOf: new Date(Date.UTC(mm.year, mm.month + 1, 0)).toISOString().slice(0, 10), asOfLabel: `เดือน ${TH_MONTHS[mm.month]} ${mm.year + 543}` }
    }
  }
  return o
}
const ASOF_KINDS = new Set(['withdrawn', 'profit', 'expense', 'payroll', 'lost', 'csat', 'mktspend', 'servicerev', 'vat', 'closerate', 'walkin', 'testdrive'])
// ข้อความคำตอบที่คำนวณ ณ สิ้นเดือนย้อนหลัง → เปลี่ยนคำว่า "เดือนนี้" เป็นชื่อเดือนนั้น
export function asOfText(text, spec) { return spec?.asOf && text ? String(text).replace(/เดือนนี้/g, spec.asOfLabel || 'เดือนนั้น') : text }
function parseOpsSpecBase(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '')
  // (v1.0.1103) "นัดเข้าศูนย์บริการพรุ่งนี้" (ไม่มีชื่อลูกค้า) = ถามรายการนัด ไม่ใช่คำสั่งนัด
  const topicOnly = /^นัด\s*(?:ลูกค้า)?\s*(?:วันนี้|พรุ่งนี้)$/.test(s) || /^นัด\s*(?:ของ\s*\S{2,20}?|ฉัน|ผม|หนู)\s*(?:วันนี้|พรุ่งนี้)$|^นัด\s*(?:ของ\s*)?(?:ฉัน|ผม|หนู)$|^นัด\s*(?:วันนี้|พรุ่งนี้)\s*(?:ของ\s*)?(?:ฉัน|ผม|หนู)$/.test(s) || /^นัด\s*(?:เข้าศูนย์(?:บริการ)?|ซ่อม|เซอร์วิส|เช็คระยะ|ส่งมอบ|ส่งรถ|ทดลองขับ|ลองขับ|เข้าโชว์รูม|โชว์รูม)\s*(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)$/.test(s)
  if (s.length < 4 || s.length > 80 || (COMMAND.test(s) && !topicOnly)) return null
  // (v1.0.1526) ค้นโน้ตลูกค้า: "ลูกค้าที่จดไว้ว่ารอโบนัส" · "ใครบอกว่าแพง" · "หาโน้ต สีขาว" · "ลูกค้าที่รอโบนัส"
  { const t = noteSearchTerm(s); if (t) return { kind: 'notesearch', term: t } }
  { const bl = custBudgetSpec(s); if (bl) return bl }
  if (isCollectQuestion(s)) return { kind: 'collect', ...(/วันนี้/.test(s) ? { day: 'today' } : /พรุ่งนี้/.test(s) ? { day: 'tomorrow' } : {}) }
  // (v1.0.1732) ศูนย์บัญชาการ: "ฝ่ายไหนรับเรื่องช้า" · "จองถึงส่งมอบกี่วัน" · "งานค้างฝ่ายการเงิน"
  { const c = commandSpec(s); if (c) return c }
  // (v1.0.1854) LAMI ตอบเหมือน LINE: "คำขอของฉัน" · "ที่ฉันขอไปอนุมัติยัง" · "ใบลาของฉัน" · "เหลือวันลากี่วัน"
  if (isMyRequestsQuestion(s)) return { kind: 'myreq' }
  if (isTaxDueAsk(s)) return { kind: 'taxdue' } // (v1.0.3007)
  if (isAnnualLeftAsk(s)) return { kind: 'annualleft' }
  if (isHrDueAsk(s)) return { kind: 'hrdue' } // (v1.0.3017)
  if (isWarningAsk(s)) return { kind: 'warnings' } // (v1.0.3092)
  { const r = resignAskSpec(s); if (r) return r } // (v1.0.3096)
  if (isLoanAsk(s)) return { kind: 'loans' }
  if (isMyLeaveQuestion(s)) return { kind: 'myleave' }
  { const o = otSummarySpec(s); if (o) return { kind: 'otsum', ...o } }
  // (v1.0.1808) "ใครสนใจ S07 บ้าง" · "ลูกค้าที่สนใจ L07" · "ลีดสนใจ DEEPAL S05" → รายชื่อลีดที่สนใจรุ่นนั้น (ต้องมีชื่อรุ่นเป็นตัวอักษร/ตัวเลข)
  { const lm = leadModelSpec(s); if (lm) return lm }
  { const no = plateOwnerAsk(s); if (no) return { kind: 'plate', no } } // (v1.0.2956)
  { const mt = meetingAsk(s) || workdaysAsk(s); if (mt) return mt } // (v1.0.3236)
  { const ce = calEventAsk(s); if (ce) return ce } // (v1.0.3240)
  { const vin = vinOwnerAsk(s); if (vin) return { kind: 'plate', vin } } // (v1.0.3227) เดิมตอบขั้นเตรียมส่งมอบ
  // (v1.0.1808) "ตารางวันนี้" / "ตารางนัดพรุ่งนี้" = นัดวันนั้น · "รถเข้าวันนี้" = รถเข้าสต็อกวันนี้
  if (/^ตาราง\s*(?:งาน|นัด)?\s*(?:วันนี้|พรุ่งนี้)\s*(?:มี)?\s*(?:อะไร)?\s*(?:บ้าง)?$/.test(s)) return { kind: 'apptday', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : 'today' }
  if (/^รถ\s*(?:เข้า|มา)\s*(?:ใหม่)?\s*(?:วันนี้|เมื่อวาน)\s*(?:กี่คัน|มี(?:อะไร|ไหม|มั้ย)?|อะไรบ้าง|บ้าง)?$/.test(s)) return { kind: 'arrived', days: /เมื่อวาน/.test(s) ? 'yesterday' : 1 }
  // (v1.0.1657) "สมชายส่งมอบปีไหน เดือนไหน กี่คัน" / "ส่งมอบรายเซลส์" / "เซลส์แต่ละคนส่งมอบปี 2568 กี่คัน" → ส่งมอบรายเซลส์ แยกปี/เดือน
  // (v1.0.1669) ระบุเดือน: "ตุลาคมส่งมอบกี่คัน" / "วิภาส่งมอบเดือน ต.ค." → รายการรถที่ส่งมอบเดือนนั้น
  { const dm = dlvMonthSpec(s); if (dm) return dm }
  { const sd = sellerDlvSpec(s); if (sd) return sd }
  // (v1.0.1557) "รถเตรียมส่งมอบถึงขั้นตอนไหนแล้ว" / "แจ้งประกันหรือยัง" / "ได้เลขรับแจ้งหรือยัง" → ขั้นเตรียมส่งมอบรายคัน
  // (v1.0.1566) ป้ายขาวมาแล้ว แต่ยังไม่แจ้งลูกค้า / ลูกค้ายังไม่มารับ
  if (has(s, /ป้าย(?:ขาว|ทะเบียน)?|ทะเบียน/) && has(s, /แจ้ง\s*ลูกค้า|ลูกค้า.{0,8}(?:มา)?\s*รับ|มา\s*รับ|รับ\s*ป้าย|ยังไม่\s*(?:ได้)?\s*(?:มา)?\s*รับ/) && !has(s, /ราคา|ค่าจด|กี่บาท|เท่าไหร่/)) return { kind: 'plate', notify: true }
  // (v1.0.1563) Allocate แล้วค้างนาน: "รถที่ Allocate แล้วค้างนานสุด" · "อัลโลเคทแล้วกี่วัน"
  if (/allocate|อัลโล|แอลโล/i.test(s) && /นาน|ค้าง|กี่วัน|ยังไม่ส่ง|รอส่ง|แล้ว\s*(?:มี|กี่)|คันไหน|อะไรบ้าง|บ้าง/.test(s) && !/ยัง\s*ไม่(?:ได้)?\s*(?:allocate|อัลโล|แอลโล)/i.test(s)) return { kind: 'allocage' }
  // (v1.0.1584) "ใบจองไหนค้างขั้นนานผิดปกติ" / "ขั้นไหนช้า" / "คอขวดอยู่ตรงไหน" → เทียบกับค่าปกติของร้าน
  if (/คอขวด|(?:ค้าง|ติด)\s*ขั้น(?:ตอน)?.{0,12}(?:นาน|ช้า)|ขั้น(?:ตอน)?\s*ไหน\s*(?:ช้า|ค้าง\s*นาน|นาน)|(?:ช้า|นาน)\s*(?:กว่า|ผิด)\s*ปกติ/.test(s) && !/ซ่อม|ศูนย์|ลีด|โทร|ตอบ/.test(s)) return { kind: 'journeyslow' }
  // (v1.0.1612) งานหลังส่งมอบ: "งานหลังส่งมอบค้างอะไรบ้าง" · "ลง DMS ครบยัง" · "ให้สายชาร์จลูกค้าครบยัง"
  if (/หลัง\s*ส่งมอบ/.test(s) && /ค้าง|ยัง|อะไร|บ้าง|ครบ|ขาด|กี่|คันไหน|ใคร/.test(s) && !/ประเมิน|พึงพอใจ|แบบสอบถาม|โทร|ติดตาม|ดูแล|นัด/.test(s)) return { kind: 'prep', after: true }
  if (/(?:ลง|คีย์|ส่งมอบ\s*(?:ใน|ลง)?)\s*dms/i.test(s) && /ครบ|ยัง|คันไหน|ใคร|กี่/.test(s) && !/จอง\s*(?:ใน)?\s*dms/i.test(s)) return { kind: 'prep', after: true, focus: 'ส่งมอบใน DMS' }
  if (/ให้\s*สาย\s*ชาร์จ/.test(s) && /ครบ|ยัง|คันไหน|ใคร|กี่/.test(s)) return { kind: 'prep', after: true, focus: 'ให้สายชาร์จ' }
  // "ประกันแจ้งครบยัง" (ประกันขึ้นก่อน) = ขั้นแจ้งประกันก่อนส่งมอบ ไม่ใช่ประกันใกล้หมด
  // (v1.0.1643) "คันไหนได้เลขรับแจ้งแล้ว" / "แจ้งประกันไปแล้วกี่คัน" → รายการคันที่ทำขั้นนั้นแล้ว (พร้อมเลข/วันที่)
  { const f = /เลข\s*รับ\s*แจ้ง/.test(s) ? 'เลขรับแจ้ง' : /แจ้ง\s*ประกัน/.test(s) ? 'แจ้งประกัน' : /ป้าย\s*แดง/.test(s) ? 'ทำป้ายแดง' : /allocate|อัลโลเคท/i.test(s) ? 'Allocate' : /เลข\s*(?:ตัว\s*)?ถัง/.test(s) ? 'เลขตัวถัง' : ''
    if (f && /(?:ได้|แจ้ง|ทำ|ลง|ใส่)\S{0,14}\s*(?:ไป)?\s*แล้ว/.test(s) && !/ยัง\s*ไม่|หรือยัง|รึยัง|ต่อ\s*ประกัน|หมด/.test(s) && /คันไหน|ใคร|กี่|บ้าง|ใบไหน|รายการ/.test(s)) return { kind: 'prep', focus: f, done: true } }
  if (/ประกัน\s*(?:รถ)?\s*แจ้ง/.test(s) && /ครบ|ยัง|คันไหน|ใคร|กี่/.test(s) && !/ต่อ\s*ประกัน|หมด/.test(s)) return { kind: 'prep', focus: 'แจ้งประกัน' }
  // "รถที่จะส่งมอบอาทิตย์นี้ครบทุกขั้นหรือยัง" / "อะไรยังขาดก่อนส่งมอบพรุ่งนี้"
  if (/ส่งมอบ/.test(s) && /ครบ\s*(?:ทุก)?\s*ขั้น|ยัง\s*ขาด|ขาด\s*อะไร|เตรียม.{0,20}(?:ได้|ครบ)\s*(?:หรือ|รึ)?\s*ยัง/.test(s) && !/ใบจอง|เอกสาร/.test(s)) return { kind: 'prep' }
  if (/เลข\s*รับ\s*แจ้ง/.test(s)) return { kind: 'prep', focus: 'เลขรับแจ้ง' }
  // (v1.0.1605) พิมพ์ชื่อขั้นเตรียมส่งมอบคำเดียว: "ป้ายแดง" · "ตัวถัง" · "สายชาร์จ" · "ชุดขาย" (เหมือนคำสั่ง LINE)
  { const w = s.replace(/\s+/g, '').replace(/^ยังไม่(?:ได้)?/, '').replace(/(?:หรือยัง|รึยัง)$/, '')
    const f = { 'ป้ายแดง': 'ทำป้ายแดง', 'ทำป้ายแดง': 'ทำป้ายแดง', 'ตัวถัง': 'เลขตัวถัง', 'เลขตัวถัง': 'เลขตัวถัง', 'สายชาร์จ': 'เบิกสายชาร์จ', 'เบิกสายชาร์จ': 'เบิกสายชาร์จ', 'ชุดขาย': 'ชุดขาย', 'เช็ครายการ': 'เช็ครายการ', 'แจ้งประกัน': 'แจ้งประกัน' }[w]
    if (f) return { kind: 'prep', focus: f } }
  // (v1.0.1578) "ใบไหนยังไม่ได้เลขตัวถัง" / "คันไหนยังไม่ทำป้ายแดง" → เจาะขั้นเตรียมส่งมอบ (เดิมไปค้นใบจอง/งานป้ายขาว)
  if (/เลข\s*(?:ตัว\s*)?ถัง|เลข\s*vin|\bvin\b|แชสซี/i.test(s) && /ยัง\s*ไม่|หรือยัง|รึยัง|ครบ|คันไหน|ใบไหน|กี่คัน|ใคร/.test(s)) return { kind: 'prep', focus: 'เลขตัวถัง' }
  if (/ป้าย\s*แดง/.test(s) && /ยัง\s*ไม่.{0,8}ป้าย\s*แดง|ป้าย\s*แดง.{0,10}(?:หรือยัง|รึยัง|ครบ|คันไหน|ใบไหน|กี่คัน)/.test(s) && !/คืน|หาย|เกิน|ค้าง/.test(s)) return { kind: 'prep', focus: 'ทำป้ายแดง' }
  // (v1.0.1647) ถามรายคัน: "คุณ… ป้ายแดงได้ยัง" · "เลขตัวถังอะไร" · "สายชาร์จเบิกยัง" · "allocate ยัง" → ขั้นนั้นของคันนั้น
  { const f = /ป้าย\s*แดง/.test(s) ? 'ทำป้ายแดง' : /เลข\s*(?:ตัว\s*)?ถัง|\bvin\b|แชสซี/i.test(s) ? 'เลขตัวถัง' : /สาย\s*ชาร์จ/.test(s) && !/ให้\s*สาย/.test(s) ? 'เบิกสายชาร์จ' : /ชุด\s*ขาย/.test(s) ? 'ชุดขาย' : /allocate|อัลโลเคท|แอลโลเคท/i.test(s) ? 'Allocate' : ''
    if (f && /(?:ได้|เบิก|ทำ|แจ้ง|มา|ออก)?\s*(?:ยัง|หรือยัง|รึยัง)\s*(?:ครับ|คะ|ค่ะ)?$|อะไร|วัน\s*ไหน|เมื่อ\s*ไ(?:หร่|ร)|ตอน\s*ไหน/.test(s) && !/คืน|หาย|เกิน|ค้าง|นาน|ราคา|ค่า|มี\s*อะไร|คือ\s*อะไร|อะไร\s*บ้าง/.test(s)) return { kind: 'prep', focus: f } }
  // (v1.0.1589) "รถคันไหนต้องตามประกัน" = ยังไม่แจ้งประกัน (รถเตรียมส่งมอบ) · ต่อประกัน/หมดประกัน ไม่ใช่
  if (/ตาม\s*(?:แจ้ง)?\s*ประกัน/.test(s) && /คันไหน|ใคร|ใบไหน|กี่คัน|บ้าง/.test(s) && !/ต่อ\s*ประกัน|หมด|เคลม|รับประกัน/.test(s)) return { kind: 'prep', focus: 'แจ้งประกัน' }
  if (/แจ้ง\s*ประกัน/.test(s) && /หรือยัง|รึยัง|ยัง\s*ไม่|ครบ|คันไหน|ใคร|บ้าง|วัน\s*ไหน|เมื่อ\s*ไ(?:หร่|ร)|ตอน\s*ไหน|ยัง$/.test(s) && !/ต่อ\s*ประกัน|หมด/.test(s)) return { kind: 'prep', focus: 'แจ้งประกัน' }
  // (v1.0.1573) เตรียมส่งมอบ "รายเซลส์" / "ใครค้างเยอะสุด"
  if (/เตรียม\s*ส่ง\s*มอบ|แจ้ง\s*ประกัน|เลข\s*รับ\s*แจ้ง/.test(s) && /ราย\s*(?:เซล|คน)|แต่ละ\s*(?:คน|เซล)|ใคร\s*(?:ค้าง|ช้า|ขาด)\s*(?:เยอะ|มาก|สุด)|ใคร\s*(?:ค้าง|ช้า|ขาด)\S{0,24}(?:เยอะ|มาก)\s*(?:ที่)?\s*สุด|ทีม/.test(s)) return { kind: 'prep', bySeller: true }
  // (v1.0.1581) "คันไหนติดอะไรอยู่" / "รถติดขั้นไหน" → ภาพรวมขั้นเตรียมส่งมอบ
  if (/(?:คัน|รถ)\s*(?:ไหน)?\s*ติด\s*(?:อะไร|ขั้น(?:ตอน)?\s*ไหน)/.test(s) && !/ไฟแนนซ์|ซ่อม|ศูนย์|เคลม/.test(s)) return { kind: 'prep' }
  if (/เตรียม\s*ส่ง\s*มอบ|ส่ง\s*มอบ.{0,12}(?:ถึง\s*(?:ขั้น(?:ตอน)?)?\s*ไหน|ขั้นตอน|ครบ\s*(?:หรือ|รึ)?\s*ยัง|ขาด\s*อะไร)|ขั้นตอน\s*(?:การ)?\s*ส่ง\s*มอบ|(?:ถึง\s*)?ขั้น(?:ตอน)?\s*ไหน\s*แล้ว/.test(s) && !/ใบจอง\s*ไหน\s*ค้าง|กี่คัน\s*เดือน|คาดการณ์/.test(s)) return { kind: 'prep' }
  // (v1.0.1541) "ใครยังไม่ได้เช็ครายการก่อนส่งมอบ" → รายการใบจองตามคอลัมน์ Y/N ใน Sheet (ไม่ใช่นัดส่งมอบ)
  if (bookingYnColumn(s)) return null
  // (v1.0.1537) "ลิงก์ฟอร์มลงทะเบียนของฉัน" / "QR ลีดของฉัน" → ลิงก์ฟอร์มลีดส่วนตัว (ลีดเข้าชื่อเซลส์คนนี้)
  if (isMyLinkQuestion(s)) return { kind: 'mylink' }
  // (v1.0.1540) "เงินเดือนเดือนนี้รวมเท่าไหร่" / "เงินเดือนค้างจ่ายกี่คน" → สรุปจากหน้าเงินเดือน (เฉพาะเจ้าของ/ผู้จัดการ/การเงิน)
  if (/^(?:เงินเดือน|เงินเดือนรอบนี้|เงินเดือนเดือนนี้)\s*(?:จะ)?\s*(?:ออก|เข้า|โอน)\s*(?:วันไหน|เมื่อไหร่|เมื่อไร|วันที่เท่าไหร่|วันอะไร|กี่โมง)?$|^(?:วัน)?จ่ายเงินเดือน\s*(?:วันไหน|เมื่อไหร่|วันที่เท่าไหร่|วันอะไร)$|^(?:อีกกี่วัน|กี่วัน)\s*(?:เงินเดือน|จะ)?\s*(?:เงินเดือน)?\s*(?:ออก|เข้า)$/.test(s)) return { kind: 'payday' } // (v1.0.3127)
  if (/ประกันสังคม|สปส|ภาษีหัก\s*ณ\s*ที่จ่าย|ภาษีเงินเดือน|ภ\.?ง\.?ด\.?\s*1(?!\s*ก)/.test(s) && /เดือน(?:นี้|ก่อน|ที่แล้ว)\s*$|เท่าไหร่|เท่าไร|กี่บาท|ยอด|รวม|ต้องจ่าย|ต้องนำส่ง|นำส่งเท่า|จ่ายเท่า/.test(s) && !/แจ้งเข้า|แจ้งออก|ใคร|ของ\s*(?:ฉัน|ผม|หนู|เรา)|อัตรา|เพดาน|กี่\s*%|เปอร์เซ็นต์|เมื่อไหร่|เมื่อไร|วันไหน|ยื่นยังไง|ลูกค้า/.test(s)) return { kind: 'payroll', prev: /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s), focus: /ประกันสังคม|สปส/.test(s) ? 'sso' : 'tax' } // (v1.0.3099)
  { const pm = s.match(/^(?:ใคร(?:ได้)?|มีใครได้|พนักงาน(?:ที่)?(?:ได้)?|ยอด)?\s*โบนัส\s*(?:พนักงาน)?\s*(เดือนนี้|เดือนก่อน|เดือนที่แล้ว)\s*(?:มีใคร|ใคร|ได้)?\s*(?:บ้าง|รวม|เท่าไหร่|เท่าไร|กี่บาท|กี่คน)?$/)
    if (pm) return { kind: 'payroll', prev: /ก่อน|แล้ว/.test(pm[1]), focus: 'bonus' } } // (v1.0.3156)
  if (/^(?:ใคร|พนักงานคนไหน)\s*(?:ได้)?\s*เงินเดือน\s*(?:สูง|เยอะ|มาก)\s*(?:สุด|ที่สุด)/.test(s)) return { kind: 'payroll', prev: false, focus: 'top' } // (v1.0.3156)
  if (/เงินเดือน/.test(s) && /รวม|เท่าไหร่|เท่าไร|กี่|จ่าย|ค้าง|ยัง|สรุป/.test(s) && !/ของ\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง)|ขึ้น|ปรับ|สลิป|ลา|เป็น\s*เงินเดือน|ยอด\s*(?:ขาย|จอง)/.test(s)) return { kind: 'payroll', prev: /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s) }
  // (v1.0.1545) "ใครควรโทรหลังส่งมอบ" / "ลูกค้าส่งมอบแล้วยังไม่โทรหลังขาย" → นัดดูแลหลังการขายที่ถึงกำหนด
  if (/หลัง\s*(?:ส่งมอบ|ขาย|การขาย|รับรถ)/.test(s) && /โทร|ติดตาม|ดูแล|นัด|ใคร|ยังไม่/.test(s) && !/กี่คัน|ยอด/.test(s)) return { kind: 'aftersales' }
  // (v1.0.1614) "ลูกค้าที่ส่งมอบแล้วยังไม่ได้โทรถามความพึงพอใจ" / "ใครยังไม่ได้ทำแบบประเมิน" → รายการโทรติดตามหลังส่งมอบ
  if (/ยัง\s*ไม่\s*(?:ได้)?\s*(?:โทร\s*(?:ถาม|ติดตาม)?|ทำ|ตอบ|ส่ง)?\s*(?:แบบ)?\s*(?:ประเมิน|สอบถาม|ความ\s*พึงพอใจ)|(?:ส่งมอบ|รับรถ)\s*(?:ไป)?\s*แล้ว.{0,12}ยัง\s*ไม่\s*(?:ได้)?\s*โทร/.test(s) && !/เทิร์น|trade|ตีราคา|รถเก่า|มือสอง|พนักงาน|ทดลองงาน/i.test(s)) return { kind: 'aftersales' }
  // (v1.0.1536) "โพสต์ที่ตั้งเวลาไว้" / "บรอดแคสต์ครั้งต่อไปเมื่อไหร่" → คิวโพสต์ FB/IG + LINE Broadcast ที่ตั้งเวลาไว้
  if (/(?:โพสต์|บรอดแคสต์|broadcast|ข้อความ\s*line|ไลน์\s*โอเอ).{0,20}(?:ตั้งเวลา|ครั้ง\s*(?:ต่อไป|หน้า)|รอส่ง|รอโพสต์|จะ\s*(?:ส่ง|โพสต์))|(?:ตั้งเวลา|รอ)\s*(?:โพสต์|ส่ง\s*(?:บรอดแคสต์|broadcast|line|ไลน์))/i.test(s)) return { kind: 'schedposts' }
  // (v1.0.1527) "ใบจองที่ข้อมูลไม่ครบ" / "ต้องแก้อะไรใน Sheet" → ตรวจข้อมูลใบจองแบบปุ่ม 🧹 หน้าใบจอง
  if (/ข้อมูล\s*(?:ใบจอง|ลูกค้า)?\s*(?:ยัง)?\s*(?:ไม่ครบ|ผิด|ขาด|หาย|ตกหล่น)|(?:ต้อง|ควร)\s*แก้\s*(?:อะไร|ข้อมูล|ตรงไหน|แถวไหน)?\s*(?:ใน)?\s*(?:sheet|ชีท|ชีต)|ตรวจ\s*(?:สอบ)?\s*ข้อมูล\s*(?:ใบจอง|ใน\s*(?:sheet|ชีท|ชีต))|ใบจอง\s*(?:ที่)?\s*(?:ต้อง|ควร)\s*แก้/i.test(s) && !/เบอร์\s*(?:โทร)?\s*$|ไม่มีเบอร์/.test(s)) return { kind: 'datacheck' }
  // (v1.0.1437) "ควรโทรช่วงไหน" / "โทรเวลาไหนลูกค้ารับสาย" → อัตรารับสายตามช่วงเวลา
  // (v1.0.1443) ส่วนลดเพิ่มเติม (นอกแคมเปญ) เฉลี่ย/รายเซลส์/เกินปกติ — ไม่ใช่ถามโปร
  if (/^(?:มี)?(?:ใคร|คนไหน)?\s*(?:ที่)?\s*เบิก\s*(?:เงิน|ค่าใช้จ่าย)?\s*(?:แล้ว)?\s*ยัง\s*ไม่\s*(?:ได้)?\s*(?:เคลียร์|ส่งบิล|ส่งใบเสร็จ|อนุมัติ)/.test(s)) return { kind: 'approvals', only: 'money' } // (v1.0.3125)
  if (/^(?:ขอ)?(?:อนุมัติ|อนุมัต)\s*(?:คำขอ)?\s*ส่วนลด/.test(s) && s.length <= 40) return { kind: 'approvals', only: 'discount' } // (v1.0.3124) "อนุมัติส่วนลดมาลี" → รายการรออนุมัติ (กดอนุมัติจากหน้านั้น)
  if (has(s, /ส่วนลด/) && has(s, /รอ(?:การ)?อนุมัติ|ยังไม่(?:ได้)?อนุมัติ|ขอ.{0,8}ค้าง|ค้างอนุมัติ/) && s.length <= 45) return { kind: 'approvals', only: 'discount' } // (v1.0.2926)
  if (has(s, /ส่วนลด/) && has(s, /เฉลี่ย|เยอะ|มากสุด|เกิน|ใคร|รุ่นไหน|สูง|รั่ว|ปกติ/) && !has(s, /โปร|แคมเปญ|ได้ส่วนลด/)) return { kind: 'discount' }
  // (v1.0.3253) "ดีลไหนเสี่ยงหลุด" → ใบจอง + ลูกค้าที่กำลังคุย พร้อมเหตุผล (ถามเรื่องถอน/ยกเลิกยังเป็น cancelrisk)
  if (isDealRiskAsk(s)) return { kind: 'dealrisk' }
  { const g = giftSpendAsk(s); if (g) return { kind: 'giftspend', ...g } } // (v1.0.3275)
  { const rank = downRankAsk(s); if (rank) return { kind: 'downavg', rank } } // (v1.0.3272) ดาวน์น้อย/เยอะ/0 · ซื้อสด
  // (v1.0.1453) ใบจองเสี่ยงถอน (คาดจากอายุใบจองที่ในอดีตถอนสูง) — ก่อน withdrawn ที่ถามคนที่ถอนไปแล้ว
  // (v1.0.1475) "ใครซื้อรถหลายคัน" / "ลูกค้าคนไหนจองเยอะสุด" / "ลูกค้าซื้อซ้ำ" → ลูกค้าที่มีใบจอง (ไม่นับถอน) ≥ 2 ใบ
  if (/เช็[คก]\s*ระยะ\s*(?:ทุก|ครั้งแรก|ตอน|ต้อง)?\s*(?:ทุก)?\s*กี่\s*(?:กิโล|กม|เดือน|พัน|หมื่น)/.test(s)) return null
  if (/(?:ยกเลิก|ถอน)(?:จอง|ใบจอง)?.{0,12}(?:คืนเงิน|เงินคืน|คืนมัดจำ|ได้คืน)\s*(?:ไหม|มั้ย|หรือเปล่า|หรือไม่)/.test(s) && !/ใคร|ลูกค้าคน/.test(s)) return null // (v1.0.2913) ถามกติกาคืนเงิน ไม่ใช่สถิติถอนจอง
  if (/^(?!ใคร|ลูกค้า|มี|คน)\S{2,20}?\s*(?:จะ|อยาก)\s*(?:ซื้อ|จอง|เอา|ออก)\s*(?:รถ)?\s*\d\s*คัน/.test(s)) return null // (v1.0.2913) "วิภาจะซื้อ 2 คัน" = เล่าเรื่องลูกค้า
  if (has(s, /(?:ซื้อ|จอง|ออกรถ)\s*(?:รถ)?\s*(?:กับ\s*(?:เรา|ร้าน)\s*)?(?:หลาย|มากกว่า\s*1|เกิน\s*1|2)\s*คัน|(?:ซื้อ|จอง)\s*(?:รถ)?\s*ซ้ำ|ลูกค้า\s*(?:ที่)?\s*กลับมาซื้อ|ลูกค้า.{0,8}(?:จอง|ซื้อ)\s*(?:เยอะ|มาก)\s*(?:สุด|ที่สุด)/) && !has(s, /ช่องทาง|แหล่ง|มาจาก|รุ่น|สี/) && !has(s, /เซลส์|เซล(?!ส)|ใครขาย/)) return { kind: 'repeat' }
  if (/(?:ใบจอง|ลูกค้า|ใคร|คนไหน)\s*(?:ใบ|คน)?\s*(?:ไหน)?\s*(?:ที่)?\s*จะ\s*(?:ถอน|ยกเลิก)/.test(s) || /ใบจอง.{0,12}(?:น่าห่วง|น่าเป็นห่วง)/.test(s)) return { kind: 'cancelrisk' } // (v1.0.1462)
  if (has(s, /เสี่ยง|อาจ(?:จะ)?|น่าจะ|แนวโน้ม|ระวัง/) && has(s, /ถอน|ยกเลิก(?:จอง|ใบจอง)?/) && !has(s, /เดือนก่อน|เดือนที่แล้ว|ไปแล้ว/)) return { kind: 'cancelrisk' }
  // (v1.0.1447) รุ่นไหนคนสนใจเยอะ/ปิดยาก (ทั้งร้าน ไม่มีชื่อ)
  if (has(s, /รุ่น/) && has(s, /สนใจ|ถาม|ปิดยาก|ปิดง่าย|ปิดได้|ไม่จอง|ไม่ค่อยจอง|ขายยาก|ขายง่าย/) && has(s, /ไหน|อะไร/) && !has(s, /ใคร|คนไหน|รายชื่อ|ลูกค้า\s*(?:ที่|คน)|สต็อก|เหลือ|สั่ง/)
    // (v1.0.1491) "คุณเอ สนใจรุ่นอะไร" = ถามลูกค้าคนเดียว · ภาพรวมต้องมีคำแบบ ส่วนใหญ่/มากสุด/บ่อย
    && !(has(s, /สนใจ/) && !has(s, /ปิด|ขาย|จอง|ถาม/) && !has(s, /ส่วนใหญ่|มาก|เยอะ|บ่อย|นิยม|อันดับ|ที่สุด|ทั่วไป|รวม|ทั้งหมด|คนส่วน/))) return { kind: 'modelfunnel', ...(has(s, /(?:เดือน|สัปดาห์|อาทิตย์)\s*(?:นี้|ก่อน|ที่แล้ว)|วันนี้/) && !has(s, /ปิด|ขาย|ไม่จอง/) ? { period: has(s, /เดือน\s*(?:ก่อน|ที่แล้ว)/) ? 'prevmonth' : has(s, /สัปดาห์|อาทิตย์/) ? 'week' : has(s, /วันนี้/) ? 'today' : 'month' } : {}) }
  // (v1.0.3146) "เซลส์คนไหนตอบลูกค้าช้าสุด" / "ใครโทรหาลีดเร็วสุด" → ความเร็วติดต่อลีดใหม่รายเซลส์ (เหมือนหน้ารายได้รายเซลส์)
  if (has(s, /ใคร|คนไหน|เซลส์|เซล|รายคน/) && has(s, /(?:ตอบ|โทร|ติดต่อ|ทัก)\s*(?:หา|กลับ)?\s*(?:ลีด|ลูกค้า\s*(?:ใหม่)?)?\s*(?:ได้)?\s*(?:ช้า|เร็ว)/) && !has(s, /นัด|พรุ่งนี้|วันนี้ต้อง|ควร/)) return { kind: 'leadspeed', ...(has(s, /เดือน(?:ก่อน|ที่แล้ว)/) ? { prev: true } : {}) }
  if (/^(?:ลีด|ลูกค้าใหม่)\s*(?:ที่)?\s*(?:เรา|ทีม)?\s*(?:ตอบ|โทร|ติดต่อ|ทัก)\s*(?:กลับ)?\s*(?:ช้า|ไม่ทัน)(?:สุด|เกิน.{0,10})?$/.test(s.trim()) || /^(?:ความเร็ว|เวลา)\s*(?:ใน)?\s*(?:การ)?\s*(?:ตอบ|ติดต่อ|โทรหา)\s*(?:ลีด|ลูกค้าใหม่)/.test(s.trim())) return { kind: 'leadspeed' } // (v1.0.3155)
  // (v1.0.1446) โทรลีดเร็วช่วยปิดการขายไหม (ทั้งร้าน ไม่มีชื่อ)
  if (has(s, /(?:โทร|ตอบ|ติดต่อ)\S{0,6}เร็ว|ความเร็ว|เร็วแค่ไหน|speed/) && has(s, /ปิด|ขาย|จอง|ช่วย|ต่าง|ผล|คุ้ม/) && !has(s, /ใคร|คนไหน|รายชื่อ/)) return { kind: 'speedimpact' }
  if (has(s, /โทร|รับสาย/) && has(s, /ช่วง\s*(?:ไหน|เวลา)|เวลา\s*ไหน|กี่โมง|ตอนไหน/) && !has(s, /นัด|พรุ่งนี้|ใคร|คนไหน|รายชื่อ/)) return { kind: 'calltime' }
  // (v1.0.1434) "คาดการณ์เดือนนี้" (ไม่ระบุเรื่อง) → รวมทุกการคาดการณ์
  // (v1.0.3209) "คาดการณ์ยอดเดือนหน้า" / "เดือนหน้าน่าจะส่งมอบได้กี่คัน" → คาดการณ์จากใบจองที่มี (เดิมตอบแค่นัดส่งมอบเดือนหน้า/ถาม AI)
  if (/^(?:ช่วย)?\s*(?:คาดการณ์|พยากรณ์|ประมาณการ|คาด)\s*(?:ยอด\s*(?:ขาย|ส่งมอบ|ตัดตัวเลข)?|ขาย|ส่งมอบ|ตัดตัวเลข)\s*(?:ของ)?\s*เดือนหน้า|^เดือนหน้า\s*(?:น่าจะ|คาดว่า(?:จะ)?)\s*(?:ส่งมอบ|ส่ง(?:รถ)?|ตัดตัวเลข|ขาย|ปิด)?\s*ได้\s*(?:ประมาณ)?\s*กี่\s*คัน/.test(s) && !/ลูกค้า|ใคร|สั่งรถ|รถเข้า|อะไหล่|ซ่อม/.test(s)) return { kind: 'dlvfc', next: true }
  if (isOverviewForecastQuestion(s)) return { kind: 'fcall' }
  // (v1.0.1136) "ทีม AI วันนี้มีงานอะไร" / "งานค้างทุกแผนก" → สรุปกระดานทีม AI
  if (has(s, /ทีม\s*(?:AI|เอไอ)|(?:AI|เอไอ)\s*(?:agent|เอเจนต์)|เอเจนต์|\bagents?\b/i) || has(s, /งาน(?:ค้าง)?\s*(?:ของ)?\s*ทุก\s*(?:แผนก|ฝ่าย)|ทุก\s*(?:แผนก|ฝ่าย).*(?:ค้าง|ต้องทำ|งาน)/)) return { kind: 'aiteam' }
  if (has(s, /รถซ่อม|งานซ่อม|รถที่ซ่อม|รถ(?:ที่)?(?:เข้า)?ศูนย์/) && has(s, /ยังไม่(?:ได้)?\s*มา\s*รับ|รอ(?:ลูกค้า)?\s*มา\s*รับ/)) return { kind: 'jobready' } // (v1.0.3126)
  // (v1.0.3126) "งานซ่อมที่เกินกำหนด" / "ซ่อมนานสุด" → งานซ่อมที่ยังเปิดอยู่ เรียงนานสุดก่อน
  if (has(s, /งานซ่อม|รถซ่อม|ใบสั่งซ่อม|ซ่อม|(?:รถ|งาน)(?:ที่)?ค้าง(?:อยู่)?(?:ใน|ที่)ศูนย์/) && has(s, /เกินกำหนด|เลยกำหนด|ล่าช้า|ช้า|นานสุด|นานเกิน|ค้างนาน|ค้างเกิน/) && !has(s, /เช็คระยะ|นัด/)) return { kind: 'service', slow: true, day: 'today' }
  // (v1.0.3156) "งานซ่อมที่ยังไม่เสร็จ" · "งานซ่อมค้าง" · "งานซ่อมสีที่ค้าง" → งานที่เปิดอยู่เรียงตามอายุ (เดิมตอบนัดเข้าศูนย์วันนี้)
  if (/^(?:งาน|รถ|ใบสั่ง)\s*ซ่อม\s*(?:สี|ตัวถัง|สีตัวถัง|เครื่อง)?\s*(?:ที่)?\s*(?:ยังไม่เสร็จ|ค้าง(?:อยู่)?|ยังค้าง|ค้างซ่อม|ยังทำไม่เสร็จ|กำลังซ่อม)\s*(?:มีกี่คัน|กี่คัน|กี่งาน|มีอะไรบ้าง|บ้าง)?$/.test(s)) return { kind: 'service', slow: true, day: 'today' }
  if (has(s, /ซ่อม|เซอร์วิส|ศูนย์|งาน|รถ/) && has(s, /เสร็จ/) && has(s, /ยังไม่(?:ได้)?\s*(?:มา)?\s*รับ|รอ\s*(?:ส่ง)?\s*คืน|รอ(?:ลูกค้า)?\s*(?:มา)?\s*รับ|ยังไม่(?:ได้)?ส่งคืน/)) return { kind: 'jobready' }
  // (v1.0.1544) "รถลูกค้าซ่อมเสร็จยัง" / "รถซ่อมเสร็จแล้วคันไหน" → รถที่ซ่อมเสร็จรอรับ
  if (has(s, /ซ่อม|เซอร์วิส/) && has(s, /เสร็จ\s*(?:แล้ว)?\s*(?:ยัง|หรือยัง|รึยัง|คันไหน|มีคันไหน|บ้าง|กี่คัน|รอ)/) && !has(s, /เดือน|สัปดาห์|อาทิตย์|กี่งาน|ช่าง/)) return { kind: 'jobready' }
  // (v1.0.1121) "ลูกค้าที่ซื้อรถไปแล้วยังไม่เคยเข้าศูนย์"
  if (has(s, /(?:ยังไม่(?:เคย)?|ไม่เคย|ไม่)\s*(?:ได้)?\s*(?:กลับมา\s*)?(?:เข้า|มา|นำรถเข้า|เอารถเข้า)\s*(?:ศูนย์|เช็ก|เช็ค|เซอร์วิส)/) && has(s, /ลูกค้า|ใคร|รถ(?:คัน)?ไหน|คันไหน/)) return { kind: 'noservice' }
  const day = /พรุ่งนี้/.test(s) ? 'tomorrow' : 'today'
  // (v1.0.1648) ถามรายคันหลังส่งมอบ: "คุณ… จดทะเบียนยัง" / "ได้ป้ายขาวยัง" → ขั้นนั้นของคันนั้น (ไม่มีชื่อ = รายการทั้งร้าน)
  { const f = /จด\s*ทะเบียน/.test(s) ? 'จดทะเบียน' : /ป้าย\s*ขาว/.test(s) && !/แจ้ง\s*ลูกค้า|มา\s*รับ|รับ\s*ป้าย/.test(s) ? 'ป้ายขาว' : ''
    if (f && /(?:ได้|มา|ออก|เสร็จ|ทำ)?\s*(?:ยัง|หรือยัง|รึยัง)\s*(?:ครับ|คะ|ค่ะ)?$|วัน\s*ไหน|เมื่อ\s*ไ(?:หร่|ร)/.test(s) && !/ใคร|คันไหน|ใบไหน|กี่|บ้าง|ค้าง|ยัง\s*ไม่/.test(s)) return { kind: 'prep', after: true, focus: f } }
  // (v1.0.1103) "ใครยังไม่ได้ป้ายขาว" / "ลูกค้าคนไหนยังไม่ได้จดทะเบียน" / "ใครยังใช้ป้ายแดง"
  if (has(s, /ป้ายขาว|ป้ายแดง|ป้ายทะเบียน|จดทะเบียน|^ทะเบียน(?:ที่|ยัง)|(?:รับ|ได้)\s*เล่ม|งาน\s*ทะเบียน|ทะเบียน\s*ค้าง|ทะเบียนรถ|เล่มทะเบียน|ได้ทะเบียน|เลขทะเบียน|ได้\s*(?:เลข)?\s*ทะเบียน/) && has(s, /ยังไม่|ยังใช้|ค้าง|รอ|ใคร|คันไหน|กี่คัน|กี่คน|กี่ป้าย|หาย|เหลือ|คนไหน|คืน|หมดอายุ|ครบกำหนด|(?:หรือ|รึ)ยัง/) && !has(s, /ราคา|ค่าจด|กี่บาท|เท่าไหร่/)) return { kind: 'plate' }
  // (v1.0.1381) "เดือนนี้จะส่งมอบได้กี่คัน" / "คาดการณ์ส่งมอบ" / "ส่งมอบทันเป้าไหม" → คาดการณ์ส่งมอบเดือนนี้
  // (v1.0.1395) "ใบจองค้างกี่ใบ" / "รอเบิกรถกี่คัน" / "ได้รถแล้วรอสั่งแต่งกี่คัน" / "รอส่งมอบกี่คัน" → กระดานสถานะใบจอง
  { const sb = sboardSpec(s); if (sb) return sb }
  // (v1.0.1412) "เดือนนี้จะได้กี่คัน" / "ใบไหนลุ้นส่งทัน" / "ถ้าเร่งได้จะได้กี่คัน" → คาดการณ์ส่งมอบ (คำตอบมีรายการใบที่ลุ้นได้)
  if (/^(?:เดือนนี้)?\s*(?:น่าจะ|จะ)?\s*ได้\s*กี่\s*คัน$|ลุ้น\s*(?:ส่ง(?:มอบ)?)?\s*ทัน|ใบ\s*(?:ไหน|ที่)\s*ลุ้น|ถ้า\s*เร่ง/.test(s) && !has(s, /เดือนหน้า|เมื่อวาน|ปีนี้/)) return { kind: 'dlvfc' }
  if (has(s, /ส่งมอบ|ส่ง(?:รถ)?\s*ได้|ตัดตัวเลข|ออกรถ/) && has(s, /คาดการณ์|พยากรณ์|คาดว่า|น่าจะ(?:ได้|ส่ง)|ทันเป้า|ถึงเป้า|จะ(?:ส่งมอบ|ส่ง(?:รถ)?|ตัดตัวเลข|ออกรถ)?\s*ได้\s*กี่คัน|forecast/i) && !has(s, /ใคร|เมื่อวาน|เดือนหน้า|สั่ง/)) return { kind: 'dlvfc' }
  // (v1.0.1120) "เมื่อวานส่งมอบกี่คัน" / "สัปดาห์ที่แล้วขายได้กี่คัน" → รายชื่อที่รับรถในช่วงนั้น (เดิมตอบนัดส่งมอบวันนี้)
  if (has(s, /ส่งมอบ|ขาย(?:ได้|ไป)|ออกรถ|รับรถ/) && has(s, /เมื่อวาน|(?:สัปดาห์|อาทิตย์)\s*(?:ที่แล้ว|ก่อน)/) && !has(s, /นัด|ค่าคอม|รายได้|กำไร/)
    && (!/^(?!เมื่อวาน|วันนี้|ลูกค้า|ใคร|คนที่|คนไหน|มี|สัปดาห์|อาทิตย์|ทีม|เรา|ร้าน|ส่งมอบ|รับรถ|ออกรถ|ขาย|ยอด|รถ|รวม|สรุป|รายชื่อ|ดู|ขอ)(?:คุณ\s*)?[ก-๙]{2,15}?\s*(?:รับ|ออก)รถ/.test(s))) // (v1.0.2962) "มาลีรับรถไปเมื่อวาน" = เล่าเรื่องลูกค้า
    return { kind: 'delivered', period: /เมื่อวาน/.test(s) ? 'yesterday' : 'prevweek' }
  // (v1.0.1473) "สัปดาห์นี้ขายได้กี่คัน" / "วันนี้ขายได้กี่คัน" / "วันนี้ส่งมอบไปกี่คัน" → ที่ส่งมอบแล้วจริงในช่วงนั้น
  if (has(s, /ขาย\s*(?:ได้|ไป)|ออกรถ\s*(?:ได้|ไป)|ส่งมอบ\s*(?:ได้|ไป)\s*(?:แล้ว)?|ส่งมอบแล้ว/) && has(s, /(?:สัปดาห์|อาทิตย์)\s*นี้|วันนี้/) && has(s, /กี่|เท่าไ|ใคร|บ้าง/) && !has(s, /นัด|ค่าคอม|รายได้|กำไร|จะ/))
    return { kind: 'delivered', period: /วันนี้/.test(s) ? 'today' : 'thisweek' }
  // (v1.0.1092) "ลูกค้าที่ส่งมอบเดือนที่แล้ว" / "ลูกค้าที่ซื้อรถไปแล้วปีนี้" → รายชื่อลูกค้าที่รับรถแล้ว
  if (has(s, /ส่งมอบแล้ว|ซื้อ(?:รถ)?(?:ไป)?แล้ว|ที่ส่งมอบ|^ใคร\s*ส่งมอบ\s*(?:รถ)?\s*(?:ไป)?\s*(?:เดือน|ปี)\S*\s*(?:บ้าง|กี่คน)|รับรถ(?:ไป)?แล้ว|ออกรถ(?:ไป)?แล้ว|^ลูกค้า\s*(?:ที่)?\s*(?:รับรถ|ออกรถ)\s*(?:ไป)?\s*(?:เดือน|ปี)/) && has(s, /ลูกค้า|ใคร|รายชื่อ|กี่คน/) && !has(s, /นัด|พรุ่งนี้|ยอด|เป้า/))
    return { kind: 'delivered', period: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) ? 'prevmonth' : /ปี/.test(s) ? 'year' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : 'month' }
  if (/^(?:มี)?(?:ใคร|เซลส์|เซล|คนไหน)(?:คนไหน)?(?:ที่)?ยังไม่(?:ได้)?(?:อัปเดต|อัพเดท|อัพเดต|ติดต่อ|ตาม|บันทึกผล)(?:งาน)?(?:ลูกค้า)?(?:เลย)?(?:วันนี้|เมื่อวาน)(?:บ้าง)?$/.test(s.replace(/\s+/g, ''))) return { kind: 'calls', day: /เมื่อวาน/.test(s) ? 'yesterday' : 'today', team: true } // (v1.0.3122)
  // (v1.0.1118) "วันนี้ฉันโทรไปกี่คนแล้ว" / "เมื่อวานโทรไปกี่สาย" / "ทีมโทรไปกี่สายวันนี้" → นับจากบันทึกผลการโทรในแอป
  if (has(s, /โทร\s*(?:ไป|ออก)?\s*(?:หา)?\s*(?:ลูกค้า)?\s*(?:ไป|ได้)?\s*(?:แล้ว)?\s*กี่\s*(?:สาย|คน|ครั้ง|ราย)|ยอดโทร|จำนวนสาย|โทรไปแล้วกี่|(?:ใคร|คนไหน)\s*โทร\s*(?:ออก|หา)?\s*(?:ลูกค้า)?\s*(?:เยอะ|มาก|น้อย|บ่อย)|(?:ใคร|เซลส์|เซล|คนไหน)\s*(?:คนไหน)?\s*ยังไม่(?:ได้)?\s*โทร(?:\s*(?:เลย|วันนี้|เมื่อวาน|สัปดาห์นี้|เดือนนี้))*$/) && !has(s, /ควร|ต้อง|นัด|ค่าโทร/))
    return { kind: 'calls', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์|7\s*วัน/.test(s) ? 'week' : /เดือนนี้/.test(s) ? 'month' : 'today', team: has(s, /ทีม|แต่ละคน|รายคน|ใครโทร|เซลส์|ใคร|คนไหน/) }
  // (v1.0.3208) "มัดจำรวมเดือนนี้" / "ยอดเงินจองเดือนที่แล้ว" → เงินจองของใบที่จองในเดือนนั้น (เดิมไปถาม AI)
  if (/^(?:ยอด)?\s*(?:เงิน)?\s*(?:มัดจำ|จอง)\s*(?:รวม|ทั้งหมด)?\s*(?:ของ)?\s*(เดือนนี้|เดือนที่แล้ว|เดือนก่อน|วันนี้|เมื่อวาน)\s*(?:รวม|ทั้งหมด)?\s*(?:ได้)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท)?$/.test(s) && /มัดจำ|เงินจอง|ยอดจอง\s*เงิน/.test(s)) return { kind: 'deposits', month: /วันนี้/.test(s) ? 'today' : /เมื่อวาน/.test(s) ? 'yesterday' : /ที่แล้ว|ก่อน/.test(s) ? 'prev' : 'this' }
  // (v1.0.3208) "ของแต่งขายได้เท่าไหร่เดือนนี้" / "ยอดขายประกันเดือนนี้" → ยอดของแต่ง+ประกันในใบจองเดือนนั้น
  if (/^(?:ลูกค้า|ใบจอง)\s*(?:ที่|คนไหน|ใบไหน)?\s*ยัง\s*ไม่\s*(?:ได้)?\s*(?:ซื้อ|ขาย|ติด|เสนอ)\s*(?:ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?)/.test(s)) return { kind: 'addonsales', missing: true, focus: 'acc', period: 'open' } // (v1.0.3210) ใบจองที่ยังไม่ได้ขายของแต่ง
  if (/^(?:ยอด)?\s*(?:ขาย)?\s*(?:ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง))\s*(เดือนนี้|เดือนที่แล้ว|เดือนก่อน|ปีนี้)$/.test(s) || (/^(?:ใคร|เซลส์คนไหน|คนไหน)\s*ขาย\s*(?:ของแต่ง|อุปกรณ์|ประกัน)/.test(s) && /เยอะ|มาก|เก่ง|ดี|สุด/.test(s))) return { kind: 'addonsales', period: /ที่แล้ว|ก่อน/.test(s) ? 'prev' : /ปีนี้/.test(s) ? 'year' : 'month', focus: /ประกัน/.test(s) ? 'ins' : 'acc' } // (v1.0.3210)
  if (/(?:ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?|ประกัน(?:ภัย)?)/.test(s) && /ขาย\s*(?:ได้)?|ยอดขาย|รายได้/.test(s) && /เดือน(?:นี้|ที่แล้ว|ก่อน)|ปีนี้|เท่าไ|กี่บาท|รวม/.test(s) && !/ราคา|แถม|ฟรี|ใกล้หมด|หมดอายุ|ต่อ(?:อายุ)?|ชั้น/.test(s)) return { kind: 'addonsales', period: /ที่แล้ว|ก่อน/.test(s) ? 'prev' : /ปีนี้/.test(s) ? 'year' : 'month', focus: /ของแต่ง|อุปกรณ์/.test(s) && !/ประกัน/.test(s) ? 'acc' : /ประกัน/.test(s) && !/ของแต่ง|อุปกรณ์/.test(s) ? 'ins' : '' }
  // (v1.0.1515) "ยอดเงินจองรวมที่ถืออยู่" / "เงินมัดจำที่ร้านถืออยู่เท่าไหร่" → เงินจองของใบที่ยังเปิด + ที่รอคืน
  if (has(s, /(?:เงิน|ยอด)\s*(?:เงิน)?\s*(?:จอง|มัดจำ)/) && has(s, /รวม|ทั้งหมด|ถือ|เก็บ|เท่าไ|กี่บาท/) && !has(s, /คืน|ยังไม่|ไม่มี|ใบไหน|ใคร|เดือน(?:นี้|ก่อน)|ขั้นต่ำ|อย่างน้อย|ต้อง(?:จ่าย|วาง)/)) return { kind: 'deposits' }
  // (v1.0.1512) "ลูกค้า VIP มีใครบ้าง" → เกณฑ์เดียวกับหน้า VIP Club (ยอดซื้อรวม ≥ 800,000)
  if (has(s, /\bvip\b|วีไอพี|ลูกค้า\s*(?:คนสำคัญ|ระดับ\s*(?:platinum|gold|silver))/i) && !has(s, /^(?:เพิ่ม|ตั้ง|ทำ|ใส่)/)) return { kind: 'vip' }
  // (v1.0.1511) "เซลส์คนไหนมีลูกค้าเยอะสุด" / "ลูกค้าแต่ละเซลส์มีกี่คน" → จำนวนลูกค้าที่กำลังดูแลรายเซลส์
  if (has(s, /(?:เซลส์|ใคร|คนไหน)\s*(?:คนไหน)?\s*(?:มี|ดูแล|ถือ)\s*ลูกค้า\s*(?:เยอะ|มาก|น้อย)|ลูกค้า\s*(?:ของ)?\s*(?:แต่ละ|ราย)\s*(?:เซลส์|คน)|แบ่ง\s*ลูกค้า.{0,10}(?:เซลส์|คน)/) && !has(s, /ใหม่|เดือน|สัปดาห์|วันนี้|จอง|ส่งมอบ|โทร/)) return { kind: 'custbyseller' }
  // (v1.0.1092) "ลูกค้าของฉันมีกี่คน" → สรุปลูกค้าในมือตามขั้น/ความร้อน
  if (has(s, /^ลีด\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู|ตัวเอง)|ลูกค้า\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง)|ลูกค้าที่(?:ฉัน|ผม)?ดูแล|ลูกค้าในมือ|ลูกค้าทั้งหมด|(?:ฉัน|ผม|หนู|เรา)\s*มี\s*ลูกค้า/) && (has(s, /กี่|สรุป|เท่าไ|มีเท่า|ภาพรวม/) || /^(?:ลีด|ลูกค้า)\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู|ตัวเอง)\s*(?:มี)?\s*(?:อะไร|ใคร)?\s*(?:บ้าง)?$/.test(s)) && !has(s, /ใหม่|เพิ่ง|เดือน|สัปดาห์|วันนี้|เมื่อวาน/)) return { kind: 'mycust' }
  // (v1.0.1092) "ลูกค้าที่ยังไม่มีเบอร์โทร" → ข้อมูลที่ต้องเติม
  // (v1.0.1126) "ลูกค้าที่ยังไม่ได้ใส่รุ่นที่สนใจ" · "ลูกค้าที่นัดวันนี้มีใครบ้าง" (รวมนัดโชว์รูม + ทดลองขับ)
  if (has(s, /(?:ไม่มี|ยังไม่มี|ไม่ได้ใส่|ยังไม่ได้ใส่|ไม่ได้ระบุ|ยังไม่ได้ระบุ|ขาด)\s*(?:รุ่น|รถที่สนใจ)/) && !has(s, /^(?:เพิ่ม|ใส่|แก้)/)) return { kind: 'nomodel' }
  // (v1.0.3221) "เซลส์คนไหนยังไม่มีนัดสัปดาห์นี้" / "พนักงานขายคนไหนไม่มีนัดพรุ่งนี้"
  if (has(s, /เซลส์|เซล(?!ฟ)|พนักงาน(?:ขาย)?|ลูกทีม|ใครในทีม/) && has(s, /(?:ยัง)?\s*ไม่\s*(?:ได้)?\s*มี\s*นัด|ว่าง\s*(?:นัด)?|ไม่ได้นัด/) && !has(s, /ลูกค้า\s*(?:ที่|คนไหน)|ทดลองขับ|ส่งมอบ|ศูนย์|ซ่อม|ลา/))
    return { kind: 'apptidle', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : /สัปดาห์หน้า|อาทิตย์หน้า/.test(s) ? 'nextweek' : /วันนี้/.test(s) ? 'today' : 'week' }
  // (v1.0.1619) "ฉันมีนัดอะไรบ้าง" / "รถที่ฉันต้องส่งมอบ" (ไม่ระบุวัน) → นัดวันนี้ / นัดส่งมอบ 7 วัน (ตามสิทธิ์ = ของตัวเอง)
  if (/^(?:ฉัน|ผม|หนู|เรา)\s*มี\s*นัด\s*(?:อะไร|ไหม|มั้ย|กี่)?\s*(?:บ้าง)?$/.test(s)) return { kind: 'apptday', day: 'today' }
  if (/^(?:รถ|คัน)?\s*(?:ที่)?\s*(?:ฉัน|ผม|หนู|เรา)\s*(?:ต้อง|จะ)\s*ส่ง\s*มอบ\s*(?:มี)?\s*(?:อะไร|คันไหน|กี่คัน)?\s*(?:บ้าง)?$/.test(s)) return { kind: 'delivery', day: 'week' }
  // (v1.0.3134) "นัดของฉันวันนี้" · "นัดที่ยกเลิกวันนี้" · "นัดที่ยังไม่ยืนยัน" · "ใครมีนัดเยอะสุด"
  { const m = s.match(/^(?:ตาราง)?นัด\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู)\s*(วันนี้|พรุ่งนี้)?\s*(?:มี)?\s*(?:อะไร|ใคร)?\s*(?:บ้าง)?$|^นัด\s*(วันนี้|พรุ่งนี้)\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู)\s*(?:มี)?\s*(?:อะไร|ใคร)?\s*(?:บ้าง)?$/)
    if (m) return { kind: 'apptday', day: (m[1] || m[2]) === 'พรุ่งนี้' ? 'tomorrow' : 'today' } }
  if (/^นัด\s*(?:ลูกค้า)?\s*(?:ที่)?\s*(?:ถูก|โดน)?\s*(?:ยกเลิก|แคนเซิล)/.test(s)) return { kind: 'noshow', cancelled: true, range: /วันนี้/.test(s) ? 1 : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : 30 }
  if (/นัด/.test(s) && /(?:ยัง\s*)?ไม่(?:ได้)?\s*(?:กด)?\s*ยืนยัน|รอ\s*(?:ลูกค้า)?\s*ยืนยัน/.test(s) && !/^(?:ช่วย)?ยืนยัน|ส่ง/.test(s)) return { kind: 'apptunconf' }
  if (/^ใคร\s*(?:มี)?\s*นัด\s*(?:ลูกค้า)?\s*(?:เยอะ|มาก)\s*(?:ที่)?สุด|^(?:เซลส์|เซล)\s*(?:คน)?ไหน\s*(?:มี)?\s*นัด\s*(?:เยอะ|มาก)/.test(s)) return { kind: 'apptunconf', top: true }
  // (v1.0.1630) "วิภามีนัดอะไรพรุ่งนี้" / "พรุ่งนี้วิภามีนัดอะไร" / "นัดของวิภาพรุ่งนี้" / "ฉันมีนัดอะไรพรุ่งนี้" → นัดวันนั้นของคนนั้น
  { const m = s.match(/^(?:นัด\s*(?:ของ)?\s*(\S+?)\s*(วันนี้|พรุ่งนี้)|(วันนี้|พรุ่งนี้)?\s*(?:คุณ)?(\S+?)\s*มี\s*นัด\s*(?:ลูกค้า)?\s*(?:อะไร|กี่นัด|กี่|ไหม|มั้ย|ใคร)?\s*(?:บ้าง)?\s*(วันนี้|พรุ่งนี้)?)\s*(?:บ้าง)?$/)
    const who = m && (m[1] || m[4]), day = m && (m[2] || m[3] || m[5])
    if (who && day && !/^(?:ลูกค้า|ใคร|ทีม|ทุกคน|เซลส์|เซล|คน|โชว์รูม|ร้าน|วัน|ไหน)/.test(who) && !/ทดลองขับ|ลองขับ|ส่งมอบ|ศูนย์|ซ่อม/.test(s))
      return /^(?:ฉัน|ผม|หนู|เรา|ตัวเอง)$/.test(who) ? { kind: 'apptday', day: day === 'พรุ่งนี้' ? 'tomorrow' : 'today' } : { kind: 'apptday', day: day === 'พรุ่งนี้' ? 'tomorrow' : 'today', who } }
  // (v1.0.2911) "วิภามีนัดอะไรบ้าง" / "นัดของวิภามีอะไรบ้าง" (ไม่บอกวัน) → นัดทุกแบบของลูกค้าคนนั้น
  { const m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?(?:\s[ก-๙]{2,20}?)?)\s*มี\s*นัด\s*(?:อะไร|กี่นัด)\s*(?:ไว้|อยู่|ค้าง)?\s*(?:บ้าง)?$/) || s.match(/^นัด\s*ของ\s*(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:มี)?\s*(?:อะไร)?\s*(?:บ้าง)?$/)
    if (m && !/^(?:ลูกค้า|ใคร|ทีม|ทุก|เซล|คน|โชว์รูม|ร้าน|วัน|พรุ่งนี้|เมื่อ|สัปดาห์|อาทิตย์|เดือน|ฉัน|ผม|หนู|เรา|ตัวเอง|ไหน|รถ|ตอนนี้|นี้)/.test(m[1]) && !/ขับ|ส่งมอบ|ศูนย์|ซ่อม|วันนี้|พรุ่งนี้/.test(m[1])) return { kind: 'custappt', who: m[1].trim() } }
  // (v1.0.3216) "นัดสัปดาห์นี้มีใคร" / "สัปดาห์หน้ามีนัดกี่คน" / "ฉันมีนัดอะไรอาทิตย์นี้" → นัดเข้าโชว์รูม + ทดลองขับ ทั้งช่วง
  if (has(s, /นัด/) && has(s, /สัปดาห์\s*(?:นี้|หน้า)|(?<!วัน)อาทิตย์\s*(?:นี้|หน้า)|7\s*วัน\s*(?:นี้|ข้างหน้า)|เดือนนี้/) && has(s, /ใคร|กี่|บ้าง|ไหม|มั้ย|มี|อะไร/) && !has(s, /ทดลองขับ|ลองขับ|โชว์รูม|ดูรถ|ส่งมอบ|รับรถ|ศูนย์|ซ่อม|เซอร์วิส|ยังไม่|ไม่มีนัด|ติดตาม|โทร|ลา|ยกเลิก|ยืนยัน|เยอะ|มากสุด|^(?:เพิ่ม|บันทึก|ลง|เลื่อน)/))
  { const w = (s.match(/^(?:คุณ\s*)?([ก-๙A-Za-z]{2,20}?)\s*มี\s*นัด/) || [])[1] || ''
    const who = w && !/^(?:ลูกค้า|ใคร|ทีม|ทุก|เซล|คน|โชว์รูม|ร้าน|วัน|ฉัน|ผม|หนู|เรา|ตัวเอง|ไหน|สัปดาห์|อาทิตย์|นี้|เรา)/.test(w) && !/สัปดาห์|อาทิตย์/.test(w) ? w : ''
    return { kind: 'apptday', day: /เดือนนี้/.test(s) ? 'restmonth' : /หน้า/.test(s) ? 'nextweek' : 'week', ...(who ? { who } : {}) } }
  // (v1.0.1484) "ใครมีนัดวันเสาร์นี้" / "นัดลูกค้าวันจันทร์มีใครบ้าง" → วันนั้นที่จะถึง (รวมวันนี้)
  { const wd = weekdayOf(s)
    if (wd >= 0 && has(s, /นัด/) && has(s, /ใคร|กี่|บ้าง|ไหม|มั้ย|มี/) && !has(s, /ทดลองขับ|ลองขับ|โชว์รูม|ส่งมอบ|รับรถ|ศูนย์|ซ่อม|เซอร์วิส|ยังไม่|ไม่มีนัด|ติดตาม|โทร|ลา|^(?:เพิ่ม|บันทึก)/) && !(has(s, /^นัด/) && !has(s, /ใคร|กี่|บ้าง/)))
      return { kind: 'apptday', day: 'wd', wd, next: /หน้า/.test(s) } }
  if (has(s, /(?:ลูกค้า|ใคร)\s*(?:ที่)?\s*(?:มี)?\s*นัด\s*(?:มา|ไว้)?\s*(?:วันนี้|พรุ่งนี้)|นัด(?:ลูกค้า)?\s*(?:วันนี้|พรุ่งนี้)\s*(?:มี)?\s*(?:ใคร|กี่)|(?:วันนี้|พรุ่งนี้)\s*มี\s*(?:ลูกค้า)?\s*(?:มา)?\s*นัด\s*(?:กี่|ใคร|ไหม|มั้ย|บ้าง|อะไร)|^(?:มี)?\s*นัด\s*(?:ลูกค้า)?\s*(?:วันนี้|พรุ่งนี้)\s*(?:มี)?\s*(?:อะไร)?\s*(?:บ้าง)?$/) && !has(s, /ทดลองขับ|ลองขับ|โชว์รูม|ส่งมอบ|รับรถ|ศูนย์|ซ่อม|เซอร์วิส|ยังไม่|ไม่มีนัด|ติดตาม|โทร/)) return { kind: 'apptday', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : 'today' }
  if (has(s, /(?:ไม่มี|ยังไม่มี|ไม่ได้ใส่|ยังไม่ได้ใส่|ขาด)\s*เบอร์|(?:ไม่|ยังไม่(?:ได้)?)\s*ให้\s*เบอร์|เบอร์\s*(?:ว่าง|หาย)/) && !has(s, /^(?:เพิ่ม|ใส่|แก้)/)) return { kind: 'nophone' }
  // (v1.0.1092) "ลูกค้าคนไหนมีโอกาสปิดสูงสุด"
  if (has(s, /โอกาส(?:ปิด)?(?:การขาย)?\s*(?:สูง|มาก|เยอะ|ดี)|ใกล้ปิด|น่าจะปิด|มีแวว(?:ปิด|ซื้อ)|ปิดง่าย|พร้อมซื้อ|ใกล้(?:จะ)?ตัดสินใจ|ใกล้(?:จะ)?ซื้อ/) || (has(s, /ลูกค้า|ใคร|คนไหน/) && has(s, /น่าจะ\s*(?:ซื้อ|จอง|ปิด)|จะ\s*(?:ซื้อ|จอง)\s*(?:เร็วๆ?\s*นี้|เร็ว\s*ๆ\s*นี้|ก่อน)/) && !has(s, /ถอน|ยกเลิก/))) return { kind: 'topscore' }
  // (v1.0.1111) "เหตุผลที่ลูกค้าไม่ซื้อ" / "ลูกค้าไม่ซื้อเพราะอะไร" = สรุปดีลที่หลุด
  if (has(s, /(?:เหตุผล|สาเหตุ).{0,12}(?:ไม่ซื้อ|ไม่จอง|ไม่เอา|เสียดีล|หลุด)|(?:ไม่ซื้อ|ไม่จอง)\s*(?:เพราะ|เพราะอะไร|ทำไม)|ทำไม\s*(?:ลูกค้า|ลีด)?\s*(?:ถึง)?\s*(?:ไม่ซื้อ|ไม่จอง|ไม่เอา|ไม่ปิด|หลุด)|(?:ลูกค้า|ลีด).{0,10}(?:ไปซื้อ\s*(?:ที่|กับ)?\s*(?:อื่น|คู่แข่ง|ยี่ห้ออื่น|เจ้าอื่น)|ไม่สนใจแล้ว|เลิกสนใจ)|คู่แข่ง.{0,12}(?:ลูกค้า|ไปซื้อ|แย่ง)|แพ้\s*คู่แข่ง/) && !has(s, /บันทึก|^(?:ปิด|ย้าย|ตั้ง)|ถอน\s*จอง|ยกเลิก\s*จอง/)) return { kind: 'lost', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s), ...(has(s, /คู่แข่ง|ยี่ห้ออื่น|เจ้าอื่น|ไปซื้อ/) ? { comp: true } : {}) }
  if (has(s, /เสียดีล|เสียลูกค้า|lost|ปิดไม่ได้|หลุด/i) && !has(s, /บันทึก/) && has(s, /ใคร|กี่|บ้าง|เดือน|สัปดาห์|อาทิตย์|ปีนี้|สรุป|ทำไม|เหตุผล|เพราะ|รายชื่อ|ยอด/)) return { kind: 'lost', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1090) "ยอดจองวันนี้" / "เมื่อวานปิดได้กี่คัน" / "สัปดาห์นี้มีใครจองบ้าง"
  // (v1.0.1517) "ยอดวันนี้" / "วันนี้ขายได้กี่คัน" / "ยอดเมื่อวาน" → จอง + ส่งมอบ + ลูกค้าใหม่ของวันนั้น
  if (/^(?:สรุป)?\s*ยอด\s*(?:ขาย)?\s*(?:วันนี้|เมื่อวาน)\s*(?:เป็น\s*(?:ยัง)?\s*ไง(?:บ้าง)?|เท่าไหร่|เท่าไร|กี่คัน)?$|^(?:วันนี้|เมื่อวาน)\s*ขาย\s*(?:ได้)?\s*(?:กี่คัน|เท่าไหร่|เท่าไร)$/.test(s)) return { kind: 'daysum', day: /เมื่อวาน/.test(s) ? 'yesterday' : 'today' }
  // (v1.0.1517) "วันนี้มีจองไหม" / "มีคนจองไหม"
  // (v1.0.3219) "ยอดจองวันเสาร์" / "วันศุกร์มีใครจอง" → วันนั้นที่เพิ่งผ่านมา (รวมวันนี้)
  if (weekdayOf(s) >= 0 && has(s, /ยอดจอง|จองใหม่|ใบจอง|ใคร\s*จอง|มีคนจอง|มี\s*(?:ใคร|คน|ลูกค้า)?\s*จอง|จองกี่|จองได้|ปิดการขาย|ปิดได้/) && !has(s, /หน้า|ส่งมอบ|ทดลองขับ|ลองขับ|นัด|สนใจ|ถอน|ยกเลิก/)) return { kind: 'bookday', day: 'wd', wd: weekdayOf(s) }
  if (has(s, /มี\s*(?:ใคร|คน|ลูกค้า)?\s*จอง\s*(?:ไหม|มั้ย|มั๊ย|บ้าง|หรือยัง|รึยัง)|^(?:วันนี้|เมื่อวาน)\s*(?:มี)?\s*(?:ใบ)?จอง\s*(?:ไหม|มั้ย|กี่)/) && !has(s, /ส่งมอบ|ทดลองขับ|ถอน|รุ่น|สี/)) return { kind: 'bookday', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : 'today' }
  // (v1.0.1508) "ใครจองเดือนนี้บ้าง" / "ลูกค้าที่จองเดือนก่อนมีใครบ้าง" → รายชื่อใบจองทั้งเดือน
  if (has(s, /ใครจอง|ลูกค้า\s*(?:ที่)?\s*จอง(?!แล้วยัง)|ใบจอง(?:ใหม่)?\s*(?:ของ)?\s*เดือน/) && has(s, /เดือน\s*(?:นี้|ก่อน|ที่แล้ว)/) && has(s, /ใคร|บ้าง|รายชื่อ|ไหน/) && !has(s, /ส่งมอบ|ทดลองขับ|ลองขับ|ถอน|ยกเลิก|ไฟแนนซ์|กี่|ยังไม่|ไม่มี|เซลส์/)) return { kind: 'bookday', day: /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s) ? 'prevmonth' : 'month' }
  if (has(s, /ใคร\s*(?:จ่าย|วาง|โอน|ให้)\s*(?:เงิน)?\s*(?:มัดจำ|ค่าจอง|เงินจอง)/) && has(s, /วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์/) && !has(s, /คืน|ยังไม่/)) return { kind: 'bookday', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : 'today' } // (v1.0.3121)
  // (v1.0.3219) "วันไหนขายดีสุดในสัปดาห์" / "ช่วงเวลาไหนลูกค้าเข้าร้านเยอะ" → วัน/ช่วงเวลาที่ลูกค้าเข้า-จองเยอะ (90 วัน)
  if ((has(s, /วัน\s*(?:ไหน|อะไร)/) && has(s, /ขาย\s*(?:ดี|ได้)|จอง\s*(?:เยอะ|มาก)|ลูกค้า\s*(?:เข้า|มา)|คน\s*(?:เข้า|มา)?\s*(?:ร้าน|โชว์รูม)?\s*(?:เยอะ|มาก)|walk/i) && !has(s, /เดือน|ปี|ส่งมอบ|ลา|หยุด|ร้านปิด|ร้านเปิด|นัด|ทดลองขับ/))
    || (has(s, /ช่วง\s*(?:ไหน|เวลา)|เวลา\s*ไหน|กี่โมง|ตอนไหน/) && has(s, /ลูกค้า|คน/) && has(s, /เข้า\s*(?:ร้าน|โชว์รูม)|มา\s*(?:ร้าน|โชว์รูม)|walk|เยอะ|มาก|เดิน/i) && !has(s, /โทร|รับสาย|นัด|พรุ่งนี้|วันนี้|ส่งมอบ|ทดลองขับ|ปิด(?:ร้าน)?\s*กี่โมง|เปิด(?:ร้าน)?\s*กี่โมง/)))
    return { kind: 'peak' }
  if (has(s, /ยอดจอง|จองใหม่|ใบจองใหม่|เพิ่งจอง|ลูกค้า(?:ที่)?จอง(?!แล้วยัง)|ปิดการขาย|ปิดได้|ปิดดีล|ใครจอง|มีคนจอง|จองกี่|จองไป|จองได้|ใบจอง\s*(?=วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์)/) && has(s, /วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์|7 วัน/) && !has(s, /ส่งมอบ|ทดลองขับ|ลองขับ|(?:สัปดาห์|อาทิตย์)\s*หน้า|สนใจ/)) return { kind: 'bookday', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : 'today' }
  // (v1.0.1091) "ใครถอนจองเดือนนี้" / "เดือนนี้ถอนจองกี่ใบ"
  // (v1.0.1503) "ลูกค้าถอนจองไปซื้อยี่ห้ออะไร" → ยี่ห้อ/รุ่นคู่แข่งที่บันทึกตอนถอนจอง
  if (has(s, /ถอน|ยกเลิก\s*จอง/) && has(s, /ไป\s*ซื้อ|ยี่ห้อ(?:อื่น|ไหน|อะไร)|คู่แข่ง|เสียให้/) && !has(s, /^(?:ใส่|แก้|บันทึก)/)) return { kind: 'wdcomp' }
  if (/^ใบจอง\s*(?:ของ)?\s*(เดือนนี้|เดือนก่อน|เดือนที่แล้ว)\s*(?:ที่)?\s*(?:ถูก|โดน)?\s*(?:ถอน|ยกเลิก)(?:ไป)?(?:แล้ว)?\s*(?:มี)?\s*(?:อะไร|ใคร)?\s*(?:บ้าง)?$/.test(s)) return { kind: 'withdrawn', prev: /ก่อน|ที่แล้ว/.test(s) } // (v1.0.3124)
  if (/^(?:ถอน|ยกเลิก)\s*(?:ใบ)?\s*จอง\s*(?:กัน)?\s*(?:เพราะ|เหตุผล|สาเหตุ)\s*(?:อะไร|อะไรบ้าง|อะไรบ่อย\s*สุด|ไหนบ่อย\s*สุด)?\s*(?:บ่อย\s*สุด|มากสุด|เยอะสุด)?$/.test(s)) return { kind: 'withdrawn', reasons: true } // (v1.0.3115)
  if (/^(?:ถอน|ยกเลิก)\s*(?:ใบ)?\s*จอง.{0,14}(?:กี่|เท่าไ|บ้าง|มีใคร|ใครบ้าง)/.test(s)) return { kind: 'withdrawn', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s), ...(/เซลส์|เซล|ใคร|คนไหน/.test(s) && /เยอะ|มาก|บ่อย|สุด|แต่ละ|รายคน/.test(s) ? { bySeller: true } : {}) } // (v1.0.1462) "ยกเลิกจองกี่ใบ"
  if (has(s, /ใบจอง.{0,14}(?:ถอน|ยกเลิก)\s*(?:ไป)?\s*(?:กี่|เท่าไ|บ้าง)|ใบจอง\s*(?:ที่)?\s*(?:ถูก|โดน)?\s*(?:ถอน|ยกเลิก)|ถอนจอง|ยกเลิกจอง|ถอนใบจอง|ยกเลิกใบจอง|ถอนการจอง|ยกเลิกการจอง|จอง(?:แล้ว)?(?:แต่)?\s*(?:ถอน|ยกเลิก)/) && !has(s, /^(?:ถอน|ยกเลิก)/) && has(s, /เพราะ|เหตุผล|สาเหตุ|ทำไม/) && !has(s, /เดือน|สัปดาห์|อาทิตย์|วันนี้|เมื่อวาน|ปี/)) return { kind: 'withdrawn', reasons: true } // (v1.0.3115)
  if (has(s, /ใบจอง.{0,14}(?:ถอน|ยกเลิก)\s*(?:ไป)?\s*(?:กี่|เท่าไ|บ้าง)|ใบจอง\s*(?:ที่)?\s*(?:ถูก|โดน)?\s*(?:ถอน|ยกเลิก)|ถอนจอง|ยกเลิกจอง|ถอนใบจอง|ยกเลิกใบจอง|ถอนการจอง|ยกเลิกการจอง|จอง(?:แล้ว)?(?:แต่)?\s*(?:ถอน|ยกเลิก)/) && !has(s, /^(?:ถอน|ยกเลิก)/)) return { kind: 'withdrawn', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s), ...(has(s, /เซลส์|เซล|ใคร|คนไหน/) && has(s, /เยอะ|มาก|บ่อย|สุด|แต่ละ|รายคน/) ? { bySeller: true } : {}), ...(has(s, /รุ่น/) && !has(s, /เซลส์|เซล|ใคร|คนไหน/) ? { byModel: true } : {}) }
  // (v1.0.1091) "ลูกค้าที่นัดแล้วไม่มา" (นัดโชว์รูม + ทดลองขับที่บันทึกว่าไม่มา)
  // (v1.0.1121) "ใครยกเลิกนัด" · "ลูกค้าที่ยกเลิกนัดทดลองขับ" → นัดที่ถูกยกเลิก (ไม่ใช่คำสั่งยกเลิกนัด)
  if (has(s, /ยกเลิก\s*(?:การ)?\s*นัด|นัด.{0,20}(?:โดน|ถูก)?ยกเลิก|แคนเซิล\s*นัด/) && has(s, /^ใคร|ใครบ้าง|มีใคร|ลูกค้า(?:ที่|คนไหน)|กี่(?:คน|ราย)|บ้าง|ไหม|มั้ย/) && !has(s, /^(?:ช่วย)?ยกเลิก/)) return { kind: 'noshow', cancelled: true, range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : 30 }
  if (has(s, /ไม่มา(?:ตามนัด)?|no\s*-?\s*show|เบี้ยวนัด|ผิดนัด/i) && !has(s, /ทำไม|มาถึง|อะไหล่|ไม่\s*มา\s*รับ|พร้อม\s*ส่ง|รถ(?:คัน)?(?:ไหน|ยัง)|ได้รถ|ใบสั่ง|สั่งรถ|รถที่สั่ง|รถ\S{0,12}จอง|จอง\S{0,6}รถ/)) return { kind: 'noshow', range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : 30 }
  if (has(s, /เซลส์|เซล|พนักงานขาย|ลูกทีม/) && has(s, /ยังไม่(?:ได้)?\s*(?:มี)?\s*(?:ยอด)?\s*ส่งมอบ|ไม่มี(?:ยอด)?ส่งมอบ/) && !has(s, /ลูกค้า|รถคัน|คันไหน|ใบจอง(?:ไหน|ของ)/)) return { kind: 'nobookseller', dlv: true } // (v1.0.3101)
  // (v1.0.1091) "เซลส์คนไหนยังไม่มีใบจองเดือนนี้"
  if (has(s, /เซลส์|เซล|พนักงานขาย|ลูกทีม|ใครใน(?:ทีม)?|ทีม\s*(?:ขาย|ฉัน|ผม|เรา)?\s*ใคร|ทีมขาย/) && has(s, /ยังไม่(?:มี|ได้)?\s*(?:ใบ)?จอง|ยังไม่มียอด|ไม่มียอด|ยังไม่ปิด(?:การขาย|ได้)?|ยังไม่ได้ขาย|ขายไม่ได้/)) return { kind: 'nobookseller' }
  // (v1.0.1486) "เดือนนี้ใครยังไม่ได้ยอดเลย" / "ใครยังไม่เปิดบิล"
  if (has(s, /ใคร\s*(?:ยัง)?\s*ไม่\s*(?:ได้|มี)\s*ยอด|ใคร\s*ยังไม่\s*(?:ได้)?\s*เปิด\s*(?:บิล|ยอด)|^ใคร\s*(?:ยัง)?\s*ไม่\s*(?:ได้)?\s*ปิด\s*(?:การขาย|ยอด|ดีล)/) && !has(s, /ลูกค้า|ลีด/)) return { kind: 'nobookseller' } // (v1.0.3098) +ใครยังไม่ปิดการขาย
  // (v1.0.1091) "ไฟแนนซ์ไหนอนุมัติเยอะสุด" / "ยื่นไฟแนนซ์ที่ไหนบ่อยสุด"
  // (v1.0.1485) "ยอดดาวน์เฉลี่ยเท่าไหร่" / "ลูกค้าดาวน์กี่เปอร์เซ็นต์" / "ยอดจัดเฉลี่ย" / "ซื้อสดกี่คน" → สรุปเงินดาวน์/ยอดจัดของใบจอง 90 วัน
  if (!custAsk(s) && !/ผ่อน\s*(?:เดือนละ)?\s*[\d,]{4,}/.test(s) && has(s, /(?:ยอด|เงิน)?\s*ดาวน์\s*(?:เฉลี่ย|เท่าไหร่|เท่าไร|กี่\s*(?:%|เปอร์|เปอร์เซ็นต์)|ส่วนใหญ่)|เฉลี่ย\s*(?:ยอด|เงิน)?\s*ดาวน์|ยอดจัด\s*(?:ไฟแนนซ์)?\s*เฉลี่ย|ฟรีดาวน์\s*กี่|ซื้อ\s*(?:เงิน)?สด\s*(?:กี่|เท่าไ|มี(?:กี่|ใคร))|(?:ผ่อน|จัด)\s*กี่\s*งวด\s*(?:เฉลี่ย|ส่วนใหญ่|มากสุด|บ่อย)|(?:ส่วนใหญ่|เฉลี่ย|ปกติ)\s*(?:ลูกค้า)?\s*(?:ผ่อน|จัด|ดาวน์)\s*(?:กี่|เท่าไ)|(?:ลูกค้า)?\s*(?:ใคร|คนไหน)?\s*ผ่อน\s*(?:นาน|ยาว)\s*(?:สุด|ที่สุด)/) && !has(s, /รุ่น\s*[A-Za-z0-9]|[A-Za-z]+\s*\d|ค่างวด|เดือนละ|คำนวณ|^(?:ใส่|แก้|บันทึก)/))
    return { kind: 'downavg' }
  if (custAsk(s)?.topic !== 'fin' && has(s, /ไฟแนนซ์|แบงก์|แบงค์|ธนาคาร|ลีสซิ่ง/) && has(s, /ไหน|อันดับ|เยอะ|มากสุด|บ่อย|สรุป|ผ่านกี่|อนุมัติกี่|เปอร์เซ็นต์|%/) && !has(s, /ดอก|ผ่อน|ดาวน์|งวด|รอ(?:ผล)?\s*ไฟแนนซ์|ใคร|ใบจองไหน|ใบไหน|ยังไม่(?:ได้)?\s*(?:ผ่าน|อนุมัติ)/)) return { kind: 'finbank', ...(has(s, /ไว|เร็ว|นาน|กี่\s*วัน/) ? { speed: true } : {}) }
  if (has(s, /รายได้|ค่าคอม/) && has(s, /ยังไม่กรอก|ไม่ได้กรอก|ค้างกรอก|ยังไม่ใส่|ขาด/)) return { kind: 'income' }
  if (has(s, /ส่งมอบ|จะ\s*ส่ง(?:รถ)?\s*ได้/) && has(s, /เดือนหน้า/) && !has(s, /ยอด|เป้า/)) return { kind: 'delivery', day: 'nextmonth' }
  // (v1.0.2881) "ใครรับรถก่อนปีใหม่บ้าง" / "ก่อนสิ้นปีต้องส่งมอบใครบ้าง"
  if (has(s, /ส่งมอบ|ออกรถ|รับรถ/) && has(s, /(?:ก่อน|ภายใน|ถึง|ทัน)\s*(?:สิ้น)?\s*ปี(?:ใหม่|นี้)?|สิ้นปี/) && !has(s, /ยอด|เป้า|แล้ว(?!ยัง)/)) return { kind: 'delivery', day: 'restyear' }
  // (v1.0.3256) "ลูกค้าที่นัดส่งมอบแล้วเลยวัน" / "ส่งมอบเลยกำหนดกี่คัน" → นัดส่งมอบที่ผ่านไปแล้วแต่ยังไม่ปิด (เดิมตอบนัดของวันนี้)
  if (has(s, /ส่งมอบ|รับรถ|ออกรถ/) && has(s, /เลย\s*(?:วัน|นัด|กำหนด)|เกิน\s*(?:วัน|นัด|กำหนด)|ผิดนัด/) && !has(s, /ป้าย|ทะเบียน|ไฟแนนซ์/)) return { kind: 'delivery', day: 'late' }
  // (v1.0.1117) "ใครจะส่งมอบเดือนนี้" / "ลูกค้าที่จะออกรถเดือนนี้" → นัดส่งมอบที่เหลือของเดือนนี้ (ไม่ใช่ยอดที่ส่งไปแล้ว)
  if (has(s, /ส่งมอบ|ออกรถ|รับรถ/) && has(s, /เดือนนี้|สิ้นเดือน/) && has(s, /จะ|นัด|กำหนด|ที่เหลือ|ต้อง|ก่อน/) && !has(s, /ยอด|เป้า|แล้ว(?!ยัง)/)) return { kind: 'delivery', day: 'restmonth' }
  // (v1.0.1504) "มีรถพร้อมส่งมอบกี่คัน" = ใบจองสถานะรอส่งมอบ (รายการใบจอง) ไม่ใช่นัดส่งมอบวันนี้
  if (has(s, /พร้อม\s*ส่งมอบ|รอ\s*ส่งมอบ/) && !has(s, /วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์|นัด/) && weekdayOf(s) < 0) return null
  // (v1.0.1524) "ใครจะได้รถสัปดาห์หน้า" / "ลูกค้ารับรถพรุ่งนี้" = นัดส่งมอบ
  if (has(s, /ส่งมอบ|ต้อง\s*ส่ง\s*รถ(?!\S{0,6}(?:เข้า|ศูนย์|ซ่อม))|(?<!ยังไม่|ไม่)(?:ได้|รับ)\s*รถ\s*(?:วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์))/) && !has(s, /รูป|ภาพ|ยอด|เป้า|เดือน|ปีนี้|ทั้งปี|ปีก่อน|ปีที่แล้ว|ประเมิน|พึงพอใจ|แบบสอบถาม|รีวิว|ยังไม่(?:ได้)?\s*นัด|ไม่ได้นัด/) && (has(s, /วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์|นัด|ใคร|กี่คัน|ไหม|7\s*วัน\s*(?:ข้างหน้า|นี้)/) || weekdayOf(s) >= 0)) return weekdayOf(s) >= 0 && !/พรุ่งนี้|วันนี้/.test(s) ? { kind: 'delivery', day: 'wd', wd: weekdayOf(s), next: /หน้า/.test(s) } : { kind: 'delivery', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : /สัปดาห์หน้า|อาทิตย์หน้า/.test(s) ? 'nextweek' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : 'today' }
  // (v1.0.1210) "ใครทักกลับมาบ้าง" / "ลูกค้าเดิมที่ติดต่อมาอีกครั้ง" → ลูกค้าเดิมกรอกฟอร์ม/สแกน QR ซ้ำ (reEnquiredAt)
  if (has(s, /ทักกลับมา|ติดต่อกลับมา|กลับมาทัก|ทักมาอีก(?:ครั้ง|รอบ)|ติดต่อมาอีก(?:ครั้ง|รอบ)|ลูกค้าเก่า.*(?:ทัก|ติดต่อ|กรอก|สแกน)|ลูกค้าเดิม.*(?:ทัก|ติดต่อ|กรอก|สแกน)/) && !has(s, /สร้าง|เพิ่ม|ส่งข้อความ|ร่าง/))
    return { kind: 'back', days: /วันนี้/.test(s) ? 1 : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : /เดือน/.test(s) ? 30 : 7 }
  // (v1.0.1204) "ลีดจาก QR เดือนนี้กี่คน" / "ใครสแกน QR วันนี้" / "QR ไหนได้ลีดเยอะสุด" → ลีดจากลิงก์/QR ของเราแยกตามจุด
  if (has(s, /\bqr\b|คิวอาร์|สแกน|นามบัตร|ลิงก์แนะนำ/i) && has(s, /ลีด|ลูกค้า|lead|กี่|ใคร|ไหน|บ้าง/i) && !has(s, /สร้าง|พิมพ์|ทำ\s*qr|ขอ\s*qr|qr\s*(?:ของ)?ฉัน/i))
    return { kind: 'qrleads', period: /เมื่อวาน/.test(s) ? 'yesterday' : /วันนี้/.test(s) ? 'today' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : 'month' }
  // (v1.0.3120) "โพสต์/โฆษณา/แอดไหนได้ลีดเยอะสุด" → ลีดจาก Facebook Lead Ads / ลิงก์ UTM แยกตามชื่อโฆษณา
  if (has(s, /โพสต์|โฆษณา|แอด|\bads?\b|ยิงแอด/i) && has(s, /ลีด|ลูกค้า|lead/i) && has(s, /ไหน|อันดับ|เยอะ|มาก|สุด|ได้ผล|กี่/i) && !has(s, /สร้าง|ตั้ง|ลง(?:โพสต์|โฆษณา)|เขียน|ทำโพสต์|ค่าโฆษณา|งบ/))
    return { kind: 'adleads', period: /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : /เดือนนี้/.test(s) ? 'month' : '90d' }
  // (v1.0.1420) "ช่องทางไหนปิดได้ดีสุด" / "ลีดจากไหนปิดได้จริง" → อัตราปิด + ช่องทางที่ปิดได้จริง
  // (v1.0.1432) "ทดลองขับแล้วจองกี่ %" / "รุ่นไหนทดลองขับแล้วจองเยอะสุด" → อัตราจองจริงจากใบจอง (ไม่ใช่นัดวันนี้)
  // (v1.0.1514) "รุ่นไหนทดลองขับเยอะสุด" → อันดับรุ่นที่ทดลองขับจริง 90 วันล่าสุด
  // (v1.0.1867) "ทดลองขับที่ยังไม่บันทึกผล" / "ใครยังไม่ใส่ผลทดลองขับ"
  if (has(s, /ทดลองขับ|ลองขับ|test\s*drive/i) && has(s, /(?:ยังไม่|ไม่ได้)\s*(?:ได้)?\s*(?:บันทึก|ใส่|กรอก|ลง)\s*ผล|ค้าง\s*(?:บันทึก)?\s*ผล/i)) return { kind: 'tdpending' }
  if (has(s, /ทดลองขับ|ลองขับ|test\s*drive/i) && has(s, /รุ่น\s*(?:ไหน|อะไร)|คัน\s*ไหน/) && has(s, /เยอะ|มาก|บ่อย|สุด|นิยม|อันดับ/) && !has(s, /จอง|ปิด|ซื้อ|ว่าง/)) return { kind: 'tdmodel' }
  if (has(s, /ทดลองขับ|ลองขับ|test\s*drive|เทสไดร(?:ฟ|ว)์?/i) && has(s, /จอง|ปิด|ซื้อ/) && has(s, /กี่\s*%|กี่เปอร์เซ็นต์|เปอร์เซ็นต์|อัตรา|เท่าไหร่|เท่าไร|กี่คน|กี่ราย|เยอะสุด|มากสุด|ดีสุด|conversion/i) && !has(s, /ยังไม่(?:ได้)?(?:จอง|ซื้อ|ปิด)|ไม่จอง|ไม่ซื้อ/)) return { kind: 'tdconv' }
  if (has(s, /ช่องทาง|ที่มา|จากไหน|จากที่ไหน/) && has(s, /ปิด(?:ได้|การขาย)|ได้ผล|คุ้ม|ดีสุด|ดีที่สุด|อัตรา|กลายเป็นจอง|(?:จอง|ซื้อ)\s*(?:มา)?\s*(?:จาก)?.{0,10}(?:มาก|เยอะ)|(?:มาก|เยอะ)\s*(?:สุด|ที่สุด).{0,6}(?:จอง|ซื้อ)/)) return { kind: 'closerate', prev: false, bySource: true }
  // (v1.0.1506) "ลูกค้าเก่าที่ควรเสนอเปลี่ยนรถใหม่" / "ใครใช้รถมานานควรเปลี่ยนคันใหม่" → รับรถไปนานสุดก่อน
  if (has(s, /เปลี่ยน\s*(?:รถ|คัน)\s*(?:ใหม่)?|อัพ\s*เกรด\s*รถ|upgrade|ซื้อ\s*คัน\s*(?:ใหม่|ที่\s*2|ที่สอง)|ใช้รถ(?:มา)?\s*นาน/i) && has(s, /ลูกค้า|ใคร|คนไหน/) && !has(s, /ถอน|ยกเลิก|เปลี่ยน\s*(?:รถ|คัน)\s*(?:ใน|ของ)?\s*ใบจอง|^(?:เปลี่ยน|แก้)/)) return { kind: 'upgrade' }
  // (v1.0.1506) "สรุปภาพรวมโชว์รูมสัปดาห์นี้" / "สัปดาห์นี้เป็นไง" / "ยอดสัปดาห์นี้" → สรุปทั้งสัปดาห์ (ไม่ใช่นับ walk-in)
  if (has(s, /สัปดาห์|อาทิตย์/) && has(s, /สรุป|ภาพรวม|เป็นไง|เป็นยังไง|^ยอด\s*(?:ขาย)?\s*(?:สัปดาห์|อาทิตย์)/) && !has(s, /หน้า|ข้างหน้า|นัด|ทดลองขับ|ลองขับ|walk|วอล์?ค|เดินเข้า|ซ่อม|ศูนย์|โทร|ลีด|ลูกค้าใหม่|ค่าคอม|ถอน|ส่งมอบ|ตาม/i)) return { kind: 'weeksum', prev: /ที่แล้ว|ก่อน/.test(s) }
  // (v1.0.1476) "ลูกค้าที่มาดูรถวันนี้" — คำว่า "ที่มา" ไม่ได้แปลว่าช่องทาง → walk-in
  if (has(s, /(?:มา|เข้ามา)\s*ดู\s*รถ|(?:มา|เข้า(?:มา)?)\s*(?:ที่)?\s*โชว์รูม\s*(?:วันนี้|เมื่อวาน)/) && !has(s, /นัด|ทดลองขับ|ลองขับ|ช่องทาง|มาจาก/)) return { kind: 'walkin', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : /เดือน/.test(s) ? 'month' : 'today' }
  // (v1.0.1780) "ลีดที่ยังไม่โทร" / "ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ" (ไม่บอกช่วงเวลา) → ลูกค้าใหม่ 7 วันที่ยังไม่ได้ติดต่อ
  if (/^(?:ลีด|ลูกค้าใหม่|ลูกค้า|lead)\s*(?:ค้าง)?\s*(?:ที่)?\s*(?:ยัง)?\s*ไม่\s*(?:ได้)?\s*(?:โทร|ติดต่อ|ตาม|ทัก)[^\n]{0,12}$/i.test(s) && !/เดือน|สัปดาห์|อาทิตย์|วันนี้|เมื่อวาน|ช่องทาง|มาจาก|เกิน|นาน|\d/.test(s)) return { kind: 'newcust', nofollow: true, period: 'week' }
  if (has(s, /ช่องทาง|ที่มา(?!\s*(?:แล้ว|ดู|โชว์|ร้าน|เยี่ยม|ลอง|ทดลอง))|มาจาก/) && has(s, /ลูกค้า|ลีด|lead/i)) return { kind: 'newcust', ...(sourceOf(s) ? { source: sourceOf(s) } : {}), ...(NOFOLLOW.test(s) ? { nofollow: true } : {}), period: /เมื่อวาน/.test(s) ? 'yesterday' : /วันนี้/.test(s) ? 'today' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : !/เดือน/.test(s) && /เยอะ|มาก|สุด|ส่วนใหญ่|อันดับ/.test(s) ? '90d' : 'month' } // (v1.0.3115) "ช่องทางไหนเยอะสุด" ไม่บอกช่วง = 90 วัน
  // (v1.0.1555) "วันนี้ใครโทรเข้า" / "สายเข้าวันนี้กี่สาย" → ลูกค้าใหม่ที่มาจากโทรเข้า (ระบบไม่มีบันทึกสายเข้าทุกสาย)
  if (/(?:โทร\s*(?:เข้า|มา)|สาย\s*เข้า)/.test(s) && /วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์|เดือน/.test(s) && /ใคร|กี่|คนไหน|บ้าง|มี/.test(s) && !/นัด|ควร|ต้อง|ยังไม่|ไม่ได้|ไม่รับ/.test(s)) return { kind: 'newcust', source: 'phone', period: /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /วันนี้/.test(s) ? 'today' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : 'month' }
  // (v1.0.1543) "ลูกค้าแนะนำเดือนนี้" / "ใครเป็นลูกค้าแนะนำ" / "ลีดเฟสบุ๊คสัปดาห์นี้" → ลูกค้าใหม่ตามช่องทาง
  if (/(?:ลูกค้า|ลีด|lead)\s*(?:ที่)?\s*(?:มา)?\s*(?:จาก)?\s*(?:แนะนำ|บอกต่อ|เฟส|เฟซ|facebook|ไลน์|line|ติ๊?ก\s*ต[็่]?[อ๊]*ก|tiktok|ไอจี|instagram|บูธ|เว็บ|website|กูเกิ[ล้]|google)/i.test(s) && sourceOf(s) && !/ควร|ขอ\s*ให้|แนะนำ\s*(?:รุ่น|รถ|โปร|เพื่อน)/.test(s) && (/เดือน|สัปดาห์|อาทิตย์|วันนี้|ใคร|กี่|บ้าง|มี/.test(s) || /^(?:ลูกค้า|ลีด|lead)\s*(?:ที่)?\s*(?:มา)?\s*จาก/i.test(s.trim()))) return { kind: 'newcust', source: sourceOf(s), period: /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /วันนี้/.test(s) ? 'today' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : 'month' }
  // (v1.0.1094) "เคลมประกันค้างกี่เรื่อง" (เคลมประกันภัยรถยนต์ ไม่ใช่เคลมรับประกันศูนย์)
  if (has(s, /เคลม/) && !has(s, /รับประกัน|วอร์แรนตี|warranty/i)) return { kind: 'claim' }
  // (v1.0.1094) "อะไหล่ไหนใกล้หมด" (ไม่ใช่ "รถรออะไหล่")
  if (has(s, /อะไหล่|parts?\b/i) && has(s, /ใกล้หมด|หมด|ต่ำ|เหลือน้อย|ต้องสั่ง|ควรสั่ง|ขาด|สต็อก|สต๊อก|คงเหลือ/) && !has(s, /รออะไหล่|ราคา/)) return { kind: 'parts' }
  // (v1.0.1094) "รายได้ศูนย์บริการเดือนนี้"
  // (v1.0.1428) "เดือนหน้ารถเข้าศูนย์กี่คัน" / "คาดรายได้ศูนย์บริการเดือนหน้า" → คาดการณ์จากเตือนเช็คระยะ
  if (has(s, /เดือนหน้า/) && has(s, /ศูนย์|เช็คระยะ|เช็กระยะ|เซอร์วิส|service|ซ่อม/i) && !has(s, /นัดส่งมอบ|สั่งรถ/)) return { kind: 'svcfc' }
  if (has(s, /ค่าซ่อม|ค่าบริการ\s*(?:ศูนย์|ซ่อม)/) && has(s, /รวม|ทั้งหมด|เดือน/) && has(s, /เท่าไ|กี่บาท|รวม/) && !has(s, /ลูกค้า\S{1,20}|ของ\s*\S/)) return { kind: 'servicerev', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) } // (v1.0.3126)
  if (has(s, /รายได้|ยอด/) && has(s, /ศูนย์บริการ|งานซ่อม|เซอร์วิส|service|ซ่อม|รายได้\s*(?:ของ)?\s*ศูนย์/i) && !has(s, /ค้าง|รอ/)) return { kind: 'servicerev', prev: !/เทียบ/.test(s) && /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1094) "เมื่อวานมีอะไรเกิดขึ้นบ้าง" / "สรุปเมื่อวาน"
  if (has(s, /เมื่อวาน/) && has(s, /มีอะไร|เกิดอะไร|สรุป|เป็นไง|ภาพรวม|ทำอะไร/) && !has(s, /walk|ร้องเรียน|จอง|ส่งมอบ/i)) return { kind: 'yesterday' }
  // (v1.0.1094) "ลูกค้าที่ควรขอให้แนะนำเพื่อน"
  if (has(s, /แนะนำ(?:เพื่อน|ต่อ|คนอื่น)|บอกต่อ|referral/i) && has(s, /ควร|ขอ|ใคร|ลูกค้า/) && !has(s, /มาจาก|จากการ|ใหม่/)) return { kind: 'referask' }
  // (v1.0.1094) "ออกบูธครั้งไหนได้ลีดเยอะสุด" / "อีเวนต์ไหนคุ้มสุด"
  // (v1.0.1603) "งานบูธครั้งหน้าวันไหน" / "ออกบูธครั้งถัดไปเมื่อไหร่" → งานที่ใกล้ที่สุดที่ยังไม่จบ
  if (has(s, /บูธ|อีเวนต์|ออกงาน/) && has(s, /ครั้ง\s*(?:หน้า|ถัดไป|ต่อไป)|งาน\s*(?:หน้า|ถัดไป)|ถัดไป|จะ\s*(?:ออก|มี).{0,10}(?:เมื่อไหร่|วันไหน)|(?:ออก)?บูธ\s*(?:เมื่อไหร่|วันไหน)/) && !has(s, /ลีด|ผล|คุ้ม|ค่า|งบ|ที่แล้ว|ล่าสุด/)) return { kind: 'boothshift', day: 'next' }
  // (v1.0.1522) "บูธสัปดาห์นี้ใครเข้ากะ" / "พรุ่งนี้ใครเข้าบูธ" / "วันเสาร์มีออกบูธไหม" → เวรบูธตามวันจากหน้าออกบูธ
  if (has(s, /บูธ|อีเวนต์|ออกงาน/) && (/^(?:เวร)?(?:ออก)?บูธ\s*(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้|สัปดาห์หน้า|อาทิตย์หน้า)$/.test(s) || has(s, /กะ|เวร|ใคร\s*(?:ต้อง|จะ)?\s*(?:เข้า|ไป|อยู่|ประจำ)|ประจำบูธ/) || (has(s, /วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์|เสาร์|อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์/) && has(s, /มี\S{0,6}(?:บูธ|งาน)|ออกบูธ|ไหม|มั้ย|ที่ไหน|อะไร/)))
    && !has(s, /ไหน(?:ได้|คุ้ม|ดี)|อันดับ|ผล|คุ้ม|ลีด|ลูกค้าจาก|ค่า|งบ|เยอะ|มากสุด/)) {
    const wd = weekdayOf(s)
    return { kind: 'boothshift', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : /วันนี้/.test(s) ? 'today' : wd >= 0 && !/สัปดาห์|อาทิตย์นี้|อาทิตย์หน้า/.test(s) ? 'wd' : 'week', ...(wd >= 0 ? { wd } : {}), next: /หน้า/.test(s) }
  }
  if (has(s, /บูธ|อีเวนต์|event|งานแสดง|มอเตอร์โชว์|motor\s*(?:show|expo)/i) && has(s, /ไหน|อันดับ|เยอะ|มากสุด|คุ้ม|ดีสุด|สรุป|ผล/) && !has(s, /ลูกค้าจาก|ลีดจาก/)) return { kind: 'eventbest' }
  // (v1.0.1094) "แคมเปญไหนได้ลูกค้าเยอะสุด" (แคมเปญในใบจอง เช่น ดอกเบี้ยพิเศษ/ฟรีดาวน์)
  // (v1.0.3145) "แคมเปญไหนหมดเขตเร็วๆนี้" = ถามโปรใกล้หมด (promoQuestions) ไม่ใช่แคมเปญไหนขายดี
  if (has(s, /แคมเปญ|campaign/i) && has(s, /ไหน|อันดับ|เยอะ|มากสุด|ดีสุด|สรุป|ได้ผล/) && !has(s, /ใกล้หมด|จะหมด|หมดเขต|หมดเมื่อ|วันสุดท้าย|ถึงวันไหน/)) return { kind: 'campaignbest' }
  // (v1.0.1087) "ประกันภัยใครใกล้หมด / ลูกค้าที่ประกันจะหมดเดือนนี้" (ประกันรถยนต์/พ.ร.บ.) · "รับประกันรถคันไหนใกล้หมด" (warranty)
  if (has(s, /รับประกัน|วอร์แรนตี|warranty/i) && has(s, /หมด|ครบ|ใกล้/)) return { kind: 'warranty', range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : /3 เดือน|90 วัน/.test(s) ? 90 : 30 }
  if (has(s, /ประกัน|พ\.?ร\.?บ|กรมธรรม์/) && has(s, /หมด|ต่อ|ครบ|ใกล้/) && !has(s, /เคลม|ซ่อม/)) return { kind: 'insurance', range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : /3 เดือน|90 วัน/.test(s) ? 90 : 30 }
  // (v1.0.1086) "เตือนเข้าศูนย์เดือนนี้มีใครบ้าง" / "ใครครบระยะเช็ค" → รายการเตือนเข้าศูนย์ (ไม่ใช่นัดวันนี้)
  if (has(s, /เตือนเข้าศูนย์|ครบระยะ|ถึงระยะ|ครบกำหนดเข้าศูนย์|ถึงกำหนดเข้าศูนย์|ต้องเข้าศูนย์|(?:ใกล้|ถึง|ครบ)\s*(?:รอบ|กำหนด)?\s*(?:เช็ค|เช็ก)\s*ระยะ|ใกล้เข้าศูนย์/)) return { kind: 'reminder', range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : 30 }
  // (v1.0.1086) "งานที่เลยกำหนดมีอะไรบ้าง" → งานในปฏิทินที่เลยวันแล้วยังไม่ได้ทำ (เงื่อนไขเดียวกับปฏิทินงาน)
  // (v1.0.1125) "ใบแจ้งหนี้ที่เลยกำหนด" = ลูกหนี้ ไม่ใช่งานเลยกำหนด · "เงินสดย่อยเหลือเท่าไหร่"
  if (has(s, /ใบแจ้งหนี้|อินวอยซ์|invoice/i) && has(s, /เลยกำหนด|เกินกำหนด|ค้าง|ยังไม่(?:ได้)?\s*(?:เก็บ|จ่าย|ชำระ|รับ)|กี่ใบ|ใครบ้าง|มีไหม/i)) return { kind: 'debt', inv: true }
  if (has(s, /เงินสดย่อย|petty\s*cash/i) && has(s, /เหลือ|คงเหลือ|ยอด|พอไหม|เท่าไ|กี่บาท/i)) return { kind: 'petty' }
  if (has(s, /เลยกำหนด|เกินกำหนด|เลยวันนัด|เลย\s*นัด\s*(?:โทร|ติดตาม)|ตกค้าง|^(?:มี)?งานค้าง|งานที่ค้าง|ค้างทำ|งาน.{0,10}ค้าง(?:จาก)?(?:เมื่อวาน|อยู่)|ค้างจากเมื่อวาน/) && !has(s, /ร้องเรียน|ซ่อม|ประกัน|ผ่อน|ชำระ|ไฟแนนซ์|ส่งมอบ|รับรถ|ส่งรถ/)) return { kind: 'overdue' }
  // (v1.0.1082) งานศูนย์บริการ: "รถเข้าศูนย์วันนี้กี่คัน" / "งานซ่อมค้างอยู่กี่งาน" / "รถรออะไหล่มีคันไหน"
  // (v1.0.1119) "ใบเบิกที่รออนุมัติ" / "ใครยังไม่ได้อนุมัติการลา" / "มีอะไรรออนุมัติ" → คิวอนุมัติ (ลา + เบิก + เงินสดย่อย)
  if (has(s, /รอ(?:การ)?อนุมัติ|ยังไม่(?:ได้)?(?:ถูก)?อนุมัติ|ต้องอนุมัติ|คิวอนุมัติ|(?:ใบ)?เบิก.{0,8}(?:ค้าง|รอ)/) && !has(s, /ไฟแนนซ์|สินเชื่อ|ธนาคาร|ลูกค้า|ใบจอง|ส่วนลด/))
    return { kind: 'approvals', only: has(s, /ลา/) && !has(s, /เบิก|เงิน/) ? 'leave' : has(s, /เบิก|ค่าใช้จ่าย|เงินสดย่อย/) && !has(s, /ลา(?!ย)/) ? 'money' : '' }
  // (v1.0.1119) "พนักงานทั้งหมดกี่คน" / "ใครเพิ่งเข้าทำงานใหม่"
  if ((has(s, /พนักงาน|ทีมงาน|สตาฟ|staff/i) && has(s, /กี่คน|ทั้งหมด|จำนวน/)) || has(s, /เพิ่ง(?:เข้า|เริ่ม)\s*(?:ทำ)?งาน|พนักงานใหม่|เข้าทำงานใหม่/)) {
    if (!has(s, /ลูกค้า|ลา(?:งาน|ป่วย|กิจ)?(?:วันนี้|เดือน)|ใครลา|มาสาย|ขาดงาน|ลงเวลา|ยอด|เงินเดือน/)) return { kind: 'staffcount' }
  }
  // (v1.0.1118) "รีคอลมีคันไหนยังไม่ได้ทำ" → รถในแคมเปญเรียกคืนที่ยังไม่แก้ไข
  if (has(s, /รีคอล|recall|เรียกคืน/i) && !has(s, /^(?:เพิ่ม|สร้าง|บันทึก)/)) return { kind: 'recall' }
  // (v1.0.1118) "ลูกค้าคนไหนเข้าศูนย์บ่อยสุด" / "ช่างคนไหนงานเยอะสุด" → จัดอันดับจากใบสั่งซ่อม
  // (v1.0.1124) "งานซ่อมคันไหนเสร็จแล้วแต่ลูกค้ายังไม่มารับ" · "ช่างคนไหนว่าง"
  if (has(s, /ช่าง/) && has(s, /ว่าง|งานน้อย|ไม่มีงาน|รับงานได้/)) return { kind: 'servicetop', by: 'tech', free: true }
  if (has(s, /ช่าง\s*(?:คน)?ไหน|ช่างคนไหน|ใคร.{0,6}ช่าง/) && has(s, /งาน|ซ่อม/) && has(s, /เยอะ|มาก|สุด|อันดับ|กี่/)) return { kind: 'servicetop', by: 'tech' }
  if (has(s, /ลูกค้า\s*(?:คน)?ไหน|ใคร|รถคันไหน/) && has(s, /เข้าศูนย์|ซ่อม|เซอร์วิส/) && has(s, /บ่อย|เยอะ|มากสุด|ประจำ/)) return { kind: 'servicetop', by: 'customer' }
  if (has(s, /เข้าศูนย์|เข้า\s*ซ่อม|นัดซ่อม|นัดเซอร์วิส|นัดเช็คระยะ|เช็คระยะ|งานซ่อม|ใบสั่งซ่อม|job\s*card|รถซ่อม|ซ่อมค้าง|รออะไหล่|อะไหล่\S{0,10}ยังไม่(?:มา|ได้|ถึง)|อะไหล่\s*(?:ที่)?\s*(?:ยัง)?\s*รอ\s*(?:ของ|สั่ง)?|ซ่อมเสร็จ|ซ่อมนาน|ศูนย์\s*(?:บริการ)?\s*รับรถ|รับรถ\s*เข้าศูนย์/i) && !has(s, /ราคา|ค่าซ่อม|กี่บาท|เท่าไหร่/)) return { kind: 'service', ...(has(s, /รอ\s*อะไหล่|อะไหล่\S{0,10}ยังไม่|อะไหล่\s*(?:ที่)?\s*(?:ยัง)?\s*รอ/) ? { parts: true } : {}), day: /เดือนนี้/.test(s) ? 'month' : /สัปดาห์นี้|อาทิตย์นี้|7\s*วัน/.test(s) ? 'week' : day }
  // (v1.0.1082) "ลูกค้าที่ยังไม่มีผู้ดูแลมีใครบ้าง"
  if (has(s, /(?:ยังไม่มี|ไม่มี|ไร้)\s*(?:ใคร|คน)?\s*(?:ผู้ดูแล|คนดูแล|ดูแล|เซลส์ดูแล|เซลส์|(?:คน)?รับ(?:ลีด|ไป)?\s*(?:$|เลย|ดูแล))|ยังไม่(?:ได้)?(?:มอบ|แจก|แบ่ง)|ยังไม่มีเจ้าของ/) && has(s, /ลูกค้า|ลีด|lead|^ใคร|คนไหน/i)) return { kind: 'unassigned' }
  // (v1.0.1087) "วันนี้มีลูกค้า walk in กี่คน" / "เมื่อวานมีคนเดินเข้าโชว์รูมกี่คน"
  if (has(s, /walk\s*-?\s*in|วอล์?คอิน|เดินเข้า|(?:มา|เข้ามา)\s*ดู\s*รถ|เข้า\s*(?:มา)?\s*(?:ที่)?\s*โชว์รูม(?!.*นัด)/i) && !has(s, /นัด|ทดลองขับ|ลองขับ/)) return { kind: 'walkin', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : /เดือน/.test(s) ? 'month' : 'today' }
  // (v1.0.1099) "ความพึงพอใจลูกค้าเดือนนี้" / "ลูกค้าคนไหนให้คะแนนต่ำ" / "NPS เดือนนี้"
  if (has(s, /ความพึงพอใจ|พอใจ(?:ไหม|มั้ย|แค่ไหน)|คะแนน(?:ความ)?(?:ต่ำ|พอใจ|ประเมิน|รีวิว)|ให้คะแนน|\bnps\b|\bcsat\b|แบบสำรวจ|ผลสำรวจ|รีวิว(?:ใหม่|ลูกค้า)?|ไม่พอใจ/i) && !has(s, /ร้องเรียน|^(?:บันทึก|เพิ่ม)/)) return { kind: 'csat', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s), low: /ต่ำ|ไม่พอใจ|แย่|น้อย/.test(s) }
  // (v1.0.1113) "รถคันไหนขายได้กำไรน้อยสุด" / "รุ่นไหนกำไรดีสุด" → จัดอันดับกำไรรายคัน (เฉพาะคันที่ใส่ต้นทุนจริง)
  if (has(s, /กำไร/) && ((has(s, /(?:คัน|ดีล|ใบ)(?:ไหน|ที่)|รุ่นไหน|รายคัน/) && has(s, /น้อย|ต่ำ|มาก|สูง|ดี|เยอะ|อันดับ|เท่าไ/)) || (has(s, /ต่อ\s*คัน|คัน\s*ละ/) && !/[A-Za-z]+\s*-?\s*\d|รุ่น\s*\S/.test(s))) && !has(s, /ดาวน์|ผ่อน|ค่าคอม|ลูกค้า/)) return { kind: 'profit', perUnit: true, low: has(s, /น้อย|ต่ำ|ขาดทุน/), ...(has(s, /รุ่นไหน/) ? { byModel: true } : {}), prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1117) "ค่าการตลาดเดือนนี้" / "ต้นทุนต่อลีดเท่าไหร่" → ค่าโฆษณาที่ใส่ไว้ + ค่าบูธที่ใช้จริง ÷ ลูกค้าใหม่ (ไม่ใช่ค่าใช้จ่ายเบิก)
  if (has(s, /ค่า(?:ใช้จ่าย)?(?:การ)?ตลาด|ค่าโฆษณา|(?:โฆษณา|ยิง\s*แอด|แอด).{0,14}(?:ใช้|จ่าย|หมด|ไป)\s*(?:เงิน|งบ)?\s*(?:ไป)?\s*(?:เท่าไ|กี่บาท)|ค่า(?:ยิง)?แอด|งบ(?:การ)?ตลาด|งบโฆษณา|ต้นทุน\s*(?:ต่อ|หา)\s*(?:ลีด|ลูกค้า|lead)|\bcac\b|\bcpl\b|cost\s*per\s*lead|ลีดละ/i) && !has(s, /^(?:ใส่|บันทึก|เพิ่ม|แก้)/))
    return { kind: 'mktspend', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1483) "ภาษีขายเดือนนี้" / "เดือนนี้ต้องจ่าย VAT เท่าไหร่" → ภาษีขาย − ภาษีซื้อ (ถอด 7/107 จากราคาจริง แบบหน้า /finance/vat)
  if (has(s, /ภาษี\s*(?:ขาย|ซื้อ|มูลค่าเพิ่ม)|\bvat\b|แวต|ภ\.?\s*พ\.?\s*30|ภาษี\s*(?:ที่)?\s*ต้อง\s*(?:จ่าย|ชำระ|ยื่น)|ยื่นภาษี/i) && !has(s, /หัก\s*ณ\s*ที่จ่าย|ภาษีรถ|ต่อภาษี|ป้ายภาษี|ภาษีประจำปี|รวม\s*vat|รวมภาษี|ก่อน\s*vat|ไม่รวม/i))
    return { kind: 'vat', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1546) "ค่าน้ำมันเดือนนี้" / "ใครเบิกเงินเยอะสุด"
  { const cat = opexCatOf(s)
    if (cat && /เดือน|เท่าไหร่|เท่าไร|รวม|กี่บาท|ใช้ไป|เบิก/.test(s) && !/ลูกค้า|รถ\s*(?:รุ่น|คัน)|ราคา\s*น้ำมัน|ประหยัด|กินน้ำมัน|ต่อ\s*กม/.test(s)) return { kind: 'expense', cat, prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
    if (/ใคร\s*(?:เบิก|ใช้เงิน)\s*(?:เงิน)?\s*(?:เยอะ|มาก)\s*(?:สุด|ที่สุด)|(?:เบิก|ค่าใช้จ่าย)\s*(?:เงิน)?\s*(?:ราย|แยก|ตาม)\s*(?:คน|พนักงาน)/.test(s)) return { kind: 'expense', byWho: true, prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
    // (v1.0.1874) "สรุปเบิกเดือนนี้" / "ยอดเบิกเดือนที่แล้ว" / "เบิกเดือนนี้เท่าไหร่" → ค่าใช้จ่ายรวมแยกหมวด (เดิม: LINE ตอบยอดขายของฉัน / เงียบ)
    if (/^(?:สรุป|ยอด)\s*(?:การ)?\s*เบิก|^เบิก\s*(?:เงิน)?\s*(?:ค่าใช้จ่าย)?\s*เดือน\s*(?:นี้|ก่อน|ที่แล้ว)\s*(?:รวม)?\s*(?:กี่บาท|เท่าไหร่|เท่าไร|ทั้งหมด|บ้าง)?\s*(?:ครับ|ค่ะ|คะ)?$/.test(s) && !/ขอ|สายชาร์จ|รถ|ใคร/.test(s)) return { kind: 'expense', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) } }
  // (v1.0.1613) "ยอดขายเป็นเงินเดือนนี้" / "รายรับเดือนนี้" / "ต้นทุนรถคันไหนยังไม่กรอก" → กำไร-ขาดทุน (มีรายได้ + จำนวนคันที่ยังไม่ใส่ต้นทุน)
  if ((has(s, /ยอดขาย\s*(?:รวม)?\s*(?:เป็น)?\s*(?:ตัว)?\s*เงิน|ยอดขาย.{0,12}(?:กี่บาท|เท่าไหร่\s*บาท)|รายรับ|รายได้\s*(?:จาก)?\s*(?:การ)?\s*ขาย\s*รถ/) && !has(s, /ต่อคัน|คันละ|เซลส์|ใคร|ของ(?:ฉัน|ผม)/))
    || has(s, /ต้นทุน\s*(?:รถ)?.{0,12}ยัง\s*ไม่\s*(?:ได้)?\s*(?:กรอก|ใส่)|ยัง\s*ไม่\s*(?:ได้)?\s*(?:กรอก|ใส่)\s*ต้นทุน/)) return { kind: 'profit', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1098) "ค่าใช้จ่ายเดือนนี้เท่าไหร่" / "กำไรเดือนนี้เท่าไหร่" (ภาพรวมโชว์รูม · เฉพาะผู้จัดการ/เจ้าของ)
  if (has(s, /กำไร|ขาดทุน|p\s*&\s*l|ค่าใช้จ่าย|รายจ่าย|ใช้เงินไป/i) && !has(s, /ต่อคัน|คันละ|รุ่น|ลูกค้า|ดาวน์|ผ่อน|ค่าคอม|อะไหล่|ศูนย์บริการ|ซ่อม|เบิก(?:ได้|ยังไง)/) && !has(s, /^(?:เพิ่ม|บันทึก|เบิก)/))
    return { kind: has(s, /กำไร|ขาดทุน|p\s*&\s*l/i) ? 'profit' : 'expense', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1097) "ใครลางานวันนี้" / "พรุ่งนี้มีใครลาบ้าง"
  // (v1.0.1116) "ลูกค้าซ้ำมีไหม" / "มีลูกค้าเบอร์ซ้ำไหม"
  if (has(s, /(?:ลูกค้า|ลีด|รายชื่อ|เบอร์|ชื่อ)\s*(?:ที่)?\s*ซ้ำ|ซ้ำกัน|บันทึกซ้ำ|duplicate/i) && !has(s, /ป้ายแดง|ใบจอง|ป้าย/)) return { kind: 'dup' }
  // (v1.0.1114) "ลูกค้าคนไหนค้างจ่าย" (ลูกหนี้ที่บันทึกไว้) · "ลูกค้าที่รอคืนเงินมัดจำ" (ถอนจองแล้วยังไม่คืนเงิน)
  if (has(s, /คืนเงิน|เงินคืน|คืนมัดจำ|รอคืน|(?:เงิน\s*จอง|มัดจำ)\s*คืน|ยังไม่(?:ได้)?คืน|เอกสาร\s*คืน\s*จอง|(?:เงินจอง|มัดจำ).{0,8}ต้อง\s*คืน|ต้อง\s*คืน\s*(?:เงิน)?(?:จอง|มัดจำ)|(?:เงิน\s*จอง|มัดจำ).{0,10}โอน\s*คืน|โอน\s*คืน\s*(?:เงิน)?(?:จอง|มัดจำ|ลูกค้า)/) && !has(s, /บันทึก|ขอคืน(?:ได้)?ไหม|คืน(?:ได้)?\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)$|ขอ\s*เงิน\s*คืน/)) return { kind: 'refund', ...(has(s, /เอกสาร/) ? { docs: true } : {}) }
  if (has(s, /ค้างจ่าย|ค้างชำระ|ลูกหนี้|หนี้ค้าง|ยังไม่จ่ายเงิน|ติดหนี้/) && !has(s, /ค่างวด|งวด|ผ่อน|ดาวน์|มัดจำ|ไฟแนนซ์|เงินจอง/)) return { kind: 'debt' }
  // (v1.0.1113) "ดอกเบี้ย floor plan เดือนนี้" / "ภาระดอกเบี้ยรถในสต็อก"
  if (has(s, /floor\s*plan|ฟลอร์\s*แพลน|ฟลอแพลน|ดอกเบี้ย(?:รถ)?\s*(?:ใน)?\s*สต็อก|ดอกเบี้ยสต็อก|^รถ.{0,12}(?:ครบ)?กำหนด\s*(?:จ่าย|คืน|ปิด)\s*(?:เงิน)?\s*(?:แบงก์|แบงค์|ธนาคาร)|รถ(?:ที่)?(?:ต้อง|ค้าง)?\s*(?:จ่าย|คืน)\s*(?:เงิน)?\s*(?:แบงก์|แบงค์)/i)) return { kind: 'floorplan' }
  // (v1.0.1112) "ใครมาสายวันนี้" / "วันนี้ใครยังไม่ลงเวลา" → ตารางลงเวลาวันนี้
  // (v1.0.1494) "ใครมาสายบ่อยสุด" / "เดือนนี้ใครขาดงานกี่ครั้ง" → สรุปทั้งเดือนรายคน
  // (v1.0.1622) "พรุ่งนี้ใครเข้างานบ้าง" → ลงเวลาล่วงหน้าไม่มี · ตอบรายชื่อคนลาพรุ่งนี้แทน (ที่เหลือเข้างาน)
  if (/พรุ่งนี้/.test(s) && has(s, /ใคร\s*(?:มา)?\s*(?:เข้างาน|มาทำงาน|ทำงาน)|(?:เข้างาน|มาทำงาน)\s*กี่คน/) && !has(s, /ลูกค้า|ส่งมอบ|ไฟแนนซ์|บูธ/)) return { kind: 'leave', day: 'tomorrow' }
  if (has(s, /มาสาย|เข้างานสาย|ขาดงาน|สาย/) && has(s, /บ่อย|เยอะ|มาก(?:สุด|ที่สุด)|กี่ครั้ง|กี่วัน|เดือนนี้|เดือนก่อน|เดือนที่แล้ว|ทั้งเดือน|สถิติ/) && !has(s, /ลูกค้า|^(?:บันทึก|แก้)/)) return { kind: 'latemonth', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  if (has(s, /มาสาย|เข้างานสาย|ยังไม่(?:ได้)?\s*(?:ลงเวลา|เข้างาน|สแกน)|ขาดงาน|ใครไม่มาทำงาน|ใคร\s*(?:มา|อยู่)\s*(?:ที่)?\s*(?:ร้าน|โชว์รูม)|ใคร\s*(?:มา)?\s*(?:เข้างาน|มาทำงาน|ลงเวลา)(?:แล้ว)?\s*(?:บ้าง|วันนี้|แล้ว)|(?:เข้างาน|มาทำงาน|ลงเวลา)\s*(?:วันนี้)?\s*กี่คน|ลงเวลา(?:เข้างาน)?\s*(?:กี่คน|ครบ|ยัง)/) && !has(s, /ลูกค้า|ส่งมอบ|ไฟแนนซ์/)) return { kind: 'late', ...(/ลงเวลา\s*ออก|สแกน\s*ออก|เลิกงาน|กลับบ้าน/.test(s) ? { out: true } : {}) }
  // (v1.0.3100) "ใครลงเวลาออกแล้ว" · "ใครยังไม่ลงเวลาออก" · "ใครกลับบ้านแล้ว"
  if (has(s, /ใคร\s*(?:ยัง)?\s*(?:ไม่)?\s*(?:ได้)?\s*(?:ลงเวลา\s*ออก|สแกน\s*ออก|เลิกงาน|กลับบ้าน)/) && !has(s, /ลูกค้า/)) return { kind: 'late', out: true }
  // (v1.0.1535) "พนักงานคนไหนลาเยอะสุดเดือนนี้" → การลาเดือนนี้ + อันดับคนที่ลาบ่อย
  if (/(?:พนักงาน|ใคร|คน)\s*(?:คนไหน|ไหน)?\s*ลา(?:งาน)?\s*(?:เยอะ|บ่อย|มาก)/.test(s)) return { kind: 'leave', day: 'month', rank: true, ...(/เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s) ? { prev: true } : {}) }
  if (has(s, /ลา(?:งาน|ป่วย|กิจ|พักร้อน|หยุด)|ใครลา|มีคนลา|ลากี่คน|ขอลา|หยุดงาน|พนักงาน\s*(?:ที่)?\s*ลา|ลา\s*(?:วันนี้|พรุ่งนี้|สัปดาห์นี้)\s*(?:มี)?\s*(?:ใคร|กี่)/) && !has(s, /^(?:ขอ)?ลา(?:งาน|ป่วย|กิจ)?\s*(?:พรุ่งนี้|วันที่|\d)/)) { const dm = s.match(/วันที่\s*(\d{1,2})(?:\s*[/.-]\s*(\d{1,2}))?/) || s.match(/(?:^|\s|ลา)(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/); if (dm && +dm[1] >= 1 && +dm[1] <= 31 && (!dm[2] || +dm[2] <= 12)) return { kind: 'leave', day: 'dom', dom: +dm[1], ...(dm[2] ? { mon: +dm[2] } : {}) }; const wd = weekdayOf(s); return wd >= 0 && !/พรุ่งนี้|เดือนนี้|เดือนหน้า/.test(s) ? { kind: 'leave', day: 'wd', wd, next: /หน้า/.test(s) } : { kind: 'leave', day: /พรุ่งนี้/.test(s) ? 'tomorrow' : /เดือนนี้/.test(s) ? 'month' : /เดือนหน้า/.test(s) ? 'nextmonth' : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : 'today' } }
  // (v1.0.1097) "รถที่กำลังจะมาถึงมีกี่คัน" / "รถสั่งไว้มาเมื่อไหร่"
  // (v1.0.1107) "รถเข้าใหม่สัปดาห์นี้" / "เดือนนี้รับรถเข้าสต็อกกี่คัน"
  if (has(s, /รถ(?:เข้า|มา)\s*(?:มา)?\s*(?:ใหม่|แล้ว)|รถ(?:ที่)?เพิ่ง(?:เข้า|มา)|รับรถเข้า(?:สต็อก|สต๊อก)?|เข้าสต็อก|เข้าสต๊อก|รถล็อตใหม่|รถ\s*(?:ที่)?\s*(?:มา)?ถึง\s*(?:แล้ว)?\s*(?:วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์|เดือน)?\s*(?:กี่|มี|คันไหน|อะไร|บ้าง)|^รถ\s*(?:เข้า)?\s*มา\s*ถึง\s*(?:วันนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)$/) && !has(s, /ลูกค้า|ศูนย์|ซ่อม|เมื่อไหร่|กำลัง|จะ/)) return { kind: 'arrived', days: /เดือน/.test(s) ? 'month' : /เมื่อวาน/.test(s) ? 'yesterday' : /วันนี้/.test(s) ? 1 : 7 }
  // (v1.0.1241) "ลูกค้าที่รอรถจะได้รถเมื่อไหร่" / "ใครรอรถบ้าง" → รายชื่อลูกค้าที่จองรอ + รถจะมาเมื่อไหร่
  // (v1.0.1514) "ลูกค้าที่ต้องโทรแจ้งรถมาถึง" / "รถมาถึงแล้วของใครบ้าง" → รถว่างที่ตรงกับลูกค้าที่รอรถ
  if (has(s, /แจ้ง\s*(?:ลูกค้า)?\s*(?:ว่า)?\s*รถ\s*(?:มา)?\s*ถึง|รถ\s*(?:มา)?\s*ถึงแล้ว\s*(?:ของ)?\s*(?:ใคร|ลูกค้า)|ลูกค้า\s*(?:ที่)?\s*รถ\s*(?:มา)?\s*ถึงแล้ว/) && !has(s, /อะไหล่|ซ่อม|ศูนย์/)) return { kind: 'waiteta' }
  if ((has(s, /(?:ลูกค้า|ใคร)[^?]*รอรถ|รอรถ[^?]*(?:เมื่อไหร่|กี่คน|ใครบ้าง|มีใคร)|(?:^|ที่|ใคร|คนไหน|ลูกค้า)\s*(?:จะ)?\s*ได้รถ\s*เมื่อไหร่|รถของลูกค้า[^?]*(?:มา|ถึง)เมื่อไหร่/)) && !has(s, /อะไหล่|ซ่อม|ศูนย์|รอรถ\s*นาน/)) return { kind: 'waiteta' }
  // (v1.0.1499) "ใครรอรถนานสุด" → รายการใบจองรอรถค้างนาน (bookingQuestions stuck)
  // (v1.0.1233) "คาดการณ์สั่งรถ" / "เดือนหน้าควรสั่งรถกี่คัน" → คาดการณ์ล่วงหน้า (จังหวะจอง + ลีดร้อน)
  if (has(s, /คาดการณ์|พยากรณ์|ล่วงหน้า|forecast|เดือนหน้า(?:ควร|ต้อง)?สั่ง|ควรสั่ง(?:รถ)?(?:เดือนหน้า|ล่วงหน้า)/i) && has(s, /สั่ง(?:รถ)?|order/i) && !has(s, /อะไหล่|ยอดขาย(?!.*สั่ง)/)) return { kind: 'forecast' }
  if (has(s, /กำลัง(?:จะ)?มา(?:ถึง)?|(?:รถ|คัน)\s*(?:ที่)?\s*จะ\s*(?:มา|เข้า)(?:ถึง)?|กำลังขนส่ง|ระหว่างขนส่ง|รถ(?:ที่)?สั่ง(?:ไว้)?|รถจะเข้า|รถ\s*(?:จะ)?\s*เข้า\s*(?:เดือน|สัปดาห์|อาทิตย์)\s*(?:นี้|หน้า)|รถเข้าเมื่อไหร่|รถมาเมื่อไหร่|ใบสั่ง(?:ซื้อ)?รถ|สั่งรถ(?:ไป)?(?:แล้ว)?กี่คัน/) && !has(s, /ลูกค้า|ใคร(?:รอ|จอง)|อะไหล่/)) return { kind: 'incoming' }
  // (v1.0.1241) "รถว่างคันไหนให้ใคร" / "จับคู่รถกับลูกค้า" → คำตอบเดียวกับรุ่นที่ต้องสั่ง (ขึ้นต้นด้วยคู่รถ-ลูกค้า)
  if (has(s, /จับคู่รถ|รถ(?:ว่าง)?(?:คันไหน)?(?:ควร)?ให้ใคร|ลูกค้าคนไหนได้รถ|ใครได้รถ(?:คันไหน)?|รถว่างตรงกับ/) && !has(s, /อะไหล่|ทดลองขับ/)) return { kind: 'lowstock' }
  // (v1.0.1097) "รถรุ่นไหนเหลือน้อย" / "รุ่นไหนควรสั่งเพิ่ม"
  if (has(s, /รุ่นไหน|รุ่นอะไร|คันไหน|สีไหน|สีอะไร|ควรสั่ง|ต้องสั่ง/) && has(s, /เหลือน้อย|ใกล้หมด|หมดสต็อก|หมดสต๊อก|ขาดสต็อก|ขาดสต๊อก|สั่งเพิ่ม|ควรสั่ง|ต้องสั่ง|ไม่พอ/) && !has(s, /อะไหล่/)) return { kind: 'lowstock' }
  // (v1.0.1097) "ลูกค้าที่ไม่ได้รับสายมีใครบ้าง" → โทรแล้วไม่รับสาย (14 วันล่าสุด) ที่ยังติดต่อไม่ได้
  if (has(s, /ไม่(?:ได้)?รับสาย|โทรไม่ติด|ติดต่อไม่ได้|ไม่รับโทรศัพท์/) && has(s, /ใคร|บ้าง|กี่|รายชื่อ|คนไหน|^ลูกค้า/) && !has(s, /สาย\s*ชาร์จ/)) return { kind: 'noanswer' }
  // (v1.0.1097) "เซลส์คนไหนมีลูกค้า hot เยอะสุด" / "ลูกค้า hot แต่ละเซลส์"
  if (has(s, /hot|ร้อน/i) && has(s, /เซลส์|เซล|พนักงานขาย|แต่ละคน|รายคน|ใครมี|ของทีม|ในทีม|ทีม(?:ฉัน|ผม|เรา)/) && (has(s, /เยอะ|มากสุด|มากที่สุด|กี่คน|แต่ละ|อันดับ|รายคน|แยก/) || has(s, /(?:ของ|ใน)\s*ทีม|ทีม\s*(?:ฉัน|ผม|เรา)/))) return { kind: 'hotbyseller' }
  // (v1.0.1097) "รถคันไหนยังไม่ได้ทำ PDI" / "PDI ค้างกี่คัน"
  if (has(s, /pdi|ตรวจ(?:สภาพ)?รถก่อนส่งมอบ|ตรวจรถใหม่/i) && !has(s, /^(?:สร้าง|เพิ่ม|บันทึก)/)) return { kind: 'pdi' }
  // (v1.0.1096) "ลูกค้าคนไหนคุยนานแล้วยังไม่ปิด" → ลูกค้าที่ยังไม่จอง เรียงจากคุยนานสุด
  // (v1.0.1108) "ลูกค้าหายไปนานที่สุด" / "ใครเงียบหายไปนาน"
  // (v1.0.1122) "ไม่ได้คุยนานเกิน 2 สัปดาห์" = เงียบ (นับจากติดต่อล่าสุด) ไม่ใช่อายุลูกค้า · อ่านจำนวนวัน/สัปดาห์/เดือน
  const spanDays = (m => m ? +m[1] * (/สัปดาห์|อาทิตย์/.test(m[2]) ? 7 : /เดือน/.test(m[2]) ? 30 : 1) : null)(s.match(/(\d{1,3})\s*(วัน|สัปดาห์|อาทิตย์|เดือน)/))
  if (has(s, /หายไป(?:นาน)?|หายเงียบ|เงียบหาย|เงียบนาน|เงียบไป(?:นาน)?|ไม่ได้\s*(?:คุย|ติดต่อ|โทร\s*(?:ตาม|หา)?|ตาม|ทัก)(?:กัน)?\s*(?:นาน|เกิน|มา\s*\d)/) && has(s, /ลูกค้า|ใคร|คนไหน/) && !has(s, /^(?:นัด|บันทึก)/)) return { kind: 'stale', silent: true, min: spanDays || 14 }
  // (v1.0.1604) "ลีดค้างนานสุด" / "ลีดที่ค้างเกิน 30 วัน" / "ลีดเก่าที่ยังไม่ปิด" / "ลูกค้าที่ยังไม่ปิดการขาย" → ลูกค้าที่คุยนานยังไม่จอง
  if ((has(s, /^ลีด\s*(?:ที่)?\s*(?:ค้าง|เก่า)|^ลีด.{0,8}ยังไม่(?:ได้)?\s*(?:ปิด|จอง)/) || /^ลูกค้า\s*(?:ที่)?\s*ยังไม่(?:ได้)?\s*ปิด\s*(?:การ)?\s*ขาย$/.test(s)) && !has(s, /โทร|ทัก|ผู้ดูแล|มอบ|ใบจอง|ไฟแนนซ์|ส่งมอบ|วันนี้|เมื่อวาน/)) return { kind: 'stale', ...(spanDays ? { min: spanDays } : {}) }
  if (has(s, /คุยนาน|ตามนาน|ค้างนาน|นานแล้ว|ยืดเยื้อ|ลากยาว/) && has(s, /ยังไม่(?:ได้)?\s*(?:ปิด|จอง|ซื้อ|ตัดสินใจ)|ไม่ปิด|ไม่จอง/) && !has(s, /ใบจอง|ไฟแนนซ์|ส่งมอบ/)) return { kind: 'stale', ...(spanDays ? { min: spanDays } : {}) }
  // (v1.0.1096) "ใครมีรถเก่ามาเทิร์น" / "รถเทิร์นค้างประเมินกี่คัน"
  if (!parseTradeInPrice(s) && !parseTradeInResult(s) && has(s, /เทิร์น|trade\s*-?\s*in|รถเก่า\s*(?:มา|จะ|อยาก|ต้องการ)?\s*(?:แลก|เทิร์น|ขาย)/i) && !has(s, /ราคา|ประเมินราคา(?!.*(?:กี่|ใคร|ไหน))|เท่าไหร่|ได้กี่บาท/)) return { kind: 'tradein', ...(/เดือนนี้/.test(s) ? { month: true } : {}) }
  // (v1.0.1096) "อัตราปิดการขายเดือนนี้" / "ปิดการขายเฉลี่ยกี่วัน"
  if (!/ใบ\s?เสนอ/.test(s) && has(s, /กว่าจะ(?:ปิด(?:การขาย|ได้)?|จอง|ขายได้).{0,10}(?:กี่|นาน)|อัตรา(?:การ)?(?:ปิด|จอง|ขาย)|conversion|close\s*rate|ปิด(?:การขาย)?\s*(?:เดือนนี้|เดือนก่อน|เดือนที่แล้ว)?\s*(?:ได้)?\s*(?:เฉลี่ย|กี่\s*%|กี่\s*เปอร์เซ็นต์)|เฉลี่ย(?:กี่วัน|.*วันปิด)|กี่วัน(?:ถึง|กว่าจะ)(?:ปิด|จอง)/i)) return { kind: 'closerate', prev: /เดือนก่อน|เดือนที่แล้ว/.test(s), ...(has(s, /แต่ละคน|รายคน|รายเซลส์|เซลส์|ใคร|คนไหน/) ? { bySeller: true } : {}) }
  // (v1.0.1493) "เซลส์คนไหนปิดเร็วสุด" / "ใครปิดการขายเก่งสุด" → อัตราปิด/ระยะเวลาปิด รายเซลส์
  if (has(s, /เซลส์|ใคร|คนไหน/) && has(s, /ปิด\s*(?:การขาย|ดีล|ลูกค้า)?\s*(?:ได้)?\s*(?:เร็ว|ไว|เก่ง|ดี)\s*(?:สุด|ที่สุด)/) && !has(s, /ลูกค้า\s*(?:คน)?ไหน|รุ่น|ช่องทาง/)) return { kind: 'closerate', bySeller: true, ...(has(s, /เร็ว|ไว/) ? { fast: true } : {}), prev: /เดือนก่อน|เดือนที่แล้ว/.test(s) }
  // (v1.0.1095) "ลูกค้าคนไหนยังไม่ได้ทำใบเสนอราคา"
  if (has(s, /ใบเสนอ|quotation/i) && has(s, /ยังไม่(?:ได้|มี)?\s*(?:ทำ|ออก|มี|ให้|ส่ง|รับ)|ยังไม่ได้\s*ใบเสนอ|ต้อง\s*(?:ส่ง|ออก|ทำ)\s*ใบเสนอ|ไม่มีใบเสนอ|ไม่เคย(?:ได้)?(?:ทำ|ออก)?\s*ใบเสนอ/) && has(s, /ลูกค้า|ใคร|คนไหน|รายชื่อ/)) return { kind: 'noquote', ...(/hot|ฮอต|ร้อน/i.test(s) ? { hot: true } : {}) }
  // (v1.0.1095) "ใครจองรุ่น S05 บ้าง" / "เดือนนี้จอง AION V กี่ใบ"
  if (has(s, /จอง/) && has(s, /ใคร|กี่|บ้าง|รายชื่อ|คนไหน/) && !has(s, /ถอน|ยกเลิก|ยังไม่/)) {
    const m = s.replace(/\b(?:hot|warm|cold|line|walk\s*-?\s*in|vin|facebook|fb|tiktok|ig|instagram|lead|lami|ai|vip|ok)\b/gi, ' ').match(/[A-Za-z][A-Za-z0-9\-]*(?:\s+[A-Za-z0-9][A-Za-z0-9\-]*)*/)
    if (m && m[0].replace(/\W/g, '').length >= 2) return { kind: 'bookmodel', model: m[0].trim(), ...((c => c ? { color: c } : {})(s.match(/สี\s*(น้ำเงิน|ขาว|ดำ|เทา|เงิน|แดง|เขียว|ฟ้า|ส้ม|ครีม|น้ำตาล|ทอง|ม่วง|ชมพู|เหลือง)/)?.[1])), period: /เดือนนี้/.test(s) ? 'month' : /ปีนี้/.test(s) ? 'year' : 'all' }
  }
  // (v1.0.1095) "ลูกค้าคนไหนยังไม่ได้ทดลองขับ" → ลูกค้าที่กำลังคุย (ยังไม่จอง) ที่ไม่มีประวัติทดลองขับเลย
  if (has(s, /ยังไม่(?:ได้|เคย)?\s*(?:นัด\s*)?(?:ทดลอง|ลอง)\s*ขับ|ไม่เคย(?:ทดลอง|ลอง)\s*ขับ|ไม่ได้(?:ทดลอง|ลอง)\s*ขับ/) && !has(s, /^(?:นัด|บันทึก)/)) return { kind: 'notd', ...(/\bhot\b|ฮอต/i.test(s) ? { temp: 'hot' } : /\bwarm\b/i.test(s) ? { temp: 'warm' } : {}), ...((m => m ? { model: m[1] } : {})(s.match(/สนใจ\s*(?:รุ่น)?\s*([A-Za-z0-9][A-Za-z0-9 .\-]{0,20}?)\s*(?:แต่|ที่|และ|ยัง|$)/))) }
  // (v1.0.1090) "ลูกค้าที่ทดลองขับแล้วยังไม่จอง" → รายชื่อที่ควรตามต่อ (ไม่ใช่นัดวันนี้)
  if (has(s, /ทดลองขับ|ลองขับ|test\s*drive|เทสไดร(?:ฟ|ว)์?/i) && has(s, /ยังไม่(?:ได้)?(?:จอง|ซื้อ|ปิด)|ไม่จอง|ไม่ซื้อ|แล้วไม่/)) return { kind: 'tdnobook', range: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : /3 เดือน|90 วัน/.test(s) ? 90 : 30 }
  // (v1.0.1117) "เดือนนี้มีเทสไดรฟ์กี่ครั้ง" → สรุปทั้งเดือน · "สัปดาห์นี้" → นัด 7 วันข้างหน้า
  if (has(s, /ทดลองขับ|ลองขับ|test\s*drive|เทสไดร(?:ฟ|ว)์?/i) && !(has(s, /แล้ว(?:หรือ)?ยัง|รึยัง|หรือยัง|เคย/) && !has(s, /ใคร|กี่|บ้าง|มีใคร/))) {
    { const mm = s.match(/(?:^|[\sก-๙])([A-Za-z][A-Za-z0-9-]{1,12}(?:\s?\d{1,3})?)(?=$|[\sก-๙])/) // (v1.0.3170) "ลูกค้าที่ลองขับ SEAL" → 90 วันของรุ่นนั้น
      if (mm && !/^(?:test|drive|td|ot|hot|warm|cold|line)$/i.test(mm[1].trim()) && !/วันนี้|พรุ่งนี้|เมื่อวาน|สัปดาห์|อาทิตย์|เดือน|วัน(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)/.test(s)) return { kind: 'testdrive', day: 'model', model: mm[1].trim() } }
    return weekdayOf(s) >= 0 && !/พรุ่งนี้|วันนี้/.test(s) ? { kind: 'testdrive', day: 'wd', wd: weekdayOf(s), next: /หน้า/.test(s) } : { kind: 'testdrive', day: /เดือนนี้/.test(s) ? 'month' : /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์หน้า|อาทิตย์หน้า/.test(s) ? 'nextweek' : /สัปดาห์|อาทิตย์|7\s*วัน/.test(s) ? 'week' : day }
  }
  // (v1.0.1091) "ลูกค้ามาโชว์รูมเดือนนี้กี่คน" → นับ walk-in ตามช่วง (นัดโชว์รูมดูได้ทีละวัน)
  if (has(s, /โชว์รูม|showroom/i) && has(s, /เดือน|สัปดาห์|อาทิตย์|7 วัน/) && !has(s, /นัด/)) return { kind: 'walkin', day: /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 'week' : 'month' }
  if ((has(s, /โชว์รูม|showroom/i) && has(s, /นัด|เข้า|มา/)) || has(s, /นัด\s*(?:มา)?\s*ดูรถ|มาดูรถ/)) return weekdayOf(s) >= 0 && !/พรุ่งนี้|วันนี้/.test(s) ? { kind: 'showroom', day: 'wd', wd: weekdayOf(s), next: /หน้า/.test(s) } : { kind: 'showroom', day: /สัปดาห์|อาทิตย์|7\s*วัน/.test(s) ? 'week' : day }
  // (v1.0.1121) แชต Facebook/IG ไม่ได้เก็บในระบบ (ดึงสดในหน้าช่องทางโซเชียล) → บอกตรง ๆ แทนการตอบเป็น LINE
  if (has(s, /เฟซ|เฟส|facebook|\bfb\b|messenger|เมสเซนเจอร์|ไอจี|instagram|\big\b|inbox/i) && has(s, /แชท|แชต|ทัก|ข้อความ|inbox|ตอบ/i) && has(s, /รอ|ยังไม่(?:ได้)?ตอบ|ค้าง|ใคร|ไหม|มั้ย|กี่/) && !has(s, /ลูกค้าใหม่|ลีด|ค่าโฆษณา|ยอดขาย/)) return { kind: 'metachat' }
  if (has(s, /ส่ง\s*ข้อความ\s*(?:มา|เข้ามา)|ข้อความ\s*(?:เข้า|ค้าง)/) && has(s, /ยังไม่(?:ได้)?\s*ตอบ|รอ\s*(?:การ)?\s*ตอบ|ค้าง/) && has(s, /ใคร|คนไหน|กี่|ไหม|มั้ย|บ้าง|มี/) && !/^จด\s/.test(s)) return { kind: 'line' } // (v1.0.3117) "ลูกค้าคนไหนส่งข้อความมายังไม่ตอบ"
  if (has(s, /line|(?<!ออน)ไลน์|แชท|แชต|ทัก/i) && (has(s, /รอ|ยังไม่ตอบ|ค้าง|ตอบ/) || (has(s, /ลูกค้า|ใคร|คน/) && has(s, /วันนี้|ทัก\s*(?:line|ไลน์|แชท)?\s*(?:มา|เข้า)|เข้ามา/i))) && !noReplyName(s) && !/^จด\s/.test(s)) return { kind: 'line' }
  if ((has(s, /ร้องเรียน|complain/i) || (has(s, /ลูกค้า/) && has(s, /บ่น|ไม่พอใจ|ตำหนิ/) && !has(s, /คะแนน|csat/i)))) return { kind: 'complaint' }
  if (has(s, /วันเกิด|เกิดวันนี้|เกิดเดือนนี้|ครบรอบ|(?:รับรถ|ซื้อ(?:รถ)?|ออกรถ)\s*(?:มา|ไป)?\s*(?:แล้ว)?\s*ครบ\s*\d*\s*ปี|ลูกค้า\s*(?:ที่)?\s*ครบ\s*\d*\s*ปี\s*(?:หลัง)?\s*(?:ซื้อ|รับรถ|ออกรถ)/)) return { kind: 'anniv', ...(/เดือนหน้า/.test(s) ? { nextMonth: true } : {}), ...(/พรุ่งนี้|มะรืน/.test(s) ? { plus: /มะรืน/.test(s) ? 2 : 1 } : {}), range: /เดือน/.test(s) ? 30 : /สัปดาห์|อาทิตย์|7 วัน/.test(s) ? 7 : /ครบ\s*\d*\s*ปี/.test(s) && !/วันนี้/.test(s) ? 30 : 0 }
  if (/ลีด|ลูกค้าใหม่|lead/i.test(s) && /เดือนนี้/.test(s) && /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s) && /เทียบ|กว่า|ต่าง|เพิ่มขึ้น|ลดลง/.test(s)) return { kind: 'newcust', period: 'month', compare: true } // (v1.0.3164)
  if (has(s, /(?:^|\s)(?:ลีด|lead)\s*(?=เดือน|สัปดาห์|อาทิตย์|เมื่อวาน|วันนี้|ปีนี้)|(ลูกค้า|ลีด|lead)\s*(?:ใหม่|เข้า|ที่เข้า(?:มา)?(?=\s*(?:เมื่อ|วันนี้|เดือน|สัปดาห์|อาทิตย์))|(?:ที่)?(?:มา)?จาก|(?:ที่)?เพิ่ง(?:เพิ่ม|เข้า|ลง)|ที่(?:ถูก)?เพิ่ม\s*(?:เข้า)?(?:มา)?)|ได้\s*(?:ลูกค้า|ลีด|lead)|(?:ลูกค้า|ลีด).{0,10}เพิ่ง\s*(?:ได้|เข้า|เพิ่ม)/i) && has(s, /เดือน|สัปดาห์|อาทิตย์|กี่คน|กี่ราย|วันนี้|เมื่อวาน|ไหม|มั้ย|บ้าง|ปีนี้/) && !(has(s, /วันนี้/) && has(s, /มีใคร|ใครบ้าง|รายชื่อ/))) return { kind: 'newcust', ...(sourceOf(s) ? { source: sourceOf(s) } : {}), ...(NOFOLLOW.test(s) ? { nofollow: true } : {}), period: /ปีนี้/.test(s) ? 'year' : /เมื่อวาน/.test(s) ? 'yesterday' : /วันนี้/.test(s) ? 'today' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /เดือนก่อน|เดือนที่แล้ว/.test(s) ? 'prevmonth' : 'month' }
  return null
}

export function addDaysIso(iso, n) { return addDays(iso, n) }
function addDays(iso, n) {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * 86400000)
  return d.toISOString().slice(0, 10)
}
const ymd = v => {
  if (!v) return ''
  if (typeof v === 'string') return v.slice(0, 10)
  const ms = typeof v.toMillis === 'function' ? v.toMillis() : v.seconds ? v.seconds * 1000 : v instanceof Date ? v.getTime() : NaN
  return Number.isFinite(ms) ? new Date(ms + 7 * 3600e3).toISOString().slice(0, 10) : ''
}
const alive = rows => (rows || []).filter(r => r && !r.deleted)
const MAX = 8

// (v1.0.1395) คำถามสถานะใบจอง — status = สถานะเดียว · group = ทั้งหมวด · ไม่มีทั้งคู่ = สรุปทุกหมวด
const SB_STATUS_WORDS = [
  [/ตัดตัวเลข(?:แล้ว)?\s*รอ\s*ส่ง/, 'ตัดตัวเลขรอส่งมอบ'], [/ได้รถ(?:แล้ว)?\s*รอ\s*(?:สั่ง)?\s*แต่ง|รอ(?:สั่ง)?แต่ง|รอติด(?:ตั้ง)?อุปกรณ์/, 'ได้รถแล้วรอสั่งแต่ง'],
  [/ซื้อสด\s*รอ\s*เบิก/, 'ซื้อสดรอเบิกรถ'], [/ผ่าน\s*ไฟแนนซ์\s*รอ\s*เบิก/, 'ผ่านไฟแนนซ์รอเบิก'], [/ผ่าน\s*ไฟแนนซ์\s*รอ\s*จอง/, 'ผ่านไฟแนนซ์รอจอง'],
  [/จัด\s*ไฟแนนซ์\s*ก่อน\s*จอง/, 'จัดไฟแนนซ์ก่อนจอง'], [/ยอดจองคงค้าง/, 'ยอดจองคงค้าง'],
]
export const isDealRiskAsk = q => { const z = String(q || '').replace(/\s+/g, '')
  return z.length <= 45 && !/ถอน|ยกเลิก|เป้า/.test(z) && /(?:ดีล|ลูกค้า|ใบจอง|เคส|ใคร|คนไหน).{0,12}(?:เสี่ยง(?:จะ)?|กำลัง(?:จะ)?|ใกล้(?:จะ)?|น่าจะ|จะ)หลุด/.test(z) }
function sboardSpec(s) {
  const ask = /กี่|เท่าไ|ใคร|บ้าง|มีอะไร|สรุป|ตอนนี้|ไหน|ไหม|มั้ย|รายชื่อ/.test(s)
  if (!ask || /^(?:เปลี่ยน|ตั้ง|แก้|ใส่)/.test(s)) return null
  const hit = SB_STATUS_WORDS.find(([re]) => re.test(s))
  if (hit) return { kind: 'sboard', status: hit[1] }
  if (/รอ\s*เบิก(?:รถ)?/.test(s) && !/อะไหล่|เงิน|ค่า/.test(s)) return { kind: 'sboard', group: 'release' }
  if (/^รอ\s*ส่งมอบ|(?:ใบจอง|ลูกค้า|รถ)\s*(?:ที่)?\s*รอ\s*ส่งมอบ|รอ\s*ส่งมอบ\s*(?:กี่|เท่าไ|มี)/.test(s) && !/นัด|วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์|เลย/.test(s)) return { kind: 'sboard', status: 'รอส่งมอบ' }
  if (/ใบจอง\s*(?:ที่)?\s*(?:ยัง)?\s*ค้าง|ยอดจอง\s*ค้าง|สถานะ\s*ใบจอง|ใบจอง\s*แต่ละสถานะ/.test(s)) return { kind: 'sboard' }
  return null
}
export function sboardAnswer(bookings, { today, status = '', group = '', mine = () => true } = {}) {
  const rows = alive(bookings).filter(b => mine(b))
  const sb = statusBoard(rows, [], { today, scope: 'open' })
  const ageOf = b => { const t = Date.parse(String(b.bookingDate || '').slice(0, 10)), n = Date.parse(today); return Number.isFinite(t) && Number.isFinite(n) ? Math.max(0, Math.round((n - t) / 86400000)) : null }
  const line = b => { const a = ageOf(b); return `• ${String(b.custName || '').trim() || 'ลูกค้า'} — ${carOf(b) || b.model || 'รถ'}${b.bookingDate ? ` (จอง ${dmy(b.bookingDate)}${a != null ? ` · ${a} วัน` : ''})` : ''}${b.salesName ? ` · ${b.salesName}` : ''}` }
  const byOld = (a, b) => String(a.bookingDate || '9').localeCompare(String(b.bookingDate || '9'))
  const list = rs => [...rs.slice().sort(byOld).slice(0, MAX).map(line), ...(rs.length > MAX ? [`…และอีก ${rs.length - MAX} ใบ`] : [])]
  const age = i => i.avgAge != null ? ` · ค้างเฉลี่ย ${i.avgAge} วัน` : ''
  if (status) {
    const it = sb.groups.flatMap(g => g.items).find(i => i.status === status)
    if (!it || !it.count) return { n: 0, text: `✅ ตอนนี้ไม่มีใบจองสถานะ "${status}"` }
    return { n: it.count, text: [`📋 ${status}: ${it.count} ใบ${age(it)}`, ...list(it.rows)].join('\n') }
  }
  if (group) {
    const g = sb.groups.find(x => x.key === group)
    if (!g || !g.count) return { n: 0, text: `✅ ตอนนี้ไม่มีใบจองในหมวด "${(STATUS_GROUPS.find(x => x.key === group) || {}).label || group}"` }
    return { n: g.count, text: [`${g.icon} ${g.label}: ${g.count} ใบ`, ...g.items.filter(i => i.count).map(i => `  ${i.status} ${i.count}${age(i)}`), ...list(g.items.flatMap(i => i.rows))].join('\n') }
  }
  if (!sb.summary.pending) return { n: 0, text: '✅ ตอนนี้ไม่มีใบจองค้าง' }
  return { n: sb.summary.pending, text: [`🗂 ใบจองที่ค้างตอนนี้ ${sb.summary.pending} ใบ`,
    ...(sb.summary.pendingValue > 0 ? [`💰 มูลค่ารถรวม ฿${Math.round(sb.summary.pendingValue).toLocaleString('en-US')}${rows.some(b => !(Number(b.price) > 0) && (isOpenBooking(b) || b.status === 'ตัดตัวเลขรอส่งมอบ')) ? ' (ไม่รวมใบที่ยังไม่กรอกราคา)' : ''}`] : []),
    ...sb.groups.filter(g => g.count).flatMap(g => [`${g.icon} ${g.label} ${g.count}`, ...g.items.filter(i => i.count).map(i => `  • ${i.status} ${i.count}${age(i)}`)]),
    '💡 ถามเจาะได้ เช่น "รอเบิกรถมีใครบ้าง" · "ได้รถแล้วรอสั่งแต่งกี่คัน"'].join('\n') }
}
const more = (n) => n > MAX ? [`…และอีก ${n - MAX} ราย`] : []
const nm = c => String(c?.name || [c?.firstName, c?.lastName].filter(Boolean).join(' ') || c?.customerName || c?.custName || 'ลูกค้า').trim()
const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์']
function weekdayOf(s) { const m = String(s || '').match(/วัน\s*(จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)|(?<!วัน)(จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)\s*(?:นี้|หน้า)/); return m ? WEEKDAYS.findIndex(w => (m[1] || m[2]).startsWith(w)) : -1 }
// (v1.0.3203) "วันที่ 02/01/2570" (เดิม "วันที่ (02/01/2570)")
const dayLabel = (day, wd, date) => day === 'dom' ? `วันที่ ${dmy(date)}` : `${dayWord(day, wd)} (${dmy(date)})`
const dayWord = (day, wd) => day === 'dom' ? 'วันที่' : day === 'yesterday' ? 'เมื่อวาน' : day === 'tomorrow' ? 'พรุ่งนี้' : day === 'wd' ? `วัน${WEEKDAYS[wd] || ''}` : 'วันนี้'
// (v1.0.1484) วันที่ของนัดที่ถาม: วันนี้ / พรุ่งนี้ / วัน X ที่จะถึง (รวมวันนี้ · "หน้า" = ถัดไปอีกสัปดาห์)
export function apptDate(today, { day = 'today', wd = -1, next = false, dom = 0, mon = 0 } = {}) {
  if (day === 'yesterday') return addDays(today, -1) // (v1.0.3207)
  if (day === 'tomorrow') return addDays(today, 1)
  // (v1.0.3191) "วันที่ 30" / "วันที่ 2/1" → วันนั้นที่จะถึง (ผ่านไปแล้ว = เดือน/ปีถัดไป)
  if (day === 'dom' && dom >= 1 && dom <= 31) {
    let y = +today.slice(0, 4), m = mon || +today.slice(5, 7)
    let d = `${y}-${String(m).padStart(2, '0')}-${String(dom).padStart(2, '0')}`
    if (d < today) { if (mon) y++; else if (++m > 12) { m = 1; y++ } ; d = `${y}-${String(m).padStart(2, '0')}-${String(dom).padStart(2, '0')}` }
    return d
  }
  if (day !== 'wd' || wd < 0) return today
  const cur = new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay()
  return addDays(today, ((wd - cur + 7) % 7) + (next ? 7 : 0))
}

export function testDriveAnswer(rows, { today, day = 'today', wd = -1, next = false, model = '', dom = 0, mon = 0 }) {
  // (v1.0.1603) "ลูกค้าทดลองขับเมื่อวาน" → ทุกนัดของเมื่อวาน พร้อมผล (ขับแล้ว/ไม่มา)
  if (day === 'yesterday') {
    const y = addDays(today, -1)
    const yl = alive(rows).filter(t => ymd(t.date) === y && !['cancelled', 'canceled'].includes(t.status)).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
    if (!yl.length) return { n: 0, text: `🚗 เมื่อวาน (${dmy(y)}) ไม่มีการทดลองขับ` }
    const st = t => ['completed', 'done'].includes(t.status) ? '✅ ขับแล้ว' : ['no_show', 'noshow'].includes(t.status) ? '❌ ไม่มา' : '⏳ ยังไม่ปิดนัด'
    return { n: yl.length, text: [`🚗 ทดลองขับเมื่อวาน ${dmy(y)} — ${yl.length} ราย`, ...yl.slice(0, MAX).map(t => `• ${t.time ? String(t.time).slice(0, 5) + ' ' : ''}${nm(t)}${t.model ? ' · ' + t.model : ''} — ${st(t)}`)].join('\n') }
  }
  if (day === 'month') {
    const from = today.slice(0, 8) + '01'
    const ml = alive(rows).filter(t => ymd(t.date) >= from && ymd(t.date) <= today && !['cancelled', 'canceled'].includes(t.status))
    if (!ml.length) return { n: 0, text: `🚗 เดือนนี้ (${dmy(from)}–${dmy(today)}) ยังไม่มีการทดลองขับ` }
    const done = ml.filter(t => ['completed', 'done'].includes(t.status)).length, miss = ml.filter(t => ['no_show', 'noshow'].includes(t.status)).length
    const byModel = {}; ml.forEach(t => { const m = String(t.model || '').trim(); if (m) byModel[m] = (byModel[m] || 0) + 1 })
    const top = Object.entries(byModel).sort((a, b) => b[1] - a[1]).slice(0, 3)
    return { n: ml.length, text: [`🚗 ทดลองขับเดือนนี้ ${ml.length} ครั้ง (${dmy(from)}–${dmy(today)})`,
      `✅ ขับแล้ว ${done}${miss ? ` · ❌ ไม่มา ${miss}` : ''} · ⏳ รอ/อื่นๆ ${ml.length - done - miss}`,
      ...(top.length ? ['🚘 รุ่นที่ขับมากสุด: ' + top.map(([m, n]) => `${m} ${n}`).join(' · ')] : [])].join('\n') }
  }
  if (day === 'week' || day === 'nextweek') { // (v1.0.3217) + สัปดาห์หน้า (จันทร์–อาทิตย์)
    const dw = new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay()
    const from = day === 'nextweek' ? addDays(today, ((8 - dw) % 7) || 7) : today, to = addDays(from, 6)
    const lb = day === 'nextweek' ? 'สัปดาห์หน้า' : '7 วันนี้'
    const wl = alive(rows).filter(t => ymd(t.date) >= from && ymd(t.date) <= to && ['scheduled', 'confirmed', 'in_progress', ''].includes(t.status || ''))
      .sort((a, b) => (ymd(a.date) + (a.time || '')).localeCompare(ymd(b.date) + (b.time || '')))
    if (!wl.length) return { n: 0, text: `🚗 ${lb} (${dmy(from)}–${dmy(to)}) ไม่มีนัดทดลองขับ` }
    return { n: wl.length, text: [`🚗 นัดทดลองขับ${lb} (${dmy(from)}–${dmy(to)}) — ${wl.length} ราย`, ...wl.slice(0, MAX).map(t => `• ${dmy(ymd(t.date)).slice(0, 5)} ${t.time ? String(t.time).slice(0, 5) + ' ' : ''}${nm(t)}${t.model ? ' · ' + t.model : ''}`), ...more(wl.length)].join('\n') }
  }
  if (day === 'model' && model) { // (v1.0.3170) ทดลองขับรุ่นนี้ 90 วันล่าสุด + นัดที่จะถึง
    const key = String(model).toLowerCase().replace(/\s+/g, ''), from = addDays(today, -90)
    const ml = alive(rows).filter(t => ymd(t.date) >= from && String(t.model || '').toLowerCase().replace(/\s+/g, '').includes(key) && !['cancelled', 'canceled'].includes(t.status))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    if (!ml.length) return { n: 0, text: `🚗 90 วันล่าสุดยังไม่มีลูกค้าทดลองขับ ${model}` }
    const st = t => ['completed', 'done'].includes(t.status) ? '✅' : ['no_show', 'noshow'].includes(t.status) ? '❌ ไม่มา' : ymd(t.date) >= today ? '📅 นัดไว้' : '⏳'
    return { n: ml.length, text: [`🚗 ทดลองขับ ${model} 90 วันล่าสุด — ${ml.length} ราย`, ...ml.slice(0, MAX).map(t => `• ${dmy(ymd(t.date)).slice(0, 5)} ${nm(t)} · ${st(t)}${t.staff ? ' · 👤 ' + t.staff : ''}`), ...more(ml.length)].join('\n') }
  }
  const date = apptDate(today, { day, wd, next, dom, mon })
  const list = alive(rows).filter(t => ymd(t.date) === date && ['scheduled', 'confirmed', 'in_progress', ''].includes(t.status || ''))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  if (!list.length) return { text: `🚗 ${dayLabel(day, wd, date)} ไม่มีนัดทดลองขับ`, n: 0 }
  return { n: list.length, text: [`🚗 นัดทดลองขับ${dayWord(day, wd)} ${dmy(date)} — ${list.length} ราย`, ...list.slice(0, MAX).map(t => `• ${t.time ? t.time.slice(0, 5) + ' ' : ''}${nm(t)}${t.model ? ' · ' + t.model : ''}${t.staff ? ' · 👤 ' + t.staff : ''}`), ...more(list.length)].join('\n') }
}

export function showroomAnswer(rows, { today, day = 'today', wd = -1, next = false, dom = 0, mon = 0 }) {
  if (day === 'week') {
    const to = addDays(today, 6)
    const wl = alive(rows).filter(a => ymd(a.date) >= today && ymd(a.date) <= to && ['scheduled', 'confirmed', ''].includes(a.status || ''))
      .sort((a, b) => (ymd(a.date) + (a.time || '')).localeCompare(ymd(b.date) + (b.time || '')))
    if (!wl.length) return { n: 0, text: `🏬 7 วันนี้ (${dmy(today)}–${dmy(to)}) ไม่มีนัดลูกค้าเข้าโชว์รูม` }
    return { n: wl.length, text: [`🏬 นัดเข้าโชว์รูม 7 วันนี้ — ${wl.length} ราย`, ...wl.slice(0, MAX).map(a => `• ${dmy(ymd(a.date)).slice(0, 5)} ${a.time ? String(a.time).slice(0, 5) + ' ' : ''}${nm(a)}${a.model ? ' · ' + a.model : ''}`), ...more(wl.length)].join('\n') }
  }
  const date = apptDate(today, { day, wd, next, dom, mon })
  const list = alive(rows).filter(a => ymd(a.date) === date && ['scheduled', 'confirmed', ''].includes(a.status || ''))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  if (!list.length) return { text: `🏬 ${dayLabel(day, wd, date)} ไม่มีนัดลูกค้าเข้าโชว์รูม`, n: 0 }
  return { n: list.length, text: [`🏬 นัดเข้าโชว์รูม${dayWord(day, wd)} ${dmy(date)} — ${list.length} ราย`, ...list.slice(0, MAX).map(a => `• ${a.time ? a.time.slice(0, 5) + ' ' : ''}${nm(a)}${a.purpose ? ' · ' + a.purpose : ''}${a.salesperson ? ' · 👤 ' + a.salesperson : ''}`), ...more(list.length)].join('\n') }
}

// ห้องแชต LINE ที่ลูกค้าทักมาล่าสุดและยังไม่มีใครอ่าน/ตอบ (เงื่อนไขเดียวกับหน้างานวันนี้)
export function lineWaitingAnswer(threads, customers) {
  const byLine = new Map(alive(customers).filter(c => c.lineUserId).map(c => [c.lineUserId, c]))
  const list = alive(threads).filter(t => t.platform === 'line' && t.unread && t.lastDirection === 'in')
    .map(t => ({ t, c: byLine.get(t.userId) }))
    .filter(({ c }) => !c || !c.isLost)
  if (!list.length) return { text: '💬 ไม่มีลูกค้าทัก LINE ค้างตอบ 👍', n: 0 }
  return { n: list.length, text: [`💬 ลูกค้าทัก LINE รอตอบ ${list.length} ราย`, ...list.slice(0, MAX).map(({ t, c }) => `• ${c ? nm(c) : (t.displayName || t.name || 'ลูกค้า (ยังไม่จับคู่)')}${t.lastText ? ': "' + String(t.lastText).slice(0, 40) + '"' : ''}${c?.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(list.length)].join('\n') }
}

const OPEN_COMPLAINT = ['open', 'investigating', 'escalated']
export function complaintAnswer(rows, { today }) {
  const list = alive(rows).filter(c => OPEN_COMPLAINT.includes(c.status || 'open'))
    .sort((a, b) => (a.priority === 'critical' ? 0 : 1) - (b.priority === 'critical' ? 0 : 1) || String(a.openDate || '').localeCompare(String(b.openDate || '')))
  if (!list.length) return { text: '✅ ไม่มีเรื่องร้องเรียนค้าง', n: 0 }
  const age = c => { const d = ymd(c.openDate || c.createdAt); if (!d) return ''; const n = Math.round((Date.parse(today) - Date.parse(d)) / 86400000); return n > 0 ? ` · ค้าง ${n} วัน` : ' · วันนี้' }
  const noOwner = list.filter(c => !String(c.assignedTo || '').trim()).length
  return { n: list.length, text: [`⚠️ เรื่องร้องเรียนค้าง ${list.length} เรื่อง${noOwner ? ` (ยังไม่มีผู้รับผิดชอบ ${noOwner})` : ''}`, ...list.slice(0, MAX).map(c => `• ${c.priority === 'critical' ? '🔴 ' : ''}${nm(c)} — ${c.subject || 'ไม่ระบุหัวข้อ'}${c.status === 'escalated' ? ' · Escalate' : ''}${age(c)}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(list.length)].join('\n') }
}

// ลูกค้าใหม่ในช่วงเวลา แยกตามที่มา · ไม่นับลูกค้าที่ลบแล้ว
// (v1.0.1090) ทดลองขับแล้ว (ช่วง N วันล่าสุด) แต่ยังไม่มีใบจอง → รายชื่อที่ควรโทรตาม
// เทียบใบจองด้วยเบอร์ (ตัวเลขล้วน) หรือชื่อ · ไม่นับนัดที่ยกเลิก/ไม่มา และผล "ไม่สนใจ" ไว้ท้ายสุด
const TD_RES = { interested: '🔥 สนใจมาก', maybe: '🤔 อาจจะ', notinterested: '😐 ไม่สนใจ' }
const phoneK = v => { const d = String(v || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
const nameK = v => String(v || '').replace(/\s+/g, '').toLowerCase()
export function tdNoBookAnswer(drives, bookings, { today, range = 30, customers = [] }) {
  const from = addDays(today, -range)
  const bkPhone = new Set(), bkName = new Set(), bkCust = new Set()
  alive(bookings).forEach(b => { if (/ถอน|ยกเลิก/.test(b.status || '')) return; const p = phoneK(b.phone); if (p.length >= 9) bkPhone.add(p); const n = nameK(b.custName || b.customerName); if (n) bkName.add(n); if (b.customerId) bkCust.add(b.customerId) })
  // (v1.0.1653) ลูกค้าในหน้าลูกค้าที่ผูกใบจองแล้ว/สถานะจอง-ส่งมอบ = จองแล้ว (ชื่อในใบจอง Sheet มักไม่ตรงกับชื่อที่นัดทดลองขับ)
  alive(customers).forEach(c => { if (!(c.bookingId || ['booked', 'booking', 'delivered'].includes(c.stage) || bkCust.has(c.id))) return; bkCust.add(c.id); const p = phoneK(c.phone); if (p.length >= 9) bkPhone.add(p); const n = nameK(c.firstName || c.name); if (n) bkName.add(n) })
  const seen = new Map()
  alive(drives).forEach(t => {
    const d = String(t.date || '').slice(0, 10)
    if (!d || d < from || d > today || ['cancelled', 'no_show', 'noshow'].includes(t.status) || t.result === 'booked') return
    const p = phoneK(t.phone), n = nameK(t.customerName)
    if ((p.length >= 9 && bkPhone.has(p)) || (n && bkName.has(n)) || (t.customerId && bkCust.has(t.customerId))) return
    const key = p.length >= 9 ? p : n
    if (!key || (seen.has(key) && seen.get(key).date >= d)) return
    seen.set(key, { ...t, date: d })
  })
  const rank = t => t.result === 'interested' ? 0 : t.result === 'maybe' ? 1 : t.result === 'notinterested' ? 3 : 2
  const list = [...seen.values()].sort((a, b) => rank(a) - rank(b) || b.date.localeCompare(a.date))
  const span = `${range} วันล่าสุด (${dmy(from)}–${dmy(today)})`
  if (!list.length) return { n: 0, text: `🚗 ลูกค้าที่ทดลองขับใน ${span} จองแล้วทุกคน หรือยังไม่มีนัดทดลองขับ` }
  return { n: list.length, text: [`🚗 ทดลองขับแล้วยังไม่จอง — ${list.length} ราย · ${span}`,
    ...list.slice(0, MAX).map(t => `• ${t.customerName || 'ลูกค้า'}${t.model ? ' · ' + t.model : ''} · ขับ ${dmy(t.date)}${TD_RES[t.result] ? ' · ' + TD_RES[t.result] : ''}${t.staff ? ' · 👤 ' + t.staff : ''}${t.phone ? ' · 📞 ' + t.phone : ''}`),
    ...more(list.length), '💡 โทรตามคนที่ "สนใจมาก" ก่อน — ยิ่งตามเร็วยิ่งปิดง่าย'].join('\n') }
}

// (v1.0.1432) ทดลองขับแล้วจองจริงกี่ % (จากใบจองของลูกค้าคนเดียวกันภายใน 45 วัน) + ต่อรุ่น + จำนวนที่ยังไม่จองให้ตาม
export function tdConvAnswer(drives, bookings, customers, { today }) {
  const r = testDriveConversion({ testDrives: drives, bookings, customers, today })
  const chase = r?.chase?.length ? `📞 ขับแล้วยังไม่จอง (2–30 วันล่าสุด) ${r.chase.length} ราย — ถาม "ลูกค้าที่ทดลองขับแล้วยังไม่จอง" ดูรายชื่อ` : null
  if (!r || r.rate == null) return { n: 0, text: [`🎯 ยังคำนวณอัตราทดลองขับแล้วจองไม่ได้ — ต้องมีการทดลองขับที่เสร็จแล้วอย่างน้อย 10 ครั้ง ที่ขับมานานกว่า 45 วัน (ภายใน 1 ปี)${r ? ` · ตอนนี้มี ${r.n} ครั้ง` : ''}`, chase].filter(Boolean).join('\n') }
  const pct = v => Math.round(v * 100) + '%'
  return { n: Math.round(r.rate * 100), text: [
    `🎯 ทดลองขับแล้วจองจริง ${pct(r.rate)} (${r.booked} จาก ${r.n} ครั้ง · นับใบจองภายใน ${r.windowDays} วันหลังขับ)`,
    ...(r.byModel.length ? ['รายรุ่น (ขับ ≥ 5 ครั้ง):', ...r.byModel.slice(0, 8).map(m => `• ${m.model} ${pct(m.rate)} (${m.booked}/${m.n})`)] : []),
    chase,
  ].filter(Boolean).join('\n') }
}

export function bookDayAnswer(bookings, { today, day = 'today', wd = -1 }) {
  const [mFrom, mTo, mLabel] = day === 'month' || day === 'prevmonth' ? monthRange(today, day === 'prevmonth') : []
  // (v1.0.3219) day 'wd' = วัน X ที่เพิ่งผ่านมา (รวมวันนี้)
  const wdDate = day === 'wd' && wd >= 0 ? addDays(today, -((new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay() - wd + 7) % 7)) : ''
  const from = mFrom || wdDate || (day === 'yesterday' ? addDays(today, -1) : day === 'week' ? addDays(today, -6) : today)
  const to = mTo || wdDate || (day === 'yesterday' ? from : today)
  const word = mLabel ? `${mLabel} (${dmy(from)}–${dmy(to)})` : wdDate ? `วัน${WEEKDAYS[wd]}${wdDate === today ? 'นี้ (วันนี้)' : 'ที่ผ่านมา'} (${dmy(wdDate)})` : day === 'yesterday' ? `เมื่อวาน (${dmy(from)})` : day === 'week' ? `ในรอบ 7 วัน (${dmy(from)}–${dmy(to)})` : `วันนี้ (${dmy(today)})`
  const rows = alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= from && d <= to })
  const live = rows.filter(b => !/ถอน|ยกเลิก/.test(b.status || ''))
  // (v1.0.3302) บอก 7 วันก่อนหน้าไว้เทียบ
  const was = day === 'week' ? alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= addDays(from, -7) && d < from && !/ถอน|ยกเลิก/.test(b.status || '') }).length : 0
  const vs = day === 'week' ? `📊 7 วันก่อนหน้า ${was} ใบ${was === live.length ? ' (เท่ากัน)' : live.length > was ? ` (เพิ่มขึ้น ${live.length - was})` : ` (ลดลง ${was - live.length})`}` : ''
  if (!rows.length) return { n: 0, text: [`📝 ยอดจอง${word}: ยังไม่มีใบจองใหม่`, vs].filter(Boolean).join('\n') }
  const by = {}
  live.forEach(b => { const k = b.salesName || 'ไม่ระบุเซลส์'; by[k] = (by[k] || 0) + 1 })
  return { n: live.length, text: [`📝 ยอดจอง${word} ${live.length} ใบ${rows.length > live.length ? ` · ถอนแล้ว ${rows.length - live.length} ใบ` : ''}`, ...(vs ? [vs] : []),
    ...live.slice(0, MAX).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}${day !== 'today' && day !== 'wd' ? ' · ' + dmy(String(b.bookingDate).slice(0, 10)) : ''}`), ...more(live.length),
    ...(Object.keys(by).length > 1 ? ['', '🏆 ' + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')] : [])].join('\n') }
}

// (v1.0.3219) วัน/ช่วงเวลาที่ลูกค้าเข้าร้านและจองเยอะ (90 วันล่าสุด) — ใช้จัดคนเข้ากะ/วางโปร
export function peakAnswer({ bookings = [], walkins = [], today, days = 90 }) {
  const from = addDays(today, -(days - 1))
  const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay()
  const bk = alive(bookings).filter(b => !CANCEL.test(b.status || '')).map(b => String(b.bookingDate || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= from && d <= today)
  const hourOf = v => { try { const ms = typeof v === 'string' ? Date.parse(v) : typeof v?.toMillis === 'function' ? v.toMillis() : v?.seconds ? v.seconds * 1000 : NaN; if (isNaN(ms)) return null; const x = new Date(ms + 7 * 36e5); return { d: x.toISOString().slice(0, 10), h: /T\d/.test(String(v)) || typeof v !== 'string' ? x.getUTCHours() : null } } catch { return null } }
  const wk = alive(walkins).map(w => hourOf(w.visitTime)).filter(x => x && x.d >= from && x.d <= today)
  if (!bk.length && !wk.length) return { n: 0, text: `📊 ${days} วันล่าสุดยังไม่มีใบจองหรือบันทึก walk-in — บันทึก walk-in ที่หน้า "Walk-in" แล้ว LAMI จะบอกวัน/ช่วงเวลาที่ลูกค้าเข้าเยอะได้` }
  const count = list => { const c = Array(7).fill(0); list.forEach(d => c[dow(d)]++); return c }
  const order = [1, 2, 3, 4, 5, 6, 0]
  const bar = (c, i, max) => `${WEEKDAYS[i]} ${c[i]}${max && c[i] === max ? ' 🔥' : ''}`
  const lines = [`📊 วันที่ลูกค้าเข้า/จองเยอะ — ${days} วันล่าสุด (${dmy(from)}–${dmy(today)})`]
  if (bk.length) { const c = count(bk), mx = Math.max(...c); lines.push(`📝 ใบจอง ${bk.length} ใบ: ` + order.map(i => bar(c, i, mx)).join(' · ')) }
  if (wk.length) {
    const c = count(wk.map(x => x.d)), mx = Math.max(...c); lines.push(`🚶 walk-in ${wk.length} คน: ` + order.map(i => bar(c, i, mx)).join(' · '))
    const hrs = wk.map(x => x.h).filter(h => h != null)
    if (hrs.length >= 3) {
      const band = h => h < 12 ? 'เช้า (ก่อน 12:00)' : h < 15 ? 'บ่าย (12:00–15:00)' : h < 18 ? 'บ่ายแก่ (15:00–18:00)' : 'เย็น (หลัง 18:00)'
      const g = {}; hrs.forEach(h => { g[band(h)] = (g[band(h)] || 0) + 1 })
      const hc = {}; hrs.forEach(h => { hc[h] = (hc[h] || 0) + 1 }); const topH = Object.entries(hc).sort((a, b) => b[1] - a[1])[0]
      lines.push(`🕘 ช่วงเวลา: ${Object.entries(g).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`, `⏰ ชั่วโมงที่เข้าเยอะสุด ${String(topH[0]).padStart(2, '0')}:00–${String(+topH[0] + 1).padStart(2, '0')}:00 (${topH[1]} คน)`)
    }
  }
  const all = count([...bk, ...wk.map(x => x.d)]), best = order.slice().sort((a, b) => all[b] - all[a])[0], low = order.slice().sort((a, b) => all[a] - all[b])[0]
  if (all[best] > 0) lines.push(`💡 วัน${WEEKDAYS[best]}คนเข้า/จองเยอะสุด — จัดเซลส์เข้าเต็มทีมและเตรียมรถทดลองขับ${all[low] < all[best] ? ` · วัน${WEEKDAYS[low]}เงียบสุด เหมาะกับนัดโทรตามลูกค้า` : ''}`)
  if (bk.length + wk.length < 15) lines.push('ℹ️ ข้อมูลยังน้อย ตัวเลขอาจยังไม่นิ่ง')
  return { n: bk.length + wk.length, text: lines.join('\n') }
}

const CANCEL = /ถอน|ยกเลิก/
const monthRange = (today, prev) => {
  if (!prev) return [today.slice(0, 7) + '-01', today, 'เดือนนี้']
  const from = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 10)
  return [from, addDays(today.slice(0, 7) + '-01', -1), 'เดือนก่อน']
}
// ใบจองที่ถอนในเดือน (นับตามเดือนที่จอง · ตรงกับตัวเลข "ถอน" ในสรุปยอด)
// (v1.0.1505) "เซลส์คนไหนถอนจองเยอะสุด" → 90 วัน รายเซลส์: ใบที่ถอน / ใบจองทั้งหมดของคนนั้น (ตามวันจอง)
export function withdrawnBySellerAnswer(bookings, { today, days = 90 }) {
  const from = addDays(today, -days)
  const inR = alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= from && d <= today })
  const g = {}
  inR.forEach(b => { const k = String(b.salesName || '').trim() || '(ไม่ระบุเซลส์)'; const r = (g[k] ||= { name: k, n: 0, wd: 0 }); r.n++; if (CANCEL.test(b.status || '')) r.wd++ })
  const rows = Object.values(g).filter(r => r.wd).sort((a, b) => b.wd - a.wd || b.wd / b.n - a.wd / a.n)
  const span = `${days} วันล่าสุด (${dmy(from)}–${dmy(today)}) ตามวันจอง`
  if (!rows.length) return { n: 0, text: `✅ ไม่มีใบจองที่ถอนใน ${span} · จองทั้งหมด ${inR.length} ใบ` }
  const tot = rows.reduce((a, r) => a + r.wd, 0)
  return { n: tot, text: [`↩️ ถอนจองรายเซลส์ — ${span} · รวม ${tot} จาก ${inR.length} ใบ`,
    ...rows.slice(0, 10).map((r, i) => `${i + 1}. ${r.name} — ถอน ${r.wd} จาก ${r.n} ใบ (${Math.round(r.wd / r.n * 100)}%)`),
    'ℹ️ % = ใบที่ถอน ÷ ใบจองของคนนั้นในช่วงเดียวกัน'].join('\n') }
}

// (v1.0.3222) "รุ่นไหนถอนจองเยอะสุด" → 90 วัน รายรุ่น: ใบที่ถอน / ใบจองทั้งหมดของรุ่นนั้น (ตามวันจอง)
export function withdrawnByModelAnswer(bookings, { today, days = 90 }) {
  const from = addDays(today, -days)
  const rows = alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= from && d <= today })
  if (!rows.length) return { n: 0, text: `📝 ${days} วันล่าสุดยังไม่มีใบจอง` }
  const g = {}
  rows.forEach(b => { const k = modelOf(b) || '(ไม่ระบุรุ่น)'; const x = g[k] || (g[k] = { all: 0, wd: 0 }); x.all++; if (CANCEL.test(b.status || '')) x.wd++ })
  const list = Object.entries(g).filter(([, x]) => x.wd).sort((a, b) => b[1].wd - a[1].wd || b[1].wd / b[1].all - a[1].wd / a[1].all)
  if (!list.length) return { n: 0, text: `✅ ${days} วันล่าสุดไม่มีใบจองถูกถอน (ใบจอง ${rows.length} ใบ)` }
  const tot = list.reduce((t, [, x]) => t + x.wd, 0)
  return { n: tot, text: [`❌ รุ่นที่ถอนจองเยอะสุด ${days} วันล่าสุด (${dmy(from)}–${dmy(today)}) · ถอนรวม ${tot} ใบ`,
    ...list.slice(0, 8).map(([k, x], i) => `${i + 1}. ${k} — ถอน ${x.wd}/${x.all} ใบ (${Math.round(x.wd / x.all * 100)}%)`),
    '💡 ถาม "ถอนจองเพราะอะไร" เพื่อดูเหตุผล'].join('\n') }
}

export function withdrawnAnswer(bookings, { today, prev = false, reasons = false }) {
  if (reasons) return withdrawReasonsAnswer(bookings, { today })
  const [from, to, label] = monthRange(today, prev)
  const inM = alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= from && d <= to })
  // (v1.0.1503) นับตามวันที่ถอนจอง (cancelDate) ถ้ามี — ไม่มีวันถอนใช้วันจองเหมือนเดิม
  const list = alive(bookings).filter(b => CANCEL.test(b.status || '')).filter(b => { const d = String(b.cancelDate || b.bookingDate || '').slice(0, 10); return d >= from && d <= to })
  const span = `${dmy(from)}–${dmy(to)}`
  if (!list.length) return { n: 0, text: `✅ ${label}ยังไม่มีใบจองที่ถอน (${span}) · จองทั้งหมด ${inM.length} ใบ` }
  // (v1.0.1502) แยกตามหมวดเหตุผล (หมวดที่เลือกตอนถอนจอง · ไม่มีหมวด = จัดจากข้อความ · ไม่มีเหตุผล = ไม่นับ)
  const cats = {}
  list.forEach(b => { const k = b.cancelCategory || (b.cancelReason && b.cancelReason !== 'other' ? classifyLostReason(b.cancelReason) : ''); if (k) cats[k] = (cats[k] || 0) + 1 })
  const CAT_TH = { ...LOST_REASON_LABELS, moved: 'ย้ายไปจองใบใหม่', model: 'รอรถนาน/ไม่มีรุ่น-สี' }
  const catLine = Object.keys(cats).length ? '📊 เหตุผล: ' + Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${CAT_TH[k] || k} ${v}`).join(' · ') : 'ℹ️ ใบที่ถอนยังไม่มีการระบุเหตุผล จึงยังสรุปเหตุผลไม่ได้'
  return { n: list.length, text: [`↩️ ถอนจอง${label} ${list.length} ใบ · ${span} · ใบจองใหม่${label} ${inM.length} ใบ`, catLine,
    ...list.slice(0, MAX).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''} · จอง ${dmy(String(b.bookingDate).slice(0, 10))}${(b.cancelReason && b.cancelReason !== 'other') || b.withdrawReason ? ' · ' + ((b.cancelReason !== 'other' && b.cancelReason) || b.withdrawReason) : ''}${b.cancelCompetitor ? ' · ไปซื้อ ' + b.cancelCompetitor : ''}${b.newBookingNo ? ' · ย้ายไป ' + b.newBookingNo : ''}`),
    ...more(list.length)].join('\n') }
}

// (v1.0.3115) "ลูกค้ายกเลิกจองเพราะอะไรบ่อยสุด" (ไม่บอกเดือน) → เหตุผลถอนจอง 180 วัน เรียงมากไปน้อย + ร้าน/ยี่ห้อที่ลูกค้าไปซื้อ
export function withdrawReasonsAnswer(bookings, { today, days = 180 }) {
  const from = addDays(today, -(days - 1))
  const list = alive(bookings).filter(b => CANCEL.test(b.status || '')).filter(b => { const d = String(b.cancelDate || b.bookingDate || '').slice(0, 10); return d >= from && d <= today })
  const span = `${days} วันล่าสุด (${dmy(from)}–${dmy(today)})`
  if (!list.length) return { n: 0, text: `✅ ไม่มีใบจองที่ถอนใน ${span}` }
  const CAT_TH = { ...LOST_REASON_LABELS, moved: 'ย้ายไปจองใบใหม่', model: 'รอรถนาน/ไม่มีรุ่น-สี' }
  const cats = {}, rivals = {}
  let none = 0
  list.forEach(b => { const k = b.cancelCategory || (b.cancelReason && b.cancelReason !== 'other' ? classifyLostReason(b.cancelReason) : '') || (b.withdrawReason ? classifyLostReason(b.withdrawReason) : ''); if (k) cats[k] = (cats[k] || 0) + 1; else none++; const r = String(b.cancelCompetitor || '').trim(); if (r) rivals[r] = (rivals[r] || 0) + 1 })
  const rows = Object.entries(cats).sort((a, b) => b[1] - a[1])
  if (!rows.length) return { n: list.length, text: `↩️ ถอนจอง ${list.length} ใบใน ${span}\nℹ️ ทุกใบยังไม่ได้ระบุเหตุผล จึงสรุปไม่ได้ — ตอนกด ❌ ถอนจอง เลือกหมวดเหตุผลด้วย` }
  const top = rows[0]
  return { n: list.length, text: [`↩️ เหตุผลที่ลูกค้าถอนจอง — ${span} · ${list.length} ใบ`,
    ...rows.slice(0, 8).map(([k, v], i) => `${i + 1}. ${CAT_TH[k] || k} — ${v} ใบ (${Math.round(v / list.length * 100)}%)`),
    none ? `ℹ️ ไม่ระบุเหตุผล ${none} ใบ` : '',
    Object.keys(rivals).length ? '🥊 ไปซื้อที่: ' + Object.entries(rivals).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(' · ') : '',
    `💡 เหตุผลอันดับ 1 คือ "${CAT_TH[top[0]] || top[0]}" — แก้ที่จุดนี้ก่อนจะลดการถอนจองได้มากสุด`].filter(Boolean).join('\n') }
}

// นัดที่บันทึกว่า "ไม่มา" (นัดโชว์รูม + ทดลองขับ) ในช่วง N วันล่าสุด → ควรโทรนัดใหม่
export function noShowAnswer(appts, drives, { today, range = 30, cancelled = false }) {
  const from = addDays(today, -range)
  const AS = cancelled ? ['cancelled'] : ['noshow'], TS = cancelled ? ['cancelled', 'canceled'] : ['no_show', 'noshow']
  const rows = [
    ...alive(appts).filter(a => AS.includes(a.status)).map(a => ({ name: nm(a), date: String(a.date || '').slice(0, 10), what: '🏬 นัดโชว์รูม', staff: a.salesperson, phone: a.phone })),
    ...alive(drives).filter(t => TS.includes(t.status)).map(t => ({ name: nm(t), date: String(t.date || '').slice(0, 10), what: '🚗 ทดลองขับ' + (t.model ? ' ' + t.model : ''), staff: t.staff, phone: t.phone })),
  ].filter(r => r.date >= from && r.date <= today).sort((a, b) => b.date.localeCompare(a.date))
  const span = `${range} วันล่าสุด (${dmy(from)}–${dmy(today)})`
  const what = cancelled ? 'ยกเลิกนัด' : 'นัดแล้วไม่มา'
  if (!rows.length) return { n: 0, text: `✅ ไม่มีลูกค้าที่${what} ${span}` }
  return { n: rows.length, text: [`${cancelled ? '🚫' : '🙈'} ${what} ${rows.length} ราย · ${span}`,
    ...rows.slice(0, MAX).map(r => `• ${r.name} · ${r.what} · ${dmy(r.date)}${r.staff ? ' · 👤 ' + r.staff : ''}${r.phone ? ' · 📞 ' + r.phone : ''}`), ...more(rows.length),
    cancelled ? '💡 โทรถามเหตุผลที่ยกเลิก แล้วเสนอวันใหม่ — ถ้ายังสนใจอยู่ นัดใหม่ได้เลย' : '💡 โทรถามสะดวกวันไหน แล้วนัดใหม่ — ลูกค้าที่ไม่มาส่วนใหญ่ยังสนใจอยู่'].join('\n') }
}

// เซลส์ที่ยังไม่มีใบจองเดือนนี้ (รายชื่อเซลส์ = Master Data + คนที่ดูแลลูกค้า/มีใบจองย้อนหลัง 3 เดือน)
export function noBookSellerAnswer({ sellers = [], customers = [], bookings = [], today, dlv = false }) {
  const from = today.slice(0, 7) + '-01', back = addDays(from, -92)
  const names = new Set(sellers.map(n => String(n || '').trim()).filter(Boolean))
  alive(customers).forEach(c => { if (c.assignedTo && !c.isLost) names.add(String(c.assignedTo).trim()) })
  const bk = alive(bookings)
  bk.forEach(b => { const d = String(b.bookingDate || '').slice(0, 10); if (b.salesName && d >= back) names.add(String(b.salesName).trim()) })
  const got = {}
  // (v1.0.3101) dlv = "เซลส์คนไหนยังไม่ได้ส่งมอบ" → นับรถที่ส่งมอบเดือนนี้ (deliveredMonth) แทนใบจอง
  bk.forEach(b => { const d = String(b.bookingDate || '').slice(0, 10); if ((dlv ? deliveredMonth(b) === today.slice(0, 7) : d >= from && d <= today && !CANCEL.test(b.status || '')) && b.salesName) got[String(b.salesName).trim()] = (got[String(b.salesName).trim()] || 0) + 1 })
  const none = [...names].filter(n => !got[n]).sort()
  if (!names.size) return { n: 0, text: '👥 ยังไม่มีรายชื่อเซลส์ในระบบ' }
  if (dlv) {
    const open = n => bk.filter(b => String(b.salesName || '').trim() === n && !isDelivered(b) && !CANCEL.test(b.status || '')).length
    const head2 = `🚗 ส่งมอบเดือนนี้รายเซลส์ (${dmy(from)}–${dmy(today)})`
    if (!none.length) return { n: 0, text: `${head2}\n✅ ทุกคนส่งมอบแล้ว\n${Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${k} ${v} คัน`).join('\n')}` }
    return { n: none.length, text: [head2, `⚠️ ยังไม่ได้ส่งมอบ ${none.length} คน`, ...none.slice(0, 12).map(n => `• ${n} — ใบจองค้างส่งมอบ ${open(n)} ใบ`),
      ...(Object.keys(got).length ? ['', '✅ ส่งมอบแล้ว: ' + Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')] : [])].join('\n') }
  }
  const head = `📝 ใบจองเดือนนี้รายเซลส์ (${dmy(from)}–${dmy(today)})`
  if (!none.length) return { n: 0, text: `${head}\n✅ ทุกคนมีใบจองแล้ว\n${Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${k} ${v} ใบ`).join('\n')}` }
  const active = c => alive(customers).filter(x => String(x.assignedTo || '').trim() === c && !x.isLost && !x.bookingId && ['lead', 'pp'].includes(x.stage))
  return { n: none.length, text: [head, `⚠️ ยังไม่มีใบจอง ${none.length} คน`,
    ...none.slice(0, 12).map(n => { const a = active(n); const hot = a.filter(x => x.temperature === 'hot').length; return `• ${n} — ดูแลลูกค้า ${a.length} คน${hot ? ` · 🔥 HOT ${hot}` : ''}` }),
    ...(Object.keys(got).length ? ['', '✅ มีใบจองแล้ว: ' + Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')] : [])].join('\n') }
}

// สรุปไฟแนนซ์ 6 เดือนล่าสุด: ยื่นกี่ใบ ผ่าน/ไม่ผ่าน/รอผล ต่อบริษัท
const FIN_WAIT = ['รอผลไฟแนนซ์', 'จัดไฟแนนซ์ก่อนจอง']
/** ไฟแนนซ์ผ่านแล้ว (จากใบจอง) */
export const finPassed = b => (b.finStatus === 'ผ่าน' || b.finStatus === 'รอเซ็นสัญญา' || b.finStatus === 'รอเซ็นต์' || (!FIN_WAIT.includes(b.status) && !CANCEL.test(b.status || '') && b.status !== 'รอรถ' && b.finStatus !== 'รอผล' && b.finStatus !== 'รอส่ง' && b.finStatus !== 'รอโยกหัว'))
export function finBankAnswer(bookings, { today, months = 6, speed = false }) {
  const from = addDays(today, -Math.round(months * 30.5))
  const m = new Map()
  alive(bookings).forEach(b => {
    const co = finName(b.financeCo), d = String(b.bookingDate || '').slice(0, 10)
    if (!co || /^(?:ซื้อ)?(?:เงิน)?สด$/.test(co.replace(/\s/g, '')) || b.finStatus === 'ซื้อสด' || d < from || d > today) return
    const r = m.get(co) || { name: co, n: 0, pass: 0, fail: 0, wait: 0, gaps: [] }
    r.n++
    // (v1.0.1564) ความเร็วอนุมัติ: วันที่ส่งเคส → วันที่ผ่าน (ทั้งสองช่องต้องมีใน Sheet)
    const sd = String(b.submitDate || '').slice(0, 10), ad = String(b.approveDate || '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(sd) && /^\d{4}-\d{2}-\d{2}$/.test(ad) && ad >= sd) r.gaps.push(Math.round((Date.parse(ad) - Date.parse(sd)) / 86400000))
    if (b.finStatus === 'ไม่ผ่าน') r.fail++
    else if (finPassed(b)) r.pass++
    else r.wait++
    m.set(co, r)
  })
  const rows = [...m.values()].sort((a, b) => b.pass - a.pass || b.n - a.n)
  const span = `${months} เดือนล่าสุด (${dmy(from)}–${dmy(today)})`
  if (!rows.length) return { n: 0, text: `🏦 ยังไม่มีใบจองที่ระบุบริษัทไฟแนนซ์ ${span}` }
  const pct = r => { const done = r.pass + r.fail; return done ? ` · ผ่าน ${Math.round(r.pass / done * 100)}%` : '' }
  const best = rows.filter(r => r.pass + r.fail >= 3).sort((a, b) => b.pass / (b.pass + b.fail) - a.pass / (a.pass + a.fail))[0]
  const med = a => { const x = [...a].sort((p, q) => p - q); return x.length ? (x.length % 2 ? x[(x.length - 1) / 2] : Math.round((x[x.length / 2 - 1] + x[x.length / 2]) / 2)) : null }
  const fast = rows.filter(r => r.gaps.length >= 3).sort((a, b) => med(a.gaps) - med(b.gaps))[0]
  return { n: rows.length, text: [`🏦 ไฟแนนซ์ ${span}`,
    ...rows.slice(0, 8).map((r, i) => `${i + 1}. ${r.name} — ยื่น ${r.n} · ✅ ผ่าน ${r.pass} · ❌ ไม่ผ่าน ${r.fail} · ⏳ รอ ${r.wait}${pct(r)}${r.gaps.length ? ` · ⏱ อนุมัติ ~${med(r.gaps)} วัน` : ''}`),
    ...(fast ? [`⚡ ${fast.name} อนุมัติเร็วสุด ~${med(fast.gaps)} วัน (จาก ${fast.gaps.length} เคสที่มีวันส่งเคส+วันผ่าน)`] : speed ? ['⏱ ยังเทียบความเร็วไม่ได้ — ต้องกรอก "วันส่งเคส" และ "วันที่ผ่าน" ในใบจองอย่างน้อย 3 เคสต่อไฟแนนซ์'] : []),
    best ? `💡 ${best.name} ผ่านง่ายสุด (${Math.round(best.pass / (best.pass + best.fail) * 100)}%) — ลูกค้าเครดิตก้ำกึ่งลองยื่นที่นี่ก่อน` : '💡 ข้อมูลยังน้อย — ใส่ "สถานะไฟแนนซ์" ในใบจองให้ครบเพื่อเทียบได้แม่นขึ้น'].join('\n') }
}

const STAGE_L = { lead: '🧲 Lead', pp: '📇 Prospect', booked: '📝 จองแล้ว', booking: '📝 จองแล้ว', delivered: '✅ ส่งมอบแล้ว' }
// (v1.0.1515) เงินจองที่ร้านถืออยู่ = ใบจองที่ยังไม่ส่งมอบ/ไม่ถอน (ยอดเงินจองที่กรอกไว้) + ใบถอนที่ยังรอคืนเงิน
export function depositsAnswer(bookings, { today = '', month = '' } = {}) {
  const live = alive(bookings)
  if (month && today) return depositsMonthAnswer(live, { today, month })
  const open = live.filter(b => !CANCEL.test(b.status || '') && !isDelivered(b))
  const withDep = open.filter(b => Number(b.bookingDeposit) > 0)
  const held = withDep.reduce((a, b) => a + Number(b.bookingDeposit), 0)
  const wait = live.filter(b => b.status === 'ถอนจอง' && refundStatusOf(b) === 'รอคืนเงิน')
  const waitAmt = wait.reduce((a, b) => a + refundDue(b), 0)
  if (!withDep.length && !waitAmt) return { n: 0, text: '💵 ใบจองที่ยังเปิดอยู่ยังไม่ได้กรอกยอดเงินจอง จึงยังรวมยอดไม่ได้ — ใส่ "เงินจอง" ใน Sheet แล้วซิงก์' }
  return { n: withDep.length, text: [`💵 เงินจองที่ร้านถืออยู่ ${thb(held + waitAmt)}`,
    `📝 ใบจองที่ยังไม่ส่งมอบ ${open.length} ใบ · มียอดเงินจอง ${withDep.length} ใบ รวม ${thb(held)}${open.length > withDep.length ? ` · ยังไม่กรอกยอด ${open.length - withDep.length} ใบ` : ''}`,
    wait.length ? `↩️ ถอนจองรอคืนเงิน ${wait.length} ใบ รวม ${thb(waitAmt)} — ถาม "ใครรอคืนเงินจอง"` : '✅ ไม่มีใบถอนที่รอคืนเงิน'].join('\n') }
}

// (v1.0.3208) เงินจองของใบที่ "จอง" ในเดือนนี้/เดือนก่อน (ไม่นับใบที่ถอนแล้ว) + เทียบเดือนก่อนช่วงเดียวกัน
const ymShift = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7) }
function depositsMonthAnswer(live, { today, month }) {
  if (month === 'today' || month === 'yesterday') return depositsDayAnswer(live, { day: month === 'today' ? today : addDays(today, -1), label: month === 'today' ? 'วันนี้' : 'เมื่อวาน' })
  const ym = month === 'prev' ? ymShift(today.slice(0, 7), -1) : today.slice(0, 7)
  const label = month === 'prev' ? 'เดือนก่อน' : 'เดือนนี้'
  const inMonth = (b, m, upto) => { const d = String(b.bookingDate || '').slice(0, 10); return d.slice(0, 7) === m && (!upto || d.slice(8) <= upto) }
  const rows = live.filter(b => inMonth(b, ym))
  const kept = rows.filter(b => !CANCEL.test(b.status || ''))
  const dep = b => Number(b.bookingDeposit) || 0
  const sum = l => l.reduce((a, b) => a + dep(b), 0)
  const withDep = kept.filter(b => dep(b) > 0)
  const span = `${thMonthLabel(ym)}`
  if (!rows.length) return { n: 0, text: `💵 ${label} (${span}) ยังไม่มีใบจอง จึงยังไม่มีเงินจอง` + (month === 'prev' ? '' : '\n\n' + depositsMonthAnswer(live, { today, month: 'prev' }).text) }
  if (!withDep.length) return { n: 0, text: `💵 ใบจอง${label} ${kept.length} ใบ ยังไม่ได้กรอกยอดเงินจอง — ใส่ "เงินจอง" ใน Sheet แล้วซิงก์` }
  const cancelled = rows.filter(b => CANCEL.test(b.status || ''))
  const by = {}; withDep.forEach(b => { const k = (b.salesName || 'ไม่ระบุเซลส์').trim(); (by[k] ||= { n: 0, amt: 0 }); by[k].n++; by[k].amt += dep(b) })
  const prevYm = ymShift(ym, -1), upto = month === 'prev' ? '' : today.slice(8, 10)
  const prevKept = live.filter(b => inMonth(b, prevYm, upto) && !CANCEL.test(b.status || ''))
  const prevAmt = sum(prevKept)
  return { n: withDep.length, text: [`💵 เงินจอง${label} (${span}) ${thb(sum(withDep))} · ${withDep.length} ใบ${kept.length > withDep.length ? ` · ยังไม่กรอกยอด ${kept.length - withDep.length} ใบ` : ''}`,
    prevAmt ? `📊 เดือนก่อน${upto ? 'ช่วงเดียวกัน' : ''} ${thb(prevAmt)} (${sum(withDep) >= prevAmt ? '▲' : '▼'}${thb(Math.abs(sum(withDep) - prevAmt))})` : '',
    cancelled.length ? `↩️ ถอนไปแล้ว ${cancelled.length} ใบ (ไม่นับ) — ถาม "ใครรอคืนเงินจอง"` : '',
    Object.keys(by).length > 1 ? '' : null,
    ...(Object.keys(by).length > 1 ? Object.entries(by).sort((a, b) => b[1].amt - a[1].amt).slice(0, 8).map(([k, v]) => `• ${k}: ${v.n} ใบ · ${thb(v.amt)}`) : []),
    '💡 เงินจองที่ร้านถืออยู่ทั้งหมด ถาม "เงินจองรวมที่ถืออยู่"'].filter(x => x !== '' && x !== null).join('\n') }
}
// (v1.0.3210) เงินจองของใบที่จองวันนี้/เมื่อวาน
function depositsDayAnswer(live, { day, label }) {
  const rows = live.filter(b => String(b.bookingDate || '').slice(0, 10) === day && !CANCEL.test(b.status || ''))
  const dmy = day.split('-').reverse().map((x, i) => i === 2 ? String(+x + 543) : x).join('/')
  if (!rows.length) return { n: 0, text: `💵 ${label} (${dmy}) ยังไม่มีใบจองใหม่ จึงยังไม่มีเงินจอง` }
  const dep = b => Number(b.bookingDeposit) || 0
  const has = rows.filter(b => dep(b) > 0)
  return { n: has.length, text: [`💵 เงินจอง${label} (${dmy}) ${thb(has.reduce((a, b) => a + dep(b), 0))} · ${has.length}/${rows.length} ใบ`,
    ...rows.slice(0, 10).map(b => `• ${String(b.custName || 'ลูกค้า').trim()}${b.model ? ` · ${b.model}` : ''} · ${dep(b) ? thb(dep(b)) : 'ยังไม่กรอกยอด'}${b.salesName ? ` · ${b.salesName}` : ''}`)].join('\n') }
}
const MONTH_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const thMonthLabel = ym => `${MONTH_TH[+ym.slice(5, 7) - 1]} ${+ym.slice(0, 4) + 543}`

// (v1.0.3208) ยอดขายของแต่ง/ประกันในใบจอง (ไม่นับที่ถอน) ตามวันจอง
export function addonSalesAnswer(bookings, { today, period = 'month', focus = '', missing = false }) {
  const live = alive(bookings).filter(b => !CANCEL.test(b.status || ''))
  if (missing) { // (v1.0.3210) ใบจองที่ยังไม่ส่งมอบ และยังไม่มียอดของแต่ง → รายชื่อให้เสนอก่อนวันรับรถ
    const open = live.filter(b => !isDelivered(b) && !(Number(b.accessoryAmount) > 0) && !(Array.isArray(b.accessories) && b.accessories.length))
      .sort((a, b) => { const k = x => { const d = String(x.deliveryDate || '').slice(0, 10); return d ? (d >= today ? '0' : '1') + d : '2' }; return k(a).localeCompare(k(b)) })
    if (!open.length) return { n: 0, text: '✅ ใบจองที่ยังไม่ส่งมอบมียอดของแต่งครบทุกใบ' }
    const d = x => String(x || '').slice(0, 10).split('-').reverse().map((v, i) => i === 2 ? String(+v + 543) : v).join('/')
    return { n: open.length, text: [`🧩 ใบจองที่ยังไม่ได้ขายของแต่ง ${open.length} ใบ (ยังไม่ส่งมอบ · นัดส่งมอบที่ใกล้ถึงก่อน)`,
      ...open.slice(0, 10).map(b => `• ${String(b.custName || 'ลูกค้า').trim()}${b.model ? ` · ${b.model}` : ''}${b.deliveryDate ? ` · ส่งมอบ ${d(b.deliveryDate)}` : ''}${b.salesName ? ` · ${b.salesName}` : ''}`),
      open.length > 10 ? `… อีก ${open.length - 10} ใบ` : '', '💡 เสนอฟิล์ม/กล้อง/พรมก่อนวันรับรถ — ถาม "ราคาของแต่งมีอะไรบ้าง"'].filter(Boolean).join('\n') }
  }
  const ym = today.slice(0, 7)
  const [test, label] = period === 'prev' ? [d => d.slice(0, 7) === ymShift(ym, -1), `เดือนก่อน (${thMonthLabel(ymShift(ym, -1))})`]
    : period === 'year' ? [d => d.slice(0, 4) === today.slice(0, 4) && d <= today, `ปีนี้ (${+today.slice(0, 4) + 543})`]
    : [d => d.slice(0, 7) === ym && d <= today, `เดือนนี้ (${thMonthLabel(ym)})`]
  const rows = live.filter(b => test(String(b.bookingDate || '').slice(0, 10)))
  const acc = b => Number(b.accessoryAmount) || 0, ins = b => Number(b.insuranceAmount) || 0
  const pick = b => focus === 'acc' ? acc(b) : focus === 'ins' ? ins(b) : acc(b) + ins(b)
  const name = focus === 'acc' ? 'ของแต่ง' : focus === 'ins' ? 'ประกัน' : 'ของแต่ง + ประกัน'
  if (!rows.length) return { n: 0, text: `🧩 ${label} ยังไม่มีใบจอง จึงยังไม่มียอดขาย${name}` + (period === 'month' ? '\n\n' + addonSalesAnswer(bookings, { today, period: 'prev', focus }).text : '') }
  const hit = rows.filter(b => pick(b) > 0)
  if (!hit.length) return { n: 0, text: `🧩 ใบจอง${label} ${rows.length} ใบ ยังไม่มียอดขาย${name} — ติ๊กในใบจอง ส่วน "🛡 สินค้า F&I" แล้วระบบรวมให้` }
  const tot = l => l.reduce((a, b) => a + pick(b), 0)
  const by = {}; hit.forEach(b => { const k = (b.salesName || 'ไม่ระบุเซลส์').trim(); (by[k] ||= { n: 0, amt: 0 }); by[k].n++; by[k].amt += pick(b) })
  return { n: hit.length, text: [`🧩 ยอดขาย${name} ${label} ${thb(tot(hit))}`,
    focus ? '' : `🛠 ของแต่ง ${thb(rows.reduce((a, b) => a + acc(b), 0))} · 🛡 ประกัน ${thb(rows.reduce((a, b) => a + ins(b), 0))}`,
    `📝 ขายได้ ${hit.length} จาก ${rows.length} ใบจอง (${Math.round(hit.length / rows.length * 100)}%) · เฉลี่ย ${thb(Math.round(tot(hit) / hit.length))}/คันที่ซื้อ`,
    ...Object.entries(by).sort((a, b) => b[1].amt - a[1].amt).slice(0, 8).map(([k, v]) => `• ${k}: ${v.n} คัน · ${thb(v.amt)}`),
    hit.length < rows.length ? `💡 อีก ${rows.length - hit.length} ใบจองยังไม่ได้ขาย${name} — เสนอก่อนวันส่งมอบ` : ''].filter(Boolean).join('\n') }
}

// (v1.0.1514) อันดับรุ่นที่ทดลองขับ (ไม่นับนัดที่ยกเลิก/ไม่มา และนัดในอนาคต)
// (v1.0.1867) ทดลองขับวันนี้ถึง 7 วันก่อนที่ยังไม่บันทึกผล (ถึงเวลาแล้ว) — บันทึกผลแล้วระบบนัดโทรตามให้
// (v1.0.1914) ทดลองขับแล้วสนใจ ยังไม่มีใบเสนอราคา (เกณฑ์เดียวกับ 09:00 / งานของฉันวันนี้ — tdNeedQuote)
export function tdNoQuoteAnswer(drives, quotes, bookings, { today, customers = [] }) {
  const list = tdNeedQuote(alive(drives), alive(quotes), today, { customers, bookings: alive(bookings) })
  if (!list.length) return { n: 0, text: '✅ ลูกค้าที่ทดลองขับแล้วสนใจ (10 วันล่าสุด) ได้ใบเสนอราคาครบแล้ว' }
  return { n: list.length, text: [`🧾 ทดลองขับแล้วสนใจ ยังไม่ได้ออกใบเสนอราคา ${list.length} ราย (10 วันล่าสุด)`,
    ...list.slice(0, 10).map(x => `• ${x.name}${x.model ? ` (${x.model})` : ''} · ขับ ${dmy(x.date)}${x.result === 'interested' ? ' · สนใจมาก' : ' · อาจจะ'}${x.staff ? ` · ${x.staff}` : ''}`),
    list.length > 10 ? `… อีก ${list.length - 10} ราย` : '',
    `💡 ออกใบเสนอ: พิมพ์ ออกใบเสนอ ${String(list[0].name).split(' ')[0]} ${list[0].model || '<รุ่น>'}`].filter(Boolean).join('\n') }
}

/** (v1.0.2893) "สีไหนขายดี" / "S05 สีอะไรขายดี" → อันดับสีตามใบจอง */
export const isTopColorQuestion = z => { z = String(z || '').replace(/\s+/g, ''); return z.length <= 45 && /สี(?:ไหน|อะไร|ที่)?(?:คน|ลูกค้า)?(?:ขาย|จอง|ฮิต|ยอดนิยม)(?:กัน)?(?:ได้)?(?:ดี|เยอะ|มาก)?/.test(z) && !/สต็อก|สต๊อก|ใคร|กี่คัน|ว่าง|พร้อม/.test(z) }
export function topColorAnswer(bookings, { today, period = '90d' }) {
  const ym = today.slice(0, 7), [from, label] = { month: [ym + '-01', 'เดือนนี้'], year: [today.slice(0, 4) + '-01-01', 'ปีนี้'] }[period] || [addDays(today, -90), '90 วันล่าสุด']
  const rows = alive(bookings).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return !CANCEL.test(b.status || '') && bookingColor(b) && d >= from && d <= today })
  if (!rows.length) return { n: 0, text: `🎨 ยังไม่มีใบจองที่ระบุสี ${label}` }
  const rank = list => Object.entries(list.reduce((o, b) => { const c = bookingColor(b).replace(/^สี\s*/, ''); o[c] = (o[c] || 0) + 1; return o }, {})).sort((a, b) => b[1] - a[1])
  const by = rows.reduce((o, b) => { const k = carOf(b) || '(ไม่ระบุรุ่น)'; (o[k] ||= []).push(b); return o }, {})
  return { n: rows.length, text: [`🎨 สีที่จองมากสุด ${label} (${rows.length} คัน)`, ...rank(rows).slice(0, 6).map(([c, n], i) => `${['🥇', '🥈', '🥉'][i] || '•'} ${c}: ${n} คัน (${Math.round(n / rows.length * 100)}%)`), '', 'แยกรุ่น:',
    ...Object.entries(by).sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([k, l]) => `• ${k}: ${rank(l).slice(0, 3).map(([c, n]) => `${c} ${n}`).join(' · ')}`)].join('\n') }
}
export function isTopModelQuestion(z = '') {
  z = String(z).replace(/\s+/g, '')
  return z.length <= 40 && /(?:รุ่น|รถ)(?:ไหน|อะไร)(?:ที่)?(?:ขาย|จอง)(?:ได้|ออก)?(?:ดี|เยอะ|มาก|เก่ง)|(?:ยอด(?:ขาย|จอง)|ขาย|จอง)(?:ได้)?(?:ราย|แต่ละ|ทุก)รุ่น|(?:ยอด(?:ขาย|จอง))?รุ่นขายดี/.test(z) && !/ทดลองขับ|ลองขับ|กำไร|สนใจ|เหลือ|สั่ง|ถอน|ส่วนลด/.test(z)
}
// (v1.0.1940) อันดับรุ่นตามใบจอง (ไม่นับถอน/ยกเลิก)
export function topModelAnswer(bookings, { today, period = '90d' }) {
  const ym = today.slice(0, 7)
  const pm = (() => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7) })()
  const span = { week: [addDays(today, -6), today], '90d': [addDays(today, -90), today], month: [ym + '-01', today], prevmonth: [pm + '-01', pm + '-31'], year: [today.slice(0, 4) + '-01-01', today] }[period] || [addDays(today, -90), today]
  const label = { week: '7 วันล่าสุด', '90d': '90 วันล่าสุด', month: 'เดือนนี้', prevmonth: 'เดือนก่อน', year: 'ปีนี้' }[period] || '90 วันล่าสุด'
  const rows = alive(bookings).filter(b => !CANCEL.test(b.status || '')).filter(b => { const d = String(b.bookingDate || '').slice(0, 10); return d >= span[0] && d <= span[1] })
  if (!rows.length) {
    // (v1.0.3149) ต้นเดือน/เดือนนี้ยังไม่มีใบจอง → ดู 90 วันล่าสุดแทน (แบบเดียวกับ LAMI)
    if (period === 'month' || period === 'year' || period === 'week') { const r = topModelAnswer(bookings, { today, period: '90d' }); if (r.n) return { n: r.n, text: `ยังไม่มีใบจอง ${label.trim()} — ดู 90 วันล่าสุดแทน\n${r.text}` } }
    return { n: 0, text: `ยังไม่มีใบจอง ${label.trim()}` }
  }
  const g = {}
  rows.forEach(b => { const k = modelOf(b) || '(ไม่ระบุรุ่น)'; g[k] = (g[k] || 0) + 1 })
  const list = Object.entries(g).sort((a, b) => b[1] - a[1])
  const medal = ['🥇', '🥈', '🥉']
  return { n: rows.length, text: [`🚗 รุ่นที่จองมากสุด ${label} (รวม ${rows.length} คัน)`, ...list.slice(0, 10).map(([k, n], i) => `${medal[i] || '•'} ${k}: ${n} คัน (${Math.round(n / rows.length * 100)}%)`), list.length > 10 ? `… อีก ${list.length - 10} รุ่น` : ''].filter(Boolean).join('\n') }
}

// (v1.0.1939) ลีดเงียบเกิน 30 วันที่ทักได้ (กติกาเดียวกับหน้า "ปลุกลีดเก่า")
export function wakeAnswer(customers, { today }) {
  const list = pickWakeLeads(alive(customers), { today })
  if (!list.length) return { n: 0, text: '✅ ไม่มีลีดเงียบเกิน 30 วันที่ควรทักตอนนี้' }
  return { n: list.length, text: [`😴 ลีดเงียบเกิน 30 วันที่ควรทัก ${list.length} ราย (ส่ง LINE ได้ ${list.filter(x => x.channel === 'line').length})`,
    ...list.slice(0, 10).map(x => `• ${x.name}${x.c.interestedModel ? ` (${x.c.interestedModel})` : ''} · เงียบ ${x.days} วัน · ${x.channel === 'line' ? '💬 LINE' : '📞 โทร'}${x.c.assignedTo ? ` · ${x.c.assignedTo}` : ''}`),
    list.length > 10 ? `… อีก ${list.length - 10} ราย` : '',
    '💡 เปิดหน้า "ปลุกลีดเก่า" ส่งข้อความทีเดียวทุกคน'].filter(Boolean).join('\n') }
}

// (v1.0.1939) ลีด/Prospect ที่กำลังคุย (ไม่เสียดีล ยังไม่จอง) แต่ไม่มีนัดติดตามค้างเลย — HOT ขึ้นก่อน
export function noFollowupAnswer(customers, followups, { today, hot = false }) {
  const has = new Set(alive(followups).filter(f => f.status === 'pending' && f.customerId).map(f => f.customerId))
  const t = { hot: 0, warm: 1, cold: 3 }
  const list = alive(customers).filter(c => !c.isLost && ['lead', 'pp'].includes(c.stage) && !c.bookingId && !has.has(c.id) && (!hot || c.temperature === 'hot'))
    .sort((a, b) => (t[a.temperature] ?? 2) - (t[b.temperature] ?? 2) || String(b.lastContactAt || '').localeCompare(String(a.lastContactAt || '')))
  if (!list.length) return { n: 0, text: hot ? '✅ ลูกค้า HOT 🔥 มีนัดติดตามครบทุกคน' : '✅ ลูกค้าที่กำลังคุยมีนัดติดตามครบทุกคน' }
  const nm = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า'
  return { n: list.length, text: [`📅 ลูกค้า${hot ? ' HOT 🔥' : 'ที่กำลังคุย'}แต่ยังไม่มีนัดติดตาม ${list.length} ราย`,
    ...list.slice(0, 10).map(c => `• ${nm(c)}${c.temperature === 'hot' ? ' 🔥' : ''}${c.interestedModel ? ` (${c.interestedModel})` : ''}${c.assignedTo ? ` · ${c.assignedTo}` : ''}`),
    list.length > 10 ? `… อีก ${list.length - 10} ราย` : '',
    `💡 นัดเลย พิมพ์: นัด ${list[0].firstName || nm(list[0])} พรุ่งนี้`].filter(Boolean).join('\n') }
}

// (v1.0.1938) ส่วนลดที่อนุมัติแล้ว 30 วันล่าสุด — แยกที่ยังไม่ออกใบเสนอ (พร้อมคำสั่ง) กับที่ออกแล้ว
export function discApprovedAnswer(negs, quotes, { today, days = 30 }) {
  const from = addDays(today, -days)
  const appr = alive(negs).filter(n => n.status === 'approved' && String(n.date || '').slice(0, 10) >= from).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  if (!appr.length) return { n: 0, text: `ยังไม่มีส่วนลดที่อนุมัติใน ${days} วันล่าสุด` }
  const todo = approvedNoQuote(appr, alive(quotes), today, { days })
  const money = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')
  return { n: appr.length, text: [`💰 ส่วนลดที่อนุมัติแล้ว ${days} วันล่าสุด: ${appr.length} รายการ`,
    todo.length ? `📄 ยังไม่ออกใบเสนอ ${todo.length} ราย:` : '✅ ออกใบเสนอครบทุกรายแล้ว',
    ...todo.slice(0, 8).map(x => `• ${x.name}${x.model ? ` (${x.model})` : ''} ลด ${money(x.discount)} · อนุมัติ ${dmy(String(x.date).slice(0, 10))}${x.sales ? ` · ${x.sales}` : ''}`),
    todo.length > 8 ? `… อีก ${todo.length - 8} ราย` : '',
    todo.length ? `💡 ออกใบเสนอ (ใช้ส่วนลดที่อนุมัติให้เอง): พิมพ์ ออกใบเสนอ ${String(todo[0].name).split(' ')[0]} ${todo[0].model || '<รุ่น>'}` : ''].filter(Boolean).join('\n') }
}

export function tdPendingAnswer(drives, { today, days = 7 }) {
  const from = addDays(today, -days)
  const list = alive(drives).filter(t => { const d = String(t.date || '').slice(0, 10); return d >= from && d <= today && !t.result && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled') })
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
  if (!list.length) return { n: 0, text: `✅ ทดลองขับ ${days} วันล่าสุดบันทึกผลครบแล้ว` }
  return { n: list.length, go: '/crm/testdrive', text: [`📝 ทดลองขับที่ยังไม่บันทึกผล ${list.length} คัน (${days} วันล่าสุด)`,
    ...list.slice(0, 10).map(t => `• ${t.customerName || 'ลูกค้า'}${t.model ? ` (${t.model})` : ''} · ${dmy(String(t.date).slice(0, 10))}${t.time ? ' ' + t.time : ''}${t.staff ? ` · ${t.staff}` : ''}`),
    list.length > 10 ? `… อีก ${list.length - 10} คัน` : '',
    '💡 บันทึกที่หน้า Test Drive หรือพิมพ์ใน LINE: ผลทดลองขับ <ชื่อ> สนใจมาก'].filter(Boolean).join('\n') }
}

export function tdModelAnswer(drives, { today, days = 90 }) {
  const from = addDays(today, -days + 1)
  const list = alive(drives).filter(t => { const d = String(t.date || '').slice(0, 10); return d >= from && d <= today && !['cancelled', 'no_show', 'noshow'].includes(t.status) })
  if (!list.length) return { n: 0, text: `🚗 ${days} วันล่าสุดยังไม่มีการทดลองขับที่บันทึกไว้` }
  const by = {}
  let noModel = 0
  for (const t of list) { const m = String(t.model || '').trim(); if (!m) { noModel++; continue } by[m] = (by[m] || 0) + 1 }
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1])
  if (!rows.length) return { n: 0, text: `🚗 ทดลองขับ ${list.length} ครั้งใน ${days} วัน แต่ยังไม่ได้ระบุรุ่น จึงยังจัดอันดับไม่ได้` }
  return { n: list.length, text: [`🚗 รุ่นที่ทดลองขับมากสุด ${days} วันล่าสุด (${dmy(from)}–${dmy(today)}) · รวม ${list.length} ครั้ง`,
    ...rows.slice(0, 8).map(([m, n], i) => `${i + 1}. ${m} — ${n} ครั้ง (${Math.round(n / list.length * 100)}%)`),
    noModel ? `ℹ️ ไม่ได้ระบุรุ่น ${noModel} ครั้ง` : ''].filter(Boolean).join('\n') }
}

// (v1.0.3269) ลูกค้าคนสำคัญ = เรียงตามยอดซื้อรถที่ส่งมอบแล้ว · เลิกติดป้าย Silver/Gold/Platinum เพราะร้านไม่เคยตั้งเกณฑ์นั้น (ระดับจริงอยู่หน้าสมาชิกลูกค้า)
export function vipAnswer(bookings) {
  const fmt = n => Number(n || 0).toLocaleString('th-TH')
  const by = {}
  for (const b of alive(bookings).filter(isDelivered)) {
    const name = nm(b); if (!name || name === 'ลูกค้า') continue
    const r = by[name] = by[name] || { spend: 0, cars: 0, phone: b.phone || '' }
    r.spend += Number(b.price) || Number(b.salePrice) || 0; r.cars++
  }
  const list = Object.entries(by).filter(([, r]) => r.spend > 0).sort((a, b) => b[1].spend - a[1].spend)
  if (!list.length) return { n: 0, text: '👑 ยังบอกลูกค้าที่ซื้อเยอะสุดไม่ได้ — ใบจองที่ส่งมอบแล้วยังไม่มีราคารถ' }
  return { n: list.length, text: [`👑 ลูกค้าที่ซื้อกับเรามากที่สุด จาก ${list.length} คน (รถที่ส่งมอบแล้ว)`,
    ...list.slice(0, MAX).map(([k, r]) => `• ${k} · ฿${fmt(r.spend)} · ${r.cars} คัน${r.phone ? ' · 📞 ' + r.phone : ''}`),
    ...more(list.length)].join('\n') }
}

// (v1.0.1511) ลูกค้าที่ยังติดตามอยู่ (ไม่เสียดีล ไม่ส่งมอบ) แยกตามเซลส์ผู้ดูแล + HOT / จองแล้ว
export function custBySellerAnswer(customers) {
  const live = alive(customers).filter(c => !c.isLost && c.stage !== 'delivered')
  if (!live.length) return { n: 0, text: '👥 ยังไม่มีลูกค้าที่กำลังติดตามในระบบ' }
  const by = {}
  for (const c of live) {
    const k = String(c.assignedTo || '').trim() || '⚠️ ยังไม่มีผู้ดูแล'
    const r = by[k] = by[k] || { n: 0, hot: 0, bk: 0 }
    r.n++; if (c.temperature === 'hot' && !c.bookingId) r.hot++; if (c.bookingId || c.stage === 'booking') r.bk++
  }
  const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n)
  return { n: live.length, text: [`👥 ลูกค้าที่กำลังดูแล ${live.length} คน แยกตามเซลส์`,
    ...rows.slice(0, 12).map(([k, r], i) => `${i + 1}. ${k} — ${r.n} คน${r.hot ? ` · 🔥 HOT ${r.hot}` : ''}${r.bk ? ` · 📝 จองแล้ว ${r.bk}` : ''}`),
    by['⚠️ ยังไม่มีผู้ดูแล'] ? '💡 แจกลูกค้าที่ยังไม่มีผู้ดูแลก่อน — ถาม "ลูกค้าที่ยังไม่มีผู้ดูแล"' : ''].filter(Boolean).join('\n') }
}

export function myCustomersAnswer(customers, { today }) {
  const list = alive(customers)
  if (!list.length) return { n: 0, text: '👥 ยังไม่มีลูกค้าในความดูแล' }
  const lost = list.filter(c => c.isLost).length, live = list.filter(c => !c.isLost)
  const by = {}
  live.forEach(c => { const k = STAGE_L[c.stage] || (c.bookingId ? '📝 จองแล้ว' : '🧲 Lead'); by[k] = (by[k] || 0) + 1 })
  const open = live.filter(c => ['lead', 'pp'].includes(c.stage) && !c.bookingId)
  const t = k => open.filter(c => c.temperature === k).length
  const month = list.filter(c => ymd(c.createdAt) >= today.slice(0, 7) + '-01').length
  return { n: list.length, text: [`👥 ลูกค้าในความดูแล ${list.length} คน${lost ? ` (เสียดีล ${lost})` : ''}`,
    ...Object.entries(by).map(([k, v]) => `• ${k} ${v} คน`),
    open.length ? `🌡 กำลังติดตาม ${open.length} คน · 🔥 HOT ${t('hot')} · 🟡 WARM ${t('warm')} · 🔵 COLD ${t('cold')}` : '',
    `🆕 เข้ามาใหม่เดือนนี้ ${month} คน`].filter(Boolean).join('\n') }
}

// (v1.0.1126) ลูกค้าที่กำลังคุยแต่ยังไม่ได้ระบุรุ่นที่สนใจ
export function noModelAnswer(customers) {
  const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage) && !String(c.interestedModel || '').trim())
  if (!alive(customers).length) return { n: 0, text: '👥 ยังไม่มีรายชื่อลูกค้าที่คุณดูแลในระบบ' }
  if (!list.length) return { n: 0, text: '✅ ลูกค้าที่กำลังคุยทุกคนระบุรุ่นที่สนใจแล้ว' }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  list.sort((a, b) => rank(a) - rank(b))
  return { n: list.length, text: [`🚗 ลูกค้าที่ยังไม่ได้ใส่รุ่นที่สนใจ ${list.length} คน (HOT ขึ้นก่อน)`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${c.phone ? ' · 📞 ' + c.phone : ''}`),
    ...more(list.length), '💡 ใส่รุ่นที่สนใจแล้ว LAMI จะแนะนำโปร/ราคา และจับคู่รถในสต็อกให้ได้'].join('\n') }
}


// (v1.0.2911) นัดของลูกค้าคนเดียว: โทรติดตาม + เข้าโชว์รูม + ทดลองขับ (ที่ค้าง/ที่จะถึง) · ไม่เจอลูกค้า = null
export function custApptAnswer(who, { customers, followups, appointments, test_drives }, today) {
  const hits = matchCustomers(alive(customers), who, 20), exact = hits.filter(c => String(c.firstName || '').trim() === who), list = (exact.length ? exact : hits).slice(0, 3)
  if (!list.length) return null
  const of = c => x => (x.customerId ? x.customerId === c.id : (phoneK(x.phone).length >= 9 && phoneK(x.phone) === phoneK(c.phone)))
  const lines = []; let n = 0
  for (const c of list) {
    const mine = of(c)
    const rows = [
      ...alive(followups).filter(x => x.status === 'pending' && ymd(x.dueDate) && mine(x)).map(x => ({ d: ymd(x.dueDate), t: x.dueTime || x.time || '', w: `📞 โทร${x.purpose ? ' ' + x.purpose : 'ติดตาม'}` })),
      ...alive(appointments).filter(x => ymd(x.date) >= today && ['scheduled', 'confirmed', ''].includes(x.status || '') && mine(x)).map(x => ({ d: ymd(x.date), t: x.time || '', w: '🏬 ' + (x.purpose || 'เข้าโชว์รูม') })),
      ...alive(test_drives).filter(x => ymd(x.date) >= today && ['scheduled', 'confirmed', ''].includes(x.status || '') && mine(x)).map(x => ({ d: ymd(x.date), t: x.time || '', w: '🚗 ทดลองขับ' + (x.model ? ' ' + x.model : '') })),
    ].sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t))
    n += rows.length
    lines.push(rows.length ? `📅 นัดของ ${nm(c)} — ${rows.length} นัด` : `📅 ${nm(c)} ยังไม่มีนัดค้างอยู่ — ลงนัดได้เลย พิมพ์: นัด ${c.firstName || who} พรุ่งนี้ 10 โมง`,
      ...rows.slice(0, 6).map(r => `• ${dmy(r.d)}${r.t ? ` ${String(r.t).slice(0, 5)} น.` : ''} · ${r.w}${r.d < today ? ' ⚠️ เลยกำหนด' : ''}`), ...(rows.length > 6 ? [`…และอีก ${rows.length - 6} นัด`] : []))
  }
  return { n, text: lines.join('\n') }
}

// (v1.0.1126) นัดลูกค้าของวัน: นัดเข้าโชว์รูม + นัดทดลองขับ รวมกัน เรียงตามเวลา
// (v1.0.3221) "เซลส์คนไหนยังไม่มีนัดสัปดาห์นี้" → เซลส์ที่ไม่มีนัดลูกค้า (เข้าร้าน/ทดลองขับ) ในช่วงนั้น + จำนวนนัดของคนอื่น
export function apptIdleAnswer(appts, drives, { today, day = 'week', staff = [] }) {
  const dow = new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay()
  const from = day === 'tomorrow' ? addDays(today, 1) : day === 'nextweek' ? addDays(today, ((8 - dow) % 7) || 7) : today
  const to = day === 'week' || day === 'nextweek' ? addDays(from, 6) : from
  const word = day === 'week' ? `7 วันนี้ (${dmy(from)}–${dmy(to)})` : day === 'nextweek' ? `สัปดาห์หน้า (${dmy(from)}–${dmy(to)})` : `${day === 'tomorrow' ? 'พรุ่งนี้' : 'วันนี้'} (${dmy(from)})`
  const inR = d => d >= from && d <= to
  const key = n => String(n || '').replace(/\s+/g, '')
  const cnt = new Map()
  alive(appts).filter(a => inR(ymd(a.date)) && ['scheduled', 'confirmed', ''].includes(a.status || '')).forEach(a => { const k = key(a.salesperson); if (k) cnt.set(k, (cnt.get(k) || 0) + 1) })
  alive(drives).filter(t => inR(ymd(t.date)) && !['cancelled', 'canceled', 'no_show', 'noshow', 'completed', 'done'].includes(t.status)).forEach(t => { const k = key(t.staff); if (k) cnt.set(k, (cnt.get(k) || 0) + 1) })
  const names = [...new Map(staff.map(n => String(n || '').trim()).filter(Boolean).map(n => [key(n), n])).values()]
  if (!names.length) return { n: 0, text: '👥 ยังไม่มีรายชื่อเซลส์ในระบบ — เพิ่มพนักงานขายที่หน้าพนักงาน' }
  const idle = names.filter(n => !cnt.get(key(n))), busy = names.filter(n => cnt.get(key(n))).sort((a, b) => cnt.get(key(b)) - cnt.get(key(a)))
  return { n: idle.length, text: [idle.length ? `📅 เซลส์ที่ยังไม่มีนัดลูกค้า ${word} ${idle.length} คน` : `✅ เซลส์ทุกคนมีนัดลูกค้า ${word} แล้ว`,
    ...idle.map(n => `• ${n}`), busy.length ? `📊 มีนัดแล้ว: ${busy.map(n => `${n} ${cnt.get(key(n))}`).join(' · ')}` : '',
    idle.length ? '💡 ให้คนที่ยังว่างโทรนัดลูกค้า HOT/ลูกค้าที่ทดลองขับแล้วยังไม่จอง — ถาม "ลูกค้า hot ที่ยังไม่มีนัด"' : ''].filter(Boolean).join('\n') }
}

export function apptDayAnswer(appts, drives, { today, day = 'today', wd = -1, next = false, dom = 0, mon = 0, fuDue = 0, seller = '' }) {
  // (v1.0.3216) "นัดสัปดาห์นี้มีใคร" (7 วันนับจากวันนี้) / "นัดสัปดาห์หน้า" (จันทร์–อาทิตย์หน้า) → รวมทุกวัน เรียงตามวัน-เวลา
  if (day === 'week' || day === 'nextweek' || day === 'restmonth') {
    const dow = new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay()
    const from = day === 'nextweek' ? addDays(today, ((8 - dow) % 7) || 7) : today
    const to = day === 'restmonth' ? addDays((() => { const [y, m] = today.slice(0, 7).split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01` })(), -1) : addDays(from, 6)
    const inR = d => d >= from && d <= to
    const sw = seller ? ` · 👤 ${seller}` : ''
    const word = day === 'week' ? `7 วันนี้ (${dmy(from)}–${dmy(to)})` : day === 'restmonth' ? `ที่เหลือเดือนนี้ (${dmy(from)}–${dmy(to)})` : `สัปดาห์หน้า (${dmy(from)}–${dmy(to)})`
    const rows = [
      ...alive(appts).filter(a => inR(ymd(a.date)) && ['scheduled', 'confirmed', ''].includes(a.status || '')).map(a => ({ d: ymd(a.date), t: String(a.time || '').slice(0, 5), name: nm(a), what: '🏬 ' + (a.purpose || 'เข้าโชว์รูม'), staff: a.salesperson, phone: a.phone })),
      ...alive(drives).filter(t => inR(ymd(t.date)) && !['cancelled', 'canceled', 'no_show', 'noshow', 'completed', 'done'].includes(t.status)).map(t => ({ d: ymd(t.date), t: String(t.time || '').slice(0, 5), name: nm(t), what: '🚗 ทดลองขับ' + (t.model ? ' ' + t.model : ''), staff: t.staff, phone: t.phone })),
    ].sort((a, b) => a.d.localeCompare(b.d) || (a.t || '99').localeCompare(b.t || '99'))
    if (!rows.length) return { n: 0, text: `📅 ${word}${sw} ไม่มีนัดลูกค้าเข้าโชว์รูมหรือทดลองขับ` }
    const perDay = {}; rows.forEach(r => { perDay[r.d] = (perDay[r.d] || 0) + 1 })
    const busiest = Object.entries(perDay).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
    return { n: rows.length, text: [`📅 นัดลูกค้า${word}${sw} — ${rows.length} นัด`,
      ...rows.slice(0, MAX).map(r => `• ${dmy(r.d)} ${r.t ? r.t + ' ' : ''}${r.name} · ${r.what}${r.staff ? ' · 👤 ' + r.staff : ''}${r.phone ? ' · 📞 ' + r.phone : ''}`), ...more(rows.length),
      Object.keys(perDay).length > 1 ? `📌 วันที่นัดเยอะสุด: ${dmy(busiest[0])} (${busiest[1]} นัด)` : ''].filter(Boolean).join('\n') }
  }
  const date = apptDate(today, { day, wd, next, dom, mon })
  const dw = (day === 'wd' ? dayWord(day, wd) + (date === today ? 'นี้ (วันนี้)' : '') : dayWord(day))
  const sw = seller ? ` · 👤 ${seller}` : ''
  const rows = [
    ...alive(appts).filter(a => ymd(a.date) === date && ['scheduled', 'confirmed', ''].includes(a.status || '')).map(a => ({ t: String(a.time || '').slice(0, 5), name: nm(a), what: '🏬 ' + (a.purpose || 'เข้าโชว์รูม'), staff: a.salesperson, phone: a.phone })),
    ...alive(drives).filter(t => ymd(t.date) === date && !['cancelled', 'canceled', 'no_show', 'noshow', 'completed', 'done'].includes(t.status)).map(t => ({ t: String(t.time || '').slice(0, 5), name: nm(t), what: '🚗 ทดลองขับ' + (t.model ? ' ' + t.model : ''), staff: t.staff, phone: t.phone })),
  ].sort((a, b) => (a.t || '99').localeCompare(b.t || '99'))
  const fu = fuDue ? `📞 นัดโทรติดตาม${date === today ? 'วันนี้' : day === 'dom' ? `วันที่ ${dmy(date)} ` : dw}อีก ${fuDue} ราย — ถาม "${day === 'tomorrow' ? 'พรุ่งนี้ต้องตามใครบ้าง' : 'วันนี้ควรโทรหาใคร'}"` : ''
  if (!rows.length) return { n: 0, text: [`📅 ${day === 'dom' ? `วันที่ ${dmy(date)}` : `${dw} (${dmy(date)})`}${sw} ไม่มีนัดลูกค้าเข้าโชว์รูมหรือทดลองขับ`, fu].filter(Boolean).join('\n') }
  return { n: rows.length, text: [`📅 นัดลูกค้า${dw} ${dmy(date)}${sw} — ${rows.length} นัด`,
    ...rows.slice(0, MAX).map(r => `• ${r.t ? r.t + ' ' : ''}${r.name} · ${r.what}${r.staff ? ' · 👤 ' + r.staff : ''}${r.phone ? ' · 📞 ' + r.phone : ''}`), ...more(rows.length), fu].filter(Boolean).join('\n') }
}

export function noPhoneAnswer(customers) {
  const list = alive(customers).filter(c => !c.isLost && String(c.phone || '').replace(/\D/g, '').length < 9)
  if (!alive(customers).length) return { n: 0, text: '👥 ยังไม่มีรายชื่อลูกค้าที่คุณดูแลในระบบ' }
  if (!list.length) return { n: 0, text: '✅ ลูกค้าทุกคนมีเบอร์โทรแล้ว' }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  list.sort((a, b) => rank(a) - rank(b))
  return { n: list.length, text: [`📵 ลูกค้าที่ยังไม่มีเบอร์โทร ${list.length} คน (HOT ขึ้นก่อน)`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.lineId || c.lineUserId ? ' · 💚 มี LINE' : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`),
    ...more(list.length), '💡 เปิดลูกค้าแล้วเติมเบอร์ — ระบบจะโทร/ส่งข้อความได้ และกันลูกค้าซ้ำได้แม่นขึ้น'].join('\n') }
}

// (v1.0.1095) ลูกค้าที่กำลังคุย (ยังไม่จอง ไม่เสียดีล) ที่ไม่มีนัดทดลองขับเลย · เทียบด้วยเบอร์หรือชื่อ · HOT ขึ้นก่อน
export function noTestDriveAnswer(customers, drives, { model = '', temp = '' } = {}) {
  const mk = String(model || '').toLowerCase().replace(/[\s\-]+/g, '')
  if (mk) customers = alive(customers).filter(c => String(c.interestedModel || '').toLowerCase().replace(/[\s\-]+/g, '').includes(mk))
  if (!mk && !alive(customers).some(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage))) return { n: 0, text: '👥 ยังไม่มีลูกค้าที่กำลังคุย (ยังไม่จอง) ในรายชื่อที่คุณดูแล' }
  const tdPhone = new Set(), tdName = new Set()
  alive(drives).forEach(t => { if (['cancelled'].includes(t.status)) return; const p = phoneK(t.phone); if (p.length >= 9) tdPhone.add(p); const n = nameK(t.customerName); if (n) tdName.add(n) })
  const full = c => nameK([c.firstName, c.lastName].filter(Boolean).join(''))
  const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage)
    && !(phoneK(c.phone).length >= 9 && tdPhone.has(phoneK(c.phone))) && !(full(c) && tdName.has(full(c))))
  if (temp) {
    const t = list.filter(c => String(c.temperature || '').toLowerCase() === temp)
    if (!t.length) return { n: 0, text: `🚗 ลูกค้า ${temp.toUpperCase()}${mk ? ' ที่สนใจ ' + model : ''} ทดลองขับแล้วทุกคน 👍${list.length ? ` (ยังเหลือคนอื่นอีก ${list.length} คนที่ยังไม่ได้ขับ)` : ''}` }
    list.length = 0; list.push(...t)
  }
  if (!list.length) return { n: 0, text: mk ? `🚗 ลูกค้าที่สนใจ ${model} ${alive(customers).length ? 'ทดลองขับแล้วทุกคน 👍' : 'ยังไม่มีในรายชื่อที่คุณดูแล'}` : '🚗 ลูกค้าที่กำลังคุยทุกคนทดลองขับแล้ว 👍' }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  list.sort((a, b) => rank(a) - rank(b) || String(b.updatedAt?.seconds ?? b.updatedAt ?? '').localeCompare(String(a.updatedAt?.seconds ?? a.updatedAt ?? '')))
  return { n: list.length, text: [`🚗 ลูกค้า${temp ? ' ' + temp.toUpperCase() + ' ' : ''}${mk ? 'ที่สนใจ ' + model + ' ' : 'ที่'}ยังไม่ได้ทดลองขับ ${list.length} คน (ยังไม่จอง${temp ? '' : ' · HOT ขึ้นก่อน'})`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${c.phone ? ' · 📞 ' + c.phone : ''}`),
    ...more(list.length), '💡 ชวนคนที่ HOT มาทดลองขับก่อน — ลูกค้าที่ได้ขับจริงปิดง่ายกว่ามาก'].join('\n') }
}

// (v1.0.1095) ลูกค้าที่กำลังคุยแต่ยังไม่มีใบเสนอราคา (เทียบ customerId · เบอร์ · ชื่อ)
// (v1.0.2485) hot: true → เฉพาะลูกค้า HOT ("ลูกค้า hot คนไหนยังไม่มีใบเสนอราคา")
export function noQuoteAnswer(customers, quotes, { hot = false } = {}) {
  const ids = new Set(), ph = new Set(), nmz = new Set()
  alive(quotes).forEach(q => { if (q.customerId) ids.add(q.customerId); const p = phoneK(q.phone); if (p.length >= 9) ph.add(p); const n = nameK(q.customerName); if (n) nmz.add(n) })
  const full = c => nameK([c.firstName, c.lastName].filter(Boolean).join(''))
  const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage)
    && !ids.has(c.id) && !(phoneK(c.phone).length >= 9 && ph.has(phoneK(c.phone))) && !(full(c) && nmz.has(full(c))))
    .filter(c => !hot || c.temperature === 'hot')
  if (!alive(customers).length) return { n: 0, text: '👥 ยังไม่มีรายชื่อลูกค้าที่คุณดูแลในระบบ' }
  if (!list.length) return { n: 0, text: hot ? '🔥 ลูกค้า HOT ที่กำลังคุยทุกคนมีใบเสนอราคาแล้ว 👍' : '📄 ลูกค้าที่กำลังคุยทุกคนมีใบเสนอราคาแล้ว 👍' }
  if (hot) return { n: list.length, text: [`🔥 ลูกค้า HOT ที่ยังไม่มีใบเสนอราคา ${list.length} คน (ยังไม่จอง)`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`),
    ...more(list.length), `💡 พิมพ์ ออกใบเสนอ ${String(nm(list[0])).split(' ')[0]} ${list[0].interestedModel || '<รุ่น>'} — ส่งตัวเลขให้ก่อนลูกค้าไปเทียบที่อื่น`].join('\n') }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  list.sort((a, b) => rank(a) - rank(b))
  return { n: list.length, text: [`📄 ลูกค้าที่ยังไม่มีใบเสนอราคา ${list.length} คน (ยังไม่จอง · HOT ขึ้นก่อน)`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`),
    ...more(list.length), '💡 ถาม LAMI "ราคา <รุ่น>" แล้วกด 📄 ทำใบเสนอราคา ส่งให้คนที่ HOT ก่อน'].join('\n') }
}

// (v1.0.1095) ใบจองตามรุ่น (ไม่นับถอน/ยกเลิก) · ยังไม่ส่งมอบขึ้นก่อน
const keyz = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
export function bookingsByModelAnswer(bookings, { today, model, period = 'all', color = '' }) {
  const k = keyz(model)
  const from = period === 'month' ? today.slice(0, 7) + '-01' : period === 'year' ? today.slice(0, 4) + '-01-01' : ''
  const list = alive(bookings).filter(b => !/ถอน|ยกเลิก/.test(b.status || '') && keyz(carOf(b) + ' ' + (b.model || '')).includes(k) && (!color || colorMatch(bookingColor(b), color)) && (!from || ymd(b.bookingDate) >= from))
  if (color) model += ` สี${color}`
  const word = period === 'month' ? 'เดือนนี้' : period === 'year' ? 'ปีนี้' : ''
  if (!list.length) return { n: 0, text: `📝 ไม่มีใบจองรุ่น ${model}${word ? ' ' + word : ''}` }
  const done = b => b.status === 'ส่งมอบแล้ว'
  list.sort((a, b) => done(a) - done(b) || ymd(b.bookingDate).localeCompare(ymd(a.bookingDate)))
  const nDone = list.filter(done).length
  return { n: list.length, text: [`📝 ใบจองรุ่น ${model}${word ? ' ' + word : ''} — ${list.length} ใบ (ยังไม่ส่งมอบ ${list.length - nDone} · ส่งมอบแล้ว ${nDone})`,
    ...list.slice(0, MAX).map(b => `• ${nm(b)} · ${carOf(b) || b.model}${bookingColor(b) ? ' สี' + bookingColor(b) : ''} · ${b.status || 'จอง'}${b.bookingDate ? ' · จอง ' + dmy(ymd(b.bookingDate)) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`),
    ...more(list.length)].join('\n') }
}

const DAYMS = 86400e3
const dnum = d => { const t = Date.parse(String(d || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? null : Math.round(t / DAYMS) }
const created = c => ymd(c.createdAt) || ymd(c.date) || ''
// (v1.0.1096) ลูกค้าที่ยังไม่จอง (ไม่เสียดีล) ที่คุยมาเกิน 30 วัน · เรียงจากนานสุด HOT ขึ้นก่อนเมื่อเท่ากัน
// (v1.0.1691) รายชื่อลูกค้า HOT ที่ยังไม่จอง — เงียบนานสุดขึ้นก่อน (LINE "ลูกค้า hot มีใครบ้าง")
export function hotListAnswer(customers, { today, temp = 'hot' }) {
  const t = dnum(today)
  const last = c => ymd(c.lastContactAt) || created(c)
  const T = { hot: ['🔥', 'HOT', '💡 โทรนัดทดลองขับหรือส่งโปรล่าสุดให้ก่อนคนอื่น'], warm: ['🌤', 'WARM', '💡 ส่งโปรหรือชวนมาทดลองขับ ดันให้เป็น HOT'], cold: ['❄️', 'COLD', '💡 ทักเบาๆ ด้วยข่าวโปรหรือรุ่นใหม่ ไม่ต้องรีบปิด'] }[temp] || ['🔥', 'HOT', '']
  const list = alive(customers).filter(c => (c.temperature || '') === temp && !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage))
    .map(c => ({ c, age: dnum(last(c)) == null ? null : t - dnum(last(c)) })).sort((a, b) => (b.age ?? -1) - (a.age ?? -1))
  if (!list.length) return { n: 0, text: `${T[0]} ยังไม่มีลูกค้า ${T[1]} ที่ยังไม่จองในรายชื่อที่คุณดูแล` }
  return { n: list.length, text: [`${T[0]} ลูกค้า ${T[1]} ที่ยังไม่จอง ${list.length} คน (เงียบนานสุดขึ้นก่อน)`,
    ...list.slice(0, MAX).map(({ c, age }) => `• ${nm(c)}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${age != null ? ` · ติดต่อล่าสุด ${age} วันก่อน` : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`),
    ...more(list.length), T[2]].join('\n') }
}
export function staleProspectAnswer(customers, { today, min = 30, silent = false }) {
  const t = dnum(today)
  const pool = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage))
  if (!pool.length) return { n: 0, text: '👥 ยังไม่มีลูกค้าที่กำลังคุย (ยังไม่จอง) ในรายชื่อที่คุณดูแล' }
  if (silent) {
    const last = c => ymd(c.lastContactAt) || created(c)
    const sl = pool.map(c => ({ c, age: dnum(last(c)) == null ? null : t - dnum(last(c)) })).filter(x => x.age != null && x.age >= min)
    if (!sl.length) return { n: 0, text: `👍 ลูกค้าที่กำลังคุยทุกคนได้ติดต่อภายใน ${min} วันล่าสุด` }
    const rk = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
    sl.sort((a, b) => rk(a.c) - rk(b.c) || b.age - a.age)
    return { n: sl.length, text: [`🔕 ลูกค้าที่ไม่ได้ติดต่อเกิน ${min} วัน ${sl.length} คน (ยังไม่จอง · HOT ขึ้นก่อน)`,
      ...sl.slice(0, MAX).map(({ c, age }) => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''} · เงียบ ${age} วัน${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${c.phone ? ' · 📞 ' + c.phone : ''}`),
      ...more(sl.length), '💡 โทรทักสั้น ๆ พร้อมข่าวโปรล่าสุด — แล้วกดบันทึกการติดต่อ จะได้ไม่หลุดอีก'].join('\n') }
  }
  const list = pool.map(c => ({ c, age: dnum(created(c)) == null ? null : t - dnum(created(c)) })).filter(x => x.age != null && x.age >= min)
  if (!list.length) return { n: 0, text: `👍 ไม่มีลูกค้าที่คุยเกิน ${min} วันแล้วยังไม่จอง` }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  list.sort((a, b) => rank(a.c) - rank(b.c) || b.age - a.age)
  return { n: list.length, text: [`⏳ ลูกค้าที่คุยเกิน ${min} วันแล้วยังไม่จอง ${list.length} คน (HOT ขึ้นก่อน)`,
    ...list.slice(0, MAX).map(({ c, age }) => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''} · คุยมา ${age} วัน${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`),
    ...more(list.length), '💡 ถามตรงๆ ว่าติดอะไร (ราคา ไฟแนนซ์ รถเทิร์น) แล้วเสนอทางออก หรือชวนทดลองขับอีกครั้ง'].join('\n') }
}

// (v1.0.1096) รถเทิร์น: ที่ยังไม่จบ (ไม่นับขายต่อแล้ว/ปฏิเสธ) แยกตามสถานะ
const TI = { appraisal: '🔍 รอประเมิน', offered: '💰 เสนอราคาแล้ว', accepted: '✅ ลูกค้าตกลง', received: '🚗 รับรถแล้ว' }
export function tradeInAnswer(items, { today, month = false }) {
  // (v1.0.1118) "มีรถเทิร์นกี่คันเดือนนี้" → ทุกคันที่เข้ามาเดือนนี้ (รวมที่จบแล้ว/ไม่ตกลง) ไม่ใช่แค่ที่ค้าง
  if (month) {
    const ml = alive(items).filter(t => ymd(t.date).slice(0, 7) === today.slice(0, 7))
    if (!ml.length) return { n: 0, text: `🔄 เดือนนี้ยังไม่มีรถเทิร์นเข้ามา` }
    const lab = { ...TI, declined: '❌ ไม่ตกลง' }
    const by = Object.keys(lab).map(k => [k, ml.filter(t => t.status === k).length]).filter(([, n]) => n)
    return { n: ml.length, text: [`🔄 รถเทิร์นเดือนนี้ ${ml.length} คัน · ${by.map(([k, n]) => `${lab[k]} ${n}`).join(' · ')}`,
      ...ml.slice(0, MAX).map(t => `• ${t.customer || t.customerName || 'ลูกค้า'} · ${t.oldCar || 'รถเก่า'} · ${lab[t.status] || t.status || ''}`), ...more(ml.length)].join('\n') }
  }
  const list = alive(items).filter(t => TI[t.status]).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  if (!list.length) return { n: 0, text: '🔄 ตอนนี้ไม่มีรถเทิร์นที่ค้างอยู่' }
  const by = Object.keys(TI).map(k => [k, list.filter(t => t.status === k).length]).filter(([, n]) => n)
  const fmt = n => '฿' + Math.round(Number(n) || 0).toLocaleString('th-TH')
  const t0 = dnum(today)
  return { n: list.length, text: [`🔄 รถเทิร์นที่ยังไม่จบ ${list.length} คัน · ${by.map(([k, n]) => `${TI[k]} ${n}`).join(' · ')}`,
    ...list.slice(0, MAX).map(t => `• ${t.customer || t.customerName || 'ลูกค้า'} · ${t.oldCar || 'รถเก่า'}${t.newCar && t.newCar !== '—' ? ' → ' + t.newCar : ''} · ${TI[t.status]}${t.offerPrice ? ' · เสนอ ' + fmt(t.offerPrice) : ''}${dnum(t.date) != null ? ` · ${t0 - dnum(t.date)} วัน` : ''}`),
    ...more(list.length), by.some(([k]) => k === 'appraisal') ? '💡 ประเมินคันที่รออยู่ก่อน — ลูกค้ารอราคารถเก่าเพื่อตัดสินใจจองคันใหม่' : ''].filter(Boolean).join('\n') }
}

// (v1.0.1096) อัตราปิดการขาย: ลูกค้าใหม่ในเดือน → จองแล้วกี่คน · เวลาเฉลี่ยจากเข้ามาถึงวันจอง (ใบจองที่ผูกลูกค้า)
export function closeRateAnswer(customers, bookings, { today, prev = false, bySeller = false, fast = false, bySource = false, sourceLabel = {} }) {
  let ym = today.slice(0, 7)
  if (prev) { const [y, m] = ym.split('-').map(Number); ym = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }
  const cs = alive(customers)
  const byId = new Map(cs.map(c => [c.id, c]))
  const fresh = cs.filter(c => created(c).startsWith(ym))
  const bks = alive(bookings).filter(b => !/ถอน|ยกเลิก/.test(b.status || ''))
  const bookedIds = new Set(bks.map(b => b.customerId).filter(Boolean))
  cs.forEach(c => { if (c.bookingId) bookedIds.add(c.id) })
  const won = fresh.filter(c => bookedIds.has(c.id) || ['booking', 'delivered'].includes(c.stage)).length
  const lost = fresh.filter(c => c.isLost).length
  const byBk = new Map(cs.filter(c => c.bookingId).map(c => [c.bookingId, c]))
  const custOf = b => byBk.get(b.id) || (b.customerId && byId.get(b.customerId))
  const gaps = bks.filter(b => ymd(b.bookingDate).startsWith(ym) && custOf(b))
    .map(b => dnum(b.bookingDate) - dnum(created(custOf(b)))).filter(n => Number.isFinite(n) && n >= 0)
  const avg = gaps.length ? Math.round(gaps.reduce((a, n) => a + n, 0) / gaps.length) : null
  const word = prev ? 'เดือนก่อน' : 'เดือนนี้'
  const lines = [`📈 อัตราปิดการขาย${word} (${ym.slice(5, 7)}/${+ym.slice(0, 4) + 543})`,
    fresh.length ? `👥 ลูกค้าใหม่ ${fresh.length} คน → จองแล้ว ${won} คน (${Math.round(won / fresh.length * 100)}%)${lost ? ` · เสียดีล ${lost} คน` : ''}` : `👥 ${word}ยังไม่มีลูกค้าใหม่`,
    avg != null ? `⏱ ใบจอง${word} ${gaps.length} ใบ ใช้เวลาเฉลี่ย ${avg} วัน จากวันที่ลูกค้าเข้ามาถึงวันจอง` : bks.some(b => ymd(b.bookingDate).startsWith(ym)) ? `⏱ ใบจอง${word}ยังไม่ได้ผูกกับลูกค้า จึงคำนวณเวลาเฉลี่ยไม่ได้` : `⏱ ${word}ยังไม่มีใบจอง`]
  if (fresh.length && won / fresh.length < 0.2) lines.push('💡 ปิดได้ต่ำกว่า 20% — ชวนลูกค้าใหม่มาทดลองขับภายใน 7 วันแรก')
  // (v1.0.1493) รายเซลส์ — ลูกค้าใหม่ 90 วัน (เดือนเดียวมีน้อยเกิน) → จองแล้วกี่ % · วันเฉลี่ยจากเข้ามาถึงจอง · ต้องมี ≥ 3 คนต่อเซลส์
  if (bySeller) {
    const from = addDays(today, -90)
    const by = new Map()
    cs.filter(c => created(c) >= from && created(c) <= today && String(c.assignedTo || '').trim()).forEach(c => {
      const k = String(c.assignedTo).trim(); const r = by.get(k) || { name: k, n: 0, won: 0, days: [] }
      r.n++; if (bookedIds.has(c.id) || ['booking', 'delivered'].includes(c.stage)) r.won++
      by.set(k, r)
    })
    bks.filter(b => ymd(b.bookingDate) >= from && custOf(b)).forEach(b => {
      const c = custOf(b), k = String(b.salesName || c.assignedTo || '').trim(), r = by.get(k), d = dnum(b.bookingDate) - dnum(created(c))
      if (r && Number.isFinite(d) && d >= 0) r.days.push(d)
    })
    const rows = [...by.values()].filter(r => r.n >= 3).map(r => ({ ...r, rate: r.won / r.n, avg: r.days.length ? Math.round(r.days.reduce((a, x) => a + x, 0) / r.days.length) : null }))
    if (fast) rows.sort((a, b) => (a.avg ?? 1e9) - (b.avg ?? 1e9) || b.rate - a.rate); else rows.sort((a, b) => b.rate - a.rate || b.won - a.won)
    if (rows.length) {
      lines.push('', `👤 รายเซลส์ — ลูกค้าใหม่ 90 วันล่าสุด${fast ? ' (ปิดเร็วสุดก่อน)' : ''}`)
      rows.slice(0, 8).forEach((r, i) => lines.push(`${i + 1}. ${r.name} — ${r.won}/${r.n} คน (${Math.round(r.rate * 100)}%)${r.avg != null ? ` · เฉลี่ย ${r.avg} วันถึงจอง` : ''}`))
      if (fast && !rows.some(r => r.avg != null)) lines.push('ℹ️ ใบจองยังไม่ได้ผูกกับลูกค้า จึงยังวัดความเร็วในการปิดไม่ได้ — เรียงตาม % แทน')
    } else lines.push('', '👤 รายเซลส์: ข้อมูลยังน้อย (ต้องมีลูกค้าใหม่อย่างน้อย 3 คนต่อคนใน 90 วัน)')
  }
  // (v1.0.1420) ช่องทางไหนปิดได้จริง (ลูกค้าที่เข้ามา 1–12 เดือนก่อน) — ข้อมูลไม่พอไม่แสดง
  const conv = sourceConversion(cs, Date.parse(today + 'T12:00:00Z'))
  // (v1.0.1497) "ลูกค้าจองมาจากช่องทางไหนมากสุด" แต่ข้อมูลยังไม่พอคิดอัตรา → นับลูกค้าที่จองแล้ว (เข้ามาใน 180 วัน) ตามช่องทาง
  if (bySource && !conv) {
    const from = addDays(today, -180), by = {}
    const wonC = cs.filter(c => created(c) >= from && created(c) <= today && (bookedIds.has(c.id) || ['booking', 'booked', 'delivered'].includes(c.stage)))
    wonC.forEach(c => { const k = sourceLabel[normSource(c.source)] || sourceName(c.source, 'ไม่ระบุช่องทาง'); by[k] = (by[k] || 0) + 1 })
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1])
    if (rows.length) lines.push('', `📣 ลูกค้าที่จองแล้ว แยกตามช่องทาง (เข้ามาใน 180 วัน · ${wonC.length} คน)`, ...rows.slice(0, 6).map(([k, v]) => `• ${k} ${v} คน (${Math.round(v / wonC.length * 100)}%)`))
    else lines.push('', '📣 ยังไม่มีลูกค้าที่จองแล้วใน 180 วัน จึงยังแยกตามช่องทางไม่ได้')
  }
  if (conv) {
    const list = [...conv.bySource.values()].sort((a, b) => b.rate - a.rate)
    lines.push(`📣 ช่องทางที่ปิดได้จริง (ลูกค้า 1–12 เดือนก่อน · เฉลี่ย ${Math.round(conv.overall * 100)}%)`)
    list.slice(0, 5).forEach(r => lines.push(`• ${r.label} ${Math.round(r.rate * 100)}% (${r.won}/${r.n})`))
  }
  return { n: fresh.length, text: lines.join('\n') }
}

// (v1.0.1097) โทรแล้วไม่รับสาย (ไทม์ไลน์ comm_logs + นัดที่ปิดด้วยผล "ไม่รับสาย") ใน N วันล่าสุด ที่ยังไม่ได้คุยกันหลังจากนั้น
const NOANS = /ไม่รับสาย|โทรไม่ติด|ติดต่อไม่ได้|📵/
export function noAnswerAnswer(customers, logs, followups, { today, range = 14 }) {
  const from = addDays(today, -range)
  const byId = new Map(alive(customers).map(c => [c.id, c]))
  const ev = new Map()
  const put = (id, d, note) => { if (!id || !byId.has(id) || !d || d < from || d > today) return; const o = ev.get(id); if (!o || o.d < d) ev.set(id, { d, note }) }
  alive(logs).forEach(l => { if (NOANS.test(String(l.note || ''))) put(l.customerId, ymd(l.createdAt), l.note) })
  alive(followups).forEach(f => { if (f.status === 'done' && NOANS.test(String(f.result || ''))) put(f.customerId, ymd(f.updatedAt) || ymd(f.dueDate), f.result) })
  const list = [...ev.entries()].map(([id, e]) => ({ c: byId.get(id), ...e }))
    .filter(({ c, d }) => !c.isLost && !(ymd(c.lastContactAt) > d)).sort((a, b) => b.d.localeCompare(a.d))
  if (!list.length) return { n: 0, text: `📵 ${range} วันล่าสุดไม่มีลูกค้าที่โทรแล้วไม่รับสายค้างอยู่` }
  return { n: list.length, text: [`📵 โทรแล้วไม่รับสาย ${list.length} คน (${range} วันล่าสุด · ยังไม่ได้คุยกันหลังจากนั้น)`,
    ...list.slice(0, MAX).map(({ c, d }) => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''} · โทรไม่ติด ${dmy(d)}${c.phone ? ' · 📞 ' + c.phone : ''}`),
    ...more(list.length), '💡 ลองโทรคนละช่วงเวลา (เย็นหลัง 17:00) หรือส่ง LINE สั้นๆ ก่อนโทร'].join('\n') }
}

// (v1.0.1097) ลูกค้า HOT (ยังไม่จอง ไม่เสียดีล) แยกตามเซลส์ผู้ดูแล
export function hotBySellerAnswer(customers) {
  const hot = alive(customers).filter(c => c.temperature === 'hot' && !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage))
  if (!hot.length) return { n: 0, text: '🔥 ตอนนี้ยังไม่มีลูกค้า HOT ที่ยังไม่จอง' }
  const by = {}
  hot.forEach(c => { const k = String(c.assignedTo || '').trim() || 'ยังไม่มีผู้ดูแล'; by[k] = (by[k] || 0) + 1 })
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1])
  return { n: hot.length, text: [`🔥 ลูกค้า HOT ที่ยังไม่จอง ${hot.length} คน แยกตามเซลส์`, ...rows.map(([k, n], i) => `${i + 1}. ${k} — ${n} คน`),
    rows[0][1] >= 2 * (rows[1]?.[1] || 0) && rows.length > 1 ? `💡 ${rows[0][0]} ถือ HOT เยอะสุด — ช่วยกระจายหรือเร่งนัดทดลองขับ` : '💡 โทรนัดทดลองขับลูกค้า HOT ภายในสัปดาห์นี้'].join('\n') }
}

// (v1.0.1097) PDI ที่ยังไม่ผ่าน (รอตรวจ/กำลังตรวจ/ไม่ผ่าน) · เรียงจากเริ่มนานสุด
const PDI_TH = { pending: '⏳ รอตรวจ', inprogress: '🔧 กำลังตรวจ', failed: '❌ ไม่ผ่าน', rectified: '🔁 แก้ไขแล้ว รอตรวจซ้ำ' }
export function pdiAnswer(pdis, { today }) {
  const list = alive(pdis).filter(p => ['pending', 'inprogress', 'failed', 'rectified'].includes(p.status)).sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')))
  if (!list.length) return { n: 0, text: '✅ ไม่มีรถค้างตรวจ PDI' }
  const t0 = dnum(today)
  const cnt = Object.keys(PDI_TH).map(k => [k, list.filter(p => p.status === k).length]).filter(([, n]) => n)
  return { n: list.length, text: [`🔧 รถที่ยังไม่ผ่าน PDI ${list.length} คัน · ${cnt.map(([k, n]) => `${PDI_TH[k]} ${n}`).join(' · ')}`,
    ...list.slice(0, MAX).map(p => `• ${carOf(p) || 'รถ'}${p.color ? ' สี' + p.color : ''}${p.vin ? ' · VIN …' + String(p.vin).slice(-6) : ''} · ${PDI_TH[p.status]}${dnum(p.startDate) != null ? ` · ${t0 - dnum(p.startDate)} วัน` : ''}${(p.techName || p.inspector) ? ' · 👤 ' + (p.techName || p.inspector) : ''}`),
    ...more(list.length), list.some(p => p.status === 'failed') ? '💡 แก้คันที่ไม่ผ่านก่อน — ถ้ามีนัดส่งมอบจะได้ไม่เลื่อน' : ''].filter(Boolean).join('\n') }
}

// (v1.0.1107) รถที่รับเข้าสต็อกล่าสุด (vehicles.arrivedAt)
export function arrivedAnswer(vehicles, { today, days = 7 }) {
  // (v1.0.1486) days 'yesterday' = เมื่อวานวันเดียว
  const to = days === 'yesterday' ? addDays(today, -1) : today
  const from = days === 'month' ? today.slice(0, 7) + '-01' : days === 'yesterday' ? to : addDays(today, -(days - 1))
  const label = days === 'month' ? 'เดือนนี้' : days === 'yesterday' ? 'เมื่อวาน' : days === 1 ? 'วันนี้' : 'ในรอบ 7 วัน'
  const list = alive(vehicles).filter(v => { const d = ymd(v.arrivedAt); return d && d >= from && d <= to }).sort((a, b) => ymd(b.arrivedAt).localeCompare(ymd(a.arrivedAt)))
  if (!list.length) return { n: 0, text: `🚙 ${label}ยังไม่มีรถรับเข้าสต็อก (${from === to ? dmy(from) : `${dmy(from)}–${dmy(to)}`})` }
  const by = {}
  list.forEach(v => { const k = carOf(v) || 'ไม่ระบุรุ่น'; by[k] = (by[k] || 0) + 1 })
  const sold = list.filter(v => v.status && v.status !== 'available' && v.status !== 'transit').length
  return { n: list.length, text: [`🚙 รถเข้าสต็อก${label} ${list.length} คัน (${from === to ? dmy(from) : `${dmy(from)}–${dmy(to)}`})${sold ? ` · จอง/ขายไปแล้ว ${sold} คัน` : ''}`,
    Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · '),
    ...list.slice(0, MAX).map(v => `• ${dmy(ymd(v.arrivedAt))} ${carOf(v) || 'รถ'}${v.color ? ' ' + v.color : ''}${v.status === 'available' ? ' · พร้อมขาย' : ''}`), ...more(list.length)].join('\n') }
}

// (v1.0.1103) ลูกค้ารับรถแล้วแต่ยังไม่ได้ป้ายขาว (จากใบจอง: ส่งมอบแล้ว ไม่มี whitePlate) · รับรถเกิน 45 วันขึ้นก่อน
// (v1.0.1566) ป้ายขาวมาแล้ว: ยังไม่แจ้งลูกค้า (แจ้งลูกค้า ≠ Y) → ลูกค้ายังไม่มารับ (รับป้ายขาว ≠ Y) · ใช้เฉพาะช่องที่ร้านกรอกจริง
const ynY = v => /^(?:Y|YES|TRUE|✓)$/i.test(String(v ?? '').trim())
export function plateNotifyAnswer(bookings, { today, days = 180 }) {
  const rows = plateRows(bookings, { today, days }).filter(r => r.white)
  const live = alive(bookings)
  const useN = live.some(b => ynY(b.customerNotified)), useR = live.some(b => ynY(b.whitePlateReceived))
  if (!useN && !useR) return { n: 0, text: '🟦 ยังไม่มีใบไหนกรอกช่อง "แจ้งลูกค้า" / "รับป้ายขาว" ใน Sheet เป็น Y — กรอกแล้วกด 🔄 ซิงก์ Sheet จะตามได้ว่าใครยังไม่มารับป้าย' }
  const notTold = useN ? rows.filter(r => !ynY(r.b.customerNotified) && !ynY(r.b.whitePlateReceived)) : []
  const notPicked = useR ? rows.filter(r => !ynY(r.b.whitePlateReceived) && (!useN || ynY(r.b.customerNotified))) : []
  if (!notTold.length && !notPicked.length) return { n: 0, text: `✅ ป้ายขาวที่มาแล้ว (รับรถใน ${days} วัน) แจ้งลูกค้า/ลูกค้ารับครบแล้ว` }
  const line = r => `• ${nm(r.b)} · ป้าย ${r.white}${r.b.phone ? ' · ☎️ ' + r.b.phone : ''}${r.b.salesName ? ' · 👤 ' + r.b.salesName : ''}`
  return { n: notTold.length + notPicked.length, text: [
    ...(notTold.length ? [`📣 ป้ายขาวมาแล้ว ยังไม่แจ้งลูกค้า ${notTold.length} คัน`, ...notTold.slice(0, MAX).map(line), ...more(notTold.length)] : []),
    ...(notPicked.length ? [`${notTold.length ? '\n' : ''}🪪 แจ้งแล้ว ลูกค้ายังไม่มารับป้าย ${notPicked.length} คัน`, ...notPicked.slice(0, MAX).map(line), ...more(notPicked.length)] : []),
    '💡 โทรแจ้ง/นัดรับ แล้วติ๊ก Y ในช่อง แจ้งลูกค้า / รับป้ายขาว ใน Sheet'].join('\n') }
}

// (v1.0.2722) ราคาของแต่ง/อุปกรณ์เสริม — คำที่ต้องมี: ชื่อของแต่ง + คำถามราคา (ไม่ใช่เรื่องโปร/แถม)
const ACC_WORDS = /ของแต่ง|อุปกรณ์เสริม|อุปกรณ์ตกแต่ง|ฟิล์ม|เคลือบแก้ว|เคลือบเซรามิก|ceramic|wall\s*charger|ที่ชาร์จ|สายชาร์จ|พรม|ถาดท้าย|กล้องหน้า|กล้องติดรถ|แผ่นยาง|กันรอย/i
export function accQuestion(q) {
  const s = String(q || '').trim()
  if (!ACC_WORDS.test(s) || /แถม|โปร|ฟรี|แคมเปญ|ส่วนลด|ขาย\s*ได้|ยอดขาย/.test(s)) return null // (v1.0.3208) "ของแต่งขายได้เท่าไหร่" = ยอดขาย (addonsales)
  const all = /(?:ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)).{0,12}(?:มีอะไร|ทั้งหมด|รายการ|อะไรบ้าง)|(?:มีอะไร|อะไรบ้าง).{0,12}(?:ของแต่ง|อุปกรณ์)/.test(s)
  if (!all && !/ราคา|กี่บาท|เท่าไห?ร่|เท่าไร|ค่า(?:ติด|ฟิล์ม|เคลือบ)/.test(s)) return null
  const words = s.replace(/ราคา|กี่บาท|เท่าไห?ร่|เท่าไร|ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?|มีอะไรบ้าง|อะไรบ้าง|มีอะไร|ทั้งหมด|รายการ|ครับ|ค่ะ|คะ|หน่อย|ขอ|บอก|ดู|ของ|ตัว|ชุด|ติดตั้ง|\?/gi, ' ').split(/\s+/).filter(w => w.length >= 2)
  return { all, words }
}
export function accAnswer(list = [], spec = {}, { car = '' } = {}) {
  const items = (list || []).filter(a => a && a.name && Number(a.price) > 0)
  if (!items.length) return { n: 0, text: 'ℹ️ ยังไม่มีรายการของแต่งในแอป — ตั้งได้ที่ Master Data (อุปกรณ์เสริม) หรือโยนใบราคาของแต่งให้ AI ที่ 📥 โยนเอกสารให้ AI' }
  const k = x => String(x || '').toLowerCase().replace(/\s+/g, '')
  const hit = spec.all || !(spec.words || []).length ? items : items.filter(a => spec.words.some(w => k(a.name).includes(k(w))))
  // (v1.0.2942) ชื่อไม่ตรงคำต่อคำ ("พรมปูพื้น" ↔ "พรมรถยนต์ Premium") → ของชนิดเดียวกัน
  const stem = hit.length ? '' : (spec.words || []).map(w => (String(w).match(/^(?:พรม|ฟิล์ม|กล้อง|ผ้ายาง|แผ่นยาง|เคลือบ|ที่ชาร์จ|ม่าน|คิ้ว)/) || [''])[0]).find(Boolean) || ''
  const near = stem ? items.filter(a => k(a.name).includes(stem)) : []
  const list2 = hit.length ? hit : near.length ? near : items
  const b = n => Number(n || 0).toLocaleString('en-US')
  const MAX = 15
  const line = a => { const pv = a.priceByVehicle && Object.keys(a.priceByVehicle).length; return `• ${a.name} — ${b(a.price)} บาท${pv ? ' (บางรุ่นราคาต่าง ดูในใบเสนอราคา)' : ''}` }
  return { n: list2.length, text: [hit.length ? `🧩 ราคาของแต่ง${spec.all ? 'ทั้งหมด' : ''} ${list2.length} รายการ` : near.length ? `🧩 ไม่มีชื่อ "${(spec.words || []).join(' ')}" ตรงตัว — ที่ใกล้เคียง ${near.length} รายการ` : `🧩 ไม่เจอ "${(spec.words || []).join(' ')}" — รายการของแต่งที่มี ${items.length} รายการ`, ...list2.slice(0, MAX).map(line), list2.length > MAX ? `…อีก ${list2.length - MAX} รายการ` : '', '💡 ใส่ในใบเสนอราคาได้ที่ช่อง "อุปกรณ์เสริม"'].filter(Boolean).join('\n') }
}
// (v1.0.2956) "ป้ายแดง ก-0041 อยู่กับใคร" / "ทะเบียน 1กข 1234 ของใคร" → เลขป้าย
export function plateOwnerAsk(s) {
  const P = '((?:\\d{1,2}\\s*)?[ก-ฮ]{1,3}\\s*-?\\s*\\d{1,5})'
  const m = String(s || '').trim().match(new RegExp(`^(?:รถ)?\\s*(?:ป้ายแดง|ป้ายขาว|ป้ายทะเบียน|ป้าย|เลขทะเบียน|ทะเบียน)\\s*(?:รถ)?\\s*${P}\\s*(?:คือ|เป็น)?\\s*(?:ของ|อยู่\\s*(?:กับ|ที่)|รถ)?\\s*(?:ใคร|คันไหน|ลูกค้าคนไหน)`))
    || String(s || '').trim().match(new RegExp(`^ใคร\\s*(?:ใช้|ถือ|ได้|เป็นเจ้าของ)\\s*(?:รถ)?\\s*(?:ป้ายแดง|ป้ายขาว|ป้ายทะเบียน|ป้าย|ทะเบียน)\\s*${P}`))
  return m ? m[1].replace(/\s+/g, ' ').trim() : ''
}
// (v1.0.3236) "ประชุมครั้งหน้าวันไหน" / "พรุ่งนี้มีประชุมไหม" → นัดประชุมในปฏิทิน (สรุป/มติประชุม = อีกเรื่อง)
// (v1.0.3261) "เดือนนี้เหลือกี่วันทำการ" → นับถึงสิ้นเดือน หักวันหยุดที่ตั้งไว้ในปฏิทินวันหยุด
export function workdaysAsk(q) {
  const s = String(q || '').replace(/\s+/g, '').replace(/[?？]+$|(?:ครับ|คะ|ค่ะ)$/g, '')
  return /^(?:เดือนนี้)?(?:ยัง)?เหลือ(?:อีก)?กี่วัน(?:ทำการ|ทำงาน|ขาย)?(?:เดือนนี้|ถึงสิ้นเดือน|จะสิ้นเดือน|จะหมดเดือน|หมดเดือน)?$|^อีกกี่วัน(?:จะ)?(?:สิ้น|หมด)เดือน(?:นี้)?$/.test(s) && /เดือน/.test(s) ? { kind: 'workdays' } : null
}
export function workdaysAnswer(holidays, { today }) {
  const [y, m, d] = today.split('-').map(Number), end = new Date(Date.UTC(y, m, 0)).getUTCDate(), ym = today.slice(0, 7), left = end - d + 1
  const all = alive(holidays).filter(h => { const x = String(h.date || '').slice(0, 10); return x >= today && x.slice(0, 7) === ym }).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const part = h => h.showroomOpen !== false // วันหยุดธนาคาร/หยุดบางฝ่าย ร้านยังขายได้ (เกณฑ์เดียวกับ closedDay)
  const shop = all.filter(h => !part(h)), days = new Set(shop.map(h => String(h.date).slice(0, 10))).size
  const dm = x => `${x.slice(8, 10)}/${x.slice(5, 7)}/${Number(x.slice(0, 4)) + 543}`
  return { n: left - days, text: [`📅 เดือนนี้เหลือ ${left} วัน (รวมวันนี้)${days ? ` · หักวันหยุดร้าน ${days} วัน เหลือวันขาย ${left - days} วัน` : ' · ไม่มีวันหยุดร้านที่ตั้งไว้'}`,
    ...all.slice(0, 6).map(h => `🏖 ${dm(String(h.date))} ${h.name || 'วันหยุด'}${part(h) ? ` (โชว์รูมเปิด${h.departments?.length ? ` หยุดเฉพาะ ${h.departments.join(', ')}` : ''})` : ''}`),
    '💡 พิมพ์ "ต้องขายอีกกี่คันถึงเป้า" ดูว่าต้องส่งวันละกี่คัน'].join('\n') }
}
// ประชุมมาจากปฏิทินงาน (type meeting) หน้าบันทึกประชุม (meeting_minutes) และหน้าประชุมทีมเดิม (team_meetings)
export const allMeetings = (events = [], team = [], minutes = []) => [...(events || []), ...[...(team || []), ...(minutes || [])].filter(t => t && !t.done && t.status !== 'completed').map(t => ({ ...t, type: 'meeting' }))]
export function meetingAsk(q) {
  const s = String(q || '').replace(/\s+/g, '').replace(/[?？]+$|(?:ครับ|คะ|ค่ะ)$/g, '')
  const day = /พรุ่งนี้/.test(s) ? 'tomorrow' : /วันนี้/.test(s) ? 'today' : ''
  const t = s.replace(/พรุ่งนี้|วันนี้/g, '')
  const hit = /^(?:(?:นัด)?ประชุม(?:ทีม)?(?:ครั้ง(?:หน้า|ต่อไป))?(?:คือ)?(?:วันไหน|เมื่อไหร่|เมื่อไร|กี่โมง))$/.test(t) || /^(?:นัด)?ประชุม(?:ทีม)?ครั้ง(?:หน้า|ต่อไป)$/.test(t)
    || (/^มี(?:นัด)?ประชุม(?:ทีม)?(?:ไหม|มั้ย|บ้างไหม|อะไรบ้าง|กี่โมง)$/.test(t)) || (!!day && /^มี(?:นัด)?ประชุม(?:ทีม)?$/.test(t))
  return hit ? { kind: 'meetings', ...(day ? { day } : {}) } : null
}
export function meetingsAnswer(events, { today, day = '' }) {
  const want = day === 'tomorrow' ? new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10) : day ? today : ''
  const list = alive(events).filter(e => e.type === 'meeting' && String(e.date || '') && (want ? e.date === want : e.date >= today))
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
  const when = day === 'tomorrow' ? 'พรุ่งนี้' : day ? 'วันนี้' : ''
  if (!list.length) return { n: 0, text: `👥 ${when ? `${when}ไม่มี` : 'ยังไม่มี'}นัดประชุมในปฏิทิน\n💡 เพิ่มได้ที่หน้าปฏิทิน เลือกประเภท "ประชุม"` }
  const d = x => x.split('-').reverse().map((v, i) => i === 2 ? String(+v + 543) : v).join('/')
  return { n: list.length, text: [`👥 ${when ? `ประชุม${when}` : 'ประชุมที่จะถึง'}`, ...list.slice(0, 5).map(e => `• ${d(e.date)}${e.time ? ' ' + e.time : ''} — ${e.title || 'ประชุม'}${e.assignee ? ' · 👤 ' + e.assignee : ''}`), ...(list.length > 5 ? [`…และอีก ${list.length - 5} นัด`] : [])].join('\n') }
}
// (v1.0.3240) "กิจกรรมเดือนหน้า" / "ปฏิทินสัปดาห์นี้" / "เดือนหน้ามีงานอะไรบ้าง" / "อบรมวันไหน" → งานในปฏิทิน (อีเวนต์ กิจกรรม ประชุม อบรม เดดไลน์) + วันหยุดร้าน
const CAL_KIND = { event: '🎪', activity: '🎉', meeting: '👥', training: '🎓', deadline: '🎯', reminder: '⏰', other: '📌' }
export function calEventAsk(q) {
  const s = String(q || '').replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คะ|ค่ะ|หน่อย)+$/, '')
  const P = '(สัปดาห์นี้|อาทิตย์นี้|สัปดาห์หน้า|อาทิตย์หน้า|เดือนนี้|เดือนหน้า)'
  const m = s.match(new RegExp(`^(?:ขอ|ดู)?(?:กิจกรรม|ปฏิทิน(?:งาน)?|ตารางกิจกรรม|งานในปฏิทิน)(?:ของ)?(?:ร้าน|ทีม|โชว์รูม)?${P}?(?:มี)?(?:อะไร)?(?:บ้าง)?$`))
    || s.match(new RegExp(`^${P}(?:ร้าน|ทีม)?มี(?:งาน|กิจกรรม|อีเวนต์|อีเว้นต์)?อะไร(?:บ้าง)?$`))
    || s.match(new RegExp(`^(?:ร้าน|ทีม)?มี(?:งาน|กิจกรรม)อะไร${P}(?:บ้าง)?$`))
    || s.match(new RegExp(`^(?:มี)?(?:อบรม|เทรนนิ่ง|training|เดดไลน์|deadline)(?:อะไร)?${P}?(?:วันไหน|เมื่อไหร่|เมื่อไร|ไหม|มั้ย|บ้าง)?$`, 'i'))
  if (!m) return null
  const p = m[1] || ''
  const period = /หน้า/.test(p) ? (/เดือน/.test(p) ? 'nextmonth' : 'nextweek') : /เดือน/.test(p) ? 'month' : p ? 'week' : 'next30'
  const only = /อบรม|เทรนนิ่ง|training/i.test(s) ? 'training' : /เดดไลน์|deadline/i.test(s) ? 'deadline' : ''
  return { kind: 'calevents', period, ...(only ? { only } : {}) }
}
export function calEventsAnswer(events, holidays, { today, period = 'next30', only = '' }) {
  const add = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
  const y = +today.slice(0, 4), mo = +today.slice(5, 7)
  const mStart = k => new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 10)
  const dow = (new Date(today).getUTCDay() + 6) % 7 // จันทร์ = 0
  const [from, to, word] = period === 'week' ? [today, add(today, 6 - dow), 'สัปดาห์นี้'] : period === 'nextweek' ? [add(today, 7 - dow), add(today, 13 - dow), 'สัปดาห์หน้า']
    : period === 'month' ? [today, add(mStart(1), -1), 'เดือนนี้'] : period === 'nextmonth' ? [mStart(1), add(mStart(2), -1), 'เดือนหน้า'] : [today, add(today, 29), '30 วันข้างหน้า']
  const d = x => x.split('-').reverse().map((v, i) => i === 2 ? String(+v + 543) : v).join('/')
  const ev = alive(events).filter(e => CAL_KIND[e.type || 'other'] && (!only || e.type === only)).map(e => ({ date: String(e.date || '').slice(0, 10), time: e.time || '', text: `${CAL_KIND[e.type || 'other']} ${e.title || 'กิจกรรม'}${e.assignee ? ' · 👤 ' + e.assignee : ''}` }))
  const hol = only ? [] : alive(holidays).map(h => ({ date: String(h.date || '').slice(0, 10), time: '', text: `🏖 ${h.name || 'วันหยุด'}` }))
  const list = [...ev, ...hol].filter(x => x.date >= from && x.date <= to).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  const what = only === 'training' ? 'อบรม' : only === 'deadline' ? 'เดดไลน์' : 'กิจกรรม/งานในปฏิทิน'
  if (!list.length) return { n: 0, text: `📅 ${word} (${d(from)}–${d(to)}) ยังไม่มี${what}\n💡 เพิ่มได้ที่หน้าปฏิทิน กด ＋ แล้วเลือกประเภท อีเว้นต์/กิจกรรม/ประชุม/อบรม` }
  return { n: list.length, text: [`📅 ${what} ${word} (${d(from)}–${d(to)}) ${list.length} รายการ`, ...list.slice(0, 12).map(x => `• ${d(x.date)}${x.time ? ' ' + x.time : ''} ${x.text}`), ...(list.length > 12 ? [`…และอีก ${list.length - 12} รายการ`] : [])].join('\n') }
}
// (v1.0.3227) "VIN LVTDB24B5RD000123 ของใคร" / "เลขตัวถัง 000123 คันของใคร" → ใบจองที่ผูกเลขตัวถังนั้น (พิมพ์แค่เลขท้าย 6 ตัวก็ได้)
export function vinOwnerAsk(s) {
  const m = String(s || '').trim().match(/^(?:รถ)?\s*(?:vin|เลข\s*ตัว\s*ถัง|เลข\s*ถัง|ตัวถัง|เลข\s*vin)\s*(?:เลขท้าย|ลงท้าย)?\s*([A-Za-z0-9-]{6,20})\s*(?:คัน)?\s*(?:นี้)?\s*(?:คือ|เป็น)?\s*(?:ของ|รถ)?\s*(?:ใคร|ลูกค้าคนไหน|ใบไหน)$/i)
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : ''
}
export function plateAnswer(bookings, { today, days = 180, no = '', vin = '' }) {
  if (vin) {
    const k = v => String(v || '').replace(/[^0-9A-Z]/gi, '').toUpperCase(), hit = alive(bookings).filter(b => !/ถอน|ยกเลิก/.test(b.status || '') && k(b.vin).endsWith(k(vin)))
    if (!hit.length) return { n: 0, text: `🔎 ไม่พบเลขตัวถัง ${vin} ในใบจองที่คุณดูได้\n💡 รถที่ยังไม่ผูกลูกค้า ดูได้ที่หน้าสต็อก` }
    return { n: hit.length, text: [`🔎 เลขตัวถัง ${vin}`, ...hit.slice(0, MAX).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · ${b.status || '-'}${b.salesName ? ' · 👤 ' + b.salesName : ''}`), ...more(hit.length)].join('\n') }
  }
  if (no) {
    const k = v => String(v || '').replace(/[^0-9ก-๙a-z]/gi, ''), hit = alive(bookings).filter(b => !/ถอน|ยกเลิก/.test(b.status || '') && [b.redPlate, b.whitePlate].some(p => k(p) && k(p) === k(no)))
      .sort((a, b) => (k(a.whitePlate) ? 1 : 0) - (k(b.whitePlate) ? 1 : 0) || String(deliveredOn(b)).localeCompare(String(deliveredOn(a))))
    if (!hit.length) return { n: 0, text: `🪪 ไม่พบป้าย ${no} ในใบจอง\n💡 มีสมุดคุมป้ายแดง ถ่ายรูปโยนให้ AI อ่านได้ ระบบใส่เลขป้ายในใบจองให้` }
    return { n: hit.length, text: [`🪪 ป้าย ${no}`, ...hit.slice(0, MAX).map(b => { const red = k(b.redPlate) === k(no), white = k(b.whitePlate); return `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${deliveredOn(b) ? ` · ${b.status === 'ส่งมอบแล้ว' ? '' : 'นัด'}รับรถ ${dmy(deliveredOn(b))}` : ''}${red ? (white ? ` · ได้ป้ายขาว ${b.whitePlate} แล้ว ป้ายแดงควรคืนแล้ว` : ' · 🟥 ใช้ป้ายแดงนี้อยู่') : ' · ป้ายขาว'}${b.phone ? ' · 📞 ' + b.phone : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}` })].join('\n') }
  }
  const list = plateRows(bookings, { today, days }).filter(r => !r.white)
  if (!list.length) return { n: 0, text: `✅ ลูกค้าที่รับรถใน ${days} วันนี้ได้ป้ายขาวครบแล้ว (หรือยังไม่มีใครรับรถ)` }
  const late = list.filter(x => x.late).length
  return { n: list.length, text: [`🟥 รับรถแล้วยังไม่ได้ป้ายขาว ${list.length} คัน${late ? ` · เกิน ${PLATE_LATE_DAYS} วัน ${late} คัน` : ''}`,
    ...list.slice(0, MAX).map(({ b, age, red }) => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · รับรถ ${dmy(deliveredOn(b))} (${age} วัน)${red ? ' · ป้ายแดง ' + red : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`),
    ...more(list.length), late ? `💡 ตามงานทะเบียนคันที่เกิน ${PLATE_LATE_DAYS} วันก่อน แล้วกรอกเลขป้ายขาวในหน้าติดตามทะเบียน` : '💡 ได้เลขทะเบียนแล้วกรอก "ป้ายขาว" ในหน้าติดตามทะเบียน รายการนี้จะหายไปเอง'].join('\n') }
}

// (v1.0.1097) การลาของพนักงาน (อนุมัติแล้ว + รออนุมัติ) ที่ครอบวันนั้น
const LEAVE_TH = { sick: '🤒 ลาป่วย', personal: '📋 ลากิจ', annual: '🏖 ลาพักร้อน', maternity: '👶 ลาคลอด', ordain: '🧡 ลาบวช', unpaid: '💔 ลาไม่รับค่าจ้าง' }
export function leaveAnswer(rows, { today, day = 'today', wd = -1, next = false, rank = false, prev = false, dom = 0, mon = 0 }) {
  // เดือนก่อน: ถอยวันอ้างอิงไปวันสุดท้ายของเดือนก่อน
  if (prev && day === 'month') today = addDays(today.slice(0, 8) + '01', -1)
  let nextM = false // (v1.0.3213) "ใครลาพักร้อนเดือนหน้า" (เดิมตอบวันนี้)
  if (day === 'nextmonth') { nextM = true; day = 'month'; today = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1)).toISOString().slice(0, 10) }
  const from = apptDate(today, { day, wd, next, dom, mon })
  // (v1.0.1117) "ใครลางานเดือนนี้" → ทั้งเดือน (1 ถึงสิ้นเดือน)
  const mEnd = addDays(new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1)).toISOString().slice(0, 10), -1)
  const from0 = day === 'month' ? today.slice(0, 8) + '01' : from
  const to = day === 'month' ? mEnd : day === 'week' ? addDays(today, 6) : from
  const list = alive(rows).filter(r => ['approved', 'pending'].includes(r.status) && ymd(r.from) <= to && (ymd(r.to) || ymd(r.from)) >= from0)
    .sort((a, b) => ymd(a.from).localeCompare(ymd(b.from)))
  const word = day === 'month' ? `${prev ? 'เดือนก่อน' : nextM ? 'เดือนหน้า' : 'เดือนนี้'} (${dmy(from0)}–${dmy(to)})` : day === 'week' ? `7 วันนี้ (${dmy(from)}–${dmy(to)})` : `${dayWord(day, wd)} ${dmy(from)}`
  if (!list.length) return { n: 0, text: `👥 ${word} ไม่มีพนักงานลา` }
  const pend = list.filter(r => r.status === 'pending').length
  if (rank) {
    const by = new Map()
    list.forEach(r => { const k = r.staff || 'พนักงาน'; by.set(k, (by.get(k) || 0) + 1) })
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])
    return { n: list.length, text: [`👥 การลา${word} — ${list.length} ใบ${pend ? ` (รออนุมัติ ${pend})` : ''}`, ...top.slice(0, MAX).map(([k, n], i) => `${i + 1}. ${k} — ${n} ครั้ง`)].join('\n') }
  }
  return { n: list.length, text: [`👥 พนักงานลา${word} — ${list.length} คน${pend ? ` (รออนุมัติ ${pend})` : ''}`,
    ...list.slice(0, MAX).map(r => `• ${r.staff || 'พนักงาน'} · ${LEAVE_TH[r.type] || 'ลา'} · ${dmy(ymd(r.from))}${ymd(r.to) && ymd(r.to) !== ymd(r.from) ? '–' + dmy(ymd(r.to)) : ''}${r.status === 'pending' ? ' · ⏳ รออนุมัติ' : ''}`),
    ...more(list.length)].join('\n') }
}

// (v1.0.1116) ลูกค้าซ้ำ: เบอร์โทรเดียวกัน (ตัดขีด/ช่องว่าง เทียบ 9 หลักท้าย) หรือชื่อ-นามสกุลเดียวกันทุกตัวอักษร
export function dupAnswer(customers) {
  const live = alive(customers).filter(c => !c.isLost)
  const groups = new Map()
  const add = (k, c) => { if (!k) return; const g = groups.get(k) || []; if (!g.includes(c)) g.push(c); groups.set(k, g) }
  live.forEach(c => {
    const ph = String(c.phone || '').replace(/\D/g, '').slice(-9)
    if (ph.length === 9) add('p' + ph, c)
    const n = [c.firstName, c.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
    if (c.firstName && c.lastName && n.length >= 5) add('n' + n, c)
  })
  const dups = [...groups.entries()].filter(([, g]) => g.length > 1)
  const seen = new Set(), rows = []
  dups.forEach(([k, g]) => { const id = g.map(c => c.id).sort().join(','); if (seen.has(id)) return; seen.add(id); rows.push({ by: k[0] === 'p' ? 'เบอร์' : 'ชื่อ', g }) })
  if (!rows.length) return { n: 0, text: '✅ ไม่พบลูกค้าซ้ำ (เทียบเบอร์โทรและชื่อ-นามสกุล)' }
  return { n: rows.length, text: [`👥 พบลูกค้าที่น่าจะซ้ำ ${rows.length} กลุ่ม`,
    ...rows.slice(0, MAX).map(({ by, g }) => `• ${by}ซ้ำ: ${g.slice(0, 3).map(c => `${nm(c)}${c.assignedTo ? ' (' + c.assignedTo + ')' : ''}`).join(' · ')}${g.length > 3 ? ` +${g.length - 3}` : ''}`),
    ...more(rows.length), '💡 รวมรายชื่อซ้ำได้ที่หน้าจัดการลูกค้าซ้ำ'].join('\n') }
}

// (v1.0.1114) ลูกหนี้ที่บันทึกในหน้าลูกหนี้ (ไม่นับที่ชำระแล้ว) · ค้างนานก่อน
// (v1.0.1125) ยอดเงินสดย่อยคงเหลือ — สูตรเดียวกับหน้าเงินสดย่อย (วงเงินที่ร้านตั้ง + รับ − จ่าย ที่ไม่ใช่รออนุมัติ/ไม่อนุมัติ)
export function pettyAnswer(rows, { today, float }) {
  const limit = Number(float) > 0 ? Number(float) : null // ยังไม่ตั้งวงเงิน = บอกคงเหลือไม่ได้
  const ts = alive(rows)
  const settled = ts.filter(t => t.status !== 'pending' && t.status !== 'rejected')
  const bal = limit + settled.reduce((a, t) => a + (t.type === 'in' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0)), 0)
  const pend = ts.filter(t => t.status === 'pending' && t.type === 'out')
  const pendSum = pend.reduce((a, t) => a + (Number(t.amount) || 0), 0)
  const m = today.slice(0, 7)
  const outMonth = settled.filter(t => t.type !== 'in' && ymd(t.time).startsWith(m)).reduce((a, t) => a + (Number(t.amount) || 0), 0)
  return { n: 1, text: [limit == null ? '💵 เงินสดย่อย — ยังไม่ได้ตั้งวงเงิน จึงบอกยอดคงเหลือไม่ได้ (ตั้งที่หน้าเงินสดย่อย ปุ่ม ⚙ ตั้งวงเงิน)' : `💵 เงินสดย่อยคงเหลือ ${thb(bal)} (วงเงิน ${thb(limit)})`,
    `• จ่ายไปแล้วเดือนนี้ ${thb(outMonth)}`,
    pend.length ? `• รออนุมัติ ${pend.length} รายการ · ${thb(pendSum)}${limit != null && bal - pendSum < 0 ? ' ⚠️ ถ้าอนุมัติทั้งหมดเงินไม่พอ' : ''}` : '• ไม่มีรายการรออนุมัติ',
    limit != null && bal < limit * 0.2 ? `💡 เหลือน้อยแล้ว — เบิกเติมอีก ${thb(limit - bal)} ให้เต็มวงเงิน` : ''].filter(Boolean).join('\n') }
}

// (v1.0.3286) รวมใบแจ้งหนี้ วางบิล และบิลรอเก็บจากจุดรับเงิน (เดิมดูแค่หน้าลูกหนี้ ตอบว่าไม่มีทั้งที่มีใบแจ้งหนี้ค้าง) · inv = ถามเฉพาะใบแจ้งหนี้
export function debtAnswer(raw, today, { invoices = [], runs = [], bills = [], plans = [], leases = [], rents = [], sales = [], inv = false } = {}) {
  const rows = inv ? [] : openDebts(debtRows(raw, today))
  const other = waitingRows({ invoices, runs, bills: inv ? [] : bills, plans: inv ? [] : plans, leases: inv ? [] : leases, rents, sales: inv ? [] : sales, today }).filter(r => r.count).map(r => ({ customer: r.customer, phone: r.phone, amount: r.amount, dueDate: r.due, late: r.late, days: debtDays(r.due, today), note: r.src === 'bill' ? 'บิลรอเก็บ' : r.src === 'inst' ? r.desc : r.src === 'run' ? r.doc.runNo : r.doc.no, status: 'current' }))
  const list = [...rows, ...other].sort((a, b) => b.days - a.days || String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
  if (!list.length) return { n: 0, text: inv ? '🧾 ไม่มีใบแจ้งหนี้ที่ค้างชำระ 👍' : '💸 ไม่มีลูกหนี้ค้างชำระที่บันทึกไว้ 👍\nℹ️ นับจากหน้าลูกหนี้ ใบแจ้งหนี้ และบิลรอเก็บ' }
  const total = list.reduce((a, d) => a + d.amount, 0), late = list.filter(d => d.late), chase = toChase(rows, today)
  const when = d => d.days ? `ค้าง ${d.days} วัน` : d.dueDate ? `ครบกำหนด ${dmy(d.dueDate)}` : DEBT_STATUS[d.status].label
  return { n: list.length, text: [`${inv ? '🧾 ใบแจ้งหนี้ที่ยังไม่ได้เงิน' : other.length ? '💸 เงินที่รอเก็บ' : '💸 ลูกหนี้ค้างชำระ'} ${list.length} ${other.length ? 'รายการ' : 'ราย'} · รวม ${thb(total)}${late.length ? ` · เกินกำหนด ${late.length} ${other.length ? 'รายการ' : 'ราย'}` : ''}`,
    ...list.slice(0, MAX).map(d => `• ${d.customer || 'ลูกค้า'} — ${thb(d.amount)}${other.length && d.note && !d.type ? ` · ${d.note}` : ''} · ${when(d)}${d.promise ? ` · นัดจ่าย ${dmy(d.promise)}` : ''}${d.phone ? ' · 📞 ' + d.phone : ''}`), ...more(list.length),
    chase.length && chase.length < list.length ? `💡 ควรตามวันนี้ ${chase.length} ราย: ${chase.slice(0, 3).map(d => d.customer || 'ลูกค้า').join(', ')}` : ''].filter(Boolean).join('\n') }
}

/** (v1.0.3286) รับเงินวันนี้/เมื่อวานเท่าไหร่ จากจุดรับเงิน */
const PAY_LABEL = { cash: 'เงินสด', transfer: 'โอน', card: 'บัตร', cheque: 'เช็ค' }
export function cashDayAnswer({ payments = [], txns = [], deposits = [] }, { day, label = 'วันนี้' }) {
  const m = dayMoney({ payments: [...payments, ...depositPayments(deposits)], txns, day })
  if (!m.rows.length) return { n: 0, text: `💵 ${label}ยังไม่มีเงินเข้าที่จุดรับเงิน` }
  return { n: m.rows.length, text: [`💵 ${label}รับเงิน ${thb(m.total)} จาก ${m.rows.length} รายการ`, ...Object.entries(m.by).map(([k, v]) => `• ${PAY_LABEL[k] || 'อื่นๆ'} ${thb(v)}`),
    ...m.rows.slice(0, 5).map(p => `– ${p.customer || 'ไม่ระบุชื่อ'} ${thb(p.amount)}${p.desc && p.desc !== '—' ? ` · ${p.desc}` : ''}`), ...(m.rows.length > 5 ? [`…และอีก ${m.rows.length - 5} รายการ`] : [])].join('\n') }
}

/** (v1.0.3286) งานแต่งรถที่ยังไม่ส่งมอบ */
const CO_LABEL = { new: 'รับเรื่องแล้ว', routed: 'ส่งต่อแผนกแล้ว', po_issued: 'สั่งของแล้ว', install_scheduled: 'นัดติดตั้งแล้ว', installing: 'กำลังติดตั้ง', qc: 'รอตรวจงาน', issue_found: '⚠️ พบปัญหา', ready: '✅ เสร็จแล้ว รอส่งมอบ' }
export function customOpenAnswer(orders, today) {
  const list = (orders || []).filter(o => o && !o.deleted && !['delivered', 'cancelled'].includes(o.status))
    .sort((a, b) => String(a.installDate || '9').localeCompare(String(b.installDate || '9')))
  if (!list.length) return { n: 0, text: '🎨 ไม่มีงานแต่งรถค้างอยู่ 👍' }
  return { n: list.length, text: [`🎨 งานแต่งรถที่ยังไม่ส่งมอบ ${list.length} งาน`, ...list.slice(0, MAX).map(o => `• ${o.customerName || 'ลูกค้า'} ${o.vehicleModel || ''} · ${(o.items || []).map(i => i.name).slice(0, 2).join(', ')} · ${CO_LABEL[o.status] || o.status}${o.installDate ? ` · ติดตั้ง ${dmy(o.installDate)}${o.installDate < today && ['install_scheduled', 'installing'].includes(o.status) ? ' (เลยวันแล้ว)' : ''}` : ''}`.replace(/\s+·/g, ' ·')), ...more(list.length)].join('\n') }
}

// (v1.0.1503) ถอนจองไปซื้อคู่แข่ง: ยี่ห้อ/รุ่นที่บันทึก (cancelCompetitor) ในรอบ days วัน ตามวันที่ถอน (ไม่มีวันถอนใช้วันจอง)
export function wdCompAnswer(bookings, { today, days = 180 }) {
  const from = addDays(today, -days)
  const wd = alive(bookings).filter(b => CANCEL.test(b.status || '')).filter(b => { const d = String(b.cancelDate || b.bookingDate || '').slice(0, 10); return d >= from && d <= today })
  const comp = wd.filter(b => b.cancelCategory === 'competitor' || (!b.cancelCategory && b.cancelReason && classifyLostReason(b.cancelReason) === 'competitor'))
  const span = `${days} วันล่าสุด (${dmy(from)}–${dmy(today)})`
  if (!wd.length) return { n: 0, text: `↩️ ไม่มีใบจองที่ถอนใน ${span}` }
  if (!comp.length) return { n: 0, text: `↩️ ถอนจอง ${wd.length} ใบใน ${span} — ยังไม่มีใบที่บันทึกว่าไปซื้อยี่ห้อ/ร้านอื่น\nℹ️ ตอนกด ❌ ถอนจอง เลือกหมวด "ไปซื้อยี่ห้อ/ร้านอื่น" แล้วใส่ยี่ห้อ/รุ่น LAMI จะสรุปให้ได้` }
  const g = {}
  comp.forEach(b => { const k = String(b.cancelCompetitor || '').trim().replace(/\s+/g, ' ') || 'ไม่ได้ระบุยี่ห้อ'; const key = k.toUpperCase(); (g[key] ||= { label: k, n: 0 }).n++ })
  const rows = Object.values(g).sort((a, b) => b.n - a.n)
  return { n: comp.length, text: [`🥊 ถอนจองไปซื้อที่อื่น ${comp.length} จาก ${wd.length} ใบ · ${span}`,
    ...rows.slice(0, 8).map((r, i) => `${i + 1}. ${r.label} — ${r.n} ใบ`),
    ...comp.slice(0, 5).map(b => `• ${nm(b)}${carOf(b) ? ' · จอง ' + carOf(b) : ''}${b.cancelCompetitor ? ' → ' + b.cancelCompetitor : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`)].join('\n') }
}

// (v1.0.1114) ถอนจองแล้ว มีเงินมัดจำ ยังไม่คืน (สูตรเดียวกับหน้าคืนเงิน)
export function refundAnswer(bookings, { docs = false } = {}) {
  const amt = refundDue
  const all = alive(bookings).filter(b => b.status === 'ถอนจอง' && refundStatusOf(b) === 'รอคืนเงิน')
    .sort((a, b) => String(a.cancelDate || a.bookingDate || '').localeCompare(String(b.cancelDate || b.bookingDate || '')))
  // (v1.0.1503) "ใครยังไม่ได้ส่งเอกสารคืนจอง" → เฉพาะใบที่รอคืนเงินและยังไม่ส่งเอกสาร · ทุกแถวบอกสถานะเอกสาร
  const noDocs = all.filter(b => !refundDocsSent(b))
  const list = docs ? noDocs : all
  if (!list.length) return { n: 0, text: docs ? (all.length ? `📄 ส่งเอกสารคืนจองครบแล้วทุกใบที่รอคืนเงิน (${all.length} ใบ)` : '💵 ไม่มีลูกค้าที่ถอนจองแล้วรอคืนเงินมัดจำ') : '💵 ไม่มีลูกค้าที่ถอนจองแล้วรอคืนเงินมัดจำ' }
  const total = list.reduce((a, b) => a + amt(b), 0)
  return { n: list.length, text: [docs ? `📄 ยังไม่ส่งเอกสารคืนจอง ${list.length} ใบ · ยอดรอคืน ${thb(total)}` : `💵 รอคืนเงินมัดจำ ${list.length} ราย · รวม ${thb(total)}${noDocs.length ? ` · ยังไม่ส่งเอกสาร ${noDocs.length} ใบ` : ''}`,
    ...list.slice(0, MAX).map(b => `• ${b.custName || 'ลูกค้า'} — ${thb(amt(b))}${b.cancelDate ? ' · ถอน ' + dmy(String(b.cancelDate).slice(0, 10)) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}${docs ? '' : refundDocsSent(b) ? ' · 📄 ส่งเอกสารแล้ว' : ' · 📄 ยังไม่ส่งเอกสาร'}`), ...more(list.length),
    '💡 กด "📄 ส่งเอกสารคืนจองแล้ว" / "💸 โอนคืนลูกค้าแล้ว" ได้ที่หน้าคืนเงิน'].join('\n') }
}

// (v1.0.1113) ภาระ floor plan: ยอดเงินกู้รถที่ยังไม่ปิด · ดอกเบี้ยสะสม · ต่อวัน · เดือนนี้ · คันที่ค้างนาน (สูตรเดียวกับหน้า Floor Plan)
export function floorPlanAnswer(docs, { today, bookings = [] }) {
  const cfg = alive(docs).find(d => d.kind === 'settings')
  const rate = floorRate(cfg), fi = floorIssues(alive(docs), cfg, bookings, today) // (v1.0.3270) ยังไม่ตั้ง = ไม่คิดดอกเบี้ยให้เอง
  const active = alive(docs).filter(d => d.kind !== 'settings' && d.status === 'active')
  if (!active.length) return { n: 0, text: '🏦 ไม่มีรถที่ติด floor plan อยู่ตอนนี้ 👍' }
  const t = Date.parse(today)
  const days = u => Math.max(0, Math.round((t - Date.parse(ymd(u.drawDate) || today)) / 86400000))
  const p = u => Number(u.principal) || 0
  const total = active.reduce((a, u) => a + p(u), 0)
  const accrued = active.reduce((a, u) => a + floorInterest(u, cfg, today), 0)
  const month = active.reduce((a, u) => a + floorInterest(u, cfg, today, today.slice(0, 8) + '01'), 0)
  const daily = active.reduce((a, u) => a + (days(u) >= (Number(cfg?.freeDays) || 0) ? p(u) * rate / 100 / 365 : 0), 0)
  const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
  const aged = active.map(u => ({ u, d: days(u) })).filter(x => x.d > 120).sort((a, b) => b.d - a.d)
  return { n: active.length, text: [
    `🏦 Floor plan ตอนนี้ — ${active.length} คัน · ยอดเงินกู้ ${baht(total)}${rate == null ? '' : ` (ดอกเบี้ย ${rate}% ต่อปี)`}`,
    ...(rate == null ? ['⚙️ ยังไม่ได้ตั้งดอกเบี้ย จึงยังคิดดอกเบี้ยไม่ได้ — ตั้งที่หน้าสินเชื่อสต็อก'] : [`💸 ดอกเบี้ยเดือนนี้ถึงวันนี้ ${baht(month)} · วันละ ${baht(daily)}`,
    `📈 ดอกเบี้ยสะสมทั้งหมดที่ยังไม่ปิด ${baht(accrued)}`]),
    ...(fi.soldOpen.length ? ['', `🚗 ขายแล้วยังไม่ปิดยอด ${fi.soldOpen.length} คัน`, ...fi.soldOpen.slice(0, 5).map(x => `• ${x.u.model || 'รถ'} — ${soldText(x)}`)] : []),
    ...(aged.length ? ['', `🔥 ติดเกิน 120 วัน ${aged.length} คัน`, ...aged.slice(0, 5).map(({ u, d }) => `• ${[u.model, u.color].filter(Boolean).join(' ') || 'รถ'} — ${d} วัน${rate == null ? '' : ` · ดอกเบี้ย ${baht(floorInterest(u, cfg, today))}`}`)] : []),
    '💡 ขายคันที่ติดนานก่อน จะลดดอกเบี้ยได้มากสุด',
  ].join('\n') }
}

// (v1.0.1112) ลงเวลาวันนี้: มาสาย / ขาด / ยังไม่ลงเวลา (จากหน้าลงเวลา · ไม่นับคนที่ลาวันนี้)
// (v1.0.1494) มาสาย/ขาดงานทั้งเดือน รายคน (จากหน้าลงเวลา) · ไม่มีข้อมูลลงเวลา → บอกตรงๆ
export function lateMonthAnswer(rows, { today, prev = false }) {
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7)
  const label = `${prev ? 'เดือนก่อน' : 'เดือนนี้'} (${ym.slice(5, 7)}/${+ym.slice(0, 4) + 543})`
  const rec = alive(rows).filter(r => ymd(r.date).startsWith(ym))
  if (!rec.length) return { n: 0, text: `🕘 ${label} ยังไม่มีข้อมูลลงเวลา — ให้ทีมกดลงเวลาที่หน้า "ลงเวลา" ทุกวัน` }
  const by = new Map()
  rec.forEach(r => { const k = String(r.staffName || r.name || 'พนักงาน').trim(); const x = by.get(k) || { k, days: 0, late: 0, absent: 0 }; x.days++; if (r.status === 'late') x.late++; if (r.status === 'absent') x.absent++; by.set(k, x) })
  const bad = [...by.values()].filter(x => x.late || x.absent).sort((a, b) => (b.late + b.absent * 2) - (a.late + a.absent * 2))
  const days = new Set(rec.map(r => ymd(r.date))).size
  if (!bad.length) return { n: 0, text: `🕘 ${label} ลงเวลา ${days} วัน · ${by.size} คน — 👍 ไม่มีใครมาสายหรือขาดงาน` }
  return { n: bad.length, text: [`🕘 มาสาย/ขาดงาน ${label} — จากที่ลงเวลา ${days} วัน · ${by.size} คน`,
    ...bad.slice(0, MAX).map((x, i) => `${i + 1}. ${x.k} — ${[x.late ? `⏰ สาย ${x.late} ครั้ง` : '', x.absent ? `❌ ขาด ${x.absent} วัน` : ''].filter(Boolean).join(' · ')} (ลงเวลา ${x.days} วัน)`), ...more(bad.length)].join('\n') }
}

export function lateAnswer(rows, staff = [], leaves = [], { today, out = false }) {
  const rec = alive(rows).filter(r => ymd(r.date) === today)
  const onLeave = new Set(alive(leaves).filter(l => ['approved', 'pending'].includes(l.status) && ymd(l.from) <= today && (ymd(l.to) || ymd(l.from)) >= today).map(l => String(l.staff || '').trim()))
  const name = r => String(r.staffName || r.name || 'พนักงาน').trim()
  const late = rec.filter(r => r.status === 'late'), absent = rec.filter(r => r.status === 'absent')
  const inIds = new Set(rec.filter(r => r.checkIn).map(r => r.staffId))
  const people = alive(staff).filter(x => x.active !== false && x.status !== 'inactive' && !/ลาออก|resign/i.test(x.status || ''))
  // (v1.0.3100) ถามลงเวลาออก → ใครออกแล้ว / ยังไม่ออก
  if (out) {
    const ins = rec.filter(r => r.checkIn), done = ins.filter(r => r.checkOut), still = ins.filter(r => !r.checkOut)
    if (!ins.length) return { n: 0, text: `🏁 ลงเวลาออกวันนี้ ${dmy(today)}\nยังไม่มีใครลงเวลาเข้างาน` }
    return { n: still.length, text: [`🏁 ลงเวลาออกวันนี้ ${dmy(today)}`, `✅ ออกแล้ว ${done.length} คน${done.length ? ' — ' + done.slice(0, 12).map(r => `${name(r)} ${String(r.checkOut).slice(0, 5)}`).join(', ') : ''}`, `⏳ ยังไม่ลงเวลาออก ${still.length} คน${still.length ? ' — ' + still.slice(0, 12).map(name).join(', ') : ''}`].join('\n') }
  }
  const dow = new Date(today + 'T00:00:00Z').getUTCDay()
  const noIn = people.filter(x => !inIds.has(x.id) && !(Array.isArray(x.weeklyOff) && x.weeklyOff.map(Number).includes(dow)) && !onLeave.has(String([x.firstName, x.lastName].filter(Boolean).join(' ') || x.name || '').trim()))
  const head = `🕘 ลงเวลาวันนี้ ${dmy(today)}`
  if (!rec.length && !people.length) return { n: 0, text: `${head}\nยังไม่มีข้อมูลลงเวลา — ให้ทีมกดลงเวลาที่หน้า "ลงเวลา"` }
  const lines = [head, `✅ ลงเวลาแล้ว ${inIds.size} คน${late.length ? ` · ⏰ มาสาย ${late.length} คน` : ''}${absent.length ? ` · ❌ ขาด ${absent.length} คน` : ''}${onLeave.size ? ` · 🏖 ลา ${onLeave.size} คน` : ''}`]
  if (late.length) lines.push('', '⏰ มาสาย', ...late.slice(0, MAX).map(r => `• ${name(r)}${r.checkIn ? ' · เข้า ' + String(r.checkIn).slice(0, 5) : ''}`))
  if (absent.length) lines.push('', '❌ ขาดงาน', ...absent.slice(0, MAX).map(r => `• ${name(r)}`))
  if (noIn.length && people.length) lines.push('', `⏳ ยังไม่ลงเวลา ${noIn.length} คน`, '• ' + noIn.slice(0, 10).map(x => [x.firstName, x.lastName].filter(Boolean).join(' ') || x.name || 'พนักงาน').join(', ') + (noIn.length > 10 ? ` +${noIn.length - 10}` : ''))
  if (!late.length && !absent.length && !noIn.length) lines.push('👍 ทุกคนมาตรงเวลา')
  return { n: late.length + absent.length, text: lines.join('\n') }
}

// (v1.0.1097) รถที่กำลังมา: สต็อกสถานะกำลังขนส่ง + ใบสั่งรถที่ยังไม่ถึง (ไม่นับร่าง/ยกเลิก)
const ORD_TH = { ordered: '📤 สั่งแล้ว', confirmed: '✅ ยืนยันแล้ว', production: '🏭 กำลังผลิต', shipped: '🚢 กำลังขนส่ง' }
// (v1.0.2874) "S07 สีดำมาเมื่อไหร่" / "รถ S07 จะเข้าวันไหน" → เฉพาะรุ่น/สีนั้น
export function modelEtaAsk(q) {
  const m = String(q || '').trim().replace(/[?？]+$/, '').match(/^(?:รถ\s*)?((?:deepal|changan|aion|jaecoo|byd|mg)?\s*[A-Za-z][A-Za-z0-9+-]{0,14}(?:\s+(?:plus|max|pro|ultra|reev|bev|ev|l))?)\s*(?:สี\s*([ก-๙]{2,12}?))?\s*(?:จะ|กำลังจะ)?\s*(?:มา|เข้า|ถึง)(?:ถึง|ใหม่|อีก|โชว์รูม)?\s*(?:เมื่อไห?ร่?|เมื่อไร|วันไหน|ตอนไหน)$/i)
  return m ? { model: m[1].trim(), color: m[2] || '' } : null
}
export function incomingAnswer(vehicles, orders, { today, model = '', color = '' }) {
  let free = ''
  if (model) {
    const sq = v => String(v || '').toLowerCase().replace(/[\s-]+/g, ''), want = sq(model), name = model + (color ? ` สี${color}` : '')
    const hit = x => sq(`${x.brand || ''}${x.model || ''}${x.variant || ''}`).includes(want) && (!color || !x.color || String(x.color).includes(color))
    vehicles = (vehicles || []).filter(v => v && hit(v)); orders = (orders || []).filter(o => o && hit(o))
    const n = alive(vehicles).filter(v => v.status === 'available').length
    free = n ? `\n🚗 มีรถว่างในสต็อก ${name} แล้ว ${n} คัน` : `\n🚗 ตอนนี้ไม่มีรถว่างในสต็อก ${name}`
    if (!alive(vehicles).some(v => v.status === 'transit') && !alive(orders).some(o => ORD_TH[o.status])) return { n: 0, text: `🚢 ยังไม่มี ${name} ที่กำลังมา (ไม่มีรถกำลังขนส่งหรือใบสั่งรถค้างในระบบ)${free}` }
    const r = incomingAnswer(vehicles, orders, { today })
    return { ...r, text: r.text.replace('รถที่กำลังมา', `${name} ที่กำลังมา`) + free }
  }
  const transit = alive(vehicles).filter(v => v.status === 'transit')
  const ords = alive(orders).filter(o => ORD_TH[o.status]).sort((a, b) => String(a.expectedDate || '9').localeCompare(String(b.expectedDate || '9')))
  const qty = o => Math.max(1, Number(o.qty) || 1)
  const nOrd = ords.reduce((a, o) => a + qty(o), 0)
  if (!transit.length && !nOrd) return { n: 0, text: '🚢 ตอนนี้ไม่มีรถที่กำลังมา (ไม่มีรถกำลังขนส่งหรือใบสั่งรถค้าง)' }
  const lines = [`🚢 รถที่กำลังมา — ${transit.length + nOrd} คัน`]
  if (transit.length) {
    const by = {}
    transit.forEach(v => { const k = carOf(v) || 'ไม่ระบุรุ่น'; by[k] = (by[k] || 0) + 1 })
    lines.push(`🚛 สต็อกกำลังขนส่ง ${transit.length} คัน: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')}`)
  }
  if (nOrd) lines.push(`📦 ใบสั่งรถค้าง ${ords.length} ใบ (${nOrd} คัน)`, ...ords.slice(0, MAX).map(o => `• ${carOf(o) || o.model || 'รถ'}${o.color ? ' สี' + o.color : ''}${qty(o) > 1 ? ' × ' + qty(o) : ''} · ${ORD_TH[o.status]}${o.expectedDate ? ` · คาดว่าถึง ${dmy(ymd(o.expectedDate))}${ymd(o.expectedDate) < today ? ' ⚠️ เลยกำหนด' : ''}` : ''}`), ...(ords.length > MAX ? [`…และอีก ${ords.length - MAX} ใบ`] : []))
  return { n: transit.length + nOrd, text: lines.join('\n') }
}

// (v1.0.1097) รุ่นที่เหลือน้อย: เทียบรถพร้อมขาย + กำลังมา กับใบจองที่ยังรอรถ
// (v1.0.1224) ส่ง orders มาด้วย → ขึ้นต้นด้วย "ต้องสั่งรุ่นไหน สีอะไร กี่คัน" (ลูกค้าจองรอ เทียบ รถว่าง/กำลังมา/สั่งแล้ว)
// (v1.0.1241) ลูกค้าที่จองรอรถ + รถจะมาเมื่อไหร่ (จองก่อนได้ก่อน) — mine = ใบจองที่ผู้ถามดูแล
export function waitEtaAnswer(vehicles, bookings, orders, { today, mine = () => true } = {}) {
  const eta = etaForBookings({ bookings, vehicles, orders, today })
  const rows = alive(bookings).filter(needsBooking).filter(b => mine(b))
    .sort((a, b) => String(a.bookingDate || '9').localeCompare(String(b.bookingDate || '9')))
  if (!rows.length) return { n: 0, text: '✅ ตอนนี้ไม่มีลูกค้าที่จองแล้วรอรถ' }
  const fmt = d => dmy(d)
  // (v1.0.1252) ยังไม่ได้คีย์สต็อก/ใบสั่งรถในแอปเลย → ไม่เดาว่า "ต้องสั่งเพิ่ม" ทุกคน บอกให้คีย์ก่อน
  if (!alive(vehicles).length && !alive(orders || []).length) return { n: rows.length, text: [`🚚 ลูกค้าที่จองรอรถ ${rows.length} คน`,
    ...rows.slice(0, MAX).map(b => `• ${String(b.custName || '').trim() || 'ลูกค้า'} — ${carOf(b) || b.model || 'รถ'}${b.colorOut ? ' สี' + b.colorOut : ''}${b.bookingDate ? ` (จอง ${fmt(b.bookingDate)})` : ''}`),
    ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} คน`] : []),
    '💡 ยังไม่มีข้อมูลรถในสต็อก/ใบสั่งรถในแอป จึงบอกวันที่รถมาไม่ได้ — บันทึกที่ เมนูรถ › สต็อกรถ และ ใบสั่งรถ แล้วระบบจะบอกให้เอง'].join('\n') }
  const none = rows.filter(b => eta.get(b.id)?.kind === 'none').length
  const needRows = none ? orderNeeds({ bookings, vehicles, orders }) : []
  const alt = b => eta.get(b.id)?.kind === 'none' ? altColorText(needRows, b) : ''
  return { n: rows.length, text: [`🚚 ลูกค้าที่จองรอรถ ${rows.length} คน${none ? ` · ยังไม่มีรถรองรับ ${none} คน` : ''}`,
    ...rows.slice(0, MAX).map(b => `• ${String(b.custName || '').trim() || 'ลูกค้า'} — ${carOf(b) || b.model || 'รถ'}${b.colorOut ? ' สี' + b.colorOut : ''}${b.bookingDate ? ` (จอง ${fmt(b.bookingDate)})` : ''}\n   ${etaLabel(eta.get(b.id), fmt) || '—'}${alt(b) ? `\n   ${alt(b)}` : ''}`),
    ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} คน`] : []),
    '💡 เปิดใบจองแต่ละใบจะเห็นบรรทัด 🚚 รถจะมาเมื่อไหร่ · รุ่นที่ยังไม่มีรถ ดูที่ เมนูรถ › ตารางสีรถ'].join('\n') }
}

// (v1.0.1233) คาดการณ์สั่งรถล่วงหน้า (ช่วงรอรถ 45 วัน — ปรับได้ที่หน้าตารางสีรถ)
export function forecastAnswer(vehicles, bookings, orders, customers, { today, leadDays = 45 } = {}) {
  const fc = orderForecast({ bookings, vehicles, orders, customers, today, leadDays })
  const noStock = !(vehicles || []).some(v => v && !v.deleted) && !(orders || []).some(o => o && !o.deleted)
  return { n: fc.total, text: orderForecastText(fc) + (noStock && fc.total ? '\n⚠️ ยังไม่มีรถในสต็อก/ใบสั่งรถในแอป ตัวเลขนี้ยังไม่หักรถที่มีจริง — บันทึกที่ เมนูรถ › สต็อกรถ / ใบสั่งรถ ก่อน' : '') }
}

export function lowStockAnswer(vehicles, bookings, orders) {
  const base = lowStockBase(vehicles, bookings)
  if (!orders) return base
  const needText = orderNeedsText(orderNeeds({ bookings, vehicles, orders }))
  const pairText = matchReadyText(matchReadyCars({ bookings, vehicles }), 5)
  const head = [pairText, needText].filter(Boolean).join('\n\n')
  if (!head) return base
  return { n: Math.max(1, base.n), text: head + '\n\n' + base.text }
}
function lowStockBase(vehicles, bookings) {
  const k = v => carOf(v) || String(v.model || '').trim()
  const m = new Map()
  const row = name => { if (!m.has(name)) m.set(name, { name, ready: 0, coming: 0, wait: 0 }); return m.get(name) }
  alive(vehicles).forEach(v => { if (!k(v)) return; if (v.status === 'available') row(k(v)).ready++; else if (v.status === 'transit') row(k(v)).coming++ })
  alive(bookings).filter(b => b.status === 'รอรถ').forEach(b => { if (k(b)) row(k(b)).wait++ })
  const rows = [...m.values()].map(r => ({ ...r, gap: r.ready + r.coming - r.wait })).filter(r => r.ready <= 1 || r.gap < 0)
    .sort((a, b) => a.gap - b.gap || a.ready - b.ready)
  if (!rows.length) return { n: 0, text: '✅ ทุกรุ่นยังมีรถพร้อมขายพอ (เหลือรุ่นละ 2 คันขึ้นไป และพอสำหรับใบจองที่รอรถ)' }
  return { n: rows.length, text: [`📉 รุ่นที่รถเหลือน้อย ${rows.length} รุ่น`,
    ...rows.slice(0, MAX).map(r => `• ${r.name} — พร้อมขาย ${r.ready}${r.coming ? ` · กำลังมา ${r.coming}` : ''}${r.wait ? ` · ใบจองรอรถ ${r.wait}` : ''}${r.gap < 0 ? ` · ⚠️ ขาด ${-r.gap} คัน` : ''}`),
    rows.some(r => r.gap < 0) ? '💡 สั่งรุ่นที่ขาดก่อน — มีลูกค้าจองรออยู่แล้ว' : '💡 รุ่นที่เหลือคันเดียว ควรสั่งเพิ่มก่อนหมด'].join('\n') }
}

// (v1.0.1098) ค่าใช้จ่าย / กำไรของเดือน — นิยามเดียวกับหน้า P&L (รายได้+ต้นทุนจากใบจอง · ค่าใช้จ่ายที่เบิกผ่านระบบ ไม่รวมเงินเดือน)
const thb = n => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '-' : ''}฿${Math.abs(v).toLocaleString('th-TH')}` }
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }
const g0 = (real, low) => low && real[0].g < 0 ? `⚠️ ขาดทุน ${real.filter(r => r.g < 0).length} คัน — เช็กส่วนลด/ของแถมก่อนปิดดีลครั้งหน้า` : ''
// (v1.0.1483) ภาษีมูลค่าเพิ่มรายเดือน — ราคา/ต้นทุนในระบบรวม VAT แล้ว จึงถอด 7/107 (ตรงกับหน้า /finance/vat)
// ขาออก = ราคาขายจริงของคันที่ขายในเดือน · ขาเข้า = ต้นทุนรถจริง + ใบสั่งซื้อที่รับของแล้ว (ไม่ใช่รถ) · ไม่มีราคาขาย → บอกตรงๆ ไม่โชว์ ฿0
// (v1.0.3250) รายได้/ภาษีขาย นับเฉพาะคันที่ขายแล้วจริง (ส่งมอบ/ตัดตัวเลข) — แถวจาก salesRows มีใบจองที่ยังไม่ส่งมอบปนอยู่
// (delivered:false) เดิมถูกนับเป็นรายได้เต็มราคาตั้งแต่วันจอง ทำให้กำไร/VAT สูงเกินจริง · แถวที่ไม่มีช่อง delivered ถือว่าขายแล้ว
const soldOnly = rows => (rows || []).filter(x => x && x.delivered !== false)
export function vatAnswer({ sales = [], pos = [], today, prev = false, more = null }) {
  sales = soldOnly(sales)
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7)
  const label = `${prev ? 'เดือนก่อน' : 'เดือนนี้'} (${ym.slice(5, 7)}/${+ym.slice(0, 4) + 543})`
  const vatOf = v => extractVat(v).vat, extra = (more || []).filter(r => r.date.startsWith(ym)), extraVat = extra.reduce((a, r) => a + r.vat, 0)
  const inMonth = sales.filter(x => String(x.date || '').slice(0, 7) === ym)
  const priced = inMonth.filter(x => Number(x.salePrice) > 0)
  if (!priced.length && !extra.length) return { n: 0, text: `🧾 ภาษีขาย${label}: ${inMonth.length ? `ขายไป ${inMonth.length} คัน แต่ยังไม่มีคันไหนกรอกราคาขาย` : 'ยังไม่มีรถที่ขายในเดือนนี้'} จึงยังคำนวณ VAT ไม่ได้\n💡 ใส่ราคาขายในใบจอง แล้วดูรายละเอียดได้ที่หน้ารายงาน VAT` }
  const out = priced.reduce((a, x) => a + vatOf(x.salePrice), 0) + extraVat
  const costed = inMonth.filter(x => Number(x.cost) > 0)
  const poIn = vatRows([], pos).inp.filter(r => vatYm(r) === ym) // (v1.0.3364) ชุดเดียวกับหน้าภาษี: ใช้ยอดในบิลจริงและงวดที่ใช้สิทธิ์
  const vin = costed.reduce((a, x) => a + vatOf(x.cost), 0) + poIn.reduce((a, r) => a + r.vat, 0)
  const net = out - vin
  const lines = [`🧾 VAT ${label}`, `• ภาษีขาย ${thb(out)} (${priced.length} คัน${inMonth.length > priced.length ? ` จาก ${inMonth.length} · ${inMonth.length - priced.length} คันยังไม่มีราคาขาย` : ''}${extra.length ? ` + รายได้อื่น ${extra.length} รายการ` : ''})`]
  lines.push(costed.length || poIn.length ? `• ภาษีซื้อ ${thb(vin)} (ต้นทุนรถ ${costed.length} คัน${poIn.length ? ` + ใบสั่งซื้อ ${poIn.length} ใบ` : ''})` : '• ภาษีซื้อ: ยังไม่มีคันไหนกรอกต้นทุนรถ / ใบสั่งซื้อที่รับของ')
  lines.push(net >= 0 ? `💰 ต้องชำระสุทธิประมาณ ${thb(net)}` : `💰 ขอคืนได้ประมาณ ${thb(-net)}`)
  if (!costed.length && !poIn.length) lines.push('⚠️ ยังไม่หักภาษีซื้อ ตัวเลขสุทธิจึงสูงกว่าจริง')
  if (!more) lines.push('ℹ️ ยังไม่รวมงานซ่อม ของแต่ง รถมือสอง และค่าคอม ดูยอดครบที่หน้าภาษีมูลค่าเพิ่ม')
  lines.push('ℹ️ ถอด VAT 7/107 จากราคาที่รวม VAT แล้ว · ใช้ประกอบ ภ.พ.30 ให้บัญชีตรวจอีกครั้ง')
  return { n: priced.length, text: lines.join('\n') }
}

const OPEX_CAT_NAMES = { rent: 'ค่าเช่า', utility: 'ค่าน้ำ/ค่าไฟ', fuel: 'ค่าน้ำมัน', meals: 'ค่าอาหาร', transport: 'ค่าเดินทาง', phone: 'ค่าโทรศัพท์', accom: 'ค่าที่พัก', office: 'ค่าเครื่องเขียน', supplies: 'ของใช้สำนักงาน', refresh: 'ค่ารับรองลูกค้า', postage: 'ค่าไปรษณีย์/เอกสาร', repair: 'ค่าซ่อมเล็กน้อย' }
const OPEX_CAT_WORDS = [['fuel', /น้ำมัน/], ['meals', /ค่า\s*อาหาร|ค่า\s*ข้าว/], ['transport', /ค่า\s*(?:เดินทาง|รถ\s*(?:แท็กซี่|เมล์)|ทางด่วน)/], ['phone', /ค่า\s*(?:โทรศัพท์|มือถือ)/], ['accom', /ค่า\s*ที่พัก|ค่า\s*โรงแรม/], ['office', /เครื่องเขียน/], ['supplies', /ของใช้\s*สำนักงาน/], ['refresh', /รับรอง\s*ลูกค้า/], ['postage', /ไปรษณีย์|ค่า\s*ส่ง\s*เอกสาร/], ['repair', /ค่า\s*ซ่อม\s*(?:เล็กน้อย|ออฟฟิศ|สำนักงาน)/], ['utility', /ค่า\s*(?:น้ำ(?!มัน)|ไฟ(?:ฟ้า)?)\s*(?:ประปา)?/], ['rent', /ค่า\s*เช่า(?!\s*(?:รถ|ซื้อ))/]]
export function opexCatOf(s) { if (/ขับ|กิโล|กม\.?(?![ก-๙])|ชาร์จ/.test(s)) return ''; // (v1.0.2911) ค่าไฟชาร์จรถ ไม่ใช่ค่าไฟร้าน
  const h = OPEX_CAT_WORDS.find(([, re]) => re.test(s)); return h ? h[0] : '' }
export function moneyMonthAnswer({ sales = [], opex = [], other = [], today, prev = false, kind = 'expense', saleCost, perUnit = false, low = false, byModel = false, cat = '', byWho = false }) {
  sales = soldOnly(sales)
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7)
  const word = prev ? 'เดือนก่อน' : 'เดือนนี้'
  const label = `${word} (${ym.slice(5, 7)}/${+ym.slice(0, 4) + 543})`
  const ex = opex.filter(e => e.month === ym)
  const exTotal = ex.reduce((a, e) => a + e.amt, 0)
  const hasPay = ex.some(e => e.cat === 'payroll') // (v1.0.3060) รวมเงินเดือนที่กดจ่ายแล้ว
  const byCat = {}
  ex.forEach(e => { byCat[e.label] = (byCat[e.label] || 0) + e.amt })
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
  const exLines = cats.length ? cats.slice(0, 5).map(([k, v]) => `• ${k} ${thb(v)}`) : []
  if (kind === 'expense' && (cat || byWho)) {
    // (v1.0.1546) "ค่าน้ำมันเดือนนี้" / "ใครเบิกเยอะสุด"
    const rows = cat ? ex.filter(e => e.cat === cat) : ex
    const name = cat ? (OPEX_CAT_NAMES[cat] || 'หมวดนี้') : 'ค่าใช้จ่าย'
    const before = cat ? opex.filter(e => e.month === prevYm(ym) && e.cat === cat).reduce((a, e) => a + e.amt, 0) : 0
    // (v1.0.1602) ค่าน้ำ/ค่าไฟ ยังไม่มีหมวดในใบเบิก → บอกตรงๆ แทนการเดา
    if (cat === 'rent' && !rows.length) return { n: 0, text: `💸 ค่าเช่า${label}: ยังไม่มีบันทึก\n💡 จ่ายแล้วใส่ที่หน้ากระแสเงินสด กด + เพิ่มรายการ เลือกหมวดค่าเช่า แล้วกำไรขาดทุนจะนับให้เอง` } // (v1.0.3157)
    if (cat === 'utility' && !rows.length) return { n: 0, text: `💸 ${name}${label}: ยังไม่ได้บันทึกบิลของเดือนนี้\n💡 ใส่บิลได้ที่หน้าค่าไฟและสาธารณูปโภค` }
    if (!rows.length) return { n: 0, text: `💸 ${name}${label}: ยังไม่มีรายการเบิกที่อนุมัติ${before ? ` · เดือนก่อนหน้า ${thb(before)}` : ''}\nℹ️ นับใบเบิก เงินสดย่อย และค่าใช้จ่ายที่อนุมัติแล้ว` }
    const by = {}
    rows.forEach(e => { const k = e.who || 'ไม่ระบุชื่อ'; by[k] = (by[k] || 0) + e.amt })
    const ppl = Object.entries(by).sort((a, b) => b[1] - a[1])
    const tot = rows.reduce((a, e) => a + e.amt, 0)
    return { n: rows.length, text: [`💸 ${name}${label} ${thb(tot)} · ${rows.length} รายการ${before ? ` · เดือนก่อนหน้า ${thb(before)}` : ''}`,
      ...(byWho || ppl.length > 1 ? ppl.slice(0, 6).map(([k, v], i) => `${byWho && i === 0 ? '🥇' : '•'} ${k} ${thb(v)}`) : []),
      'ℹ️ นับใบเบิก เงินสดย่อย และค่าใช้จ่ายที่อนุมัติแล้ว'].join('\n') }
  }
  if (kind === 'expense') {
    const before = opex.filter(e => e.month === prevYm(ym)).reduce((a, e) => a + e.amt, 0)
    if (!ex.length) return { n: 0, text: `💸 ค่าใช้จ่าย${label}: ยังไม่มีรายการเบิกที่อนุมัติ${before ? ` · เดือนก่อนหน้า ${thb(before)}` : ''}\nℹ️ นับใบเบิก เงินสดย่อย และค่าใช้จ่ายที่อนุมัติแล้ว บิลค่าน้ำค่าไฟ และค่าเช่าที่กรอกไว้ (ไม่รวมเงินเดือน)` }
    return { n: ex.length, text: [`💸 ค่าใช้จ่าย${label} ${thb(exTotal)}${before ? ` · เดือนก่อนหน้า ${thb(before)}` : ''}`, ...exLines, (hasPay ? 'ℹ️ นับใบเบิก เงินสดย่อย และค่าใช้จ่ายที่อนุมัติแล้ว บิลค่าน้ำค่าไฟ ค่าเช่าที่กรอกไว้ และเงินเดือนที่กดจ่ายแล้ว' : 'ℹ️ นับใบเบิก เงินสดย่อย และค่าใช้จ่ายที่อนุมัติแล้ว บิลค่าน้ำค่าไฟ และค่าเช่าที่กรอกไว้ (ไม่รวมเงินเดือน)')].join('\n') }
  }
  if (perUnit) {
    // ใช้เฉพาะคันที่กรอกต้นทุนจริง (คันที่ประมาณ เทียบกันไม่ได้) · ย้อนหลัง 90 วัน
    const from = new Date(Date.parse(today) - 90 * 86400000).toISOString().slice(0, 10)
    const real = sales.filter(x => String(x.date || '').slice(0, 10) >= from && String(x.date || '').slice(0, 10) <= today && Number(x.cost) > 0 && Number(x.salePrice) > 0)
      .map(x => ({ x, g: Number(x.salePrice) - Number(x.cost) })).sort((a, b) => low ? a.g - b.g : b.g - a.g)
    const all = sales.filter(x => String(x.date || '').slice(0, 10) >= from && String(x.date || '').slice(0, 10) <= today).length
    if (!real.length) return { n: 0, text: `📈 กำไรรายคัน 90 วันล่าสุด: ยังไม่มีคันไหนกรอก "ต้นทุนรถ" ในใบจอง${all ? ` (ขายไป ${all} คัน)` : ''}\n💡 ใส่ต้นทุนจริงในใบจอง LAMI จะบอกได้ว่าคันไหนกำไรดี/น้อย` }
    if (byModel) {
      const m = new Map()
      real.forEach(({ x, g }) => { const k = carOf(x) || 'ไม่ระบุรุ่น'; const r = m.get(k) || { k, n: 0, g: 0, p: 0 }; r.n++; r.g += g; r.p += Number(x.salePrice); m.set(k, r) })
      const rows = [...m.values()].map(r => ({ ...r, avg: r.g / r.n })).sort((a, b) => low ? a.avg - b.avg : b.avg - a.avg)
      return { n: rows.length, text: [`📈 กำไรขั้นต้นเฉลี่ยต่อคันรายรุ่น 90 วันล่าสุด — ${low ? 'น้อยสุด' : 'มากสุด'}ก่อน (${real.length} คันที่มีต้นทุนจริง${all > real.length ? ` จาก ${all} คัน` : ''})`,
        ...rows.slice(0, 8).map((r, i) => `${i + 1}. ${r.k} — เฉลี่ย ${thb(r.avg)}/คัน (${Math.round(r.g / r.p * 100)}%) · ${r.n} คัน`)].join('\n') }
    }
    return { n: real.length, text: [`📈 กำไรขั้นต้นรายคัน 90 วันล่าสุด — ${low ? 'น้อยสุด' : 'มากสุด'}ก่อน (${real.length} คันที่มีต้นทุนจริง${all > real.length ? ` จาก ${all} คัน` : ''})`,
      ...real.slice(0, 8).map(({ x, g }) => `• ${carOf(x) || 'รถ'} · ${x.custName || 'ลูกค้า'} — ${thb(g)} (${Math.round(g / Number(x.salePrice) * 100)}%)`),
      g0(real, low)].filter(Boolean).join('\n') }
  }
  const rows = sales.filter(x => String(x.date || '').startsWith(ym))
  const rev = rows.reduce((a, x) => a + (Number(x.salePrice) || 0), 0)
  const cogs = rows.reduce((a, x) => a + saleCost(x), 0)
  const gap = costGapText(rows), blind = rows.length > 0 && !rows.some(knowsCost) // ไม่รู้ต้นทุนสักคัน = ยังบอกกำไรไม่ได้ เหมือนหน้ากำไรขาดทุน
  const inc = other.filter(e => e.month === ym), extra = inc.reduce((a, e) => a + e.amt, 0), svc = inc.filter(e => e.kind === 'service').reduce((a, e) => a + e.amt, 0)
  const gross = rev - cogs, net = gross + extra - exTotal
  if (!rev && !exTotal && !extra) return { n: 0, text: `📈 กำไร${label}: ยังไม่มียอดขายหรือค่าใช้จ่ายในระบบ` }
  return { n: rows.length, text: [`📈 กำไร${label} (ประมาณการจากระบบ)`,
    `💰 รายได้ ${thb(rev)} (${rows.length} คัน · นับแบบเดียวกับหน้า P&L) · ต้นทุนรถ ${blind ? 'ยังไม่กรอก' : thb(cogs)}`,
    blind ? '📊 กำไร: ยังบอกไม่ได้ ต้องกรอกต้นทุนรถก่อน' : `📊 กำไรขั้นต้น ${thb(gross)}${rev ? ` (${Math.round(gross / rev * 100)}%)` : ''}`,
    svc ? `🔧 กำไรงานซ่อม ${thb(svc)}` : '', extra - svc ? `💰 รายได้อื่น ${thb(extra - svc)}` : '',
    exTotal ? `💸 ค่าใช้จ่าย${hasPay ? ' (เบิก + เงินเดือน)' : 'ที่เบิก'} ${thb(exTotal)}${blind ? '' : ` → กำไรสุทธิ ${thb(net)}`}` : `💸 ยังไม่มีค่าใช้จ่ายที่เบิกผ่านระบบ${blind ? '' : ' — กำไรสุทธิจึงยังเท่ากับกำไรขั้นต้น'}`,
    gap ? `ℹ️ ${gap}${hasPay ? '' : ' · ยังไม่รวมเงินเดือน'}` : (hasPay ? '' : 'ℹ️ ยังไม่รวมเงินเดือน')].filter(Boolean).join('\n') }
}

// (v1.0.1099) ผลสำรวจความพึงพอใจ (csat 1–5 · nps 0–10) ของเดือน · NPS = %promoter(9–10) − %detractor(0–6) · คะแนนต่ำขึ้นก่อน
export function csatAnswer(rows, { today, prev = false, low = false }) {
  let ym = today.slice(0, 7)
  if (prev) { const [y, m] = ym.split('-').map(Number); ym = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }
  const word = prev ? 'เดือนก่อน' : 'เดือนนี้'
  const all = alive(rows)
  const list = all.filter(r => (ymd(r.date) || ymd(r.createdAt)).startsWith(ym))
  const bad = r => (Number(r.csat) > 0 && Number(r.csat) <= 2) || (typeof r.nps === 'number' && r.nps <= 6)
  const pool = low && !list.filter(bad).length ? all.filter(r => (ymd(r.date) || ymd(r.createdAt)) >= addDays(today, -90)) : list
  const lows = pool.filter(bad).sort((a, b) => (Number(a.csat) || 9) - (Number(b.csat) || 9))
  if (!list.length && !lows.length) return { n: 0, text: `⭐ ${word}ยังไม่มีผลสำรวจความพึงพอใจ — ส่งแบบสำรวจหลังส่งมอบ/เข้าศูนย์ได้ที่หน้า CSAT` }
  const lines = []
  if (list.length) {
    const cs = list.map(r => Number(r.csat)).filter(n => n > 0)
    const np = list.map(r => r.nps).filter(n => typeof n === 'number')
    const nps = np.length ? Math.round((np.filter(n => n >= 9).length - np.filter(n => n <= 6).length) / np.length * 100) : null
    lines.push(`⭐ ความพึงพอใจ${word} — ${list.length} คนตอบ`, `${cs.length ? `😊 คะแนนเฉลี่ย ${(cs.reduce((a, n) => a + n, 0) / cs.length).toFixed(1)}/5` : ''}${nps != null ? `${cs.length ? ' · ' : ''}📣 NPS ${nps > 0 ? '+' : ''}${nps}` : ''}`)
  } else lines.push(`⭐ ${word}ยังไม่มีผลสำรวจ — แสดงคะแนนต่ำใน 90 วันล่าสุด`)
  if (lows.length) lines.push(`⚠️ ให้คะแนนต่ำ ${lows.length} คน`, ...lows.slice(0, MAX).map(r => `• ${r.customer || r.customerName || 'ลูกค้า'}${r.model ? ' · ' + r.model : ''} · ${Number(r.csat) > 0 ? '⭐' + r.csat + '/5' : ''}${typeof r.nps === 'number' ? ' NPS ' + r.nps : ''}${r.comment ? ` · "${String(r.comment).replace(/\s+/g, ' ').slice(0, 60)}"` : ''}${r.phone ? ' · 📞 ' + r.phone : ''}`), '💡 โทรขอโทษและถามว่าแก้อะไรได้ภายใน 24 ชม. — เปลี่ยนคนไม่พอใจเป็นคนบอกต่อได้')
  else if (list.length) lines.push('✅ ไม่มีลูกค้าให้คะแนนต่ำ')
  // (v1.0.2600) ตามพนักงานขาย (ผลที่มีชื่อเซลส์ เช่น จากหน้าติดตามรถ) — ช่วงเดือนที่ถาม
  { const bs = csatBySeller(list); if (bs.length >= 1) lines.push(`👤 ตามเซลส์: ${bs.slice(0, 6).map(x => `${String(x.name).split(/\s+/)[0]} ${x.avg.toFixed(1)} (${x.n})`).join(' · ')}`) }
  return { n: list.length, text: lines.filter(Boolean).join('\n') }
}

export function topScoreAnswer(customers, { scoreOf, max = MAX }) {
  const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp', undefined, ''].includes(c.stage))
    .map(c => ({ c, s: scoreOf(c) })).sort((a, b) => b.s.score - a.s.score).slice(0, max)
  if (!list.length) return { n: 0, text: '👥 ยังไม่มีลูกค้าที่กำลังติดตาม' }
  return { n: list.length, text: [`🎯 ลูกค้าที่มีโอกาสปิดสูงสุด ${list.length} คน`,
    ...list.map(({ c, s }, i) => `${i + 1}. ${nm(c)} — ${s.score}%${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${(() => { const g = (s.signals || []).filter(x => !/รถที่สนใจ|ความสนใจสูง/.test(x)); return g.length ? ' · ' + g[0] : '' })()}`),
    '💡 โทรนัดทดลองขับหรือส่งใบเสนอราคาให้ 3 คนแรกวันนี้'].join('\n') }
}

// (v1.0.1475) ลูกค้าที่จองหลายคัน (จับด้วยเบอร์โทร 9–10 หลัก หรือชื่อเต็มถ้าไม่มีเบอร์) · ไม่นับใบที่ถอน/ยกเลิก
// (v1.0.1485) สรุปเงินดาวน์/ยอดจัด 90 วันล่าสุด (ใบจองที่ไม่ถอน มีราคารถ) · ไม่มีข้อมูลพอ → บอกตรงๆ
export function downAvgAnswer(bookings, { today, rank = '' }) {
  if (rank) return downRankAnswer(bookings, { rank })
  const from = addDays(today, -90)
  const rows = alive(bookings).filter(b => !CANCEL.test(String(b.status || '')) && ymd(b.bookingDate || b.date || b.createdAt) >= from && ymd(b.bookingDate || b.date || b.createdAt) <= today && Number(b.price) > 0)
  if (rows.length < 3) return { n: 0, text: `💵 ใบจอง 90 วันล่าสุดที่มีราคารถยังมีแค่ ${rows.length} ใบ — ยังสรุปเงินดาวน์เฉลี่ยไม่ได้\n💡 ใส่ราคารถและเงินดาวน์ในใบจอง LAMI จะสรุปให้` }
  const cash = rows.filter(b => /สด/.test(String(b.finStatus || b.payType || '')))
  const fin = rows.filter(b => !cash.includes(b))
  const withDown = fin.filter(b => Number(b.down) > 0)
  const free = fin.filter(b => !(Number(b.down) > 0) && /ฟรีดาวน์|free\s*down/i.test([b.campaign, b.promotion, b.note, b.remark].join(' ')))
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0
  const median = a => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : 0 }
  const lines = [`💵 เงินดาวน์ 90 วันล่าสุด — ${rows.length} ใบจอง (${dmy(from)}–${dmy(today)})`]
  if (withDown.length) {
    const pct = withDown.map(b => Number(b.down) / Number(b.price) * 100)
    lines.push(`• ดาวน์เฉลี่ย ${thb(avg(withDown.map(b => Number(b.down))))} ≈ ${Math.round(avg(pct))}% ของราคา (กลาง ${Math.round(median(pct))}%) · ${withDown.length} ใบที่กรอกดาวน์`)
    const bands = [[0, 10, 'ต่ำกว่า 10%'], [10, 20, '10–19%'], [20, 30, '20–29%'], [30, 1e9, '30% ขึ้นไป']].map(([a, z, l]) => [l, pct.filter(p => p >= a && p < z).length]).filter(x => x[1])
    lines.push(`• ${bands.map(([l, n]) => `${l} ${n} ใบ`).join(' · ')}`)
  } else lines.push('• ยังไม่มีใบจองผ่อนที่กรอกเงินดาวน์')
  const fa = fin.filter(b => Number(b.financeAmount) > 0)
  if (fa.length) lines.push(`• ยอดจัดไฟแนนซ์เฉลี่ย ${thb(avg(fa.map(b => Number(b.financeAmount))))} (${fa.length} ใบ)`)
  const inst = fin.map(b => Number(String(b.installments || '').replace(/\D/g, ''))).filter(n => n >= 12 && n <= 120)
  if (inst.length >= 3) { const c = {}; inst.forEach(n => { c[n] = (c[n] || 0) + 1 }); const [top, k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; lines.push(`• ผ่อนบ่อยสุด ${top} งวด (${k} จาก ${inst.length} ใบ)`) }
  lines.push(`• ซื้อสด ${cash.length} ใบ (${Math.round(cash.length / rows.length * 100)}%)${free.length ? ` · ฟรีดาวน์ ${free.length} ใบ` : ''}`)
  return { n: rows.length, text: lines.join('\n') }
}

export function repeatAnswer(bookings) {
  const pk = v => { const d = String(v || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
  const nk = v => String(v || '').replace(/\s+/g, '').toLowerCase()
  const g = new Map()
  for (const b of alive(bookings)) {
    if (['ถอนจอง', 'ยกเลิก'].includes(b.status)) continue
    const p = pk(b.phone), k = p.length >= 9 ? 'p' + p : nk(b.custName) ? 'n' + nk(b.custName) : ''
    if (!k) continue
    const r = g.get(k) || { name: String(b.custName || 'ลูกค้า').trim(), list: [] }
    r.list.push(b); g.set(k, r)
  }
  const rows = [...g.values()].filter(r => r.list.length >= 2).sort((a, b) => b.list.length - a.list.length)
  if (!rows.length) return { n: 0, text: '👥 ยังไม่มีลูกค้าที่จอง/ซื้อรถมากกว่า 1 คัน (ไม่นับใบที่ถอน) — นับจากเบอร์โทรในใบจอง' }
  const cars = r => r.list.map(b => carOf(b) || b.model || 'รถ').join(', ')
  return { n: rows.length, text: [`👥 ลูกค้าที่จอง/ซื้อหลายคัน ${rows.length} คน (ไม่นับใบที่ถอน · จับจากเบอร์โทร)`,
    ...rows.slice(0, MAX).map(r => `• ${r.name} — ${r.list.length} คัน · ${cars(r)}${r.list[0].salesName ? ' · 👤 ' + String(r.list[0].salesName).trim() : ''}`), ...more(rows.length),
    '💡 ลูกค้ากลุ่มนี้ไว้ใจร้านแล้ว — ขอให้ช่วยแนะนำเพื่อน หรือเสนอเงื่อนไขพิเศษคันถัดไป'].join('\n') }
}

export function deliveredAnswer(bookings, { today, period = 'month' }) {
  let from = today.slice(0, 7) + '-01', to = today, label = 'เดือนนี้'
  if (period === 'prevmonth') { from = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 10); to = addDays(today.slice(0, 7) + '-01', -1); label = 'เดือนก่อน' }
  else if (period === 'year') { from = today.slice(0, 4) + '-01-01'; label = 'ปีนี้' }
  else if (period === 'week') { from = addDays(today, -6); label = 'ในรอบ 7 วัน' }
  else if (period === 'yesterday') { from = to = addDays(today, -1); label = 'เมื่อวาน' }
  else if (period === 'today') { from = today; label = 'วันนี้' }
  else if (period === 'thisweek') { const dw = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; from = addDays(today, -dw); label = 'สัปดาห์นี้' }
  else if (period === 'prevweek') { const dw = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; from = addDays(today, -dw - 7); to = addDays(from, 6); label = 'สัปดาห์ที่แล้ว' }
  const dOf = b => String(b.actualDeliveryDate || b.cutDate || b.deliveryDate || '').slice(0, 10)
  const list = alive(bookings).filter(b => (b.status === 'ส่งมอบแล้ว' || b.status === 'delivered') && dOf(b) >= from && dOf(b) <= to).sort((a, b) => dOf(b).localeCompare(dOf(a)))
  const span = `${dmy(from)}–${dmy(to)}`
  if (!list.length) return { n: 0, text: `🚗 ${label}ยังไม่มีลูกค้ารับรถ (${span})` }
  return { n: list.length, text: [`✅ ลูกค้ารับรถ${label} ${list.length} คน · ${span}`,
    ...list.slice(0, MAX).map(b => `• ${dmy(dOf(b))} ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`),
    ...more(list.length), '💡 โทรถามความพึงพอใจหลังรับรถ 7 วัน และขอให้แนะนำเพื่อน'].join('\n') }
}

const CLAIM_L = { reported: '📋 แจ้งเคลม', surveying: '🔍 สำรวจภัย', approved: '✅ อนุมัติ', repairing: '🔧 กำลังซ่อม' }
export function claimAnswer(claims, { today }) {
  const open = alive(claims).filter(c => CLAIM_L[c.status] || !c.status)
  if (!open.length) return { n: 0, text: '✅ ไม่มีเคลมประกันที่ค้างอยู่' }
  const by = {}
  open.forEach(c => { const k = CLAIM_L[c.status] || '📋 แจ้งเคลม'; by[k] = (by[k] || 0) + 1 })
  const age = c => { const d = ymd(c.reported || c.createdAt); return d ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : 0 }
  const list = open.map(c => ({ c, a: age(c) })).sort((x, y) => y.a - x.a)
  return { n: open.length, text: [`🛡 เคลมประกันค้าง ${open.length} เรื่อง`, Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · '),
    ...list.slice(0, MAX).map(({ c, a }) => `• ${c.customer || 'ลูกค้า'}${c.plate ? ' · ' + c.plate : ''}${c.insurer ? ' · ' + c.insurer : ''} · ${CLAIM_L[c.status] || '📋 แจ้งเคลม'}${a > 0 ? ` · ${a} วัน` : ''}`),
    ...more(open.length), list[0].a > 14 ? `💡 ${list[0].c.customer || 'เรื่องแรก'} ค้าง ${list[0].a} วันแล้ว — โทรตามบริษัทประกัน` : ''].filter(Boolean).join('\n') }
}

export function partsLowAnswer(parts) {
  const list = alive(parts).filter(p => (Number(p.qty) || 0) <= (Number(p.minQty) || 0)).sort((a, b) => (Number(a.qty) || 0) - (Number(b.qty) || 0))
  // (v1.0.1492) ไม่มีรายการอะไหล่เลย ≠ "เหลือพอทุกรายการ"
  if (!alive(parts).length) return { n: 0, text: '📦 ยังไม่มีรายการอะไหล่ในคลังของระบบ จึงยังบอกไม่ได้ว่าตัวไหนใกล้หมด\n💡 เพิ่มอะไหล่และจุดสั่งซื้อที่หน้าคลังอะไหล่' }
  if (!list.length) return { n: 0, text: `✅ อะไหล่ทุกรายการยังเหลือเกินจุดสั่งซื้อ (${alive(parts).length} รายการ)` }
  const out = list.filter(p => !(Number(p.qty) > 0)).length
  return { n: list.length, text: [`📦 อะไหล่ถึงจุดสั่งซื้อ ${list.length} รายการ${out ? ` (หมดแล้ว ${out})` : ''}`,
    ...list.slice(0, MAX).map(p => `• ${p.name || p.partNo || 'อะไหล่'} — เหลือ ${Number(p.qty) || 0}${p.unit ? ' ' + p.unit : ''} · จุดสั่ง ${Number(p.minQty) || 0}`), ...more(list.length),
    '💡 เปิดหน้าสั่งอะไหล่เพื่อสั่งรายการที่หมดก่อน'].join('\n') }
}

export function serviceRevAnswer(jobs, { today, prev = false }) {
  const [from, to, label] = monthRange(today, prev)
  const fmt = n => '฿' + Math.round(n).toLocaleString('th-TH')
  const done = (jobs || []).filter(isClosedJob).filter(j => { const d = closedDay(j); return d >= from && d <= to })
  const opened = alive(jobs).filter(j => { const d = ymd(j.createdAt); return d >= from && d <= to }).length
  const labor = done.reduce((a, j) => a + (Number(j.labor) || 0), 0), parts = done.reduce((a, j) => a + partsSum(j), 0), sum = labor + parts
  if (!done.length) return { n: 0, text: `🔧 รายได้ศูนย์บริการ${label}: ยังไม่มีงานซ่อมที่ปิดงาน (${dmy(from)}–${dmy(to)}) · เปิดงานใหม่ ${opened} งาน` }
  // (v1.0.1481) ปิดงานแล้วแต่ไม่มีงานไหนใส่ค่าแรง → บอกตรงๆ ไม่โชว์ ฿0
  if (!sum) return { n: done.length, text: [`🔧 รายได้ศูนย์บริการ${label}: ปิดงาน ${done.length} งาน · เปิดงานใหม่ ${opened} งาน`, `⚠️ ยังไม่มีงานไหนใส่ค่าแรง จึงยังบอกยอดเงินไม่ได้ — ใส่ค่าแรงในใบสั่งซ่อมก่อนปิดงาน`, `📅 ${dmy(from)}–${dmy(to)}`].join('\n') }
  return { n: done.length, text: [`🔧 รายได้ศูนย์บริการ${label} ${fmt(sum)} (${parts ? `ค่าแรง ${fmt(labor)} + อะไหล่ ${fmt(parts)}` : 'ค่าแรง'})`, `✅ ปิดงาน ${done.length} งาน · เฉลี่ย ${fmt(sum / done.length)}/งาน · เปิดงานใหม่ ${opened} งาน`, `📅 ${dmy(from)}–${dmy(to)} · นับเหมือนหน้างานซ่อม (งานเสร็จ/ส่งคืนแล้ว)`].join('\n') }
}

function rangeCounts({ customers = [], bookings = [], walkins = [], drives = [] }, from, to) {
  const inR = v => { const d = ymd(v); return !!d && d >= from && d <= to }
  const inS = v => { const d = String(v || '').slice(0, 10); return !!d && d >= from && d <= to }
  return {
    nc: alive(customers).filter(c => inR(c.createdAt)),
    bk: alive(bookings).filter(b => inS(b.bookingDate) && !CANCEL.test(b.status || '')),
    wd: alive(bookings).filter(b => CANCEL.test(b.status || '') && inS(b.cancelDate)),
    dv: alive(bookings).filter(b => isDelivered(b) && inS(b.cutDate || b.actualDeliveryDate || b.deliveryDate)),
    wi: alive(walkins).filter(w => inR(w.visitTime || w.createdAt)),
    td: alive(drives).filter(t => inS(t.date) && !['cancelled', 'no_show', 'noshow'].includes(t.status)),
  }
}
export function yesterdayAnswer({ customers = [], bookings = [], walkins = [], drives = [] }, { today }) {
  const y = addDays(today, -1)
  const { nc, bk, dv, wi, td } = rangeCounts({ customers, bookings, walkins, drives }, y, y)
  const lines = [`📆 สรุปเมื่อวาน ${dmy(y)}`,
    `🧲 ลูกค้าใหม่ ${nc.length} คน · 🚶 walk-in ${wi.length} · 🚗 ทดลองขับ ${td.length}`,
    `📝 จองใหม่ ${bk.length} ใบ · ✅ ส่งมอบ ${dv.length} คัน`]
  if (bk.length) lines.push(...bk.slice(0, 5).map(b => `• 📝 ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`))
  if (dv.length) lines.push(...dv.slice(0, 5).map(b => `• ✅ ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}`))
  if (!nc.length && !bk.length && !dv.length && !wi.length && !td.length) lines.push('😴 เมื่อวานยังไม่มีการบันทึกงานในระบบ')
  return { n: nc.length + bk.length + dv.length, text: lines.join('\n') }
}

// (v1.0.1517) ยอดของวันเดียว (วันนี้ / เมื่อวาน)
export function daySummaryAnswer(data, { today, day = 'today' }) {
  const d = day === 'yesterday' ? addDays(today, -1) : today
  const c = rangeCounts(data, d, d)
  const label = day === 'yesterday' ? 'เมื่อวาน' : 'วันนี้'
  const lines = [`📊 ยอด${label} ${dmy(d)}`, `📝 จองใหม่ ${c.bk.length} ใบ${c.wd.length ? ` · ↩️ ถอน ${c.wd.length} ใบ` : ''} · ✅ ส่งมอบ ${c.dv.length} คัน`, `🧲 ลูกค้าใหม่ ${c.nc.length} คน · 🚶 walk-in ${c.wi.length} · 🚗 ทดลองขับ ${c.td.length}`]
  if (c.bk.length) lines.push(...c.bk.slice(0, 5).map(b => `• 📝 ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`))
  if (c.dv.length) lines.push(...c.dv.slice(0, 5).map(b => `• ✅ ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}`))
  return { n: c.bk.length + c.dv.length, text: lines.join('\n') }
}

// (v1.0.1506) "สรุปภาพรวมสัปดาห์นี้" / "สัปดาห์ที่แล้วเป็นไง" → สรุปทั้งสัปดาห์ (จันทร์–วันนี้) เทียบช่วงเดียวกันสัปดาห์ก่อน
export function weekSummaryAnswer(data, { today, prev = false }) {
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7 // จันทร์ = 0
  const mon = addDays(today, -dow - (prev ? 7 : 0))
  const end = prev ? addDays(mon, 6) : today
  const span = Math.round((Date.parse(end) - Date.parse(mon)) / 86400000)
  const pMon = addDays(mon, -7), pEnd = addDays(pMon, span)
  const c = rangeCounts(data, mon, end), p = rangeCounts(data, pMon, pEnd)
  const any = o => Object.values(o).some(a => a.length)
  const vs = (a, b) => any(p) ? ` (${a > b ? '▲' : a < b ? '▼' : '='}${a !== b ? Math.abs(a - b) : ''})` : ''
  const label = prev ? 'สัปดาห์ที่แล้ว' : 'สัปดาห์นี้'
  const lines = [`📆 สรุป${label} ${dmy(mon)}–${dmy(end)}${prev ? '' : ' (ถึงวันนี้)'}`]
  if (!any(c)) return { n: 0, text: [...lines, `😴 ${label}ยังไม่มีการบันทึกงานในระบบ`].join('\n') }
  lines.push(`🧲 ลูกค้าใหม่ ${c.nc.length} คน${vs(c.nc.length, p.nc.length)} · 🚶 walk-in ${c.wi.length} · 🚗 ทดลองขับ ${c.td.length}`,
    `📝 จองใหม่ ${c.bk.length} ใบ${vs(c.bk.length, p.bk.length)}${c.wd.length ? ` · ↩️ ถอน ${c.wd.length} ใบ` : ''} · ✅ ส่งมอบ ${c.dv.length} คัน${vs(c.dv.length, p.dv.length)}`)
  lines.push(any(p) ? `ℹ️ เทียบกับ ${dmy(pMon)}–${dmy(pEnd)} (ช่วงวันเดียวกันของสัปดาห์ก่อน)` : 'ℹ️ สัปดาห์ก่อนยังไม่มีข้อมูลในระบบ จึงยังไม่เทียบ')
  const by = {}
  for (const b of c.bk) if (b.salesName) by[b.salesName] = (by[b.salesName] || 0) + 1
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (top.length) lines.push('🏆 จองมากสุด: ' + top.map(([n, v]) => `${n} ${v}`).join(' · '))
  if (c.dv.length) lines.push(...c.dv.slice(0, 5).map(b => `• ✅ ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}`))
  return { n: c.nc.length + c.bk.length + c.dv.length, text: lines.join('\n') }
}

// (v1.0.1506) ลูกค้าที่รับรถไปนานที่สุด (≥ 2 ปี) → ชวนเปลี่ยนคันใหม่ / เทิร์นรถ · ไม่มีใครครบ 2 ปี = บอกตรงๆ ว่าข้อมูลเริ่มเมื่อไร
export function upgradeAnswer(bookings, { today, minYears = 2 }) {
  const dl = alive(bookings).filter(isDelivered).map(b => {
    const d = String(b.cutDate || b.actualDeliveryDate || b.deliveryDate || '').slice(0, 10)
    return { b, d, days: /^\d{4}-\d{2}-\d{2}$/.test(d) ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : -1 }
  }).filter(x => x.days >= 0)
  if (!dl.length) return { n: 0, text: '🔁 ยังไม่มีใบจองที่ส่งมอบแล้วและมีวันที่ส่งมอบในระบบ จึงยังหาลูกค้าที่ควรเสนอเปลี่ยนรถไม่ได้' }
  const list = dl.filter(x => x.days >= minYears * 365).sort((a, b) => b.days - a.days)
  if (!list.length) {
    const first = dl.reduce((m, x) => (x.d < m ? x.d : m), dl[0].d)
    return { n: 0, text: [`🔁 ยังไม่มีลูกค้าที่รับรถครบ ${minYears} ปี — ข้อมูลส่งมอบในระบบเริ่ม ${dmy(first)}`, '💡 ตอนนี้ลองชวนลูกค้าที่รับรถไปแล้วแนะนำเพื่อนแทน — ถาม "ลูกค้าคนไหนควรขอให้แนะนำเพื่อน"'].join('\n') }
  }
  const yrs = days => Math.floor(days / 365 * 10) / 10
  return { n: list.length, text: [`🔁 ลูกค้าที่ควรเสนอเปลี่ยนรถใหม่ ${list.length} คน (รับรถครบ ${minYears} ปีขึ้นไป · นานสุดก่อน)`,
    ...list.slice(0, MAX).map(({ b, d, days }) => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · รับรถ ${dmy(d)} (${yrs(days)} ปี)${b.salesName ? ' · 👤 ' + b.salesName : ''}${b.phone ? ' · 📞 ' + b.phone : ''}`),
    ...more(list.length), '💡 โทรชวนประเมินราคารถเก่า (เทิร์น) พร้อมบอกรุ่นใหม่/โปรเดือนนี้'].join('\n') }
}

// ลูกค้าที่รับรถไปแล้ว 14–120 วัน (ช่วงที่ยังประทับใจ) และไม่มีเรื่องร้องเรียน → ขอให้แนะนำเพื่อน
export function referAskAnswer(bookings, { today, complainedNames = new Set() }) {
  const list = alive(bookings).filter(b => b.status === 'ส่งมอบแล้ว' || b.status === 'delivered').map(b => {
    const d = String(b.actualDeliveryDate || b.deliveryDate || '').slice(0, 10)
    return { b, d, days: d ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : -1 }
  }).filter(x => x.days >= 14 && x.days <= 120 && !complainedNames.has(String(nm(x.b)).replace(/\s+/g, ''))).sort((a, b) => a.days - b.days)
  if (!list.length) return { n: 0, text: '🤝 ยังไม่มีลูกค้าที่รับรถครบ 14–120 วัน (ช่วงที่เหมาะขอให้แนะนำเพื่อน)' }
  return { n: list.length, text: [`🤝 ลูกค้าที่ควรขอให้แนะนำเพื่อน ${list.length} คน (รับรถ 14–120 วัน ไม่มีเรื่องร้องเรียน)`,
    ...list.slice(0, MAX).map(({ b, d, days }) => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · รับรถ ${dmy(d)} (${days} วัน)${b.salesName ? ' · 👤 ' + b.salesName : ''}${b.phone ? ' · 📞 ' + b.phone : ''}`),
    ...more(list.length), '💡 โทรถามการใช้รถก่อน แล้วค่อยชวนแนะนำเพื่อน — บอกสิทธิ์ที่เพื่อนจะได้ด้วย'].join('\n') }
}

export function eventBestAnswer(events, metricsOf, { today }) {
  const done = alive(events).filter(e => e.startDate && e.startDate <= today).map(e => ({ e, m: metricsOf(e) }))
  if (!done.length) return { n: 0, text: '🎪 ยังไม่มีงานออกบูธ/อีเวนต์ที่จัดไปแล้ว' }
  const fmt = n => Number(n || 0).toLocaleString('th-TH')
  done.sort((a, b) => b.m.bookings - a.m.bookings || b.m.leads - a.m.leads)
  const costed = done.filter(x => x.m.costPerLead), cheap = costed.length > 1 ? costed.sort((a, b) => a.m.costPerLead - b.m.costPerLead)[0] : null
  return { n: done.length, text: [`🎪 ผลงานออกบูธ/อีเวนต์ (${done.length} งาน · เรียงตามยอดจอง)`,
    ...done.slice(0, MAX).map(({ e, m }, i) => `${i + 1}. ${e.title || 'อีเวนต์'} (${dmy(e.startDate)}) — Lead ${m.leads} · จอง ${m.bookings}${m.cost ? ` · งบ ฿${fmt(m.cost)}` : ''}${m.costPerLead ? ` · ฿${fmt(m.costPerLead)}/Lead` : ''}`),
    cheap ? `💡 ${cheap.e.title || 'งานนี้'} ได้ Lead ถูกสุด (฿${fmt(cheap.m.costPerLead)}/Lead)` : (costed.length ? '' : '💡 ใส่งบที่ใช้ในแต่ละงาน เพื่อเทียบความคุ้มได้')].filter(Boolean).join('\n') }
}

export function campaignBestAnswer(bookings, { today, months = 6 }) {
  const from = addDays(today, -Math.round(months * 30.5))
  const m = {}
  alive(bookings).forEach(b => { const d = String(b.bookingDate || '').slice(0, 10); const k = String(b.campaign || '').trim(); if (!k || d < from || d > today) return; const r = m[k] || (m[k] = { n: 0, live: 0, del: 0 }); r.n++; if (!CANCEL.test(b.status || '')) r.live++; if (b.status === 'ส่งมอบแล้ว') r.del++ })
  const rows = Object.entries(m).sort((a, b) => b[1].live - a[1].live)
  if (!rows.length) return { n: 0, text: `📣 ยังไม่มีใบจองที่ระบุแคมเปญ ${months} เดือนล่าสุด — เลือกแคมเปญในใบจองเพื่อดูว่าอันไหนได้ผล` }
  return { n: rows.length, text: [`📣 แคมเปญในใบจอง ${months} เดือนล่าสุด (${dmy(from)}–${dmy(today)})`, ...rows.slice(0, 8).map(([k, r], i) => `${i + 1}. ${k} — จอง ${r.live} ใบ · ส่งมอบ ${r.del}${r.n > r.live ? ` · ถอน ${r.n - r.live}` : ''}`)].join('\n') }
}

// (v1.0.1498) ช่องทางในข้อมูลจริงอาจเป็น 'facebook' / 'Facebook' / '📘 Facebook' → เทียบแบบไม่สนตัวพิมพ์ และเทียบกับชื่อที่แสดงด้วย
function srcNorm(v) { return String(v || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase() }
export function sourceIs(c, source, sourceLabel = {}) {
  const v = srcNorm(c && c.source)
  return !!v && (v === srcNorm(source) || normSource(c.source) === source || v === srcNorm(sourceLabel[source]))
}

export function newCustomerAnswer(customers, { today, period = 'month', sourceLabel = {}, source = '', nofollow = false, compare = false }) {
  // (v1.0.3164) "ลีดเดือนนี้มากกว่าเดือนก่อนไหม" → เทียบช่วงเดียวกัน (วันที่ 1 ถึงวันนี้)
  if (compare) {
    const day = +today.slice(8, 10), ym = today.slice(0, 7)
    const pd = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)), pym = pd.toISOString().slice(0, 7)
    const pLast = new Date(Date.UTC(+pym.slice(0, 4), +pym.slice(5, 7), 0)).getUTCDate()
    const pTo = `${pym}-${String(Math.min(day, pLast)).padStart(2, '0')}`
    const live = alive(customers).map(c => ymd(c.createdAt)).filter(Boolean)
    const cur = live.filter(d => d >= ym + '-01' && d <= today).length, prev = live.filter(d => d >= pym + '-01' && d <= pTo).length
    const full = live.filter(d => d.startsWith(pym)).length
    const diff = cur - prev
    return { n: cur, text: [`👥 ลูกค้าใหม่เดือนนี้ ${cur} คน (01–${String(day).padStart(2, '0')}) เทียบเดือนก่อนช่วงเดียวกัน ${prev} คน`,
      diff > 0 ? `📈 มากกว่า ${diff} คน${prev ? ` (+${Math.round(diff / prev * 100)}%)` : ''}` : diff < 0 ? `📉 น้อยกว่า ${-diff} คน (${Math.round(diff / prev * 100)}%)` : '➖ เท่ากัน',
      `ℹ️ เดือนก่อนทั้งเดือน ${full} คน`].join('\n') }
  }
  let from, to = today, label
  if (period === 'today') { from = today; label = 'วันนี้' }
  else if (period === 'yesterday') { from = to = addDays(today, -1); label = 'เมื่อวาน' }
  else if (period === 'week') { from = addDays(today, -6); label = 'ในรอบ 7 วัน' }
  else if (period === 'prevmonth') { const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)); from = d.toISOString().slice(0, 10); to = addDays(today.slice(0, 7) + '-01', -1); label = 'เดือนก่อน' }
  else if (/^ym:\d{4}-\d{2}$/.test(period)) { const [y, m] = period.slice(3).split('-').map(Number); from = period.slice(3) + '-01'; to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); label = `เดือน ${TH_MONTHS[m - 1]} ${y + 543}` }
  else if (period === '90d') { from = addDays(today, -89); label = ' 90 วันล่าสุด' }
  else if (period === 'year') { from = today.slice(0, 4) + '-01-01'; label = 'ปีนี้' } // (v1.0.3180) "ลีดปีนี้กี่คน" (เดิมตอบเดือนนี้)
  else { from = today.slice(0, 7) + '-01'; label = 'เดือนนี้' }
  const all = alive(customers).filter(c => { const d = ymd(c.createdAt); return d && d >= from && d <= to })
  if (nofollow) {
    const lab = source ? ' จาก ' + (sourceLabel[source] || source) : ''
    const pool = all.filter(c => !source || sourceIs(c, source, sourceLabel))
    const nf = pool.filter(c => !c.isLost && !c.bookingId && !['booking', 'booked', 'delivered'].includes(c.stage) && !ymd(c.lastContactAt))
    if (!nf.length) return { n: 0, text: `👍 ลูกค้าใหม่${label}${lab} ติดต่อแล้วทุกคน (${pool.length} คน · ${dmy(from)}–${dmy(to)})` }
    return { n: nf.length, text: [`📞 ลูกค้าใหม่${label}${lab} ที่ยังไม่ได้ติดต่อ ${nf.length} คน (จาก ${pool.length} คน · ${dmy(from)}–${dmy(to)})`,
      ...nf.slice(0, MAX).map(c => `• ${nm(c)}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ' · ยังไม่มีผู้ดูแล'}${c.phone ? ' · 📞 ' + c.phone : ''}`),
      ...more(nf.length), 'ℹ️ นับจากที่ยังไม่มีการบันทึกการติดต่อในแอป', '💡 ลีดใหม่ยิ่งโทรเร็วยิ่งปิดง่าย — โทรภายในวันนี้'].join('\n') }
  }
  if (source) {
    const lab = sourceLabel[source] || source
    const hit = all.filter(c => sourceIs(c, source, sourceLabel))
    if (!hit.length) return { n: 0, text: `👥 ลูกค้าใหม่${label}จาก ${lab}: ยังไม่มี (${dmy(from)}–${dmy(to)}) · ลูกค้าใหม่ทุกช่องทาง ${all.length} คน` }
    return { n: hit.length, text: [`👥 ลูกค้าใหม่${label}จาก ${lab} ${hit.length} คน (${dmy(from)}–${dmy(to)}) · จากทั้งหมด ${all.length} คน`,
      `🔴 Hot ${hit.filter(c => c.temperature === 'hot').length} · 📝 จองแล้ว ${hit.filter(c => c.bookingId || ['booking', 'booked', 'delivered'].includes(c.stage)).length}`,
      ...hit.slice(0, MAX).map(c => `• ${nm(c)}${c.interestedModel ? ' · ' + c.interestedModel : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(hit.length)].join('\n') }
  }
  const list = all
  if (!list.length) return { text: `👥 ลูกค้าใหม่${label}: ยังไม่มี`, n: 0 }
  const src = {}
  list.forEach(c => { const raw = String(c.source || '').trim(); const k = sourceLabel[raw] || raw || 'ไม่ระบุ'; src[k] = (src[k] || 0) + 1 })
  const hot = list.filter(c => c.temperature === 'hot').length
  const booked = list.filter(c => c.bookingId || ['booking', 'booked', 'delivered'].includes(c.stage)).length
  return { n: list.length, text: [`👥 ลูกค้าใหม่${label} ${list.length} คน (${dmy(from)}–${dmy(to)})`, `🔴 Hot ${hot} · 📝 จองแล้ว ${booked}`, '', '📍 มาจาก', ...Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `• ${k} ${v} คน`)].join('\n') }
}

// (v1.0.1204) ลีดที่เข้ามาทางลิงก์/QR ของเราเอง แยกตามจุด (บูธ ติดรถ นามบัตร แนะนำเพื่อน หน้าแคมเปญ UTM ฟอร์ม)
export function qrLeadsAnswer(customers, { today, period = 'month' }) {
  let from, to = today, label
  if (period === 'today') { from = today; label = 'วันนี้' }
  else if (period === 'yesterday') { from = to = addDays(today, -1); label = 'เมื่อวาน' }
  else if (period === 'week') { from = addDays(today, -6); label = 'ในรอบ 7 วัน' }
  else if (period === 'prevmonth') { const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)); from = d.toISOString().slice(0, 10); to = addDays(today.slice(0, 7) + '-01', -1); label = 'เดือนก่อน' }
  else { from = today.slice(0, 7) + '-01'; label = 'เดือนนี้' }
  const hit = alive(customers).map(c => ({ c, k: entryPointOf(c) })).filter(({ c, k }) => { const d = ymd(c.createdAt); return k && d && d >= from && d <= to })
  if (!hit.length) return { n: 0, text: `🔳 ลีดจากลิงก์/QR ของเรา${label}: ยังไม่มี (${dmy(from)}–${dmy(to)})\n💡 ฟอร์มต้องเปิดรับอยู่ (🔗 ช่องทางโซเชียล › 🤖 ตอบอัตโนมัติ) แล้วติด QR ที่บูธ/รถโชว์/นามบัตร` }
  const by = {}
  hit.forEach(({ k }) => { by[k] = (by[k] || 0) + 1 })
  const booked = hit.filter(({ c }) => c.bookingId || ['booking', 'booked', 'delivered'].includes(c.stage)).length
  const nocall = hit.filter(({ c }) => !ymd(c.lastContactAt) && !c.isLost).length
  return { n: hit.length, text: [`🔳 ลีดจากลิงก์/QR ของเรา${label} ${hit.length} คน (${dmy(from)}–${dmy(to)})`,
    ...Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${ENTRY_INFO[k][0]} ${ENTRY_INFO[k][1]} ${v}`),
    `📝 จองแล้ว ${booked}${nocall ? ` · 📞 ยังไม่ได้ติดต่อ ${nocall}` : ''}`, '',
    ...hit.slice(0, MAX).map(({ c, k }) => `• ${nm(c)} · ${ENTRY_INFO[k][0]}${c.eventName ? ' ' + c.eventName : c.utmCampaign ? ' ' + c.utmCampaign : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(hit.length)].join('\n') }
}

// (v1.0.3120) ลีดแยกตามโฆษณา/โพสต์ (fbAdName/fbCampaignName จาก Lead Ads · utmCampaign จากลิงก์) — จองแล้วกี่คนต่อโฆษณา
export function adLeadsAnswer(customers, { today, period = '90d' }) {
  let from, to = today, label
  if (period === 'week') { from = addDays(today, -6); label = 'ในรอบ 7 วัน' }
  else if (period === 'month') { from = today.slice(0, 7) + '-01'; label = 'เดือนนี้' }
  else if (period === 'prevmonth') { const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)); from = d.toISOString().slice(0, 10); to = addDays(today.slice(0, 7) + '-01', -1); label = 'เดือนก่อน' }
  else { from = addDays(today, -89); label = '90 วันล่าสุด' }
  const key = c => String(c.fbAdName || c.fbCampaignName || c.utmCampaign || '').trim()
  const hit = alive(customers).filter(c => { const d = ymd(c.createdAt); return key(c) && d && d >= from && d <= to })
  if (!hit.length) return { n: 0, text: `📣 ลีดที่รู้ว่ามาจากโฆษณา/โพสต์ไหน ${label}: ยังไม่มี (${dmy(from)}–${dmy(to)})\n💡 ระบบรู้ชื่อโฆษณาเมื่อลีดมาจาก Facebook Lead Ads หรือลิงก์ที่ใส่ utm_campaign — ลีดที่ทักแชตเฉยๆ จะไม่รู้ว่ามาจากโพสต์ไหน` }
  const by = {}
  hit.forEach(c => { const k = key(c), b = by[k] || (by[k] = { n: 0, booked: 0, fb: !!(c.fbAdName || c.fbCampaignName) }); b.n++; if (c.bookingId || ['booking', 'booked', 'delivered'].includes(c.stage)) b.booked++ })
  const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n || b[1].booked - a[1].booked)
  const best = rows.filter(([, v]) => v.booked).sort((a, b) => b[1].booked / b[1].n - a[1].booked / a[1].n)[0]
  const cutn = t => t.length > 50 ? t.slice(0, 50) + '…' : t
  return { n: hit.length, text: [`📣 ลีดแยกตามโฆษณา/โพสต์ ${label} — ${hit.length} คน จาก ${rows.length} ตัว (${dmy(from)}–${dmy(to)})`,
    ...rows.slice(0, MAX).map(([k, v], i) => `${i + 1}. ${v.fb ? '📘' : '🔗'} ${cutn(k)} — ลีด ${v.n} · จองแล้ว ${v.booked}`), ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} ตัว`] : []),
    best ? `💡 ${cutn(best[0])} ปิดได้ดีสุด (${Math.round(best[1].booked / best[1].n * 100)}%) — ทำโพสต์แนวนี้เพิ่ม` : '💡 ยังไม่มีโฆษณาไหนที่ลีดจองแล้ว — ดูที่จำนวนลีดไปก่อน',
    'ℹ️ นับเฉพาะลีดที่รู้ชื่อโฆษณา (Lead Ads / ลิงก์ utm) ลีดที่ทักแชตเองไม่รวม'].join('\n') }
}

// (v1.0.3128) โอนลูกค้าทั้งหมด → นับให้ดูก่อน แล้วเปิดหน้าต่างโอนที่หน้าพนักงาน (เลือกคนรับไว้แล้ว) ยืนยันที่นั่น
export function handoverAnswer(customers, { from = '', to = '' } = {}) {
  const k = v => String(v || '').replace(/\s+/g, '').toLowerCase(), f = k(from)
  const held = alive(customers).filter(c => { const a = k(c.assignedTo); return a && (a === f || a.startsWith(f)) })
  const full = String(held[0]?.assignedTo || from).trim() // หน้าต่างโอนจับชื่อเต็มตามที่ลงในลูกค้า
  const go = { path: '/hr/staff?' + new URLSearchParams({ handover: full, to }).toString(), label: `🤝 โอนให้ ${to}` }
  if (!held.length) return { n: 0, text: `👤 ไม่พบลูกค้าที่ ${from} ดูแลอยู่ — ตรวจชื่ออีกครั้ง หรือเปิดหน้าพนักงาน › 🤝 โอนลูกค้า`, go }
  const open = held.filter(c => !c.isLost && c.stage !== 'delivered').length
  return { n: held.length, text: [`🤝 โอนลูกค้าของ ${full} ทั้งหมด ${held.length} คน ไปให้ ${to}`, `• ยังไม่ปิดการขาย ${open} คน · ส่งมอบแล้ว/หลุด ${held.length - open} คน`, 'กดปุ่มด้านล่าง — เปิดหน้าต่างโอนที่เลือกคนรับไว้ให้แล้ว ตรวจแล้วกด 🤝 โอนเลย', 'ℹ️ ใบจองยังเป็นชื่อคนขายเดิม ค่าคอมไม่เปลี่ยน · ทำได้เฉพาะหัวหน้า/ผู้จัดการ'].join('\n'), go }
}

// (v1.0.1210) ลูกค้าเดิมที่ทักกลับมา (กรอกฟอร์ม/สแกน QR/ลีดซ้ำ) ใน N วัน — คนที่ยังไม่มีใครโทรกลับขึ้นก่อน
export function backAnswer(customers, { today, days = 7 }) {
  const from = addDays(today, -(days - 1))
  const ms = v => { const d = toDate(v); return d ? d.getTime() : 0 }
  const hit = alive(customers).filter(c => { const d = ymd(c.reEnquiredAt); return d && d >= from && d <= today })
    .map(c => ({ c, open: !(ms(c.lastContactAt) > ms(c.reEnquiredAt)) }))
    .sort((a, b) => Number(b.open) - Number(a.open) || ms(b.c.reEnquiredAt) - ms(a.c.reEnquiredAt))
  const when = days === 1 ? 'วันนี้' : `ใน ${days} วัน`
  if (!hit.length) return { n: 0, text: `📣 ลูกค้าเดิมทักกลับมา${when}: ยังไม่มี\n💡 เมื่อลูกค้าเดิมกรอกฟอร์ม/สแกน QR ซ้ำ ระบบจะขึ้นในหน้า "งานของฉันวันนี้" ให้โทรกลับ` }
  const open = hit.filter(x => x.open).length
  return { n: hit.length, text: [`📣 ลูกค้าเดิมทักกลับมา${when} ${hit.length} ราย${open ? ` · 📞 ยังไม่มีใครโทรกลับ ${open}` : ' · โทรกลับครบแล้ว ✅'}`, '',
    ...hit.slice(0, MAX).map(({ c, open }) => `• ${nm(c)} · ${dmy(ymd(c.reEnquiredAt))}${c.reEnquiredModel || c.interestedModel ? ' · ' + (c.reEnquiredModel || c.interestedModel) : ''}${c.isLost ? ' · เคยเสียดีล' : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${open ? ' · ❗ยังไม่โทรกลับ' : ' · ✅ โทรแล้ว'}`), ...more(hit.length)].join('\n') }
}

// ระบบยังไม่มีวันเกิดลูกค้า → บอกตรงๆ แล้วให้วันครบรอบซื้อรถแทน (จากใบจองที่ส่งมอบแล้ว)
// (v1.0.2652) customers ที่มี birthDate (เก็บจากบัตรประชาชนที่โยนให้ AI / แฟ้มลูกค้า) → ตอบวันเกิดจริงด้วย
export function annivAnswer(bookings, { today, range = 0, asked = '', nextMonth = false, plus = 0, customers = null }) {
  if (/ครบ/.test(asked) && !/เกิด/.test(asked)) customers = null // (v1.0.2946) ถามครบรอบซื้อรถ → ไม่ขึ้นรายการวันเกิดบังคำตอบ
  // (v1.0.1094) "เดือนหน้า" = วันที่ 1 ถึงสิ้นเดือนหน้า (เดิมนับ 30 วันจากวันนี้)
  const from = nextMonth ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1)).toISOString().slice(0, 10) : addDays(today, plus)
  const end = nextMonth ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) + 1, 0)).toISOString().slice(0, 10) : addDays(from, range)
  if (nextMonth) range = 1
  const list = alive(bookings).filter(b => b.status === 'ส่งมอบแล้ว' || b.status === 'delivered')
    .map(b => ({ b, nx: nextAnniversary(b.deliveryDate || b.bookingDate || '', from) }))
    .filter(x => x.nx && x.nx.date >= from && x.nx.date <= end)
    .sort((a, b) => a.nx.date.localeCompare(b.nx.date))
  const when = range ? `${dmy(from)}–${dmy(end)}` : `${plus === 1 ? 'พรุ่งนี้' : plus ? 'มะรืนนี้' : 'วันนี้'} ${dmy(from)}`
  const withBd = alive(customers || []).filter(c => /^\d{4}-\d{2}-\d{2}/.test(String(c.birthDate || '')))
  const askBd = /เกิด/.test(asked)
  const bd = withBd.map(c => ({ c, nx: nextAnniversary(c.birthDate, from) })).filter(x => x.nx && x.nx.date >= from && x.nx.date <= end).sort((a, b) => a.nx.date.localeCompare(b.nx.date))
  const bdLines = bd.length ? [`🎂 วันเกิดลูกค้า (${when}) ${bd.length} ราย`, ...bd.slice(0, MAX).map(({ c, nx }) => `• ${dmy(nx.date)} ${[c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า'} · อายุ ${nx.years} ปี${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(bd.length), ''] : (askBd && withBd.length ? [`🎂 ไม่มีลูกค้าวันเกิด (${when})`, ''] : [])
  const head = askBd && !withBd.length ? 'ℹ️ ระบบยังไม่ได้เก็บวันเกิดลูกค้า (โยนบัตรประชาชนให้ AI แล้วจะเก็บให้) — ดูวันครบรอบซื้อรถแทนได้\n\n' : ''
  if (!list.length && !bd.length) return { text: `${head}${bdLines.join('\n')}🎉 ไม่มีลูกค้าครบรอบซื้อรถ (${when})`, n: 0 }
  if (!list.length) return { n: bd.length, text: [...bdLines, `🎉 ไม่มีลูกค้าครบรอบซื้อรถ (${when})`].join('\n') }
  return { n: list.length + bd.length, text: [...bdLines, `${head}🎉 ลูกค้าครบรอบซื้อรถ (${when}) ${list.length} ราย`, ...list.slice(0, MAX).map(({ b, nx }) => `• ${dmy(nx.date)} ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · ครบ ${nx.years} ปี`), ...more(list.length)].join('\n') }
}

const DONE = ['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก']
// นัดส่งมอบ วันนี้/พรุ่งนี้/7 วัน (ยังไม่ได้ส่งจริง · ไม่นับใบที่ถอนจอง)
export function deliveryAnswer(bookings, { today, day = 'today', wd = -1, next = false, dom = 0, mon = 0 }) {
  if (day === 'late') { // (v1.0.3256)
    const late = alive(bookings).filter(b => !DONE.includes(b.status) && ymd(b.deliveryDate) && ymd(b.deliveryDate) < today).sort((a, b) => ymd(a.deliveryDate).localeCompare(ymd(b.deliveryDate)))
    if (!late.length) return { n: 0, text: '🚗 ไม่มีนัดส่งมอบที่เลยวัน 👍' }
    const days = b => Math.round((Date.parse(today) - Date.parse(ymd(b.deliveryDate))) / 864e5)
    return { n: late.length, text: [`🚗 เลยวันนัดส่งมอบแล้วยังไม่ปิด ${late.length} คัน (นานสุดก่อน)`,
      ...late.slice(0, MAX).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} — นัด ${dmy(ymd(b.deliveryDate))} เลยมา ${days(b)} วัน · ${b.status || 'ไม่ระบุสถานะ'}${b.salesName ? ' · 👤 ' + b.salesName : ''}`),
      ...(late.length > MAX ? [`…และอีก ${late.length - MAX} คัน`] : []),
      '💡 ส่งไปแล้วให้ปิดส่งมอบ ถ้ายังไม่ได้ส่งให้โทรแจ้งลูกค้าแล้วเลื่อนนัด'].join('\n') }
  }
  // (v1.0.1095) สัปดาห์หน้า = จันทร์–อาทิตย์ถัดไป
  const dow = new Date(today + 'T00:00:00Z').getUTCDay()
  const nm1 = (() => { const y = +today.slice(0, 4), m = +today.slice(5, 7); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` })()
  const from = day === 'wd' || day === 'dom' ? apptDate(today, { day, wd, next, dom, mon }) : day === 'tomorrow' ? addDays(today, 1) : day === 'nextweek' ? addDays(today, ((8 - dow) % 7) || 7) : day === 'nextmonth' ? nm1 + '-01' : today
  const to = day === 'restyear' ? today.slice(0, 4) + '-12-31' : day === 'restmonth' ? addDays(nm1 + '-01', -1) : day === 'week' ? addDays(today, 6) : day === 'nextweek' ? addDays(from, 6) : day === 'nextmonth' ? addDays((() => { const [y, m] = nm1.split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01` })(), -1) : from
  const list = alive(bookings).filter(b => !DONE.includes(b.status) && ymd(b.deliveryDate) >= from && ymd(b.deliveryDate) <= to)
    .sort((a, b) => ymd(a.deliveryDate).localeCompare(ymd(b.deliveryDate)) || String(a.deliveryTime || '').localeCompare(String(b.deliveryTime || '')))
  const when = day === 'restyear' ? `ก่อนปีใหม่ (${dmy(from)}–${dmy(to)})` : day === 'restmonth' ? `ที่เหลือเดือนนี้ (${dmy(from)}–${dmy(to)})` : day === 'week' ? ` 7 วันนี้ (${dmy(from)}–${dmy(to)})` : day === 'nextweek' ? `สัปดาห์หน้า (${dmy(from)}–${dmy(to)})` : day === 'nextmonth' ? `เดือนหน้า (${dmy(from)}–${dmy(to)})` : `${dayWord(day, wd)} ${dmy(from)}`
  // (v1.0.2881) รถพร้อมส่งแล้วแต่ยังไม่ได้นัดวัน → ยังทันนัดก่อนปีใหม่
  const noDate = day === 'restyear' ? alive(bookings).filter(b => ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(b.status) && !ymd(b.deliveryDate)) : []
  const wait = noDate.length ? `\n📌 ได้รถแล้วแต่ยังไม่นัดวันส่ง ${noDate.length} คัน — รีบนัดยังทัน:\n${noDate.slice(0, 8).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}`).join('\n')}${noDate.length > 8 ? `\n…และอีก ${noDate.length - 8} คัน` : ''}` : ''
  if (!list.length) return { text: `🚗 ไม่มีนัดส่งมอบ${when}${wait}`, n: noDate.length }
  // (v1.0.1568) + สถานที่ส่งมอบ (ช่องใน Sheet) และขั้นเตรียมส่งมอบที่ยังขาด สำหรับคันที่ส่งภายใน 3 วัน
  const near = addDays(today, 3)
  const prepLine = b => { if (ymd(b.deliveryDate) > near) return ''; const m = prepMissingFor(b, bookings); return m.length ? `\n   ⛔ ยังขาด: ${m.join(', ')}` : '' }
  return { n: list.length, text: [`🚗 นัดส่งมอบ${when} — ${list.length} คัน`, ...list.slice(0, MAX).map(b => `• ${['week', 'nextweek', 'nextmonth', 'restmonth', 'restyear'].includes(day) ? dmy(b.deliveryDate) + ' ' : ''}${b.deliveryTime ? String(b.deliveryTime).slice(0, 5) + ' ' : ''}${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''}${b.status ? ' · ' + b.status : ''}${b.salesName ? ' · 👤 ' + b.salesName : ''}${String(b.deliveryPlace || '').trim() ? ' · 📍 ' + String(b.deliveryPlace).trim() : ''}${prepLine(b)}`), ...more(list.length)].join('\n') + wait }
}

// ส่งมอบแล้วเดือนนี้แต่ยังไม่กรอกรายได้ (นิยามเดียวกับหน้างานวันนี้/รายงาน 18:00)
export function incomeMissingAnswer(bookings, { today }) {
  const month = today.slice(0, 7)
  const list = alive(bookings).filter(b => ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ'].includes(b.status) && !(Number(b.totalIncome) || 0) && String(b.cutDate || b.actualDeliveryDate || '').startsWith(month))
  // (v1.0.1492) เดือนนี้ยังไม่มีคันส่งมอบ ≠ "กรอกครบแล้ว"
  if (!list.length && !alive(bookings).some(b => ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ'].includes(b.status) && String(b.cutDate || b.actualDeliveryDate || '').startsWith(month))) return { text: '💰 เดือนนี้ยังไม่มีคันที่ส่งมอบ จึงยังไม่มีรายได้ให้กรอก', n: 0 }
  if (!list.length) return { text: '💰 คันที่ส่งมอบเดือนนี้ กรอกรายได้ครบแล้ว 👍', n: 0 }
  const by = {}
  list.forEach(b => { const k = String(b.salesName || 'ไม่ระบุเซลส์').trim(); by[k] = (by[k] || 0) + 1 })
  return { n: list.length, text: [`💰 ส่งมอบเดือนนี้แต่ยังไม่กรอกรายได้ ${list.length} คัน`, ...Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${k} — ${v} คัน`), '', 'กรอกได้ที่หน้างานวันนี้ หมวด 💰 (แตะคันนั้นแล้วใส่ตัวเลข)'].join('\n') }
}

// เสียดีลเดือนนี้ (ตามวันที่กดเสียดีล) · เหตุผลรวม + รายเซลส์
// (v1.0.1487) "ลูกค้าไปซื้อคู่แข่ง" → ต่อท้ายด้วยเหตุผลจริงที่บันทึกไว้ (ซื้อคู่แข่ง) 90 วันล่าสุด
function compLines(customers, today) {
  const from = addDays(today, -90)
  const list = alive(customers).filter(c => c.isLost && ymd(c.lostAt) >= from && classifyLostReason(c.lostReason) === 'competitor').sort((a, b) => ymd(b.lostAt).localeCompare(ymd(a.lostAt)))
  if (!list.length) return ['', '🥊 90 วันล่าสุดยังไม่มีลูกค้าที่บันทึกว่าไปซื้อคู่แข่ง']
  return ['', `🥊 ไปซื้อคู่แข่ง 90 วันล่าสุด ${list.length} ราย`, ...list.slice(0, 5).map(c => `• ${dmy(ymd(c.lostAt))} ${nm(c)}${c.interestedModel ? ' · สนใจ ' + c.interestedModel : ''} — "${String(c.lostReason || '').trim().slice(0, 60)}"`), ...(list.length > 5 ? [`…และอีก ${list.length - 5} ราย`] : [])]
}

export function lostAnswer(customers, { today, prev = false, comp = false }) {
  const r = lostAnswer0(customers, { today, prev })
  return comp ? { ...r, text: [r.text, ...compLines(customers, today)].join('\n') } : r
}

function lostAnswer0(customers, { today, prev = false }) {
  const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 - (prev ? 1 : 0), 1))
  const month = d.toISOString().slice(0, 7)
  const rows = lostBySeller(customers, month)
  const total = rows.reduce((s, r) => s + r.total, 0)
  const label = prev ? 'เดือนก่อน' : 'เดือนนี้'
  if (!total) {
    // (v1.0.1111) เดือนนี้ยังไม่มี → ให้ดูเหตุผลย้อนหลัง 3 เดือนแทน (ตอบ "ลูกค้าไม่ซื้อเพราะอะไร" ได้)
    const back = new Set([0, 1, 2].map(i => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7)))
    const r3 = {}; let n3 = 0
    alive(customers).filter(c => c.isLost && back.has(ymd(c.lostAt).slice(0, 7))).forEach(c => { const k = classifyLostReason(c.lostReason); r3[k] = (r3[k] || 0) + 1; n3++ })
    const tail = n3 ? ['', `❓ เหตุผลที่เสียดีล 3 เดือนล่าสุด (${n3} ราย)`, ...Object.entries(r3).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${LOST_REASON_LABELS[k] || k} ${v} ราย`)] : []
    return { text: [`📉 ${label}ยังไม่มีลูกค้าที่เสียดีล 👍`, ...tail].join('\n'), n: 0 }
  }
  const reasons = {}
  alive(customers).filter(c => c.isLost && ymd(c.lostAt).slice(0, 7) === month).forEach(c => { const k = classifyLostReason(c.lostReason); reasons[k] = (reasons[k] || 0) + 1 })
  return { n: total, text: [`📉 ${label}เสียดีล ${total} ราย`, '', '❓ เหตุผล', ...Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${LOST_REASON_LABELS[k] || k} ${v} ราย`), ...(rows.length > 1 ? ['', '👤 รายเซลส์', ...rows.slice(0, MAX).map(r => `• ${r.name} ${r.total} ราย${r.top[0] ? ' (ส่วนใหญ่: ' + r.top[0].label + ')' : ''}`)] : [])].join('\n') }
}

const APPT_DONE = ['cancelled', 'noshow']
const JOB_OPEN = { waiting: '⏳ รอรับรถ', checkin: '🔑 รับรถแล้ว', diagnosing: '🔍 วินิจฉัย', inprogress: '🔧 กำลังซ่อม', waiting_parts: '📦 รออะไหล่', qc: '✅ QC', done: '🏁 เสร็จ รอส่งคืน' }
// นัดเข้าศูนย์ของวัน + งานซ่อม (Job Card) ที่ยังไม่ส่งคืนลูกค้า แยกตามสถานะ
export function serviceAnswer(appts, jobs, { today, day = 'today', parts = false, slow = false, dom = 0, mon = 0 }) {
  if (slow) { // (v1.0.3126) ระบบไม่มีวันนัดเสร็จ → นับวันตั้งแต่เปิดใบสั่งซ่อม เกิน 3 วันถือว่าช้า
    const ready = alive(jobs).filter(j => j.status === 'done').length
    const op = alive(jobs).filter(j => JOB_OPEN[j.status || 'waiting'] && j.status !== 'done').map(j => ({ j, n: ymd(j.createdAt) ? Math.max(0, Math.round((Date.parse(today) - Date.parse(ymd(j.createdAt))) / 86400000)) : null })).sort((a, b) => (b.n ?? -1) - (a.n ?? -1))
    const rd = ready ? `🏁 ซ่อมเสร็จรอลูกค้ามารับอีก ${ready} คัน — ถาม "รถซ่อมเสร็จแล้วยังไม่มารับ"` : ''
    if (!op.length) return { n: 0, text: ['🔧 ไม่มีงานซ่อมที่กำลังทำค้างอยู่ตอนนี้ 👍', rd].filter(Boolean).join('\n') }
    const late = op.filter(x => (x.n ?? 0) > 3)
    return { n: op.length, text: [`🔧 งานซ่อมที่ยังทำไม่เสร็จ ${op.length} งาน${late.length ? ` · ค้างเกิน 3 วัน ${late.length} งาน` : ''} (นานสุดก่อน)`, ...op.slice(0, MAX).map(({ j, n }) => `• ${nm(j)}${j.plate ? ' · ' + j.plate : ''}${j.model ? ' · ' + j.model : ''} · ${JOB_OPEN[j.status || 'waiting']}${n != null ? ` · ${n} วัน` : ''}${(n ?? 0) > 3 ? ' ⚠️' : ''}`), ...more(op.length), rd, 'ℹ️ นับจากวันเปิดใบสั่งซ่อม (ระบบยังไม่มีช่องวันนัดเสร็จ)'].filter(Boolean).join('\n') }
  }
  // (v1.0.1602) "รถรออะไหล่มีคันไหน" / "อะไหล่ที่สั่งยังไม่มา" → เฉพาะงานซ่อมสถานะรออะไหล่ (ชื่อ · ทะเบียน · รอมากี่วัน)
  if (parts) {
    const wp = alive(jobs).filter(j => j.status === 'waiting_parts')
      .map(j => { const from = ymd(j.waitSince || j.createdAt); return { j, n: from ? Math.round((Date.parse(today) - Date.parse(from)) / 86400000) : null } }).sort((a, b) => (b.n ?? -1) - (a.n ?? -1))
    if (!wp.length) return { n: 0, text: '📦 ไม่มีงานซ่อมที่รออะไหล่ตอนนี้ 👍' }
    return { n: wp.length, text: [`📦 งานซ่อมที่รออะไหล่ ${wp.length} งาน`, ...wp.slice(0, MAX).map(({ j, n }) => `• ${nm(j)}${j.plate ? ' · ' + j.plate : ''}${j.model ? ' · ' + j.model : ''}${n != null ? ` — ${j.waitSince ? 'รอ' : 'เปิดงาน'}มา ${n} วัน` : ''}${j.techName ? ' · ช่าง ' + j.techName : ''}${j.waitParts?.length ? `\n   รอ ${j.waitParts.map(w => w.name + (w.qty > 1 ? ` ${w.qty} ชิ้น` : '')).join(', ')}` : ''}`), wp.length > MAX ? `…อีก ${wp.length - MAX} งาน` : ''].filter(Boolean).join('\n') }
  }
  // (v1.0.1110) "เดือนนี้ลูกค้าเข้าศูนย์กี่คัน" / "สัปดาห์นี้มีรถเข้าศูนย์กี่คัน" → นับนัดทั้งช่วง (ไม่นับยกเลิก/ไม่มา)
  if (day === 'month' || day === 'week') {
    const from = day === 'month' ? today.slice(0, 8) + '01' : today, to = day === 'month' ? today.slice(0, 8) + '31' : addDays(today, 6)
    const ap = alive(appts).filter(a => { const d = ymd(a.date); return d >= from && d <= to && !APPT_DONE.includes(a.status || '') })
    const past = ap.filter(a => ymd(a.date) < today).length, ahead = ap.length - past
    const word = day === 'month' ? 'เดือนนี้' : 'ใน 7 วันนี้'
    const open = alive(jobs).filter(j => JOB_OPEN[j.status || 'waiting']).length
    if (!ap.length) return { n: 0, text: [`🛠 ${word} (${dmy(from)}–${dmy(day === 'month' ? today : to)}) ยังไม่มีนัดเข้าศูนย์`, open ? `🔧 งานซ่อมที่ยังไม่ส่งคืน ${open} งาน` : ''].filter(Boolean).join('\n') }
    return { n: ap.length, text: [`🛠 นัดเข้าศูนย์${word} ${ap.length} คัน`, day === 'month' ? `• เข้ามาแล้ว ${past} คัน · ยังไม่ถึงวันนัด ${ahead} คัน` : '',
      ...ap.filter(a => ymd(a.date) >= today).sort((a, b) => (ymd(a.date) + (a.time || '')).localeCompare(ymd(b.date) + (b.time || ''))).slice(0, MAX).map(a => `• ${dmy(ymd(a.date)).slice(0, 5)} ${a.time ? String(a.time).slice(0, 5) + ' ' : ''}${nm(a)}${a.plate ? ' · ' + a.plate : ''}`),
      open ? `🔧 งานซ่อมที่ยังไม่ส่งคืน ${open} งาน` : ''].filter(Boolean).join('\n') }
  }
  const date = day === 'tomorrow' ? addDays(today, 1) : day === 'yesterday' ? addDays(today, -1) : day === 'dom' ? apptDate(today, { day, dom, mon }) : today
  const ap = alive(appts).filter(a => ymd(a.date) === date && (day === 'yesterday' ? !['cancelled', 'canceled'].includes(a.status || '') : !APPT_DONE.includes(a.status || ''))) // (v1.0.3207) เมื่อวาน = นัดที่มาแล้วด้วย
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  const open = alive(jobs).filter(j => JOB_OPEN[j.status || 'waiting'])
  const lines = []
  if (ap.length) lines.push(`🛠 นัดเข้าศูนย์${dayWord(day)} ${dmy(date)} — ${ap.length} คัน`, ...ap.slice(0, MAX).map(a => `• ${a.time ? String(a.time).slice(0, 5) + ' ' : ''}${nm(a)}${a.model ? ' · ' + a.model : ''}${a.plate ? ' · ' + a.plate : ''}${a.tech ? ' · 🔧 ' + a.tech : ''}`), ...more(ap.length))
  else lines.push(`🛠 ${dayWord(day)} (${dmy(date)}) ไม่มีนัดเข้าศูนย์`)
  lines.push('')
  if (!open.length) lines.push('🔧 ไม่มีงานซ่อมค้าง 👍')
  else {
    const by = {}
    open.forEach(j => { const k = j.status || 'waiting'; by[k] = (by[k] || 0) + 1 })
    lines.push(`🔧 งานซ่อมที่ยังไม่ส่งคืน ${open.length} งาน`, ...Object.keys(JOB_OPEN).filter(k => by[k]).map(k => `• ${JOB_OPEN[k]} ${by[k]} งาน`))
    const age = j => { const d = ymd(j.createdAt); return d ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : 0 }
    const old = open.map(j => ({ j, n: age(j) })).filter(x => x.n >= 3 && x.j.status !== 'done').sort((a, b) => b.n - a.n)
    if (old.length) lines.push('', `⏰ ค้างนานเกิน 3 วัน ${old.length} งาน`, ...old.slice(0, 5).map(({ j, n }) => `• ${nm(j)}${j.plate ? ' · ' + j.plate : ''} — ${JOB_OPEN[j.status || 'waiting']} · ${n} วัน${j.techName ? ' · 🔧 ' + j.techName : ''}`))
  }
  return { n: ap.length + open.length, text: lines.join('\n') }
}

// ลูกค้า (ไม่นับเสียดีล/ลบ) ที่ยังไม่มีผู้ดูแล · ใหม่สุดก่อน
export function unassignedAnswer(customers) {
  const list = alive(customers).filter(c => !c.isLost && !String(c.assignedTo || '').trim())
    .sort((a, b) => ymd(b.createdAt).localeCompare(ymd(a.createdAt)))
  if (!alive(customers).length) return { n: 0, text: '👥 ยังไม่มีรายชื่อลูกค้าที่คุณดูแลในระบบ' }
  if (!list.length) return { text: '👤 ลูกค้าทุกคนมีผู้ดูแลแล้ว 👍', n: 0 }
  return { n: list.length, text: [`👤 ลูกค้าที่ยังไม่มีผู้ดูแล ${list.length} คน`, ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature === 'hot' ? ' 🔴' : ''}${c.interestedModel ? ' · ' + c.interestedModel : ''}${ymd(c.createdAt) ? ' · เข้ามา ' + dmy(ymd(c.createdAt)) : ''}`), ...more(list.length), '', 'มอบผู้ดูแลได้ที่หน้าลูกค้า (เลือกหลายคน → มอบหมาย)'].join('\n') }
}

// เตือนเข้าศูนย์ที่ยังไม่นัด: ครบกำหนดภายใน range วัน + ที่เลยกำหนดแล้ว (ไม่เกิน 60 วัน)
export function reminderAnswer(rows, { today, range = 30 }) {
  const end = addDays(today, range), from = addDays(today, -60)
  const list = alive(rows).filter(r => !r.booked && ymd(r.dueDate) && ymd(r.dueDate) >= from && ymd(r.dueDate) <= end)
    .sort((a, b) => ymd(a.dueDate).localeCompare(ymd(b.dueDate)))
  if (!list.length) return { text: `🔔 ไม่มีรถที่ต้องเตือนเข้าศูนย์ (ถึง ${dmy(end)})`, n: 0 }
  const late = list.filter(r => ymd(r.dueDate) < today).length
  const notCalled = list.filter(r => !r.contacted).length
  return { n: list.length, text: [`🔔 ต้องเตือนเข้าศูนย์ ${list.length} คัน (ถึง ${dmy(end)})${late ? ` · เลยกำหนดแล้ว ${late}` : ''}${notCalled ? ` · ยังไม่ได้ติดต่อ ${notCalled}` : ''}`,
    ...list.slice(0, MAX).map(r => `• ${dmy(ymd(r.dueDate))} ${r.customer || nm(r)}${r.plate ? ' · ' + r.plate : ''}${r.model ? ' · ' + r.model : ''}${ymd(r.dueDate) < today ? ' ❗' : ''}${r.contacted ? ' · ✅ ติดต่อแล้ว' : ''}`), ...more(list.length)].join('\n') }
}

// งานในปฏิทินที่เลยกำหนด (items = ผลจาก buildWorkItems ที่กรองขอบเขตแล้ว) · labels = KINDS
export function overdueAnswer(items, { today, labels = {} }) {
  const list = (items || []).filter(it => it && it.overdue).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  if (!list.length) return { text: '✅ ไม่มีงานที่เลยกำหนด 👍', n: 0 }
  const by = {}
  list.forEach(it => { by[it.kind] = (by[it.kind] || 0) + 1 })
  const late = it => Math.round((Date.parse(today) - Date.parse(it.date)) / 86400000)
  return { n: list.length, text: [`⚠️ งานเลยกำหนด ${list.length} รายการ`, Object.entries(by).map(([k, v]) => `${labels[k]?.icon || '•'} ${labels[k]?.label || k} ${v}`).join(' · '), '',
    ...list.slice(0, MAX).map(it => `• ${labels[it.kind]?.icon || ''} ${it.title || ''} — เลย ${late(it)} วัน${it.owner ? ' · 👤 ' + it.owner : ''}`), ...more(list.length), '', 'กดในปฏิทินงานเพื่อ ✓ ทำแล้ว หรือนัดใหม่'].join('\n') }
}

const daysTo = (today, d) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000)
// ประกันภัยรถที่ยังไม่ต่อ: หมดภายใน range วัน + หมดไปแล้วไม่เกิน 30 วัน (ยังตามต่อได้)
export function insuranceAnswer(rows, { today, range = 30 }) {
  const list = alive(rows).filter(p => p.status !== 'cancelled' && ymd(p.expiryDate)) // (v1.0.2942) "ต่อแล้ว" ปีก่อน ใกล้หมดรอบใหม่ก็ต้องขึ้น — ดูวันหมดจริงเหมือนหน้าต่อประกัน
    .map(p => ({ p, d: daysTo(today, ymd(p.expiryDate)) })).filter(x => x.d <= range && x.d >= -30).sort((a, b) => a.d - b.d)
  if (!alive(rows).some(p => ymd(p.expiryDate))) return { n: 0, text: '🛡 ยังไม่มีข้อมูลกรมธรรม์ (วันหมดอายุ) ในระบบ จึงยังบอกไม่ได้ว่าใครต้องต่อประกัน\n💡 เพิ่มกรมธรรม์ได้ที่หน้าต่อประกัน' }
  if (!list.length) return { text: `🛡 ไม่มีประกันภัยที่จะหมดใน ${range} วันนี้ 👍`, n: 0 }
  const gone = list.filter(x => x.d < 0).length
  return { n: list.length, text: [`🛡 ประกันภัยใกล้หมด/หมดแล้วยังไม่ต่อ ${list.length} ราย${gone ? ` (หมดไปแล้ว ${gone})` : ''}`,
    ...list.slice(0, MAX).map(({ p, d }) => `• ${nm(p)}${p.vehiclePlate ? ' · ' + p.vehiclePlate : ''}${p.insurer ? ' · ' + p.insurer : ''} — ${d < 0 ? `หมดไป ${-d} วัน ❗` : d === 0 ? 'หมดวันนี้' : `อีก ${d} วัน`} (${dmy(ymd(p.expiryDate))})`), ...more(list.length), '', '💡 โทรเสนอต่อก่อนหมด 2–4 สัปดาห์ ปิดง่ายที่สุด'].join('\n') }
}

// การรับประกันรถ (warranty) ที่จะหมดภายใน range วัน — โอกาสขายขยายรับประกัน/แพ็กเกจบริการ
export function warrantyAnswer(rows, { today, range = 30 }) {
  const list = alive(rows).filter(w => ymd(w.endDate) && w.status !== 'void')
    .map(w => ({ w, d: daysTo(today, ymd(w.endDate)) })).filter(x => x.d >= 0 && x.d <= range).sort((a, b) => a.d - b.d)
  const unset = alive(rows).filter(w => w.status === 'unset').length, warn = unset ? `⚠️ อีก ${unset} คันยังไม่รู้วันหมด ตั้งจำนวนปีของแต่ละยี่ห้อที่หน้ารับประกัน (ครั้งเดียว)` : ''
  if (!list.length) return { text: [`🛡 ไม่มีรถที่รับประกันจะหมดใน ${range} วันนี้`, warn].filter(Boolean).join('\n'), n: 0 }
  return { n: list.length, text: [`🛡 รับประกันรถจะหมดใน ${range} วัน — ${list.length} คัน`, ...(warn ? [warn] : []),
    ...list.slice(0, MAX).map(({ w, d }) => `• ${w.customerName || nm(w)}${w.vehiclePlate ? ' · ' + w.vehiclePlate : ''}${w.model ? ' · ' + w.model : ''}${w.item ? ' · 🧩 ' + w.item : ''} — อีก ${d} วัน (${dmy(ymd(w.endDate))})`), ...more(list.length), '', '💡 เสนอขยายการรับประกันหรือแพ็กเกจเช็คระยะ'].join('\n') }
}

const WALKIN_OUT = { test_drive: '🚗 ทดลองขับ', quotation: '📄 รับใบเสนอราคา', book: '📝 จอง', follow_up: '📞 นัดติดตาม', leave: '🚶 กลับไปก่อน' }
// ลูกค้าเดินเข้าโชว์รูม (walk_ins) ตามช่วงวัน · แยกผลการเข้าชม
export function walkinAnswer(rows, { today, day = 'today' }) {
  const from = day === 'yesterday' ? addDays(today, -1) : day === 'week' ? addDays(today, -6) : day === 'month' ? today.slice(0, 7) + '-01' : today
  const to = day === 'yesterday' ? from : today
  const label = { today: 'วันนี้', yesterday: 'เมื่อวาน', week: 'ในรอบ 7 วัน', month: 'เดือนนี้' }[day]
  const list = alive(rows).filter(w => { const d = ymd(w.visitTime); return d && d >= from && d <= to })
  if (!list.length) return { text: `🚶 ${label}ยังไม่มีบันทึกลูกค้า walk-in`, n: 0 }
  const by = {}
  list.forEach(w => { const k = WALKIN_OUT[w.outcome] || 'ไม่ระบุผล'; by[k] = (by[k] || 0) + 1 })
  const hot = list.filter(w => w.interest === 'hot').length
  const lines = [`🚶 ลูกค้า walk-in ${label} ${list.length} คน${hot ? ` · 🔴 Hot ${hot}` : ''}`, Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · ')]
  if (day === 'today' || day === 'yesterday') lines.push('', ...list.slice(0, MAX).map(w => `• ${nm(w)}${w.interestedIn ? ' · ' + w.interestedIn : ''}${WALKIN_OUT[w.outcome] ? ' · ' + WALKIN_OUT[w.outcome] : ''}${w.staff ? ' · 👤 ' + w.staff : ''}`), ...more(list.length))
  return { n: list.length, text: lines.join('\n') }
}

// (v1.0.1117) ค่าการตลาดของเดือน: ค่าโฆษณาที่กรอกไว้ในบัญชีโซเชียล + ค่าบูธที่ "ใช้จริง" (ไม่เอางบที่ตั้งมาคิด) · ต้นทุนต่อลูกค้าใหม่
export function mktSpendAnswer({ accounts = [], events = [], customers = [], today, prev = false, spendSummary, accountResults }) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7)
  const month = prev ? (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`) : today.slice(0, 7)
  const label = `${month.slice(5, 7)}/${+month.slice(0, 4) + 543}`
  const fmt = n => '฿' + Math.round(n).toLocaleString('en-US')
  const ad = spendSummary(alive(accounts), accountResults(alive(customers), month), month)
  const evs = alive(events).filter(e => ymd(e.startDate).slice(0, 7) === month)
  const evSpent = evs.reduce((a, e) => a + Math.max(0, Number(e.spent) || 0), 0)
  const evBudgetOnly = evs.filter(e => !(Number(e.spent) > 0) && Number(e.budget) > 0)
  const newCust = alive(customers).filter(c => created(c).slice(0, 7) === month).length
  const total = ad.spend + evSpent
  const word = prev ? 'เดือนก่อน' : 'เดือนนี้'
  if (!total) return { n: 0, text: [`💸 ค่าการตลาด${word} (${label}): ยังไม่ได้ใส่ค่าโฆษณาหรือค่าบูธที่ใช้จริง`,
    `🧲 ลูกค้าใหม่${word} ${newCust} คน`,
    ...(evBudgetOnly.length ? [`ℹ️ มีงานบูธ ${evBudgetOnly.length} งานที่ใส่แค่งบที่ตั้ง ยังไม่ใส่ยอดใช้จริง`] : []),
    '💡 ใส่ค่าโฆษณาที่หน้าช่องทางโซเชียล (💸 ใส่ค่าโฆษณาเดือนนี้) และยอดใช้จริงของบูธที่หน้าอีเวนต์ แล้ว LAMI จะคิดต้นทุนต่อลีดให้'].join('\n') }
  const lines = [`💸 ค่าการตลาด${word} (${label}) ${fmt(total)}`]
  if (ad.spend) lines.push(`• 📣 ค่าโฆษณา ${fmt(ad.spend)} (${ad.paid} บัญชี) · Lead จากบัญชีที่ยิงแอด ${ad.leads}${ad.cpl != null ? ` → ${fmt(ad.cpl)}/Lead` : ''}${ad.cpb != null ? ` · ${fmt(ad.cpb)}/จอง` : ''}`)
  if (evSpent) lines.push(`• 🎪 ออกบูธ/อีเวนต์ ${fmt(evSpent)} (${evs.filter(e => Number(e.spent) > 0).length} งาน)`)
  lines.push(`🧲 ลูกค้าใหม่ทั้ง${word} ${newCust} คน${newCust ? ` → เฉลี่ย ${fmt(total / newCust)}/คน` : ''}`)
  if (evBudgetOnly.length) lines.push(`ℹ️ ไม่นับงานบูธ ${evBudgetOnly.length} งานที่ยังไม่ใส่ยอดใช้จริง`)
  return { n: 1, text: lines.join('\n') }
}

// (v1.0.1118) จำนวนสายที่โทรแล้วบันทึกผล (comm_logs type call) ช่วงวันที่ · แยกผล · team = แยกรายคน
const CALL_KINDS = [['😊 สนใจ', /^คุยแล้ว สนใจ/], ['🤔 ขอคิด', /^ขอคิด/], ['📵 ไม่รับสาย', /^ไม่รับสาย/], ['🙅 ไม่สนใจ', /^ไม่สนใจ/]]
export function callsAnswer(logs, { today, day = 'today', team = false, staff = [] }) {
  const from = day === 'yesterday' ? addDays(today, -1) : day === 'week' ? addDays(today, -6) : day === 'month' ? today.slice(0, 8) + '01' : today
  const to = day === 'yesterday' ? from : today
  const word = day === 'yesterday' ? `เมื่อวาน (${dmy(from)})` : day === 'week' ? `7 วันล่าสุด (${dmy(from)}–${dmy(to)})` : day === 'month' ? `เดือนนี้ (${dmy(from)}–${dmy(to)})` : `วันนี้ (${dmy(from)})`
  const list = alive(logs).filter(l => l.type === 'call' && ymd(l.createdAt) >= from && ymd(l.createdAt) <= to)
  const note = 'ℹ️ นับสายที่บันทึกผล (กด 📞 ในแอป หรือพิมพ์ โทรแล้ว/ไม่รับสาย ใน LINE)'
  if (!list.length) { const names = team ? [...new Set((staff || []).map(n => String(n || '').trim()).filter(Boolean))] : []; return { n: 0, text: [`📞 ${word} ยังไม่มีการโทรที่บันทึกผล`, names.length ? `😶 ยังไม่มีบันทึกโทร: ${names.slice(0, 12).join(', ')}${names.length > 12 ? ` และอีก ${names.length - 12} คน` : ''}` : '', note].filter(Boolean).join('\n') } } // (v1.0.3122) ทีมยังไม่มีใครโทร → บอกชื่อ
  const sq = v => String(v || '').toLowerCase().replace(/\s+/g, '')
  const kinds = CALL_KINDS.map(([lab, re]) => [lab, list.filter(l => re.test(String(l.note || ''))).length]).filter(([, n]) => n)
  const people = new Set(list.map(l => l.customerId).filter(Boolean)).size
  const lines = [`📞 ${word} โทรไป ${list.length} สาย · ${people} คน`, kinds.map(([l, n]) => `${l} ${n}`).join(' · ')]
  if (team) {
    const by = {}; list.forEach(l => { const k = String(l.createdBy || 'ไม่ระบุ').trim(); by[k] = (by[k] || 0) + 1 })
    lines.push('👥 รายคน', ...Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n], i) => `${i + 1}. ${k} — ${n} สาย`))
    // (v1.0.1464) เซลส์ที่ยังไม่มีบันทึกโทรในช่วงนี้ — แสดงเมื่อชื่อในบันทึกจับคู่กับรายชื่อเซลส์ได้อย่างน้อย 1 คน (กันชื่อเป็นอีเมลแล้วเดาผิด)
    const keys = Object.keys(by).map(sq)
    const hit = n => { const f = sq(n), w = sq(String(n || '').trim().split(/\s+/)[0]); return f && keys.some(k => k === f || k.includes(f) || (w.length >= 2 && k.startsWith(w))) }
    const names = [...new Set((staff || []).map(n => String(n || '').trim()).filter(Boolean))]
    if (names.some(hit)) { const none = names.filter(n => !hit(n)); lines.push(none.length ? `😶 ยังไม่มีบันทึกโทร: ${none.slice(0, 12).join(', ')}${none.length > 12 ? ` และอีก ${none.length - 12} คน` : ''}` : '✅ เซลส์ทุกคนมีบันทึกโทรแล้ว') }
  }
  lines.push(note)
  return { n: list.length, text: lines.filter(Boolean).join('\n') }
}

// (v1.0.1118) รถในแคมเปญเรียกคืน (recall) ที่ยังไม่ได้แก้ไข · เรียงยังไม่ติดต่อขึ้นก่อน
const RECALL_V = { pending_contact: '📵 ยังไม่ติดต่อ', contacted: '📞 ติดต่อแล้ว', scheduled: '📅 นัดแล้ว' }
export function recallAnswer(campaigns, vehicles) {
  const camp = new Map(alive(campaigns).map(c => [c.id, c]))
  const list = alive(vehicles).filter(v => RECALL_V[v.vStatus || 'pending_contact'] && (!camp.get(v.recallId) || !['completed', 'closed'].includes(camp.get(v.recallId).status)))
    .sort((a, b) => Object.keys(RECALL_V).indexOf(a.vStatus || 'pending_contact') - Object.keys(RECALL_V).indexOf(b.vStatus || 'pending_contact'))
  if (!list.length) return { n: 0, text: alive(campaigns).length ? '✅ รถในแคมเปญเรียกคืนแก้ไขครบแล้ว (หรือยังไม่ได้เพิ่มรถในแคมเปญ)' : '🔧 ยังไม่มีแคมเปญเรียกคืน (recall) ในระบบ' }
  const by = Object.keys(RECALL_V).map(k => [k, list.filter(v => (v.vStatus || 'pending_contact') === k).length]).filter(([, n]) => n)
  return { n: list.length, text: [`🔧 รถรีคอลที่ยังไม่ได้แก้ไข ${list.length} คัน · ${by.map(([k, n]) => `${RECALL_V[k]} ${n}`).join(' · ')}`,
    ...list.slice(0, MAX).map(v => { const c = camp.get(v.recallId); return `• ${v.plate || 'ไม่ระบุทะเบียน'}${v.owner ? ' — ' + v.owner : ''} · ${RECALL_V[v.vStatus || 'pending_contact']}${c?.title ? ' · ' + c.title : ''}${v.appointDate ? ' · นัด ' + dmy(ymd(v.appointDate)) : ''}` }),
    ...more(list.length), by.some(([k]) => k === 'pending_contact') ? '💡 โทรหาคันที่ยังไม่ติดต่อก่อน แล้วนัดเข้าศูนย์' : ''].filter(Boolean).join('\n') }
}

// (v1.0.1118) อันดับจากใบสั่งซ่อม: ลูกค้าที่เข้าศูนย์บ่อย (12 เดือน) หรือช่างที่มีงาน (เดือนนี้ + ที่ยังค้าง)
// (v1.0.1124) งานซ่อมเสร็จแล้ว (status done) แต่ยังไม่ส่งคืนลูกค้า · ค้างนานสุดขึ้นก่อน
export function jobReadyAnswer(jobs, { today }) {
  const ts = j => ymd(j.doneAt || j.completedAt || j.updatedAt || j.createdAt)
  const list = alive(jobs).filter(j => j.status === 'done').sort((a, b) => ts(a).localeCompare(ts(b)))
  if (!list.length) return { n: 0, text: '✅ ไม่มีรถซ่อมเสร็จที่รอลูกค้ามารับ' }
  const days = j => { const d = ts(j); return d ? Math.max(0, Math.round((Date.parse(today) - Date.parse(d)) / 86400000)) : null }
  return { n: list.length, text: [`🏁 ซ่อมเสร็จแล้ว รอลูกค้ามารับ ${list.length} คัน`,
    ...list.slice(0, MAX).map(j => { const d = days(j); return `• ${j.plate ? j.plate + ' · ' : ''}${nm(j)}${j.model ? ' · ' + j.model : ''}${d != null ? ` · ${d ? 'เสร็จมา ' + d + ' วัน' : 'เสร็จวันนี้'}` : ''}${j.phone ? ' · 📞 ' + j.phone : ''}` }),
    ...more(list.length), '💡 โทรแจ้งลูกค้าว่ารถพร้อมรับ แล้วกด "ส่งคืนแล้ว" ในหน้างานซ่อม'].join('\n') }
}

export function serviceTopAnswer(jobs, { today, by = 'customer', free = false }) {
  const js = alive(jobs)
  if (by === 'tech') {
    const from = today.slice(0, 8) + '01'
    const rows = {}
    js.forEach(j => {
      const k = String(j.techName || j.technicianName || '').trim(); if (!k) return
      const r = (rows[k] ||= { month: 0, open: 0 })
      if (ymd(j.createdAt) >= from) r.month++
      if (JOB_OPEN[j.status || 'waiting'] && j.status !== 'done') r.open++
    })
    if (free) {
      const fl = Object.entries(rows).sort((a, b) => a[1].open - b[1].open || a[1].month - b[1].month)
      if (!fl.length) return { n: 0, text: '🔧 ยังไม่มีงานซ่อมที่ระบุช่าง — ใส่ชื่อช่างในใบสั่งซ่อมแล้ว LAMI จะบอกได้ว่าใครว่าง' }
      return { n: fl.length, text: [`🔧 งานค้างของช่างแต่ละคน (น้อยสุดขึ้นก่อน)`, ...fl.slice(0, MAX).map(([k, r]) => `• ${k} — ${r.open ? 'ค้าง ' + r.open + ' งาน' : 'ว่าง ไม่มีงานค้าง'}`),
        'ℹ️ นับจากใบสั่งซ่อมที่ยังไม่ส่งคืน (ไม่รู้ว่าใครลาหรือออกนอกสถานที่)'].join('\n') }
    }
    const list = Object.entries(rows).filter(([, r]) => r.month || r.open).sort((a, b) => b[1].open - a[1].open || b[1].month - a[1].month)
    if (!list.length) return { n: 0, text: '🔧 ยังไม่มีงานซ่อมที่ระบุช่างเดือนนี้ — ใส่ชื่อช่างในใบสั่งซ่อมแล้ว LAMI จะจัดอันดับให้' }
    return { n: list.length, text: [`🔧 งานของช่าง (เดือนนี้ ${dmy(from)}–${dmy(today)})`, ...list.slice(0, MAX).map(([k, r], i) => `${i + 1}. ${k} — ค้างอยู่ ${r.open} งาน · เปิดเดือนนี้ ${r.month} งาน`)].join('\n') }
  }
  const from = addDays(today, -365)
  const rows = new Map()
  js.filter(j => ymd(j.createdAt) >= from).forEach(j => {
    const k = j.customerId || String(j.plate || '').replace(/\s+/g, '') || nm(j); if (!k) return
    const r = rows.get(k) || { name: nm(j), plate: j.plate || '', n: 0, last: '' }
    r.n++; if (ymd(j.createdAt) > r.last) r.last = ymd(j.createdAt)
    rows.set(k, r)
  })
  const list = [...rows.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last))
  if (!list.length) return { n: 0, text: '🔧 12 เดือนที่ผ่านมายังไม่มีใบสั่งซ่อม' }
  if (list[0].n < 2) return { n: 0, text: `🔧 12 เดือนที่ผ่านมายังไม่มีลูกค้าที่เข้าศูนย์ซ้ำ — เข้ามาครั้งเดียว ${list.length} คน\n💡 โทรชวนเช็กระยะครั้งถัดไป จะได้เป็นลูกค้าประจำ` }
  return { n: list.length, text: [`🔧 ลูกค้าที่เข้าศูนย์บ่อยสุด (12 เดือน)`, ...list.slice(0, MAX).map((r, i) => `${i + 1}. ${r.name}${r.plate ? ' · ' + r.plate : ''} — ${r.n} ครั้ง · ล่าสุด ${dmy(r.last)}`),
    '💡 ลูกค้าประจำ — ชวนต่อประกัน/แพ็กเกจเช็กระยะ หรือขอให้แนะนำเพื่อน'].join('\n') }
}

// (v1.0.1119) คิวรออนุมัติ: ลา (leave_requests) + เบิกค่าใช้จ่าย (expense_claims, expense_approvals) + เงินสดย่อย (petty_cash ออก)
// (v1.0.1797) + ส่วนลด (price_negotiations) · OT · เบิกเงินล่วงหน้า (staff_loans) · คืนเงินจอง (refund_requests)
export function approvalsAnswer({ leaves = [], claims = [], expenses = [], petty = [], discounts = [], ot = [], loans = [], refunds = [], only = '' }) {
  const fmt = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')
  const lv = only === 'money' || only === 'discount' ? [] : alive(leaves).filter(l => l.status === 'pending')
  const money = only === 'leave' || only === 'discount' ? [] : [
    ...alive(claims).filter(c => c.status === 'pending').map(c => ({ who: c.staffName, what: c.desc || c.cat || 'เบิกค่าใช้จ่าย', amount: c.amount, d: ymd(c.date) })),
    ...alive(expenses).filter(e => e.status === 'pending').map(e => ({ who: e.submittedBy, what: e.title || 'ขออนุมัติค่าใช้จ่าย', amount: e.amount, d: ymd(e.submitDate) })),
    ...alive(petty).filter(p => p.status === 'pending' && p.type === 'out').map(p => ({ who: p.by, what: '💵 เงินสดย่อย' + (p.desc ? ' · ' + p.desc : ''), amount: p.amount, d: ymd(p.time) })),
    ...alive(loans).filter(l => l.status === 'pending').map(l => ({ who: l.staff, what: '💵 เบิกเงินล่วงหน้า', amount: l.amount, d: ymd(l.date) })),
    ...alive(refunds).filter(r => r.status === 'pending').map(r => ({ who: r.custName || r.customer || r.requestedBy, what: '↩️ คืนเงินจอง' + (r.bookingNo ? ' ' + r.bookingNo : ''), amount: r.amount, d: ymd(r.date) }))]
  const disc = only && only !== 'discount' ? [] : alive(discounts).filter(n => n.status === 'pending')
  const ots = only === 'money' || only === 'discount' ? [] : alive(ot).filter(o => o.status === 'pending')
  if (!lv.length && !money.length && !disc.length && !ots.length) return { n: 0, text: `✅ ไม่มี${only === 'leave' ? 'ใบลา' : only === 'money' ? 'ใบเบิก' : only === 'discount' ? 'ส่วนลดที่' : 'รายการ'}รออนุมัติ` }
  const tot = lv.length + money.length + disc.length + ots.length
  const parts = [disc.length ? `ส่วนลด ${disc.length}` : '', lv.length ? `ลา ${lv.length}` : '', ots.length ? `OT ${ots.length}` : '', money.length ? `เบิก ${money.length}` : ''].filter(Boolean)
  const lines = [`📥 รออนุมัติ ${tot} รายการ${parts.length > 1 ? ` (${parts.join(' · ')})` : ''}`]
  if (disc.length) lines.push('💰 ส่วนลด', ...disc.slice(0, 6).map(n => `• ${n.customer || '-'}${n.model ? ' · ' + n.model : ''} · ${fmt(n.discount)} · เซลส์ ${n.sales || '-'}`), ...(disc.length > 6 ? [`…และอีก ${disc.length - 6} รายการ`] : []))
  if (lv.length) lines.push('🏖 ใบลา', ...lv.slice(0, 6).map(l => `• ${l.staff || 'พนักงาน'} · ${LEAVE_TH[l.type] || l.type || 'ลา'} · ${dmy(ymd(l.from))}${ymd(l.to) > ymd(l.from) ? '–' + dmy(ymd(l.to)) : ''}`), ...(lv.length > 6 ? [`…และอีก ${lv.length - 6} ใบ`] : []))
  if (ots.length) lines.push(`⏱ OT ${ots.length} รายการ: ${ots.slice(0, 6).map(o => `${o.staff || '-'} ${o.hours || ''} ชม.`).join(' · ')}${ots.length > 6 ? ' …' : ''}`)
  if (money.length) {
    const total = money.reduce((a, m) => a + (Number(m.amount) || 0), 0)
    lines.push(`💸 ใบเบิก ${money.length} รายการ รวม ${fmt(total)}`, ...money.sort((a, b) => String(a.d).localeCompare(String(b.d))).slice(0, 6).map(m => `• ${m.who || 'ไม่ระบุ'} · ${m.what} · ${fmt(m.amount)}${m.d ? ' · ' + dmy(m.d) : ''}`), ...(money.length > 6 ? [`…และอีก ${money.length - 6} รายการ`] : []))
  }
  return { n: tot, text: lines.join('\n') }
}

// (v1.0.1119) จำนวนพนักงานที่ยังทำงาน แยกตำแหน่ง + คนที่เพิ่งเริ่มงาน 60 วัน
export function staffCountAnswer(staff, { today }) {
  const act = alive(staff).filter(x => x.status !== 'inactive' && x.active !== false && !/ลาออก|resign/i.test(x.status || ''))
  if (!act.length) return { n: 0, text: '👥 ยังไม่มีรายชื่อพนักงานในระบบ — เพิ่มได้ที่หน้าพนักงาน' }
  const by = {}; act.forEach(x => { const k = String(x.position || x.role || 'ไม่ระบุตำแหน่ง').trim(); by[k] = (by[k] || 0) + 1 })
  const from = addDays(today, -60)
  const fresh = act.filter(x => ymd(x.startDate) >= from && ymd(x.startDate) <= today).sort((a, b) => ymd(b.startDate).localeCompare(ymd(a.startDate)))
  const name = x => [x.firstName, x.lastName].filter(Boolean).join(' ') || x.name || 'พนักงาน'
  return { n: act.length, text: [`👥 พนักงานที่ทำงานอยู่ ${act.length} คน`, Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(' · '),
    fresh.length ? `🆕 เริ่มงานใน 60 วัน ${fresh.length} คน: ${fresh.slice(0, 6).map(x => `${name(x)} (${dmy(ymd(x.startDate))})`).join(', ')}` : '🆕 ไม่มีพนักงานใหม่ใน 60 วัน'].join('\n') }
}

// (v1.0.1121) ลูกค้ารับรถเกิน 30 วัน (ไม่เกิน 18 เดือน) ที่ยังไม่มีใบสั่งซ่อมเลย → ชวนเข้าเช็กระยะครั้งแรก
// เทียบใบสั่งซ่อมด้วย customerId · เลขตัวถัง · ทะเบียน · เบอร์ · ชื่อ
export function noServiceAnswer(bookings, jobs, { today, minDays = 30 }) {
  const ids = new Set(), vins = new Set(), plates = new Set(), phones = new Set(), names = new Set()
  const pk = v => String(v || '').replace(/[\s\-]/g, '').toLowerCase()
  alive(jobs).forEach(j => { if (j.customerId) ids.add(j.customerId); if (pk(j.vin)) vins.add(pk(j.vin)); if (pk(j.plate)) plates.add(pk(j.plate)); const p = phoneK(j.phone); if (p.length >= 9) phones.add(p); const n = nameK(j.custName || j.customerName); if (n) names.add(n) })
  const dOf = b => String(b.actualDeliveryDate || b.deliveryDate || '').slice(0, 10)
  const to = addDays(today, -minDays), from = addDays(today, -548)
  const seen = (b) => (b.customerId && ids.has(b.customerId)) || (pk(b.vin) && vins.has(pk(b.vin))) || (pk(b.whitePlate) && plates.has(pk(b.whitePlate)))
    || (phoneK(b.phone || b.custPhone).length >= 9 && phones.has(phoneK(b.phone || b.custPhone))) || (nameK(b.custName) && names.has(nameK(b.custName)))
  const list = alive(bookings).filter(b => (b.status === 'ส่งมอบแล้ว' || b.status === 'delivered') && dOf(b) >= from && dOf(b) <= to && !seen(b))
    .sort((a, b) => dOf(a).localeCompare(dOf(b)))
  if (!list.length && !alive(bookings).some(b => (b.status === 'ส่งมอบแล้ว' || b.status === 'delivered') && dOf(b) >= from && dOf(b) <= to)) return { n: 0, text: `🔧 ยังไม่มีลูกค้าที่รับรถไปเกิน ${minDays} วันในช่วงที่ดู` }
  if (!list.length) return { n: 0, text: `🔧 ลูกค้าที่รับรถเกิน ${minDays} วัน เข้าศูนย์แล้วทุกคน 👍` }
  const days = b => Math.round((Date.parse(today) - Date.parse(dOf(b))) / 86400000)
  return { n: list.length, text: [`🔧 รับรถแล้วยังไม่เคยเข้าศูนย์ ${list.length} คน (รับรถเกิน ${minDays} วัน · ย้อนหลัง 18 เดือน)`,
    ...list.slice(0, MAX).map(b => `• ${nm(b)}${carOf(b) ? ' · ' + carOf(b) : ''} · รับรถ ${dmy(dOf(b))} (${days(b)} วัน)${b.salesName ? ' · 👤 ' + b.salesName : ''}${(b.phone || b.custPhone) ? ' · 📞 ' + (b.phone || b.custPhone) : ''}`),
    ...more(list.length), '💡 โทรชวนเช็กระยะครั้งแรก — ถ้าเข้าศูนย์อื่นไปแล้ว ถามไว้ด้วยจะได้รู้'].join('\n') }
}

// (v1.0.1121) แชต Facebook/IG — ระบบไม่ได้เก็บข้อความไว้ จึงสรุปให้ไม่ได้ (ไม่เดา)
export function metaChatAnswer() {
  return { n: 0, text: '💬 แชต Facebook/IG ยังไม่ได้เก็บไว้ในระบบ LAMI จึงนับให้ไม่ได้\n• เปิดหน้าช่องทางโซเชียล → แท็บแชตรวม จะดึงข้อความล่าสุดมาให้ตอบได้เลย\n• แชต LINE ถามได้ทันที เช่น "มีลูกค้าทัก LINE รอตอบไหม"' }
}

export const OPS_LINKS = {
  aiteam: { path: '/ai/team', label: '🤖 เปิดหน้าทีม AI' },
  arrived: { path: '/dms/stock', label: '🚙 เปิดหน้าสต็อก' },
  plate: { path: '/dms/plates', label: '🟥 เปิดหน้าติดตามทะเบียน' },
  late: { path: '/hr/attendance', label: '🕘 เปิดหน้าลงเวลา' },
  floorplan: { path: '/dms/floorplan', label: '🏦 เปิดหน้า Floor Plan' },
  debt: { path: '/finance/cashier', label: '💵 เปิดจุดรับเงิน' },
  chattopics: { path: '/marketing/channels', label: '💬 เปิดหน้าแชต' },
  cashday: { path: '/finance/cashier', label: '💵 เปิดจุดรับเงิน' },
  customopen: { path: '/dms/custom-orders', label: '🎨 เปิดหน้างานแต่งรถ' },
  dup: { path: '/crm/duplicates', label: '👥 เปิดหน้าลูกค้าซ้ำ' },
  refund: { path: '/finance/refund', label: '💵 เปิดหน้าคืนเงิน' },
  finpay: { path: '/finance', label: '💸 เปิดภาพรวมการเงิน' },
  walkin: { path: '/crm/walkin', label: '🚶 เปิดหน้า walk-in' },
  insurance: { path: '/insurance/renewal', label: '🛡 เปิดหน้าต่อประกัน' },
  warranty: { path: '/service/warranty-expiry', label: '🛡 เปิดหน้ารับประกันใกล้หมด' },
  reminder: { path: '/service/reminders', label: '🔔 เปิดหน้าเตือนเข้าศูนย์' },
  overdue: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' },
  service: { path: '/service/jobs', label: '🔧 เปิดหน้างานซ่อม' },
  unassigned: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  testdrive: { path: '/crm/testdrive', label: '🚗 เปิดหน้าทดลองขับ' },
  // (v1.0.1881) ปุ่มเปิดหน้าของคำถามรอบ 6 ธ.ค. (เดิมไม่มีปุ่ม)
  tdpending: { path: '/crm/testdrive?filter=nores', label: '📝 เปิดรายการที่ยังไม่บันทึกผล' },
  otsum: { path: '/hr/overtime', label: '⏱ เปิดหน้า OT' },
  myleave: { path: '/hr/leave', label: '🏖 เปิดหน้าการลา' },
  myreq: { path: '/crm/my-day', label: '📨 เปิดงานของฉันวันนี้' },
  bookday: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  peak: { path: '/crm/walkin', label: '🚶 เปิดหน้า walk-in' },
  apptidle: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' },
  withdrawn: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  wdcomp: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  delivered: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  repeat: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  claim: { path: '/insurance/claims', label: '🛡 เปิดหน้าเคลมประกัน' },
  parts: { path: '/service/parts-inventory', label: '📦 เปิดหน้าคลังอะไหล่' },
  servicerev: { path: '/service/jobs', label: '🔧 เปิดหน้างานซ่อม' },
  svcfc: { path: '/analytics/service', label: '🔧 เปิดวิเคราะห์ศูนย์บริการ' },
  yesterday: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' },
  weeksum: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  upgrade: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  custbyseller: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  vip: { path: '/crm/loyalty', label: '👑 เปิดหน้าสมาชิกลูกค้า' },
  tdmodel: { path: '/crm/testdrive', label: '🚗 เปิดหน้าทดลองขับ' },
  deposits: { path: '/finance/refund', label: '💵 เปิดหน้าคืนเงิน' },
  addonsales: { path: '/crm/bookings', label: '📝 เปิดใบจอง' },
  daysum: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  findraft: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' },
  finsent: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' },
  canafford: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  usedcars: { path: '/dms/used-car', label: '🚙 เปิดหน้ารถมือสอง' },
  commrule: { path: '/finance/commission-rules', label: '💸 เปิดหน้ากติกาค่าคอม' },
  referpay: { path: '/crm/referral', label: '🤝 เปิดหน้าแนะนำเพื่อน' },
  referrank: { path: '/crm/referral', label: '🤝 เปิดหน้าแนะนำเพื่อน' },
  referask: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  eventbest: { path: '/marketing/events', label: '🎪 เปิดหน้าออกบูธ/อีเวนต์' },
  boothshift: { path: '/marketing/events', label: '🎪 เปิดหน้าออกบูธ/อีเวนต์' },
  notesearch: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  schedposts: { path: '/marketing/channels', label: '🔗 เปิดหน้าช่องทางโซเชียล' },
  prep: { path: '/crm/predelivery', label: '🚗 เปิดหน้าเตรียมส่งมอบ' },
  allocage: { path: '/crm/predelivery', label: '🚗 เปิดหน้าเตรียมส่งมอบ' },
  journeyslow: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  ccspeed: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccdur: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccdept: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccrisk: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  cchuddle: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccday: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccurgent: { path: '/crm/command', label: '🛰️ เปิดศูนย์บัญชาการ' },
  ccmine: { path: '/crm/my-day', label: '☀️ เปิดงานของฉัน' },
  aftersales: { path: '/crm/followup', label: '📞 เปิดหน้าติดตามลูกค้า' },
  owed: { path: '/crm/followup', label: '📞 เปิดหน้าติดตามลูกค้า' },
  payroll: { path: '/finance/payroll', label: '💳 เปิดหน้าเงินเดือน' },
  mylink: { path: '/crm/my-day', label: '📇 เปิด My Day (QR ของฉัน)' },
  datacheck: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  campaignbest: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  mycust: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  leadmodel: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  custbudget: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  collectsum: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  closedday: { path: '/calendar', label: '📅 เปิดปฏิทินงาน' },
  docwork: { path: '/ai/doc-reader', label: '📥 เปิดหน้าโยนเอกสารให้ AI' },
  custincome: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  cartax: { path: '/crm/followup', label: '📞 เปิดหน้าติดตามลูกค้า' },
  cardamage: { path: '/dms/pdi', label: '🔍 เปิดหน้าตรวจรถ (PDI)' },
  monthvs: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  depsum: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  condfin: { path: '/finance/application', label: '🏦 เปิดหน้าไฟแนนซ์' },
  shortloan: { path: '/finance/application', label: '🏦 เปิดหน้าไฟแนนซ์' },
  idexp: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  slipwait: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  demofleet: { path: '/dms/demo-fleet', label: '🚗 เปิดหน้ารถทดลองขับ' },
  rivalbrands: { path: '/crm/lostdeals', label: '📉 เปิดวิเคราะห์ดีลที่เสีย' },
  findocswho: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' },
  docask: { path: '/ai/doc-reader', label: '📥 เปิดหน้าโยนเอกสารให้ AI' },
  nophone: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  topscore: { path: '/ai/lead-scoring', label: '🎯 เปิดหน้า Lead Scoring' },
  finbank: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  noshow: { path: '/crm/showroom', label: '🏬 เปิดหน้านัดโชว์รูม' },
  apptunconf: { path: '/crm/showroom', label: '🏬 เปิดหน้านัดโชว์รูม' },
  nobookseller: { path: '/crm/sales-income', label: '💰 เปิดหน้ารายได้รายเซลส์' },
  tdnobook: { path: '/crm/testdrive', label: '🚗 เปิดหน้าทดลองขับ' },
  tdconv: { path: '/crm/testdrive', label: '🚗 เปิดหน้าทดลองขับ' },
  fcall: { path: '/analytics/forecast', label: '🔮 เปิดศูนย์คาดการณ์' },
  calltime: { path: '/crm/my-day', label: '☀️ เปิดงานของฉันวันนี้' },
  discount: { path: '/crm/bookings', label: '📝 เปิดใบจอง' },
  speedimpact: { path: '/crm/my-day', label: '☀️ เปิดงานของฉันวันนี้' },
  leadspeed: { path: '/crm/sales-income', label: '💰 เปิดหน้ารายได้รายเซลส์' },
  modelfunnel: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  cancelrisk: { path: '/crm/bookings', label: '📝 เปิดใบจอง' },
  dealrisk: { path: '/crm/my-day', label: '☀️ เปิดงานของฉันวันนี้' },
  custgroup: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  notd: { path: '/crm/testdrive', label: '🚗 เปิดหน้าทดลองขับ' },
  noquote: { path: '/crm/quotation', label: '📄 เปิดหน้าใบเสนอราคา' },
  tdnoquote: { path: '/crm/my-day', label: '☀️ เปิดงานของฉันวันนี้ (มีปุ่มออกใบเสนอ)' },
  meetings: { path: '/calendar', label: '📅 เปิดปฏิทินงาน' },
  workdays: { path: '/calendar', label: '📅 เปิดปฏิทินงาน' },
  duty: { path: '/calendar', label: '📅 เปิดปฏิทินงาน' },
  bankin: { path: '/finance/bank-recon', label: '🏧 เปิดหน้ากระทบยอด' },
  greeting: { path: '/comms/broadcast', label: '📣 เปิดหน้าส่งข้อความกลุ่ม' },
  signday: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  finday: { path: '/finance/application', label: '🏦 เปิดใบยื่นไฟแนนซ์' },
  giftprep: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  discsum: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  collect: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  modelsales: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  sellervs: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  visitnobook: { path: '/crm/walkin', label: '🚶 เปิดหน้า Walk-in' },
  licexp: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  insured: { path: '/insurance/renewal', label: '🛡️ เปิดหน้าต่อประกัน' },
  redplates: { path: '/dms/plates', label: '🪪 เปิดหน้าป้ายทะเบียน' },
  nocost: { path: '/finance/margin?costs=1', label: '💰 ใส่ต้นทุนทีเดียวหลายคัน' },
  insoffer: { path: '/insurance/compare', label: '🛡️ เปิดหน้าเทียบเบี้ย' },
  carqueue: { path: '/crm/bookings', label: '📋 เปิดหน้าใบจอง' },
  reviewask: { path: '/crm/customers', label: '👤 เปิดหน้าลูกค้า' },
  custwork: { path: '/crm/customers', label: '👤 เปิดหน้าลูกค้า' },
  democar: { path: '/dms/stock', label: '🚗 เปิดหน้าสต็อก' },
  stockcount: { path: '/dms/stock-audit', label: '📋 เปิดหน้าตรวจนับสต็อก' },
  topcolor: { path: '/analytics/by-model', label: '🚗 เปิดยอดขายรายรุ่น' },
  topmodel: { path: '/analytics/by-model', label: '🚗 เปิดยอดขายรายรุ่น' },
  wake: { path: '/crm/wake-leads', label: '😴 เปิดหน้าปลุกลีดเก่า' },
  nofu: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  discapproved: { path: '/crm/price-negotiation', label: '💰 เปิดหน้าส่วนลด (มีปุ่มทำใบเสนอ)' },
  stale: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  noanswer: { path: '/crm/followup', label: '📞 เปิดหน้านัดติดตาม' },
  leave: { path: '/hr/leave', label: '👥 เปิดหน้าการลา' },
  expense: { path: '/finance/pl', label: '📈 เปิดหน้ากำไร-ขาดทุน' },
  approvals: { path: '/hr/leave', label: '📥 เปิดหน้าการลา' },
  staffcount: { path: '/hr/staff', label: '👥 เปิดหน้าพนักงาน' },
  recall: { path: '/service/recall', label: '🔧 เปิดหน้าเรียกคืนรถ' },
  servicetop: { path: '/service/jobs', label: '🔧 เปิดหน้างานซ่อม' },
  jobready: { path: '/service/jobs', label: '🔧 เปิดหน้างานซ่อม' },
  nomodel: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  apptday: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' },
  custappt: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' },
  petty: { path: '/finance/petty-cash', label: '💵 เปิดหน้าเงินสดย่อย' },
  calls: { path: '/crm/my-day', label: '☀️ เปิดหน้างานวันนี้' },
  mktspend: { path: '/marketing/channels', label: '📣 เปิดหน้าช่องทางโซเชียล' },
  csat: { path: '/crm/csat', label: '⭐ เปิดหน้าความพึงพอใจ' },
  profit: { path: '/finance/pl', label: '📈 เปิดหน้ากำไร-ขาดทุน' },
  vat: { path: '/finance/vat', label: '🧾 เปิดรายงาน VAT' },
  latemonth: { path: '/hr/attendance', label: '🕘 เปิดหน้าลงเวลา' },
  downavg: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  giftspend: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  incoming: { path: '/dms/orders', label: '📦 เปิดหน้าสั่งรถ' },
  lowstock: { path: '/dms/stock', label: '🚙 เปิดหน้าสต็อก' },
  forecast: { path: '/dms/color-matrix', label: '📈 เปิดหน้าคาดการณ์สั่งรถ' },
  dlvfc: { path: '/analytics/delivery-forecast', label: '🚚 เปิดหน้าคาดการณ์ส่งมอบ' },
  sellerdlv: { path: '/analytics/seller-deliveries', label: '🏁 เปิดหน้าส่งมอบรายเซลส์' },
  dlvmonth: { path: '/analytics/seller-deliveries', label: '🏁 เปิดหน้าส่งมอบรายเซลส์' },
  sboard: { path: '/', label: '🗂 เปิดหน้าภาพรวม (สถานะใบจอง)' },
  waiteta: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  hotbyseller: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  pdi: { path: '/dms/pdi', label: '🔧 เปิดหน้า PDI' },
  oldcar: { path: '/dms/tradein', label: '🔄 เปิดหน้ารถเทิร์น' },
  calledwho: { path: '/crm/followup', label: '📞 เปิดหน้าติดตามลูกค้า' },
  tradein: { path: '/dms/tradein', label: '🔄 เปิดหน้ารถเทิร์น' },
  closerate: { path: '/analytics/sales-metrics', label: '📊 เปิดหน้าตัวชี้วัดการขาย' },
  bookmodel: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  showroom: { path: '/crm/showroom', label: '🏬 เปิดหน้านัดโชว์รูม' },
  line: { path: '/crm/my-day', label: '💬 ตอบในหน้างานวันนี้' },
  noservice: { path: '/service/reminders', label: '🔔 เปิดหน้าเตือนเข้าศูนย์' },
  metachat: { path: '/marketing/channels', label: '🔗 เปิดแชตรวม' },
  complaint: { path: '/crm/complaints', label: '⚠️ เปิดหน้าเรื่องร้องเรียน' },
  newcust: { path: '/crm/customers', label: '👥 เปิดหน้าลูกค้า' },
  qrleads: { path: '/marketing/lead-sources', label: '🧲 เปิดหน้าแหล่งที่มา Lead' },
  payday: { path: '/finance/payroll', label: '💰 เปิดหน้าเงินเดือน' },
  adleads: { path: '/marketing/lead-sources', label: '🧲 เปิดหน้าแหล่งที่มา Lead' },
  back: { path: '/crm/my-day', label: '☀️ เปิดหน้างานของฉันวันนี้' },
  anniv: { path: '/crm/birthdays', label: '🎉 ส่งคำอวยพร' },
  delivery: { path: '/crm/bookings', label: '📝 เปิดหน้าใบจอง' },
  lost: { path: '/crm/lostdeals', label: '📉 เปิดหน้าดีลที่หลุด' },
  income: { path: '/crm/my-day', label: '💰 กรอกในหน้างานวันนี้' },
}

export function opsFollowUps(spec) {
  const all = { addonsales: 'กำไรเดือนนี้เท่าไหร่', journeyslow: 'รถเตรียมส่งมอบถึงขั้นไหนแล้ว', allocage: 'รถเตรียมส่งมอบถึงขั้นไหนแล้ว', prep: 'นัดส่งมอบสัปดาห์นี้มีใครบ้าง', aftersales: 'ใครให้คะแนนต่ำ', payroll: 'ค่าใช้จ่ายเดือนนี้เท่าไหร่', mylink: 'ลีดใหม่วันนี้กี่คน', latemonth: 'ใครลาวันนี้', downavg: 'ไฟแนนซ์ไหนอนุมัติเยอะสุด', repeat: 'ใครครบรอบซื้อรถเดือนนี้', sboard: 'เดือนนี้จะส่งมอบได้กี่คัน', dlvfc: 'ใบจองไหนค้างนานสุด', aiteam: 'วันนี้มีอะไรบ้าง', nomodel: 'ลูกค้าคนไหนยังไม่ได้ใส่เบอร์', apptday: 'วันนี้ควรโทรหาใคร', petty: 'ค่าใช้จ่ายเดือนนี้เท่าไหร่', jobready: 'งานซ่อมค้างอยู่กี่งาน', noservice: 'รถคันไหนถึงรอบเช็คระยะเดือนนี้', metachat: 'มีลูกค้าทัก LINE รอตอบไหม', approvals: 'ใครลาวันนี้', staffcount: 'ใครมาสายวันนี้', recall: 'งานซ่อมค้างอยู่กี่งาน', servicetop: 'งานซ่อมค้างอยู่กี่งาน', calls: 'วันนี้ควรโทรหาใคร', mktspend: 'ลีดจากบูธเดือนนี้กี่คน', dup: 'ลูกค้าคนไหนยังไม่ได้ใส่เบอร์', debt: 'เงินสดย่อยเหลือเท่าไหร่', refund: 'มีใครถอนจองบ้าง', floorplan: 'รถค้างสต็อกนานมีคันไหน', late: 'ใครลาวันนี้', arrived: 'รถรุ่นไหนเหลือน้อย', plate: 'ลูกค้าที่ส่งมอบเดือนนี้', csat: 'เรื่องร้องเรียนค้างอยู่ไหม', expense: 'กำไรเดือนนี้เท่าไหร่', profit: 'ค่าใช้จ่ายเดือนนี้เท่าไหร่', leave: 'วันนี้มีอะไรบ้าง', incoming: 'รถรุ่นไหนเหลือน้อย', lowstock: 'คาดการณ์สั่งรถเดือนหน้า', forecast: 'ต้องสั่งรถรุ่นอะไรสีอะไรบ้าง', waiteta: 'รถว่างคันไหนให้ใคร', noanswer: 'ลูกค้า hot ที่ยังไม่มีนัด', hotbyseller: 'ลูกค้า hot มีใครบ้าง', pdi: 'นัดส่งมอบสัปดาห์นี้มีใครบ้าง', stale: 'ลูกค้าคนไหนยังไม่ได้ทดลองขับ', tradein: 'ใครรอไฟแนนซ์', closerate: 'ลูกค้าใหม่เดือนนี้กี่คน', noquote: 'ใบเสนอราคาค้างอยู่กี่ใบ', bookmodel: 'รถรุ่นไหนขายดีสุดเดือนนี้', notd: 'ลูกค้าที่ทดลองขับแล้วยังไม่จอง', claim: 'งานซ่อมค้างอยู่กี่งาน', parts: 'รถรออะไหล่มีคันไหน', servicerev: 'พรุ่งนี้มีรถเข้าศูนย์กี่คัน', svcfc: 'รถคันไหนถึงรอบเช็คระยะเดือนนี้', yesterday: 'วันนี้มีอะไรบ้าง', weeksum: 'ยอดเดือนนี้เป็นไง', custbyseller: 'ลูกค้า hot มีใครบ้าง', vip: 'ใครครบรอบซื้อรถเดือนนี้', tdmodel: 'ลูกค้าที่ทดลองขับแล้วยังไม่จอง', deposits: 'มีใครถอนจองบ้าง', daysum: 'ยอดเดือนนี้เป็นไง', upgrade: 'ใครครบรอบซื้อรถเดือนนี้', referask: 'ใครครบรอบซื้อรถเดือนนี้', eventbest: 'ลีดจากบูธเดือนนี้กี่คน', campaignbest: 'โปรเดือนนี้มีอะไรบ้าง', leadspeed: 'ลีดที่ยังไม่มีใครโทร', delivered: 'ใครครบรอบซื้อรถเดือนนี้', mycust: 'ลูกค้า hot มีใครบ้าง', nophone: 'ลูกค้าที่ยังไม่มีผู้ดูแล', topscore: 'วันนี้ควรโทรหาใคร', withdrawn: 'ยอดเดือนนี้เป็นไง', finbank: 'ใครรอไฟแนนซ์', noshow: 'ลูกค้าที่ทดลองขับแล้วยังไม่จอง', nobookseller: 'ทีมวันนี้เป็นไง', bookday: 'ยอดเดือนนี้เป็นไง', peak: 'walk in สัปดาห์นี้กี่คน', apptidle: 'ลูกค้า hot ที่ยังไม่มีนัด', tdnobook: 'ลูกค้า hot มีใครบ้าง', tdconv: 'ลูกค้าที่ทดลองขับแล้วยังไม่จอง', fcall: 'เดือนนี้จะส่งมอบได้กี่คัน', calltime: 'วันนี้ควรโทรหาใคร', discount: 'กำไรเดือนนี้เท่าไหร่', speedimpact: 'วันนี้ควรโทรหาใคร', modelfunnel: 'รถรุ่นไหนขายดีสุดเดือนนี้', cancelrisk: 'ใบจองไหนค้างนานสุด', testdrive: 'นัดทดลองขับพรุ่งนี้มีใครบ้าง', showroom: 'พรุ่งนี้มีใครนัดเข้าโชว์รูม', line: 'วันนี้มีอะไรบ้าง', complaint: 'มีลูกค้าทัก LINE รอตอบไหม', newcust: 'ลูกค้าใหม่สัปดาห์นี้กี่คน', qrleads: 'ลีดจากบูธเดือนนี้กี่คน', payday: 'ฉันเหลือวันลาเท่าไหร่', adleads: 'ลูกค้ามาจากช่องทางไหนมากสุด', back: 'วันนี้ควรโทรหาใคร', anniv: 'ใครครบรอบซื้อรถเดือนนี้', delivery: 'นัดส่งมอบสัปดาห์นี้มีใครบ้าง', lost: 'ลูกค้า hot มีใครบ้าง', income: 'ค่าคอมเดือนนี้เท่าไหร่', service: 'พรุ่งนี้มีรถเข้าศูนย์กี่คัน', reminder: 'รถเข้าศูนย์วันนี้กี่คัน', insurance: 'รับประกันรถคันไหนใกล้หมด', walkin: 'walk in สัปดาห์นี้กี่คน', warranty: 'ประกันภัยใครใกล้หมด', overdue: 'วันนี้มีอะไรบ้าง', unassigned: 'ลูกค้าใหม่เดือนนี้กี่คน' }
  const out = [all[spec.kind]]
  if (spec.kind === 'testdrive' && spec.day === 'tomorrow') out[0] = 'พรุ่งนี้มีใครนัดเข้าโชว์รูม'
  if (spec.kind === 'delivery' && spec.day === 'week') out[0] = 'มีนัดส่งมอบพรุ่งนี้ไหม'
  if (spec.kind === 'service' && spec.day === 'tomorrow') out[0] = 'เรื่องร้องเรียนค้างอยู่ไหม'
  if (spec.kind === 'showroom' && spec.day === 'tomorrow') out[0] = 'นัดทดลองขับพรุ่งนี้มีใครบ้าง'
  // (v1.0.1680) kind ที่ไม่มีคำถามต่อ → ใช้ชุดสำรอง (เดิมได้ปุ่มว่างใน LAMI)
  if (!out[0]) out[0] = FOLLOW_EXTRA[spec.kind] || ''
  out.push(spec.kind === 'newcust' ? 'ยอดเดือนนี้เป็นไง' : 'วันนี้ควรโทรหาใคร')
  return [...new Set(out.filter(Boolean))]
}
const FOLLOW_EXTRA = { ccurgent: 'ใครยังไม่รับเรื่อง', ccmine: 'มีงานด่วนไหม', ccday: 'ฝ่ายไหนรับเรื่องช้า', cchuddle: 'คันไหนส่งมอบไม่ทัน', ccrisk: 'นัดส่งมอบสัปดาห์นี้มีใครบ้าง', ccspeed: 'ค้างที่ฝ่ายไหน', ccdur: 'ฝ่ายไหนรับเรื่องช้า', ccdept: 'จองถึงส่งมอบกี่วัน', sellerdlv: 'ยอดเดือนนี้เป็นไง', dlvmonth: 'ส่งมอบรายเซลส์', notesearch: 'ลูกค้า hot มีใครบ้าง', schedposts: 'โปรเดือนนี้มีอะไรบ้าง',
  datacheck: 'ใบจองไหนค้างนานสุด', wdcomp: 'มีใครถอนจองบ้าง', boothshift: 'ลีดจากบูธเดือนนี้กี่คน', vat: 'กำไรเดือนนี้เท่าไหร่' }

// (v1.0.1522) เวรบูธตามวัน: งานออกบูธ/อีเวนต์ที่ตรงกับวันที่ถาม + ชื่อคนเข้าเวร (shifts{YYYY-MM-DD:[ชื่อ]})
export function boothShiftAnswer(events = [], { today, day = 'week', wd = -1, next = false } = {}) {
  if (day === 'next') {
    const up = (events || []).filter(e => e && !e.deleted && e.status !== 'cancelled' && /^\d{4}-\d{2}-\d{2}/.test(e.startDate || '') && String(e.endDate || e.startDate).slice(0, 10) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
    if (!up.length) return { n: 0, text: '🎪 ยังไม่มีงานออกบูธ/อีเวนต์ที่จะถึง — เพิ่มได้ที่หน้าออกบูธ' }
    const e = up[0], st = e.startDate.slice(0, 10), en = String(e.endDate || e.startDate).slice(0, 10)
    const inDays = Math.round((Date.parse(st) - Date.parse(today)) / 86400000)
    const when = st <= today ? 'กำลังจัดอยู่' : inDays === 1 ? 'พรุ่งนี้' : `อีก ${inDays} วัน`
    const staff = [...new Set([...(Array.isArray(e.staff) ? e.staff : []), ...Object.values(e.shifts || {}).flat()].filter(Boolean))]
    return { n: 1, text: [`🎪 งานออกบูธครั้งถัดไป: ${e.title || 'งานออกบูธ'}${e.venue ? ` @${e.venue}` : ''}`,
      `📅 ${dmy(st)}${en !== st ? `–${dmy(en)}` : ''} (วัน${WEEKDAYS[new Date(st + 'T00:00:00Z').getUTCDay()]}) · ${when}${e.startTime ? ` · เริ่ม ${e.startTime}` : ''}`,
      staff.length ? `👥 ${staff.slice(0, 8).join(', ')}` : '💡 ยังไม่ได้จัดเวร — กด “🔀 จัดเวร” ในหน้าออกบูธ',
      up.length > 1 ? `ถัดจากนั้นอีก ${up.length - 1} งาน` : ''].filter(Boolean).join('\n') }
  }
  const days = day === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(today, i)) : [apptDate(today, { day, wd, next })]
  const label = day === 'week' ? ` 7 วันนี้ (${dmy(days[0])}–${dmy(days[6])})` : ` ${dayLabel(day, wd, days[0])}`
  const live = (events || []).filter(e => e && !e.deleted && e.status !== 'cancelled' && /^\d{4}-\d{2}-\d{2}/.test(e.startDate || ''))
  const out = []
  let n = 0, noShift = 0
  days.forEach(d => {
    const hit = live.filter(e => e.startDate.slice(0, 10) <= d && String(e.endDate || e.startDate).slice(0, 10) >= d)
    if (!hit.length) return
    out.push(`📅 ${dmy(d)} (วัน${WEEKDAYS[new Date(d + 'T00:00:00Z').getUTCDay()]})`)
    hit.forEach(e => {
      n++
      const who = Array.isArray(e.shifts?.[d]) ? e.shifts[d].filter(Boolean) : []
      const staff = !who.length && Array.isArray(e.staff) ? e.staff.filter(Boolean) : []
      if (!who.length && !staff.length) noShift++
      out.push(`• ${e.title || 'งานออกบูธ'}${e.venue ? ` @${e.venue}` : ''}${e.startTime && e.startDate.slice(0, 10) === d ? ` · เริ่ม ${e.startTime}` : ''} · ${who.length ? `เวร: ${who.join(', ')}` : staff.length ? `ทีม: ${staff.join(', ')}` : 'ยังไม่ได้จัดเวร'}`)
    })
  })
  if (!n) return { n: 0, text: `🎪 ไม่มีงานออกบูธ/อีเวนต์${label}` }
  return { n, text: [`🎪 งานออกบูธ${label}`, ...out, noShift ? `💡 ยังไม่ได้จัดเวร ${noShift} งาน — กด “🔀 จัดเวรให้” ในงานนั้นที่หน้าออกบูธ` : ''].filter(Boolean).join('\n') }
}

// (v1.0.1526) คำค้นในโน้ตลูกค้า — เฉพาะรูปประโยคที่ชัดว่าถามหาโน้ต (ไม่เดาจากประโยคทั่วไป)
export function noteSearchTerm(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '')
  if (/(?:ตอบ|พูด|แก้|รับมือ).{0,6}(?:ยังไง|อย่างไร|ว่าอะไร|ว่าไง)/.test(s)) return '' // (v1.0.2874) "ลูกค้าบอกว่าแพงตอบยังไง" = ขอคำตอบ ไม่ใช่ค้นโน้ต
  const m = s.match(/^(?:ลูกค้า|ใคร|คน)\s*(?:ที่|คนไหน)?\s*(?:จด|โน้ต|โน๊ต|บันทึก)\s*(?:ไว้)?\s*ว่า\s*(.+)$/)
    || s.match(/^(?:ค้น|หา)\s*(?:ใน)?\s*(?:โน้ต|โน๊ต|note)\s*(?:ลูกค้า)?\s*(?:ว่า|คำว่า)?\s*(.+)$/i)
    || s.match(/^(?:ลูกค้า|ใคร)\s*(?:ที่|คนไหน)?\s*(?:พูด|บอก)\s*(?:ไว้)?\s*ว่า\s*(.+)$/)
    || s.match(/^(?:ลูกค้า|ใคร)\s*(?:ที่|คนไหน)?\s*((?:ยัง)?รอ\s*(?:โปร(?:โมชั่น|โมชัน)?|โบนัส|เงินเดือน|ขายรถ(?:คัน)?เก่า|ปรึกษา(?:แฟน|ครอบครัว|ที่บ้าน|ภรรยา|สามี)))/)
    || s.match(/^(?:ลูกค้า|ใคร)\s*(?:ที่|คนไหน)?\s*(?:อยาก|จะ|ต้องการ)\s*(?:ได้|เอา|รับ|ออก)\s*รถ\s*(ก่อน\s*(?:ปีใหม่|สิ้นปี|สงกรานต์|สิ้นเดือน|ตรุษจีน))/) // (v1.0.2875)
    || s.match(/^(?:ลูกค้า|ใคร)\s*(?:ที่|คนไหน)?\s*(?:พูด|บอก|ขอคุย|ให้(?:ติดต่อ|โทร)(?:กลับ|ใหม่)?|นัด)\s*(?:ไว้)?\s*((?:หลังปีใหม่|ปีหน้า|หลังสงกรานต์|หลังตรุษจีน))/) // (v1.0.2883)
  if (!m) { // (v1.0.3121) "ใครบ้างที่ยังลังเล" · "ลูกค้าที่จะซื้อปีหน้า" → ค้นหลายคำในโน้ต/ผลโทร
    // (v1.0.3218) "ลูกค้าต่อรองราคา" / "ใครขอส่วนลด" / "ลูกค้าที่เทียบยี่ห้ออื่น" → ค้นหลายคำในโน้ต/ผลโทร
    if (/^(?:ลูกค้า|ใคร)\s*(?:บ้าง)?\s*(?:ที่|คนไหน)?\s*(?:ขอ|ชอบ)?\s*(?:ต่อรอง|ต่อ\s*ราคา|ขอ\s*ลด|ขอ\s*ส่วนลด|ส่วนลด\s*เยอะ|ว่า\s*แพง)/.test(s) && !/รวม|เท่าไหร่|เท่าไร|อนุมัติ|ขอส่วนลดให้|เยอะสุด|มากสุด|ที่สุด|^(?:ขอ|ลด)/.test(s)) return 'ต่อรอง|ต่อราคา|ขอลด|ส่วนลด|แพง'
    if (/^(?:ลูกค้า|ใคร)\s*(?:บ้าง)?\s*(?:ที่|คนไหน)?\s*(?:กำลัง|ยัง)?\s*(?:เทียบ|เปรียบเทียบ|ดู|ไปดู)\s*(?:กับ)?\s*(?:ยี่ห้อ|แบรนด์|รถ)\s*(?:อื่น|คู่แข่ง)|^(?:ลูกค้า|ใคร)\s*(?:บ้าง)?\s*(?:ที่|คนไหน)?\s*(?:สนใจ|ดู)\s*คู่แข่ง/.test(s)) return 'เทียบ|ยี่ห้ออื่น|คู่แข่ง|แบรนด์อื่น|ร้านอื่น'
    if (/^(?:ลูกค้า|ใคร)\s*(?:บ้าง)?\s*(?:ที่|คนไหน)?\s*(?:ยัง)?\s*(?:ลังเล|ขอคิด|คิดอยู่|ยังไม่ตัดสินใจ|ไม่กล้าตัดสินใจ)/.test(s)) return 'ลังเล|ขอคิด|คิดอยู่|ไม่ตัดสินใจ|ขอเวลา'
    const y = s.match(/^(?:ลูกค้า|ใคร)\s*(?:บ้าง)?\s*(?:ที่|คนไหน)?\s*(?:จะ|อยาก|รอ)\s*(?:ซื้อ|ออกรถ|เอารถ|จอง)\s*(?:รถ)?\s*(ปีหน้า|เดือนหน้า|หลังปีใหม่|ต้นปี|สิ้นปี)/)
    return y ? y[1] : ''
  }
  const t = m[1].replace(/\s*(?:มีใครบ้าง|มีใคร|ใครบ้าง|บ้าง|กี่คน|มีกี่คน|ไหม|มั้ย|อยู่|ครับ|ค่ะ|คะ)+\s*$/g, '').replace(/^ยัง/, '').trim()
  return t.length >= 2 && t.length <= 30 ? t : ''
}

// (v1.0.2883) logs = ผลโทร/แชต (comm_logs) · followups = ผลนัดที่ปิดแล้ว — เดิมค้นแค่โน้ต คำที่จดตอน "โทรแล้ว …" จึงหาไม่เจอ
export function noteSearchAnswer({ customers = [], notes = [], logs = [], followups = [], term = '' } = {}) {
  const key = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const ks = String(term || '').split('|').map(key).filter(Boolean), k = ks[0] || ''
  if (!k) return null
  const hasK = t => { const x = key(t); return ks.some(w => x.includes(w)) }
  const byId = new Map()
  ;(customers || []).forEach(c => { if (c && !c.deleted && c.id) byId.set(c.id, c) })
  const hit = new Map()
  const add = (c, text, time) => {
    const prev = hit.get(c.id)
    if (!prev || String(time || '') > String(prev.time || '')) hit.set(c.id, { c, text: String(text || ''), time })
  }
  byId.forEach(c => { if (hasK(c.notes)) add(c, c.notes, '') })
  ;(notes || []).forEach(n => { const c = n && !n.deleted && byId.get(n.customerId); if (c && hasK(n.text)) add(c, n.text, n.time || '') })
  const at = v => { try { return (v?.toDate ? new Date(+v.toDate() + 7 * 36e5).toISOString() : typeof v === 'string' ? v : '') } catch { return '' } }
  const more = (list, text, time) => (list || []).forEach(n => { const c = n && !n.deleted && byId.get(n.customerId); if (c && hasK(text(n))) add(c, String(text(n)).replace(/\s*\(บันทึกผ่าน LINE\)/, ''), at(time(n))) })
  more(logs, n => n.note, n => n.createdAt)
  more(followups, n => n.result, n => n.updatedAt || n.dueDate)
  const rows = [...hit.values()].sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))
  if (!rows.length) return { n: 0, text: `📝 ไม่พบโน้ตที่มีคำว่า "${String(term).split('|').join('/')}" ในลูกค้าที่คุณดูแล\n💡 จดโน้ตได้โดยพิมพ์ "จด ชื่อลูกค้า ข้อความ"` }
  const snip = t => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > 60 ? x.slice(0, 60) + '…' : x }
  return { n: rows.length, text: [`📝 ลูกค้าที่โน้ตมีคำว่า "${String(term).split('|').join('/')}" — ${rows.length} คน`,
    ...rows.slice(0, 10).map(r => `• ${nm(r.c)}${r.c.interestedModel ? ` · 🚗 ${r.c.interestedModel}` : ''}${r.c.assignedTo ? ` · 👤 ${r.c.assignedTo}` : ''} — "${snip(r.text)}"${r.time ? ` (${dmy(ymdBangkok(r.time))})` : ''}`),
    rows.length > 10 ? `…และอีก ${rows.length - 10} คน` : '', '💡 ถามต่อด้วยชื่อลูกค้า เช่น "สรุป' + nm(rows[0].c).split(' ')[0] + '"'].filter(Boolean).join('\n') }
}

// (v1.0.1527) สรุปใบจองที่ข้อมูลขาด/ผิดรูป (ตัวเดียวกับปุ่ม 🧹 หน้าใบจอง) · บอกคอลัมน์ Sheet ที่ต้องแก้ + ตัวอย่างแถว
export function dataCheckAnswer(bookings = [], { today = '', knownNames = null } = {}) {
  const live = (bookings || []).filter(b => b && !b.deleted)
  if (!live.length) return { n: 0, text: '🧹 ยังไม่มีใบจองในระบบให้ตรวจ — ซิงก์จาก Sheet ก่อน (หน้าลูกค้า › 🔄 ซิงก์ Sheet)' }
  const issues = bookingDataIssues(live, { today, knownNames })
  const n = issueCount(issues)
  if (!n) return { n: 0, text: `✅ ข้อมูลใบจองครบ — ไม่พบช่องสำคัญที่ว่างหรือผิดรูป (ตรวจ ${live.length} ใบ)` }
  const icon = { high: '🔴', medium: '🟠', low: '🟡' }
  const lines = [`🧹 ใบจองที่ต้องแก้ใน Sheet — ${n} จุด (ตรวจ ${live.length} ใบ)`]
  issues.forEach(i => {
    lines.push(`${icon[i.level] || '•'} ${i.title} — ${i.rows.length} ใบ${i.col ? ` · แก้คอลัมน์ "${i.col}"` : ''}`)
    lines.push(`   เช่น ${i.rows.slice(0, 3).map(rowLabel).join(', ')}${i.rows.length > 3 ? ` +${i.rows.length - 3}` : ''}`)
  })
  lines.push('💡 แก้ใน Sheet แล้วกด 🔄 ซิงก์ Sheet · ดูรายการเต็มที่ปุ่ม 🧹 หน้าใบจอง')
  return { n, text: lines.join('\n') }
}

// (v1.0.1536) คิวที่ตั้งเวลาไว้: โพสต์เพจ FB/IG (จาก worker) + LINE Broadcast (สถานะ scheduled) · posts=null = โหลดไม่ได้/ไม่มีสิทธิ์
export function schedPostsAnswer({ posts = null, broadcasts = [], nowIso = new Date().toISOString() } = {}) {
  const fmt = iso => { const t = new Date(iso); if (isNaN(t)) return ''; const b = new Date(t.getTime() + 7 * 3600e3).toISOString(); return `${dmy(b.slice(0, 10))} ${b.slice(11, 16)}` }
  const cut = (x, n = 50) => { const v = String(x || '').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v }
  const bc = (broadcasts || []).filter(b => b && !b.deleted && b.status === 'scheduled' && b.scheduledAt && String(b.scheduledAt) >= nowIso.slice(0, 16))
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
  const ps = (posts || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)))
  const lines = []
  if (ps.length) { lines.push(`📣 โพสต์เพจที่ตั้งเวลาไว้ ${ps.length} รายการ`); ps.slice(0, 5).forEach(p => lines.push(`• ${fmt(p.at)} · ${(p.pageNames || []).join(', ') || `${p.pages || 1} เพจ`}${p.toInstagram ? ' + IG' : ''} — ${cut(p.message) || '(รูปอย่างเดียว)'}`)) }
  else if (posts) lines.push('📣 ยังไม่มีโพสต์เพจที่ตั้งเวลาไว้')
  if (bc.length) { lines.push(`💬 LINE Broadcast ที่ตั้งเวลาไว้ ${bc.length} รายการ`); bc.slice(0, 5).forEach(b => lines.push(`• ${fmt(b.scheduledAt)} · ${cut(b.title || b.message)}${b.autoSend === false ? ' (เตือนให้กดส่งเอง)' : ''}`)) }
  else lines.push('💬 ยังไม่มี LINE Broadcast ที่ตั้งเวลาไว้')
  if (!posts) lines.push('ℹ️ คิวโพสต์เพจดูได้เฉพาะผู้จัดการ/การตลาด (หน้าช่องทางโซเชียล)')
  return { n: ps.length + bc.length, text: ['⏰ งานที่ตั้งเวลาไว้', ...lines].join('\n') }
}

// (v1.0.2873) "ใครงบเกินล้าน" / "ลูกค้างบไม่เกิน 8 แสนมีใครบ้าง" / "ลูกค้างบ 7-9 แสน" → ลูกค้าที่กำลังตามอยู่ เรียงงบ
const B_MUL = { แสน: 1e5, ล้าน: 1e6 }
export function custBudgetSpec(q) {
  const s = thaiNumerals(String(q || '')).replace(/\s+/g, ' ').trim()
    // (v1.0.2963) "8 แสนถึงล้าน" / "9 แสน - 1.2 ล้าน" → ช่วงเป็นบาท
    .replace(/(\d[\d.]*)\s*(แสน)\s*(?:-|ถึง)\s*(\d[\d.]*)?\s*(แสน|ล้าน)/, (_, a, u, b, w) => `${Math.round(a * B_MUL[u])}-${Math.round((b || 1) * B_MUL[w])}`)
  const m = s.match(/^(?:มี)?\s*(?:ใคร|ลูกค้า|ลีด)\s*(?:คน)?\s*(?:ไหน|ที่)?\s*(?:บ้าง)?\s*(?:ที่)?\s*(?:มี)?\s*งบ(?:ประมาณ)?\s*(เกิน|มากกว่า|ตั้งแต่|ไม่เกิน|ไม่ถึง|ต่ำกว่า|น้อยกว่า|ประมาณ|ราว|สัก|แถว)?\s*(\d[\d,.]*)?\s*(?:(?:-|ถึง)\s*(\d[\d,.]*))?\s*(แสน|ล้าน)?\s*(?:บาท|ขึ้นไป|กว่า|ลงมา)*\s*(?:บ้าง|มี(?:ใคร)?(?:บ้าง)?|กี่คน|ไหม|มั้ย)*$/)
  if (!m || (!m[2] && !m[4])) return null
  const mul = B_MUL[m[4]] || 1, v = x => Math.round(Number(String(x).replace(/,/g, '')) * mul), a = m[2] ? v(m[2]) : mul, b = m[3] ? v(m[3]) : 0
  if (!(a >= 1e5 && a <= 5e7) || (b && b < a)) return null
  if (b) return { kind: 'custbudget', min: a, max: b }
  if (/^(?:เกิน|มากกว่า|ตั้งแต่)$/.test(m[1] || '') || /ขึ้นไป|กว่า\s*(?:บ้าง|มี|กี่|ไหม|$)/.test(s.slice(s.indexOf('งบ')).replace(/^งบ\S*?(?:ต่ำกว่า|น้อยกว่า)/, ''))) return { kind: 'custbudget', min: a, max: 0 }
  if (/ไม่|ต่ำ|น้อย/.test(m[1] || '')) return { kind: 'custbudget', min: 0, max: a }
  return { kind: 'custbudget', min: Math.round(a * 0.9), max: Math.round(a * 1.1) }
}
export function custBudgetAnswer(customers, { min = 0, max = 0 } = {}) {
  const baht = v => '฿' + Math.round(v).toLocaleString('en-US'), bud = c => Number(String(c.budget ?? '').replace(/,/g, '')) || 0
  const live = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp'].includes(c.stage)), known = live.filter(c => bud(c) > 0)
  const list = known.filter(c => bud(c) >= min && (!max || bud(c) <= max)).sort((a, b) => bud(b) - bud(a))
  const what = min && max ? `งบ ${baht(min)}–${baht(max)}` : max ? `งบไม่เกิน ${baht(max)}` : `งบ ${baht(min)} ขึ้นไป`
  const miss = live.length - known.length, tip = miss ? `ℹ️ อีก ${miss} คนยังไม่ได้บันทึกงบ — พิมพ์ "วิภางบ 8 แสน" ระบบเก็บให้` : ''
  if (!list.length) return { n: 0, text: [`💰 ไม่มีลูกค้าที่กำลังตามอยู่และ${what}`, tip].filter(Boolean).join('\n') }
  return { n: list.length, text: [`💰 ลูกค้าที่${what} ${list.length} คน`, ...list.slice(0, MAX).map(c => `• ${nm(c)} · ${baht(bud(c))}${c.interestedModel ? ' · ' + c.interestedModel : ''}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(list.length), tip].filter(Boolean).join('\n') }
}

// (v1.0.2874) "สลิปที่รอตรวจมีกี่ใบ" → ใบจองที่ส่งสลิปแล้ว การเงินยังไม่ยืนยัน (รอนานสุดก่อน)
export function slipWaitAnswer(bookings, { today = '' } = {}) {
  const rows = alive(bookings).filter(b => b.paymentVerifyStatus === 'รอการเงินยืนยัน').map(b => ({ b, at: String(b.paymentVerifyRequestedAt || '').slice(0, 10), n: waitingSlips(b).length || 1, sum: slipSum(waitingSlips(b)) || Number(b.bookingDeposit) || 0 }))
    .sort((a, b) => (a.at || '9999').localeCompare(b.at || '9999'))
  if (!rows.length) return { n: 0, text: '✅ ไม่มีสลิปที่รอการเงินตรวจ' }
  const days = r => { const n = r.at && today ? Math.round((Date.parse(today) - Date.parse(r.at)) / 864e5) : 0; return n > 0 ? ` · รอ ${n} วัน` : ' · วันนี้' }
  return { n: rows.length, text: [`💸 สลิปรอการเงินตรวจ ${rows.reduce((t, r) => t + r.n, 0)} ใบ (${rows.length} ลูกค้า) รวม ฿${Math.round(rows.reduce((t, r) => t + r.sum, 0)).toLocaleString('en-US')}`,
    ...rows.slice(0, MAX).map(r => `• ${String(r.b.custName || '').trim() || 'ลูกค้า'}${r.b.model ? ' · ' + r.b.model : ''}${r.sum ? ` · ฿${Math.round(r.sum).toLocaleString('en-US')}` : ''}${days(r)}`), ...more(rows.length)].join('\n') }
}

// (v1.0.2873) "ใครค้างเงินวันรับรถ" / "คันไหนต้องเก็บเงินเพิ่ม" → ใบจองที่ยังไม่ส่งมอบและยังมียอดต้องเก็บ เรียงวันรับรถ
// (v1.0.2912) "ใครเงียบเกิน 7 วัน" / "ลูกค้าที่ไม่ได้คุยเกิน 5 วัน" — LINE (ในแอปมีการ์ดปุ่มโทรของตัวเองแล้ว)
export function silentSpec(q) {
  const z = String(q || '').replace(/\s+/g, '')
  if (z.length > 45 || !/^(?:มี)?(?:ใคร|ลูกค้า|ลีด)/.test(z)) return null
  const m = z.match(/(?:เงียบ|หาย|ไม่ได้(?:คุย|ติดต่อ|โทร|ทัก|ตาม)(?:หา|กัน)?|ไม่มีความเคลื่อนไหว)(?:ไป|มา|หายไป)?(?:เกิน|มากกว่า|นาน)?(\d{1,3}|หลาย)วัน(?:แล้ว|ขึ้นไป|บ้าง|กี่คน|มีใคร)*$/)
  return m ? { min: Number(m[1]) || 7, silent: true } : null
}
export function isCollectQuestion(q) {
  const z = String(q || '').replace(/\s+/g, '')
  if (/^(?:รายชื่อ)?ลูกค้า(?:ที่)?(?:ยัง)?(?:ค้าง|ไม่ได้|ยังไม่)(?:จ่าย|ชำระ|โอน)?(?:เงิน)?(?:ดาวน์|ส่วนต่าง|ส่วนที่เหลือ)(?:อยู่)?(?:บ้าง|กี่คน|กี่ราย)?$/.test(z)) return true // (v1.0.3101) "ลูกค้าค้างจ่ายเงินดาวน์"
  if (z.length > 50 || !/ใคร|คันไหน|ลูกค้า(?:คนไหน|ที่)|กี่(?:คัน|คน|ราย)/.test(z)) return false
  if (/^(?:ลูกค้า)?(?:ของ)?(?:ฉัน|ผม|หนู)?(?:มี)?(?:ใคร|คนไหน|ที่)(?:บ้าง)?(?:ที่)?(?:ยัง|ต้อง)?(?:ค้าง(?:เงิน|ยอด|ค่ารถ)|จ่าย(?:เงิน)?(?:ส่วนต่าง|ไม่ครบ)|ติดเงิน|จ่ายเพิ่ม)(?:ค่ารถ|ส่วนต่าง|อยู่|บ้าง|วันรับรถ|วันออกรถ|กี่คน)*$/.test(z)) return true // (v1.0.2912)
  return /(?:ค้าง|ต้อง|เหลือ|ยังไม่)(?:เก็บ|จ่าย|ชำระ|โอน)?(?:เงิน|ยอด)(?:.*)(?:วันรับรถ|ก่อนรับรถ|วันส่งมอบ|ก่อนส่งมอบ|ออกรถ)|ต้องเก็บ(?:เงิน|ยอด)|(?:ค้าง|ยังไม่)(?:จ่าย|ชำระ|โอน)(?:เงิน)?(?:ดาวน์|ส่วนที่เหลือ|ส่วนต่าง|ยอดที่เหลือ|ครบ)|ค้างดาวน์/.test(z)
}
export function collectAnswer(bookings, { today = '', day = '' } = {}) {
  const due = b => /^\d{4}-\d{2}-\d{2}/.test(String(b.deliveryDate || '')) ? String(b.deliveryDate).slice(0, 10) : ''
  const want = day && today ? new Date(Date.parse(today) + (day === 'tomorrow' ? 864e5 : 0)).toISOString().slice(0, 10) : ''
  const rows = alive(bookings).map(b => ({ b, t: collectText(b), left: 0 })).filter(r => r.t && !r.t.startsWith('✅')).map(r => ({ ...r, left: saleTotals(r.b).balance, d: due(r.b) })).filter(r => !want || r.d === want)
    .sort((a, b) => (a.d || '9999').localeCompare(b.d || '9999') || b.left - a.left)
  if (!rows.length) return { n: 0, text: `💵 ${want ? `วันที่ ${dmy(want)} ` : ''}ไม่มีใบจองที่ยังต้องเก็บเงินเพิ่ม (นับเฉพาะใบที่ใส่ราคารถแล้ว)` }
  const who = b => String(b.custName || '').trim() || 'ลูกค้า', sum = rows.reduce((t, r) => t + r.left, 0)
  return { n: rows.length, text: [`💵 ต้องเก็บเงินวันรับรถ ${rows.length} ราย รวม ฿${Math.round(sum).toLocaleString('en-US')}`,
    ...rows.slice(0, MAX).map(r => `• ${who(r.b)}${r.b.model ? ' · ' + r.b.model : ''} · ${r.t}${r.d ? ` · รับรถ ${dmy(r.d)}${today && r.d < today ? ' ⚠️ เลยวันนัด' : ''}` : ' · ยังไม่นัดวัน'}`),
    ...more(rows.length), '💡 ถามรายคนได้ เช่น "วิภาต้องจ่ายอีกเท่าไหร่"'].join('\n') }
}

// (v1.0.1808) ลีดที่สนใจรุ่นที่ถาม — โทรบอกโปร/รถเข้า/ชวนทดลองขับ
export function leadModelSpec(s) {
  // (v1.0.2955) "ใครไม่รับข่าวสาร" / "ลูกค้าที่ไม่ให้ส่งโปร"
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?)(?:บ้าง)?(?:ที่)?(?:ไม่(?:ยินยอม|อยาก|ต้องการ|ยอม)?(?:ให้)?(?:รับ|ส่ง)|เลิกรับ|ห้ามส่ง)(?:ข่าว(?:สาร)?|โปร(?:โมชั่น)?|โฆษณา)(?:บ้าง|มีใคร|มีใครบ้าง|กี่คน)*$/.test(String(s || '').replace(/\s+/g, ''))) return { kind: 'leadmodel', model: '', optout: true }
  const m = String(s || '').match(/^(?:มี)?\s*(?:ใคร|ลูกค้า\s*(?:คน)?\s*(?:ไหน|ที่)?|ลีด\s*(?:ที่)?)\s*(?:บ้าง)?\s*(?:ที่)?\s*สนใจ\s*(?:รถ)?\s*(?:รุ่น)?\s*([A-Za-z][A-Za-z0-9 -]{0,20}?\d[A-Za-z0-9]*|[A-Za-z]{3,}(?:\s+[A-Za-z0-9]+)?)\s*(?:บ้าง|มี(?:ใคร)?(?:บ้าง)?|กี่คน|ไหม|มั้ย)?\s*(?:ครับ|คะ|ค่ะ)?$/)
  if (m) return { kind: 'leadmodel', model: m[1].trim() }
  // (v1.0.3148) ประเภทรถภาษาไทย: "ลูกค้าที่สนใจรถเก๋ง" / "ใครสนใจกระบะ"
  const t = String(s || '').match(/^(?:มี)?\s*(?:ใคร|ลูกค้า\s*(?:คน)?\s*(?:ไหน|ที่)?|ลีด\s*(?:ที่)?)\s*(?:บ้าง)?\s*(?:ที่)?\s*(?:สนใจ|อยากได้)\s*(?:รถ)?\s*(เก๋ง|ซีดาน|กระบะ|ปิ[คก]อัพ|อเนกประสงค์|เอสยูวี|7\s*ที่นั่ง|แฮ[ทช]ช?์?แบ[็ค]?ก?)\s*(?:บ้าง|มี(?:ใคร)?(?:บ้าง)?|กี่คน|ไหม)?\s*$/)
  if (t && bodyWord(t[1])) return { kind: 'leadmodel', model: t[1].replace(/\s+/g, '') }
  // (v1.0.2095) สี: "ใครสนใจ S07 สีขาว" / "ใครอยากได้สีขาว" / "ลูกค้าที่อยากได้ S07 สีเทา"
  const c = String(s || '').match(/^(?:มี)?\s*(?:ใคร|ลูกค้า\s*(?:คน)?\s*(?:ไหน|ที่)?|ลีด\s*(?:ที่)?)\s*(?:บ้าง)?\s*(?:ที่)?\s*(?:สนใจ|อยากได้|ชอบ|เอา)\s*(?:รถ)?\s*(?:รุ่น)?\s*([A-Za-z][A-Za-z0-9 -]{0,20}?)?\s*สี\s*([ก-๙A-Za-z]{2,15}?)\s*(?:บ้าง|มี(?:ใคร)?(?:บ้าง)?|กี่คน|ไหม|มั้ย)?\s*(?:ครับ|คะ|ค่ะ)?$/)
  return c ? { kind: 'leadmodel', model: (c[1] || '').trim(), color: c[2] } : null
}
const BODY_LABEL = { suv: ' SUV', sedan: 'เก๋ง', pickup: 'กระบะ', mpv: ' MPV (7 ที่นั่ง)', hatchback: 'แฮทช์แบ็ก' }
export function bodyWord(w) {
  const s = String(w || '').trim().toLowerCase().replace(/^รถ\s*/, '')
  if (/^(?:suv|เอสยูวี|อเนกประสงค์)$/.test(s)) return 'suv'
  if (/^(?:sedan|เก๋ง|ซีดาน)$/.test(s)) return 'sedan'
  if (/^(?:pickup|pick-up|กระบะ|ปิคอัพ|ปิกอัพ)$/.test(s)) return 'pickup'
  if (/^(?:mpv|7\s*ที่นั่ง|ตู้)$/.test(s)) return 'mpv'
  if (/^(?:hatchback|แฮทช์แบ็ก|แฮทช์แบค|แฮชแบ็ก)$/.test(s)) return 'hatchback'
  return ''
}
// รุ่นที่ลูกค้าสนใจ ("DEEPAL S07", "S07", "Aion V") → bodyType จากรายการรุ่นรถ
export function bodyOfModelFn(vehicles = []) {
  const norm = x => String(x || '').toUpperCase().replace(/\(.*?\)/g, '').replace(/[^A-Z0-9ก-๙]/g, '')
  const rows = vehicles.map(v => ({ b: v.bodyType, full: norm(`${v.brand} ${v.model}`), m: norm(v.model) })).filter(r => r.b && r.m)
  const memo = {}
  return name => {
    const k = norm(name)
    if (k.length < 2) return ''
    if (k in memo) return memo[k]
    const hit = rows.find(r => r.full === k || r.m === k) || rows.find(r => r.full.endsWith(k) || r.m.endsWith(k)) || (k.length >= 4 ? rows.find(r => k.endsWith(r.m) && r.m.length >= 3) : null)
    return (memo[k] = hit ? hit.b : '')
  }
}
export function leadModelAnswer(customers, { model = '', color = '', optout = false, bodyOf = null } = {}) {
  if (optout) {
    const list = alive(customers).filter(c => c.marketingConsent === 'no')
    if (!list.length) return { n: 0, text: '📣 ยังไม่มีลูกค้าที่บันทึกว่าไม่รับข่าวสาร\n💡 ลูกค้าขอไม่รับ พิมพ์: วิภาไม่รับข่าวสาร' }
    return { n: list.length, text: [`🚫 ลูกค้าที่ไม่รับข่าวสาร/โปรโมชั่น ${list.length} คน (ระบบไม่ใส่ชื่อตอนส่งโปร)`, ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(list.length), '💡 เปลี่ยนใจรับแล้ว พิมพ์: วิภารับข่าวสารได้'].join('\n') }
  }
  const key = modelKey({ model })
  if (color) {
    // (v1.0.2095) ลีดที่อยากได้สีนี้ (+ รุ่น ถ้าระบุ) — สีบันทึกได้จาก LINE "วิภาอยากได้สีขาว"
    const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp'].includes(c.stage) && c.interestedColor && colorMatch(color, c.interestedColor) && (!key || modelKey({ model: c.interestedModel }) === key))
    const what = `${model ? model + ' ' : ''}สี${color}`
    if (!list.length) return { n: 0, text: `🎨 ยังไม่มีลูกค้าที่บันทึกว่าอยากได้ ${what}\n💡 บันทึกสีได้: "วิภาอยากได้สีขาว"` }
    return { n: list.length, text: [`🎨 ลูกค้าที่อยากได้ ${what} ${list.length} คน`, ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.interestedModel ? ' · ' + c.interestedModel : ''}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`), ...more(list.length), '💡 มีรถสีนี้เข้า โทรบอกกลุ่มนี้ก่อน'].join('\n') }
  }
  const rank = c => c.temperature === 'hot' ? 0 : c.temperature === 'warm' ? 1 : 2
  // (v1.0.3148) "ลูกค้าที่สนใจ SUV / รถเก๋ง / กระบะ" = ประเภทตัวถัง (bodyOf มาจากฐานข้อมูลรุ่นรถ)
  const body = bodyWord(model)
  if (body && bodyOf) {
    const label = BODY_LABEL[body]
    const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp'].includes(c.stage) && c.interestedModel && bodyOf(c.interestedModel) === body).sort((a, b) => rank(a) - rank(b))
    if (!list.length) return { n: 0, text: `🚗 ยังไม่มีลูกค้าที่กำลังติดตามและสนใจรถ${label}` }
    return { n: list.length, text: [`🚗 ลูกค้าที่สนใจรถ${label} ${list.length} คน`, ...list.slice(0, MAX).map(c => `• ${nm(c)} · ${c.interestedModel}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${c.phone ? ' · 📞 ' + c.phone : ''}`), ...more(list.length)].join('\n') }
  }
  if (!key) return { n: 0, text: '🚗 ระบุรุ่นที่ต้องการ เช่น "ใครสนใจ S07 บ้าง"' }
  const list = alive(customers).filter(c => !c.isLost && !c.bookingId && ['lead', 'pp'].includes(c.stage) && modelKey({ model: c.interestedModel }) === key)
    .sort((a, b) => rank(a) - rank(b))
  if (!list.length) return { n: 0, text: `🚗 ยังไม่มีลูกค้าที่กำลังติดตามและสนใจ ${model}` }
  const t = k => list.filter(c => c.temperature === k).length
  return { n: list.length, text: [`🚗 ลูกค้าที่สนใจ ${model} ${list.length} คน · 🔥 HOT ${t('hot')} · 🟡 WARM ${t('warm')}`,
    ...list.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ' · ' + c.temperature.toUpperCase() : ''}${c.interestedColor ? ' · สี' + c.interestedColor : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}${c.phone ? ' · 📞 ' + c.phone : ''}`),
    ...more(list.length), '💡 มีรถเข้า/โปรใหม่ของรุ่นนี้ โทรบอกกลุ่มนี้ก่อน'].join('\n') }
}

// (v1.0.3134) นัดโชว์รูม 7 วันข้างหน้าที่ลูกค้ายังไม่ยืนยัน · top = ใครมีนัดเยอะสุด 7 วันข้างหน้า
export function apptUnconfAnswer(appts = [], drives = [], { today, top = false } = {}) {
  const to = addDays(today, 7)
  const up = [
    ...alive(appts).filter(a => !['cancelled', 'noshow', 'arrived', 'done'].includes(a.status)).map(a => ({ name: nm(a), date: String(a.date || '').slice(0, 10), time: a.time || '', what: '🏬 ' + (a.purpose || 'นัดโชว์รูม'), staff: String(a.salesperson || '').trim(), phone: a.phone, ok: a.status === 'confirmed' || !!a.custConfirmedAt })),
    ...alive(drives).filter(t => !['cancelled', 'canceled', 'no_show', 'noshow', 'done', 'completed'].includes(t.status)).map(t => ({ name: nm(t), date: String(t.date || '').slice(0, 10), time: t.time || '', what: '🚗 ทดลองขับ' + (t.model ? ' ' + t.model : ''), staff: String(t.staff || '').trim(), phone: t.phone, ok: t.status === 'confirmed' || !!t.custConfirmedAt })),
  ].filter(r => r.date >= today && r.date <= to).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const span = `7 วันข้างหน้า (${dmy(today)}–${dmy(to)})`
  if (top) {
    if (!up.length) return { n: 0, text: `📅 ยังไม่มีนัดลูกค้าใน ${span}` }
    const by = {}; up.forEach(r => { const k = r.staff || 'ไม่ระบุ'; by[k] = (by[k] || 0) + 1 })
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1])
    return { n: up.length, text: [`📅 นัดลูกค้า ${span} ${up.length} นัด — ใครมีนัดเยอะสุด`, ...rows.map(([k, v], i) => `${i + 1}. ${k} — ${v} นัด`)].join('\n') }
  }
  const rows = up.filter(r => !r.ok)
  if (!rows.length) return { n: 0, text: up.length ? `✅ นัด${span} ลูกค้ายืนยันครบทั้ง ${up.length} นัด` : `📅 ยังไม่มีนัดลูกค้าใน ${span}` }
  return { n: rows.length, text: [`⏳ นัดที่ลูกค้ายังไม่ยืนยัน ${rows.length}/${up.length} นัด · ${span}`,
    ...rows.slice(0, MAX).map(r => `• ${r.name} · ${r.what} · ${dmy(r.date)}${r.time ? ' ' + r.time : ''}${r.staff ? ' · 👤 ' + r.staff : ''}${r.phone ? ' · 📞 ' + r.phone : ''}`), ...more(rows.length),
    '💡 เปิดนัด กด "💬 ส่งยืนยันนัด" ให้ลูกค้ากดยืนยันเอง — หรือโทรยืนยันก่อน 1 วัน'].join('\n') }
}
