// (v1.0.3408) ระบบฟรีแลนซ์ — คนนอกที่ช่วยหาลูกค้าแล้วได้ค่าตอบแทนต่อคันที่ส่งมอบ
// เก็บในคอลเลกชัน referrers เดิม (kind: 'freelance') เพื่อให้ลิงก์ ?ref=รหัส ของฟอร์มรับลีดใช้ได้ทันที
// และสิทธิ์ฐานข้อมูลเดิมใช้ได้เลย (สร้าง = พนักงาน, จ่ายเงิน/แก้ = การเงินหรือผู้จัดการ)
// อัตราค่าตอบแทน: ร้านตั้งเองต่อคน (rate บาท/คัน) — ยังไม่ตั้ง = ไม่คิดเงินให้ ไม่เดาตัวเลข
import { ymdBangkok } from './format.js'
import { phoneKey } from './phoneKey.js'
import { PUBLIC_ORIGIN, referralUrl } from './publicLinks.js'

// (v1.0.3409) ลิงก์ให้ฟรีแลนซ์เปิดดูผลงานตัวเอง (public/agent.html) — รหัสสุ่มเก็บใน referrers.portalToken
export const agentUrl = token => `${PUBLIC_ORIGIN}/agent.html?t=${encodeURIComponent(token)}`
export const agentInviteText = (fl, token) => `สวัสดีคุณ ${String(fl?.name || '').trim()} 🙏\nลิงก์นี้ไว้ดูลูกค้าที่คุณพามา ขั้นไหนแล้ว และค่าตอบแทนที่ได้ (เก็บไว้ อย่าส่งต่อ)\n${agentUrl(token)}`

export const FREELANCE = 'freelance'
export const isFreelancer = r => !!r && !r.deleted && r.kind === FREELANCE
/** (v1.0.3415) ใบสมัครที่ฟรีแลนซ์สมัครเองผ่านลิงก์ รอร้านอนุมัติ */
export const isPendingJoin = r => isFreelancer(r) && r.status === 'pending'
export const joinUrl = companyId => `${PUBLIC_ORIGIN}/join.html${companyId ? '?c=' + encodeURIComponent(companyId) : ''}`
export const joinInviteText = (shop, url) => `🧑‍💼 รับสมัครฟรีแลนซ์ช่วยหาลูกค้าซื้อรถ${shop ? ' ' + shop : ''}\nแนะนำลูกค้าได้ค่าตอบแทนเมื่อลูกค้ารับรถ ไม่มีค่าสมัคร สมัครได้ที่ลิงก์นี้ ร้านจะติดต่อกลับ\n${url}`
export const joinWelcomeText = fl => `ยินดีต้อนรับคุณ ${String(fl?.name || '').trim()} สู่ทีมฟรีแลนซ์ 🙏\nรหัสของคุณ ${fl?.code || ''}${Number(fl?.rate) > 0 ? `\nค่าตอบแทน ${Math.round(Number(fl.rate)).toLocaleString('th-TH')} บาท ต่อคันที่ลูกค้ารับรถ` : ''}\n\n📤 ลิงก์ส่งให้ลูกค้าฝากชื่อ:\n${referralUrl(fl?.code || '')}\n\n📱 ลิงก์ดูลูกค้าและค่าตอบแทนของคุณ (เก็บไว้ อย่าส่งต่อ):\n${agentUrl(fl?.portalToken || '')}`
/** (v1.0.3417) ลูกค้าเดิมที่ฟรีแลนซ์ส่งชื่อมาซ้ำ รอผู้จัดการตัดสินว่าจะนับให้หรือไม่ */
export const openClaims = (customers = []) => (customers || []).filter(c => c && !c.deleted && c.referralClaimCode && String(c.referralCode || '').toUpperCase() !== String(c.referralClaimCode).toUpperCase())
/** (v1.0.3419) หักภาษี ณ ที่จ่ายตอนจ่ายฟรีแลนซ์ — ยอดที่บันทึกเป็นค่าใช้จ่าย = ก่อนหัก, โอนจริง = หลังหัก */
export function whtSplit(amount, rate = 0) {
  const gross = Math.max(0, Math.round(Number(amount) || 0)), r = Math.max(0, Math.min(100, Number(rate) || 0))
  const tax = Math.round(gross * r / 100)
  return { gross, rate: r, tax, net: gross - tax }
}
export const isCustomerReferrer = r => !!r && !r.deleted && r.kind !== FREELANCE

export function newFreelanceCode(rand = Math.random, taken = []) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const used = new Set((taken || []).map(c => String(c || '').toUpperCase()))
  for (let n = 0; n < 50; n++) {
    let s = 'F'
    for (let i = 0; i < 5; i++) s += chars[Math.floor(rand() * chars.length)]
    if (!used.has(s)) return s
  }
  return 'F' + Date.now().toString(36).toUpperCase().slice(-6)
}

/** อัตราต่อคัน (บาท) ของคนนี้ — 0 = ยังไม่ได้ตั้ง */
export const freelanceRate = r => { const n = Number(r?.rate); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0 }

