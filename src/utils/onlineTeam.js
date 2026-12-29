// (v1.0.3410) ทีมขายออนไลน์ — ลีดจากเพจ/LINE/TikTok/IG/เว็บ/Google ใครดูแล ติดต่อเร็วแค่ไหน ปิดได้กี่คัน
// สมาชิกทีม = เซลส์ที่ตั้งช่องทางเป็น "ออนไลน์" (master_data.salesStaffChannel) · ฟังก์ชันล้วน เทสได้
import { toDate, ymdBangkok } from './format.js'
import { normSource, sourceName } from './sourcePerformance.js'
// เหมือน normName ใน core/hierarchy.js (คัดมาไว้ที่นี่ให้ใช้ใน worker ได้โดยไม่ต้องโหลด firebase)
const NAME_PREFIX = /^(นางสาว|นาง|นาย|น\.ส\.|ด\.ช\.|ด\.ญ\.|คุณ|mrs\.?|mr\.?|ms\.?|miss)\s*/i
export const normName = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(NAME_PREFIX, '').trim()

export const ONLINE_SOURCES = ['facebook', 'line', 'tiktok', 'instagram', 'website', 'google', 'email']
export const isOnlineLead = c => !!c && (ONLINE_SOURCES.includes(normSource(c.source)) || !!c.sourceAccountId || !!c.fbAdName || ['facebook', 'tiktok', 'instagram', 'google', 'line'].includes(normSource(c.utmSource)))
const alive = c => c && !c.deleted
const isOpen = c => alive(c) && c.stage !== 'delivered' && c.stage !== 'lost' && !c.isLost
const owner = c => normName(c?.assignedTo || '')
const createdMs = c => toDate(c?.createdAt)?.getTime() || 0
const firstMs = c => toDate(c?.firstContactAt)?.getTime() || 0

/** ลีดออนไลน์ที่ยังไม่มีคนดูแล (ยังเปิดอยู่) เก่าสุดก่อน */
export const unassignedOnline = (customers = []) => (customers || []).filter(c => isOpen(c) && isOnlineLead(c) && !owner(c)).sort((a, b) => createdMs(a) - createdMs(b))

/** ภาระงานตอนนี้ = ลีดที่ยังเปิดอยู่ของแต่ละคน */
export function loadOf(team = [], customers = []) {
  const m = new Map(team.map(n => [normName(n), 0]))
  for (const c of customers || []) { const k = owner(c); if (m.has(k) && isOpen(c)) m.set(k, m.get(k) + 1) }
  return m
}

/**
 * แจกวนคิว: แต่ละลีดไปหาคนที่งานค้างน้อยสุดตอนนั้น (เท่ากัน → ตามลำดับรายชื่อ) — คืน [{ c, to }]
 * team = ชื่อเต็มตามที่ใช้ใน assignedTo
 */
export function planDistribute(leads = [], team = [], customers = []) {
  const names = [...new Set((team || []).map(n => String(n || '').trim()).filter(Boolean))]
  if (!names.length) return []
  const load = loadOf(names, customers)
  return (leads || []).map(c => {
    const to = names.reduce((best, n) => (load.get(normName(n)) < load.get(normName(best)) ? n : best), names[0])
    load.set(normName(to), load.get(normName(to)) + 1)
    return { c, to }
  })
}

/** ลีดออนไลน์ที่มีคนดูแลแล้วแต่ยังไม่ได้ติดต่อครั้งแรก (ภายใน days วัน) เก่าสุดก่อน — mins = รอมากี่นาที */
export function waitingFirstContact(customers = [], team = [], now = Date.now(), days = 7) {
  const set = new Set((team || []).map(normName))
  return (customers || []).filter(c => isOpen(c) && isOnlineLead(c) && owner(c) && (!set.size || set.has(owner(c))) && !firstMs(c) && !c.lastContactAt && createdMs(c) && now - createdMs(c) < days * 864e5)
    .map(c => ({ c, mins: Math.max(0, Math.round((now - createdMs(c)) / 60000)) }))
    .sort((a, b) => b.mins - a.mins)
}

