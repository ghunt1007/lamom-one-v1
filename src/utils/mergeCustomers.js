// (v1.0.2811) รวมลูกค้าซ้ำ — เดิมย้ายแค่ใบจอง: นัดโทร ใบเสนอ ทดลองขับ ใบยื่นไฟแนนซ์ บันทึก ฯลฯ ค้างอยู่กับเรคคอร์ดที่ถูกลบ
// หาจากหน้าลูกค้าไม่เจออีก · รวม 3 เรคคอร์ดขึ้นไปหมายเหตุหายเหลือของคนสุดท้าย · ย้ายไม่สำเร็จก็ยังลบ
import { listDocs, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { unlostPatch } from './reviveCustomer.js'
import { loosePhones } from './looseRead.js'

// ต้องย้ายครบก่อนจึงลบเรคคอร์ดซ้ำได้
export const MERGE_CORE = ['bookings', 'followups', 'quotations', 'test_drives', 'finance_applications', 'trade_ins', 'appointments', 'customer_notes']
// ย้ายเท่าที่บัญชีนี้มีสิทธิ์
export const MERGE_EXTRA = ['comm_logs', 'csat', 'walk_ins', 'form_responses', 'insurance_renewals', 'service_reminders', 'job_cards', 'vehicle_inspections', 'ev_diagnostic_scans', 'winback_targets', 'price_negotiations', 'event_visitors', 'action_plans', 'work_notes', 'customer_feedback', 'complaints']

const SKIP = new Set(['id', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'deleted', 'deletedAt', 'companyId', 'stage', 'stageChangedAt', 'bookingId', 'isLost', 'lostReason', 'lostAt', 'prevLostReason', 'revivedAt', 'importedFromExcel', 'sheetSeenAt', 'notes', 'tags', 'phone', 'mergedInto', 'mergedFrom', 'shareToken', 'shareAt'])
const blank = v => v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
const isMap = v => v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
const ORDER = ['lead', 'pp', 'booking', 'delivered']
const tel = p => loosePhones(p).phone

/** ค่าที่ต้องเขียนลงลูกค้าที่เก็บไว้ (ของเดิมไม่ถูกทับ เติมเฉพาะที่ว่าง) */
export function mergePatch(winner = {}, losers = [], now = new Date().toISOString()) {
  const acc = { ...winner }
  const notes = [winner.notes], tags = [...(winner.tags || [])], phones = []
  for (const l of losers) {
    for (const [k, v] of Object.entries(l || {})) {
      if (SKIP.has(k) || blank(v)) continue
      if (blank(acc[k]) || (acc[k] === false && v === true && /^vip$|opt_?out|noMarketing/i.test(k))) acc[k] = v
      else if (isMap(acc[k]) && isMap(v)) acc[k] = { ...v, ...acc[k] }
    }
    if (l.phone) { if (!acc.phone) acc.phone = l.phone; else if (tel(l.phone) !== tel(acc.phone) && !phones.includes(tel(l.phone))) phones.push(tel(l.phone)) }
    tags.push(...(l.tags || []))
    notes.push(l.notes)
  }
  // (v1.0.3311) ความยินยอมรับข่าว: ใช้คำบอกล่าสุดของลูกค้า · ไม่รู้วันที่ให้ถือว่าไม่รับไว้ก่อน (เดิมคำขอไม่รับของรายการซ้ำหายไป)
  const say = [winner, ...losers].filter(c => ['yes', 'no'].includes(c?.marketingConsent)).sort((a, b) => String(b.marketingConsentAt || '9').localeCompare(String(a.marketingConsentAt || '9')) || (a.marketingConsent === 'no' ? -1 : 1))
  const last = say.find(c => !c.marketingConsentAt && c.marketingConsent === 'no') || say.find(c => c.marketingConsentAt) || say[0]
  if (last) for (const k of ['marketingConsent', 'marketingConsentAt', 'marketingConsentBy']) if (last[k] != null) acc[k] = last[k]
  if (phones.length) notes.push(`เบอร์สำรอง ${phones.join(', ')}`)
  acc.notes = [...new Set(notes.flatMap(n => String(n || '').split(' | ')).map(n => n.trim()).filter(Boolean))].join(' | ')
  acc.tags = [...new Set(tags)]
  // ดีลที่ยังเดินอยู่ชนะดีลที่เสีย · จองกับส่งมอบแล้วทั้งคู่ = เอาอันที่เปลี่ยนล่าสุด (ลูกค้าซื้อคันที่สอง)
  const live = [winner, ...losers].filter(c => c && !c.isLost)
  if (live.length) {
    const rank = c => Math.max(0, ORDER.indexOf(c.stage)), at = c => String(c.stageChangedAt || c.createdAt || '')
    const best = live.reduce((a, b) => (rank(a) >= 2 && rank(b) >= 2 ? at(b) > at(a) : rank(b) > rank(a)) ? b : a)
    if (best !== winner) {
      if (best.stage) acc.stage = best.stage
      if (best.stageChangedAt) acc.stageChangedAt = best.stageChangedAt
    }
    acc.bookingId = best.bookingId || winner.bookingId || losers.find(l => l.bookingId)?.bookingId || null
    if (winner.isLost) Object.assign(acc, unlostPatch(winner, now))
  } else if (!winner.bookingId) acc.bookingId = losers.find(l => l.bookingId)?.bookingId || null
  acc.mergedFrom = [...new Set([...(winner.mergedFrom || []), ...losers.flatMap(l => [l.id, ...(l.mergedFrom || [])])].filter(Boolean))]
  const patch = {}
  for (const [k, v] of Object.entries(acc)) if (k !== 'id' && v !== undefined && JSON.stringify(v) !== JSON.stringify(winner[k]) && !(blank(v) && blank(winner[k]))) patch[k] = v
  return patch
}

async function moveLinks(col, field, from, to) {
  let moved = 0
  const rows = await listDocs(col, [[field, '==', from], ...companyScopeFilters()], 'createdAt', 'desc', 1000)
  for (const d of rows) {
    const cur = field.split('.').reduce((o, k) => o?.[k], d)
    if (cur !== from) continue
    await updateDocData(col, d.id, { [field]: to, ...(col === 'bookings' ? { __fromSheet: true } : {}) })
    moved++
  }
  return moved
}

/** รวมจริง → { moved, removed: [id], kept: [{ id, cols }] } · kept = ย้ายงานหลักไม่ครบ จึงยังไม่ลบ (กดรวมซ้ำได้) */
export async function mergeCustomerRecords(winner, losers) {
  const patch = mergePatch(winner, losers)
  if (Object.keys(patch).length) await updateDocData('customers', winner.id, patch)
  const out = { moved: 0, removed: [], kept: [], patch }
  for (const l of losers) {
    const failed = []
    for (const col of MERGE_CORE) { try { out.moved += await moveLinks(col, 'customerId', l.id, winner.id) } catch { failed.push(col) } }
    for (const col of MERGE_EXTRA) { try { out.moved += await moveLinks(col, 'customerId', l.id, winner.id) } catch { /* ไม่มีสิทธิ์/ไม่มีข้อมูล — ไม่ขวางการรวม */ } }
    try { out.moved += await moveLinks('ai_documents', 'savedTo.customerId', l.id, winner.id) } catch { /* เหมือนกัน */ }
    if (failed.length) { out.kept.push({ id: l.id, cols: failed }); continue }
    await updateDocData('customers', l.id, { deleted: true, deletedAt: new Date().toISOString(), mergedInto: winner.id })
    out.removed.push(l.id)
  }
  return out
}