/**
 * (v1.0.3423) ใบจองจริงยืนยันขั้นของลูกค้าที่มีรหัสผู้แนะนำ — ใบจองจาก Sheet มักไม่ได้ผูกแฟ้มลูกค้า (stage ไม่ขยับ)
 * จับคู่ด้วย customerId หรือเบอร์ 9 ตัวท้าย · ส่งมอบ/ตัดตัวเลขแล้ว > ยังจองอยู่ · ถอนจอง/ยกเลิกไม่นับ
 */
const ph9 = p => String(p || '').replace(/\D/g, '').slice(-9)
const DONE = ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ'], VOID = ['ถอนจอง', 'ยกเลิก']
export function withBookings(customers = [], bookings = [], { all = false } = {}) {
  if (!bookings?.length) return customers || []
  const best = new Map()
  const put = (k, b) => { const o = best.get(k); if (!o || (DONE.includes(b.status) && !DONE.includes(o.status))) best.set(k, b) }
  for (const b of bookings) {
    if (!b || b.deleted || b.rightsOnly || VOID.includes(b.status)) continue
    if (b.customerId) put('id:' + b.customerId, b)
    if (ph9(b.phone).length === 9) put('ph:' + ph9(b.phone), b)
  }
  return (customers || []).map(c => {
    if (!c || (!all && !String(c.referralCode || '').trim()) || c.stage === 'delivered' || c.deleted) return c
    const b = [best.get('id:' + c.id), ph9(c.phone).length === 9 ? best.get('ph:' + ph9(c.phone)) : null].filter(Boolean).sort((x, y) => DONE.includes(y.status) - DONE.includes(x.status))[0]
    if (!b) return c
    if (DONE.includes(b.status)) return { ...c, stage: 'delivered', isLost: false, deliveredAt: c.deliveredAt || b.cutDate || b.actualDeliveryDate || '', viaBooking: b.bookingNo || b.id || true }
    return c.stage === 'booking' ? c : { ...c, stage: 'booking', isLost: false, viaBooking: b.bookingNo || b.id || true }
  })
}

const codeOf = c => String(c?.referralCode || '').trim().toUpperCase()
const doneDate = c => ymdBangkok(c?.deliveredAt || (c?.stage === 'delivered' ? c?.stageChangedAt || c?.updatedAt : '') || '')

/** ลูกค้าที่ฟรีแลนซ์คนนี้พามา (รหัสตรง) เรียงใหม่สุดก่อน */
export function leadsOf(fl, customers = []) {
  const k = String(fl?.code || '').trim().toUpperCase()
  if (!k) return []
  return (customers || []).filter(c => c && !c.deleted && codeOf(c) === k)
    .sort((a, b) => String(ymdBangkok(b.createdAt) || '').localeCompare(String(ymdBangkok(a.createdAt) || '')))
}

export const LEAD_STEP = c => c?.stage === 'delivered' ? { k: 'sold', label: '🚗 ส่งมอบแล้ว', tone: 'success' }
  : c?.stage === 'booking' ? { k: 'booked', label: '📝 จองแล้ว', tone: 'primary' }
  : c?.isLost || c?.stage === 'lost' ? { k: 'lost', label: '✗ ไม่ซื้อ', tone: 'danger' }
  : { k: 'open', label: '⏳ กำลังคุย', tone: 'warning' }

/**
 * ตัวเลขของฟรีแลนซ์หนึ่งคน
 * month = 'YYYY-MM' → ตัวเลขเดือนนั้น (ลีดเข้าเดือนนั้น / ส่งมอบเดือนนั้น) · ค่าตอบแทนสะสมคิดจากที่ส่งมอบทั้งหมด
 */
export function freelanceStats(fl, customers = [], month = '') {
  const rows = leadsOf(fl, customers)
  const rate = freelanceRate(fl)
  const inMonth = d => !month || String(d || '').startsWith(month)
  const sold = rows.filter(c => c.stage === 'delivered')
  const earned = Math.max(Number(fl?.commission) || 0, sold.length * rate)
  const paid = Number(fl?.paid) || 0
  return {
    leads: rows.length,
    leadsMonth: rows.filter(c => inMonth(ymdBangkok(c.createdAt))).length,
    open: rows.filter(c => LEAD_STEP(c).k === 'open').length,
    booked: rows.filter(c => c.stage === 'booking' || c.stage === 'delivered').length,
    sold: sold.length,
    soldMonth: sold.filter(c => inMonth(doneDate(c))).length,
    rate, earned, paid, owed: Math.max(0, earned - paid),
    noRate: !rate && sold.length > 0,
    closeRate: rows.length ? Math.round(sold.length / rows.length * 100) : 0,
  }
}

