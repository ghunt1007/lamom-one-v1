// (v1.0.747) เทียบลูกค้า/ใบจองในโปรแกรมกับไฟล์ "DATA Booking" (Google Sheet ของโชว์รูม) โดยยึดไฟล์เป็นหลัก
// ใช้คู่กับปุ่ม "📥 นำเข้าจาก Excel" (bookingImport.js) ซึ่งดูแลฝั่ง "ไฟล์มี แต่โปรแกรมไม่มี/ไม่ตรง" ของใบจองอยู่แล้ว
// ไฟล์นี้เพิ่มอีกฝั่ง: ของที่ "โปรแกรมมีเกินมา" + ข้อมูลลูกค้า (ชื่อ/เบอร์/สถานะ) ที่ไม่ตรงกับไฟล์ + ใบจองที่ยังไม่มีลูกค้าผูก
//
// หลักการ (ไม่เขียนอะไรเอง แค่คืนแผนให้หน้าจอแสดงให้เจ้าของติ๊กเลือก):
// - ใบจองจับคู่ด้วยเลขใบจอง ใบที่เลขไม่อยู่ในไฟล์ = เกิน, เลขซ้ำในโปรแกรม = ซ้ำ (เก็บใบที่ผูกลูกค้า/เก่าสุดไว้)
// - ใบจองเลขชั่วคราว (…-TEMP จากการนำเข้าครั้งแรก ส.ค. 2569) ถ้าชื่อ/เบอร์ตรงกับแถวในไฟล์ที่ยังไม่มีเลข = ยังใช้อยู่ ไม่นับเกิน
// - ลูกค้าที่ผูกกับใบจองที่ตรงไฟล์ หรือชื่อ/เบอร์ตรงกับไฟล์ = ตรง, ลูกค้าเบอร์ซ้ำกันหลายคน = เก็บคนที่ผูกใบจอง/เก่าสุดไว้
// - ลูกค้าที่ยังเป็น Lead/Prospect (ไม่เคยจอง) ไม่อยู่ในไฟล์อยู่แล้วโดยธรรมชาติ → แยกกลุ่มไว้ ไม่เสนอให้ลบเป็นค่าเริ่มต้น
import { sheetExportRows, SHEET_FILE_COLUMNS, displayCell } from './sheetColumns.js'
import { mapBookingRow } from './bookingImport.js'

const NAME_PREFIX = /^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|ms\.?|miss)\s*/i

export function normPhone(v) {
  const d = String(v ?? '').replace(/\D/g, '')
  return d.length >= 9 ? d.slice(-9) : ''
}

export function normPersonName(v) {
  let s = String(v ?? '').trim().replace(/\s+/g, ' ')
  for (let i = 0; i < 2; i++) s = s.replace(NAME_PREFIX, '')
  return s.replace(/\s/g, '').toLowerCase()
}

export function customerFullName(c) {
  return `${c?.firstName || ''} ${c?.lastName || ''}`.trim()
}

// แยกชื่อเต็มจากไฟล์เป็นชื่อ/นามสกุลแบบเดียวกับ newCustomerDoc() (คำสุดท้าย = นามสกุล)
export function splitFullName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean)
  const lastName = parts.length > 1 ? parts.pop() : ''
  return { firstName: parts.join(' '), lastName }
}

// (2026-11-02) เจ้าของคีย์ Sheet คนเดียว ทีมขายคีย์ในแอป — ใบจอง/ลูกค้าที่ "เคยมาจาก Sheet" (นำเข้าจากไฟล์
// หรือเคยตรงกับไฟล์ตอนซิงก์) แล้วหายจากไฟล์ = ลบตามไฟล์ได้ ส่วนที่ทีมสร้างในแอปเองและยังไม่อยู่ในไฟล์ = "รอลง Sheet" ห้ามลบ
export function cameFromSheet(d) {
  return !!(d && (d.importedFromExcel || d.sheetSeenAt))
}

// แถวสำหรับวางต่อท้ายใน Sheet (หัวคอลัมน์ตรงกับไฟล์ DATA Booking) ของใบจองที่ยังไม่อยู่ในไฟล์
// (v1.0.2778) ครบทุกคอลัมน์และลำดับเดียวกับ Sheet วางทั้งแถวได้เลย (เดิมมีแค่ 13 ช่อง ลำดับไม่ตรง ต้องย้ายทีละช่อง และไม่มีมาร์จิ้น/วันส่งมอบจริง/เหตุผลถอนจอง)
export function sheetRowsForBookings(bookings) {
  return sheetExportRows(bookings)
}