/** "15 นาที" / "3 ชม." / "2 วัน" */
export const waitText = mins => mins < 60 ? `${mins} นาที` : mins < 1440 ? `${Math.floor(mins / 60)} ชม.` : `${Math.floor(mins / 1440)} วัน`

/**
 * ผลงานรายคนของลีดออนไลน์ที่เข้าในเดือน month ('YYYY-MM')
 * fast = ติดต่อครั้งแรกภายใน 1 ชม. · avgMins = เวลาเฉลี่ยถึงติดต่อครั้งแรก (เฉพาะที่ติดต่อแล้ว)
 */
// (v1.0.3420) นัดเข้าโชว์รูมของลีด — จับคู่ด้วยรหัสลูกค้า หรือเบอร์ 9 ตัวท้าย · มาจริง = arrived/done
const ph9 = p => String(p || '').replace(/\D/g, '').slice(-9)
function apptIndex(appts = []) {
  const by = new Map()
  for (const a of appts || []) {
    if (!a || a.deleted || a.status === 'cancelled') continue
    const came = a.status === 'arrived' || a.status === 'done'
    for (const k of [a.customerId ? 'id:' + a.customerId : '', ph9(a.phone).length === 9 ? 'ph:' + ph9(a.phone) : ''].filter(Boolean)) by.set(k, (by.get(k) || false) || came)
  }
  return c => { const ks = ['id:' + c.id, ph9(c.phone).length === 9 ? 'ph:' + ph9(c.phone) : ''].filter(k => k && by.has(k)); return ks.length ? { came: ks.some(k => by.get(k)) } : null }
}

export function memberStats(team = [], customers = [], month = '', now = Date.now(), { appts = null } = {}) {
  const apptOf = appts ? apptIndex(appts) : () => null
  const rows = new Map((team || []).map(n => [normName(n), { name: String(n).trim(), leads: 0, contacted: 0, fast: 0, none: 0, sumMins: 0, booked: 0, sold: 0, appt: 0, came: 0 }]))
  for (const c of customers || []) {
    if (!alive(c) || !isOnlineLead(c)) continue
    if (month && !String(ymdBangkok(c.createdAt) || '').startsWith(month)) continue
    const r = rows.get(owner(c))
    if (!r) continue
    r.leads++
    const f = firstMs(c), cr = createdMs(c)
    if (f && cr) { r.contacted++; const m = Math.max(0, (f - cr) / 60000); r.sumMins += m; if (m <= 60) r.fast++ }
    else if (cr && now - cr > 3600e3) r.none++
    if (c.stage === 'booking' || c.stage === 'delivered') r.booked++
    if (c.stage === 'delivered') r.sold++
    const ap = apptOf(c)
    if (ap) { r.appt++; if (ap.came) r.came++ }
  }
  return [...rows.values()].map(r => ({ ...r, avgMins: r.contacted ? Math.round(r.sumMins / r.contacted) : null, fastRate: r.leads ? Math.round(r.fast / r.leads * 100) : 0, closeRate: r.leads ? Math.round(r.booked / r.leads * 100) : 0 }))
    .sort((a, b) => b.booked - a.booked || b.leads - a.leads || a.name.localeCompare(b.name, 'th'))
}

/** ลีดออนไลน์เดือนนี้แยกช่องทาง: { key, name, leads, booked, sold } */
export function bySource(customers = [], month = '') {
  const m = {}
  for (const c of customers || []) {
    if (!alive(c) || !isOnlineLead(c)) continue
    if (month && !String(ymdBangkok(c.createdAt) || '').startsWith(month)) continue
    const k = ONLINE_SOURCES.includes(normSource(c.source)) ? normSource(c.source) : ONLINE_SOURCES.includes(normSource(c.utmSource)) ? normSource(c.utmSource) : 'other'
    const r = (m[k] ||= { key: k, name: k === 'other' ? 'ออนไลน์อื่นๆ' : sourceName(k), leads: 0, booked: 0, sold: 0 })
    r.leads++
    if (c.stage === 'booking' || c.stage === 'delivered') r.booked++
    if (c.stage === 'delivered') r.sold++
  }
  return Object.values(m).sort((a, b) => b.leads - a.leads)
}