/** ภาพรวมทีมฟรีแลนซ์ — เรียงคนขายได้มากก่อน */
export function freelanceBoard(freelancers = [], customers = [], month = '') {
  const rows = (freelancers || []).filter(f => isFreelancer(f) && f.status !== 'pending' && f.status !== 'rejected').map(fl => ({ fl, st: freelanceStats(fl, customers, month) }))
    .sort((a, b) => b.st.soldMonth - a.st.soldMonth || b.st.sold - a.st.sold || b.st.leads - a.st.leads || String(a.fl.name || '').localeCompare(String(b.fl.name || ''), 'th'))
  const sum = k => rows.reduce((s, r) => s + (r.st[k] || 0), 0)
  return {
    rows,
    active: rows.filter(r => r.fl.status !== 'paused').length,
    leadsMonth: sum('leadsMonth'), soldMonth: sum('soldMonth'), sold: sum('sold'), owed: sum('owed'), open: sum('open'),
    noRate: rows.filter(r => r.st.noRate).length,
  }
}

/** ลูกค้าคนนี้มาจากฟรีแลนซ์คนไหน (รหัส) — null = ไม่ใช่ */
export function freelancerOf(customer, freelancers = []) {
  const k = codeOf(customer)
  return k ? (freelancers || []).find(f => isFreelancer(f) && String(f.code || '').toUpperCase() === k) || null : null
}

/** หาลูกค้าจากชื่อหรือเบอร์ (ไว้ผูกกับฟรีแลนซ์) — สูงสุด 8 คน */
export function findCustomersFor(q, customers = []) {
  const s = String(q || '').trim().toLowerCase()
  if (s.length < 2) return []
  const digits = s.replace(/\D/g, '')
  return (customers || []).filter(c => {
    if (!c || c.deleted) return false
    if (digits.length >= 4 && phoneKey(c.phone).includes(digits)) return true
    return `${c.firstName || ''} ${c.lastName || ''} ${c.nickname || ''}`.toLowerCase().includes(s)
  }).slice(0, 8)
}

/** บัญชีธนาคารแบบปิดบางส่วน (คนที่ไม่ใช่การเงินเห็นแค่ 4 ตัวท้าย) */
export const maskAccount = v => { const d = String(v || '').replace(/\D/g, ''); return d.length > 4 ? 'xxx-' + d.slice(-4) : d }

/** ข้อความชวนแชร์ให้ฟรีแลนซ์ส่งต่อ (ลิงก์ฟอร์มของเขา) */
export function freelanceShareText(fl, url, shop = '') {
  return [`🚗 สนใจรถ${shop ? ' ' + shop : ''} ฝากชื่อ-เบอร์ไว้ได้เลย เซลส์จะโทรกลับพร้อมโปรล่าสุด`, url].filter(Boolean).join('\n')
}

/** สลิปจ่ายเงิน: ประวัติ payHistory [{ at, amount, by, note }] เรียงใหม่สุดก่อน */
export const payHistoryOf = fl => (Array.isArray(fl?.payHistory) ? fl.payHistory : []).filter(p => Number(p?.amount) > 0)
  .slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))

/** ตรวจยอดที่จะจ่าย: ต้องมากกว่า 0 และไม่เกินยอดค้าง */
export function payError(amount, owed) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return 'ใส่ยอดที่จ่ายเป็นตัวเลขมากกว่า 0'
  if (n > owed) return `ยอดค้างจ่ายมีแค่ ${owed.toLocaleString('th-TH')} บาท`
  return ''
}

/**
 * (v1.0.3414) เงินที่จ่ายฟรีแลนซ์ (payHistory) → แถวรูปเดียวกับค่าแนะนำพาร์ทเนอร์ที่จ่ายแล้ว (partner_commissions)
 * ให้ขึ้นเป็นค่าใช้จ่าย "ค่าแนะนำ" ในกำไรขาดทุน สมุดเงิน และจุดคุ้มทุน โดยไม่ต้องแก้สูตรเดิม (dealValue × rate% = ยอดจ่าย)
 */
export function referrerPayRows(referrers = []) {
  return (referrers || []).filter(r => r && !r.deleted).flatMap(r => payHistoryOf(r).map((p, i) => ({
    id: `ref-${r.id || r.code}-${i}`, status: 'paid', paidAt: p.at, date: String(p.at || '').slice(0, 10), dealValue: Math.round(Number(p.amount) || 0), rate: 100,
    partner: `${r.kind === FREELANCE ? 'ฟรีแลนซ์' : 'ผู้แนะนำ'} ${String(r.name || r.code || '').trim()}`.trim(), fromReferrer: true,
  })))
}

/** (v1.0.3426) ข้อความโปรส่งทีมฟรีแลนซ์ — ใช้ข้อความโปรแบบที่บอกลูกค้าได้ (customerPromoText: ไม่มีมาร์จิ้น/ค่าคอม/งบเซลส์) */
export function freelancePromoText(customerText = '') {
  const body = String(customerText || '').split('\n').filter(l => l && !/^สวัสดี|^สนใจดูรถ/.test(l))
  if (!body.length) return ''
  return ['📣 อัปเดตโปรสำหรับทีมฟรีแลนซ์ ส่งต่อให้ลูกค้าได้เลย', ...body, '', 'ลูกค้าสนใจ ให้กรอกชื่อ-เบอร์ผ่านลิงก์ของคุณ ร้านจะโทรกลับและนับลูกค้าให้คุณ'].join('\n')
}