/** ใบที่แก้ในแอปหลัง Sheet → แถวเต็ม + คอลัมน์ท้าย "แก้ช่องไหน" (ค่าในแอป ← ค่าใน Sheet) */
export function sheetRowsForUpdates(updates) {
  const rows = sheetRowsForBookings(updates.map(u => u.existing))
  return rows.map((row, i) => ({ ...row, 'ช่องที่ต้องแก้ใน Sheet': sheetDiffText(updates[i]) }))
}
export function sheetDiffText(u) {
  return SHEET_FILE_COLUMNS.filter(c => c.f in (u.patch || {}) && (u.changes || []).includes(c.f))
    .map(c => `${c.h}: ${displayCell(c, u.existing?.[c.f]) || '(ว่าง)'} ← ${displayCell(c, u.patch[c.f])}`).join(' | ')
}

// (2026-11-02) ใบจองที่ข้อมูลใน Sheet ต่างจากในแอป: ฝั่งไหนแก้ล่าสุดชนะ
// แอปชนะเมื่อ แก้ในแอปหลังซิงก์ครั้งล่าสุด และ (ไม่รู้เวลาบันทึกไฟล์ หรือ แก้ในแอปหลังเวลาบันทึกไฟล์)
// updates = รายการจาก planBookingImport ({ existing, patch, changes, ... })
const CLOSED_STATUS = ['ถอนจอง', 'ส่งมอบแล้ว']
export function splitUpdatesByRecency(updates, sheetModifiedAt) {
  const t = v => { const n = v ? new Date(v).getTime() : NaN; return Number.isFinite(n) ? n : 0 }
  const fileAt = t(sheetModifiedAt)
  const sheetWins = [], appNewer = []
  for (const u of updates) {
    const app = t(u.existing?.appEditedAt)
    const afterSync = app > t(u.existing?.sheetSyncedAt)
    // (v1.0.2778) ปิดใบในแอปแล้ว (ถอนจอง/ส่งมอบ) แต่ Sheet ยังเป็นสถานะเดิม → ไม่เปลี่ยนกลับ แม้ไฟล์ถูกบันทึกทีหลังเพราะแก้แถวอื่น
    const closed = afterSync && CLOSED_STATUS.includes(u.existing?.status) && !!u.patch?.status && !CLOSED_STATUS.includes(u.patch.status)
    const appIsNewer = closed || (afterSync && (!fileAt || app > fileAt))
    ;(appIsNewer ? appNewer : sheetWins).push(closed ? { ...u, closedInApp: true } : u)
  }
  return { sheetWins, appNewer }
}

export function isTempBookingNo(no) {
  const s = String(no ?? '').trim()
  return !s || /-TEMP$/i.test(s)
}

function ts(v) {
  if (!v) return Infinity
  if (typeof v === 'string') { const t = Date.parse(v); return Number.isNaN(t) ? Infinity : t }
  if (typeof v.toMillis === 'function') return v.toMillis()
  if (typeof v.seconds === 'number') return v.seconds * 1000
  return Infinity
}

// เลือกตัวที่ "ควรเก็บ" จากกลุ่มที่ซ้ำกัน: ตัวที่มีของผูกอยู่ก่อน แล้วค่อยเก่าสุด
function pickKeeper(items, isLinked) {
  return [...items].sort((a, b) => (isLinked(b) - isLinked(a)) || (ts(a.createdAt) - ts(b.createdAt)))[0]
}

/**
 * @param sheetRows  แถวจาก readBookingSheet(wb).rows
 * @param bookings   ใบจองทั้งหมดในโปรแกรม (รวมที่ลบแล้วก็ได้ จะกรองออกเอง)
 * @param customers  ลูกค้าทั้งหมดในโปรแกรม (รวมที่ลบแล้วก็ได้)
 */