/** สมาชิกทีมออนไลน์จากรายชื่อเซลส์ + ช่องทางของแต่ละคน */
export const onlineMembers = (staffNames = [], channelOf = () => 'showroom') => (staffNames || []).filter(n => channelOf(n) === 'online')

/** สรุปสั้นๆ (LAMI / LINE / รายงานเช้า) */
export function onlineSummary(customers = [], team = [], month = '', now = Date.now()) {
  const st = memberStats(team, customers, month, now)
  const leads = (customers || []).filter(c => alive(c) && isOnlineLead(c) && (!month || String(ymdBangkok(c.createdAt) || '').startsWith(month)))
  return {
    leads: leads.length, booked: leads.filter(c => c.stage === 'booking' || c.stage === 'delivered').length, sold: leads.filter(c => c.stage === 'delivered').length,
    unassigned: unassignedOnline(customers).length, waiting: waitingFirstContact(customers, team, now).length, members: st,
  }
}

/** (v1.0.3413) บรรทัดรายงาน 18:00: ลีดออนไลน์วันนี้ + ลูกค้าจากฟรีแลนซ์วันนี้ ('' = ไม่มีอะไรบอก) */
export function onlineDayLines(customers = [], team = [], today = '', now = Date.now(), freelanceCodes = []) {
  const todayRows = (customers || []).filter(c => alive(c) && ymdBangkok(c.createdAt) === today)
  const on = todayRows.filter(isOnlineLead)
  const out = []
  if (on.length) {
    const owned = on.filter(c => owner(c)).length, called = on.filter(c => firstMs(c)).length
    const fast = on.filter(c => firstMs(c) && createdMs(c) && firstMs(c) - createdMs(c) <= 3600e3).length
    const wait = waitingFirstContact(customers, team, now, 1).filter(w => ymdBangkok(w.c.createdAt) === today)
    out.push(`  • 💻 ลีดออนไลน์วันนี้ ${on.length} ราย · มีคนดูแล ${owned} · โทรแล้ว ${called}${called ? ` (ใน 1 ชม. ${fast})` : ''}${owned < on.length ? ` · ⚠️ ยังไม่มีคนดูแล ${on.length - owned}` : ''}`)
    if (wait.length) out.push(`    ⏰ ยังไม่โทร: ${wait.slice(0, 5).map(w => `${String(w.c.firstName || 'ลูกค้า').trim()} (${String(w.c.assignedTo || '').trim()})`).join(', ')}${wait.length > 5 ? ' …' : ''}`)
  }
  const codes = new Set((freelanceCodes || []).map(c => String(c || '').toUpperCase()).filter(Boolean))
  const fl = codes.size ? todayRows.filter(c => codes.has(String(c.referralCode || '').toUpperCase())) : []
  if (fl.length) out.push(`  • 🧑‍💼 ลูกค้าจากฟรีแลนซ์วันนี้ ${fl.length} ราย`)
  return out
}

/** (v1.0.3422) แชตลูกค้าที่รอคนตอบ (social_threads) — รวม ยังไม่มีคนดูแล และแยกตามผู้ดูแล */
export function chatWaiting(threads = [], now = Date.now(), maxDays = 3) {
  // แชตที่ค้างเกิน maxDays วัน ไม่นับ (ลูกค้าเลิกคุยไปแล้ว — ไปตามในรายชื่อลูกค้าแทน)
  const list = (threads || []).filter(t => t && !t.deleted && (t.lastDirection === 'in' || t.needsHuman) && now - (toDate(t.lastAt)?.getTime() || 0) <= maxDays * 864e5)
    .map(t => ({ id: t.id, name: t.name || 'ลูกค้า', owner: String(t.owner || '').trim(), human: !!t.needsHuman, mins: Math.max(0, Math.round((now - (toDate(t.lastAt)?.getTime() || now)) / 60000)) }))
    .sort((a, b) => b.mins - a.mins)
  const byOwner = new Map()
  for (const t of list) if (t.owner) byOwner.set(normName(t.owner), (byOwner.get(normName(t.owner)) || 0) + 1)
  return { list, total: list.length, unowned: list.filter(t => !t.owner).length, byOwner, countOf: n => byOwner.get(normName(n)) || 0, oldest: list[0]?.mins ?? null }
}