// (2026-11-02) ใบจอง/ลูกค้าที่นำเข้าจาก Excel รุ่นแรกเก็บ createdAt เป็นข้อความ แต่ที่สร้างในแอปเป็น Timestamp
// Firestore เรียงข้อความไว้ก่อน Timestamp เสมอ → เมื่อข้อมูลเกินเพดานที่ดึงมา รายการใหม่ในแอปจะหลุดก่อน
// คืนรายการที่ต้องแปลงเป็นวันที่จริง (Date → Firestore เก็บเป็น Timestamp) ทำตอนกดซิงก์ Sheet ครั้งถัดไป
export function createdAtFixes(docs) {
  return (docs || [])
    .filter(d => d?.id && typeof d.createdAt === 'string' && !Number.isNaN(Date.parse(d.createdAt)))
    .map(d => ({ id: d.id, createdAt: new Date(d.createdAt) }))
}

export function planSheetReconcile(sheetRows, bookings, customers) {
  const sheet = sheetRows.map(r => ({ ...mapBookingRow(r), row: r.__row })).filter(m => m.custName || m.bookingNo)
  const sheetByNo = new Map()
  for (const m of sheet) if (m.bookingNo && !sheetByNo.has(m.bookingNo)) sheetByNo.set(m.bookingNo, m)
  const sheetPhones = new Map(), sheetNames = new Map()
  for (const m of sheet) {
    const p = normPhone(m.phone); if (p && !sheetPhones.has(p)) sheetPhones.set(p, m)
    const n = normPersonName(m.custName); if (n && !sheetNames.has(n)) sheetNames.set(n, m)
  }
  const sheetRowFor = (name, phone) => sheetPhones.get(normPhone(phone)) || sheetNames.get(normPersonName(name)) || null

  const liveBookings = bookings.filter(b => !b.deleted)
  const liveCustomers = customers.filter(c => !c.deleted)
  const custById = new Map(liveCustomers.map(c => [c.id, c]))

  // ── ใบจอง ──
  const extraBookings = []
  const appOnlyBookings = [] // { booking, note } — ทีมคีย์ในแอป ยังไม่อยู่ในไฟล์ → เก็บไว้ ไม่ลบ
  const notInSheet = (b, note) => cameFromSheet(b)
    ? extraBookings.push({ booking: b, reason: 'not-in-sheet', note })
    : appOnlyBookings.push({ booking: b, note: 'คีย์ในแอป ยังไม่อยู่ใน Sheet' })
  const keptBookings = [] // { booking, sheet }
  const byNo = new Map()
  const tempWithRealNo = []
  const real = liveBookings.filter(b => !isTempBookingNo(b.bookingNo))
  for (const b of real) { const no = String(b.bookingNo).trim(); (byNo.get(no) || byNo.set(no, []).get(no)).push(b) }
  for (const b of liveBookings) {
    const no = String(b.bookingNo ?? '').trim()
    if (!isTempBookingNo(no)) continue
    // เลขชั่วคราว: ยังใช้อยู่ถ้าตรงกับแถวในไฟล์ที่ยังไม่มีเลขใบจอง
    const hit = sheetRowFor(b.custName, b.phone)
    if (hit && !hit.bookingNo) keptBookings.push({ booking: b, sheet: hit })
    else if (hit) tempWithRealNo.push({ booking: b, sheet: hit })
    else notInSheet(b, 'ใบจองเลขชั่วคราว ไม่มีในไฟล์')
  }
  // ใบจองเลขชั่วคราวที่ตอนนี้ไฟล์ออกเลขจริงให้แล้ว: ถ้าโปรแกรมยังไม่มีเลขจริงนั้น → เปลี่ยนเลขให้ (เก็บเงินจอง/F&I ที่กรอกไว้)
  // ถ้ามีเลขจริงอยู่แล้ว → ใบชั่วคราวเป็นของซ้ำ
  const renumberBookings = []
  const renumbered = new Set()
  for (const { booking: b, sheet: s } of tempWithRealNo) {
    if (byNo.has(s.bookingNo) || renumbered.has(s.bookingNo)) extraBookings.push({ booking: b, reason: 'temp-dup', note: `ซ้ำกับใบจอง ${s.bookingNo}` })
    else { renumbered.add(s.bookingNo); renumberBookings.push({ booking: b, sheet: s, patch: { bookingNo: s.bookingNo } }); keptBookings.push({ booking: b, sheet: s }) }
  }
  for (const [no, list] of byNo) {
    const s = sheetByNo.get(no)
    if (!s) { list.forEach(b => notInSheet(b, 'เลขใบจองนี้ไม่มีในไฟล์')); continue }
    const keep = pickKeeper(list, b => (b.customerId && custById.has(b.customerId)) ? 1 : 0)
    keptBookings.push({ booking: keep, sheet: s })
    list.filter(b => b !== keep).forEach(b => extraBookings.push({ booking: b, reason: 'dup-number', note: `เลขใบจอง ${no} ซ้ำในโปรแกรม` }))
  }

  // ── ลูกค้า ──
  const keptBookingIds = new Set(keptBookings.map(k => k.booking.id))
  const extraBookingIds = new Set(extraBookings.map(x => x.booking.id))
  const appOnlyBookingIds = new Set(appOnlyBookings.map(x => x.booking.id))
  const sheetForCustomer = new Map() // customerId → แถวในไฟล์ (ผ่านใบจองที่ผูก)
  for (const k of keptBookings) {
    if (k.booking.customerId && custById.has(k.booking.customerId) && !sheetForCustomer.has(k.booking.customerId)) sheetForCustomer.set(k.booking.customerId, k.sheet)
  }
  for (const c of liveCustomers) {
    if (!sheetForCustomer.has(c.id) && c.bookingId && keptBookingIds.has(c.bookingId)) {
      const k = keptBookings.find(x => x.booking.id === c.bookingId)
      if (k) sheetForCustomer.set(c.id, k.sheet)
    }
  }
  const linked = c => sheetForCustomer.has(c.id) ? 1 : 0

  const matchedCustomers = [] // { customer, sheet }
  const extraCustomers = []
  const leads = []
  const appOnlyCustomers = [] // จอง/ส่งมอบในแอป ยังไม่อยู่ในไฟล์ → เก็บไว้
  for (const c of liveCustomers) {
    const s = sheetForCustomer.get(c.id) || sheetRowFor(customerFullName(c), c.phone)
    if (s) { matchedCustomers.push({ customer: c, sheet: s }); continue }
    const booked = c.stage === 'booking' || c.stage === 'delivered' || c.importedFromExcel || (c.bookingId && extraBookingIds.has(c.bookingId))
    const appOnly = (c.bookingId && appOnlyBookingIds.has(c.bookingId)) || !(cameFromSheet(c) || (c.bookingId && extraBookingIds.has(c.bookingId)))
    if (booked && !appOnly) extraCustomers.push({ customer: c, reason: 'not-in-sheet', note: 'ลูกค้าที่จอง/ส่งมอบแล้ว แต่ไม่มีในไฟล์' })
    else if (booked) appOnlyCustomers.push(c)
    else leads.push(c)
  }
  // ลูกค้าซ้ำ: ตรงกับแถวเดียวกันในไฟล์หลายคน → เก็บคนที่ผูกใบจอง/เก่าสุด ที่เหลือเป็นส่วนเกิน
  const bySheetRow = new Map()
  for (const m of matchedCustomers) (bySheetRow.get(m.sheet) || bySheetRow.set(m.sheet, []).get(m.sheet)).push(m)
  const keptCustomers = []
  for (const [s, list] of bySheetRow) {
    const keep = pickKeeper(list.map(x => x.customer), linked)
    keptCustomers.push({ customer: keep, sheet: s })
    list.filter(x => x.customer !== keep).forEach(x => extraCustomers.push({ customer: x.customer, reason: 'duplicate', note: `ซ้ำกับลูกค้า ${customerFullName(keep) || s.custName}` }))
  }

  // ── ลูกค้าที่ข้อมูลไม่ตรงไฟล์ (ชื่อ / เบอร์ / ส่งมอบแล้ว) ──
  const customerFixes = []
  for (const { customer: c, sheet: s } of keptCustomers) {
    const patch = {}, changes = []
    if (s.custName && normPersonName(s.custName) !== normPersonName(customerFullName(c))) {
      Object.assign(patch, splitFullName(s.custName)); changes.push('name')
    }
    if (normPhone(s.phone) && normPhone(s.phone) !== normPhone(c.phone)) { patch.phone = s.phone; changes.push('phone') }
    if (s.status === 'ส่งมอบแล้ว' && c.stage !== 'delivered') { patch.stage = 'delivered'; changes.push('stage') }
    if (changes.length) customerFixes.push({ customer: c, sheet: s, patch, changes })
  }

  // ── ใบจองที่ตรงไฟล์ แต่ยังไม่มีลูกค้าผูก และหาลูกค้าที่ตรงก็ไม่เจอ → เสนอสร้างลูกค้า ──
  const keptCustomerBySheet = new Map(keptCustomers.map(k => [k.sheet, k.customer]))
  const missingCustomers = []
  const linkOnly = []
  const seenSheet = new Set()
  for (const k of keptBookings) {
    if (k.booking.customerId && custById.has(k.booking.customerId)) continue
    const existing = keptCustomerBySheet.get(k.sheet)
    if (existing) { linkOnly.push({ booking: k.booking, customer: existing }); continue }
    if (seenSheet.has(k.sheet)) continue
    seenSheet.add(k.sheet)
    missingCustomers.push({ booking: k.booking, sheet: k.sheet })
  }

  // ── แถวในไฟล์ที่โปรแกรมยังไม่มีใบจอง (ให้ไปกด "นำเข้าจาก Excel") ──
  const liveNos = new Set(liveBookings.map(b => String(b.bookingNo ?? '').trim()))
  renumberBookings.forEach(r => liveNos.add(r.patch.bookingNo))
  const missingBookings = [...sheetByNo.values()].filter(m => !liveNos.has(m.bookingNo))

  // ใบจอง/ลูกค้าที่ตรงกับไฟล์แต่ยังไม่มีป้าย "เคยอยู่ใน Sheet" — ประทับไว้ตอนซิงก์ ครั้งหน้าถ้าหายจากไฟล์จะลบตามไฟล์ได้
  const stampBookings = keptBookings.map(k => k.booking).filter(b => !cameFromSheet(b))
  const stampCustomers = keptCustomers.map(k => k.customer).filter(c => !cameFromSheet(c))

  return {
    sheetCount: sheet.length,
    appOnlyBookings, appOnlyCustomers, stampBookings, stampCustomers,
    dateFixBookings: createdAtFixes(bookings), dateFixCustomers: createdAtFixes(customers),
    extraBookings, renumberBookings, extraCustomers, leads, customerFixes, missingCustomers, linkOnly, missingBookings,
    keptBookingCount: keptBookings.length, keptCustomerCount: keptCustomers.length,
  }
}

// (v1.0.2787) แอปมีข้อมูลแล้ว แต่ช่องใน Sheet ยังว่าง (เลขถัง/ป้ายขาว/ผลไฟแนนซ์ที่ลงจากเอกสารหรือทีมกรอกในแอป)
// → บอกแถว+ช่อง+ค่า ให้ลงใน Sheet ตามได้ · ไม่รวมช่องคำนวณ เลขบัตร และค่า "N"
const isBlank = v => v == null || v === '' || v === 0
export function planAppFills(sheetRows, bookings) {
  const byNo = new Map()
  for (const b of bookings || []) if (b && !b.deleted && b.bookingNo && !byNo.has(String(b.bookingNo).trim())) byNo.set(String(b.bookingNo).trim(), b)
  const cols = SHEET_FILE_COLUMNS.filter(c => !c.ro && c.t !== 'nid' && c.f !== 'status' && c.f !== 'bookingNo')
  const out = [], seen = new Set()
  for (const raw of sheetRows || []) {
    const m = mapBookingRow(raw), b = m.bookingNo && !seen.has(m.bookingNo) ? byNo.get(m.bookingNo) : null
    if (!b) continue
    seen.add(m.bookingNo)
    const closed = CLOSED_STATUS[0] === b.status || b.status === 'ยกเลิก'
    const cells = cols.filter(c => isBlank(m[c.f]) && !isBlank(b[c.f]) && !(c.t === 'yn' && String(b[c.f]).trim().toUpperCase() !== 'Y') && !(c.f === 'otherReason') && (!closed || /cancel|refund/i.test(c.f)))
      .map(c => ({ h: c.h, v: displayCell(c, b[c.f]) })).filter(x => x.v)
    if (cells.length) out.push({ row: raw.__row, bookingNo: m.bookingNo, custName: b.custName || m.custName, cells })
  }
  return out
}
export function appFillRows(fills) {
  return (fills || []).flatMap(f => f.cells.map(c => ({ 'แถวใน Sheet': f.row, 'เลขใบจอง': f.bookingNo, 'ชื่อลูกค้า': f.custName, 'ช่อง': c.h, 'ค่าที่ต้องใส่': c.v })))
}
export function appFillSummary(fills) {
  const n = {}; for (const f of fills || []) for (const c of f.cells) n[c.h] = (n[c.h] || 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([h, k]) => `${h} ${k}`).join(' · ')
}
