// (v1.0.3409) หน้าดูผลงานของฟรีแลนซ์ — GET /agent/view?t=รหัส (public/agent.html เรียก)
// ไม่ต้องล็อกอิน: รหัสสุ่ม 22 ตัวในลิงก์คือกุญแจ (referrers.portalToken)
// ส่งออกเฉพาะ: ชื่อเล่นลูกค้า (ชื่อต้น + อักษรแรกนามสกุล) รุ่น ขั้น วันที่ ยอดเงินของตัวเอง — ไม่มีเบอร์/ที่อยู่/โน้ตภายใน
// deps: findAgent(t) → referrer|null, customersOf(code) → rows, shop() → { name, phone }, now (ms)
import { validShareToken } from '../src/utils/quoteShare.js'
import { freelanceStats, leadsOf, LEAD_STEP, payHistoryOf, withBookings } from '../src/utils/freelance.js'
import { referralUrl } from '../src/utils/publicLinks.js'
import { rateOk } from './quoteShare.js'
import { ymdBangkok } from '../src/utils/format.js'

const shortName = c => {
  const f = String(c?.firstName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || 'ลูกค้า'
  const l = String(c?.lastName || '').trim()
  return (f + (l ? ' ' + [...l][0] + '.' : '')).slice(0, 40)
}

export function publicAgent(fl, customers = [], { today = '', shop = {} } = {}) {
  const st = freelanceStats(fl, customers, String(today || '').slice(0, 7))
  return {
    name: String(fl.name || '').slice(0, 60), code: String(fl.code || ''), paused: fl.status === 'paused',
    link: referralUrl(fl.code),
    stats: { leads: st.leads, open: st.open, booked: st.booked, sold: st.sold, leadsMonth: st.leadsMonth, soldMonth: st.soldMonth },
    money: { rate: st.rate, earned: st.earned, paid: st.paid, owed: st.owed },
    pays: payHistoryOf(fl).slice(0, 12).map(p => ({ date: ymdBangkok(p.at), amount: Math.round(Number(p.amount) || 0), ...(Number(p.wht) > 0 ? { wht: Math.round(Number(p.wht)) } : {}) })),
    leads: leadsOf(fl, customers).slice(0, 60).map(c => { const s = LEAD_STEP(c); return { name: shortName(c), model: String(c.interestedModel || '').slice(0, 40), step: s.k, label: s.label, date: ymdBangkok(c.createdAt) } }),
    shop: { name: String(shop?.name || '').slice(0, 80), tel: String(shop?.phone || '').slice(0, 20) },
  }
}

export async function handleAgentView(url, deps = {}, ip = '') {
  const t = url.searchParams.get('t') || ''
  const nowMs = deps.now || Date.now()
  if (!validShareToken(t)) return { status: 404, body: { ok: false, error: 'ลิงก์ไม่ถูกต้อง' } }
  if (!rateOk('ag:' + ip, nowMs)) return { status: 429, body: { ok: false, error: 'เปิดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const fl = await deps.findAgent(t).catch(() => null)
  const shop = await (deps.shop ? deps.shop().catch(() => ({})) : {})
  if (!fl || fl.portalToken !== t || fl.deleted || fl.kind !== 'freelance' || fl.status === 'pending' || fl.status === 'rejected') return { status: 404, body: { ok: false, error: 'ไม่พบข้อมูล หรือลิงก์ถูกเปลี่ยนแล้ว — ขอลิงก์ใหม่จากร้าน', ...(shop?.phone ? { tel: shop.phone } : {}) } }
  let rows = await (deps.customersOf ? deps.customersOf(fl.code).catch(() => []) : [])
  // (v1.0.3423) ใบจองจริงยืนยันขั้น (ใบจองจาก Sheet มักไม่ได้ผูกแฟ้มลูกค้า)
  if (rows?.length && deps.bookingsFor) rows = withBookings(rows, await deps.bookingsFor(rows).catch(() => []))
  const a = publicAgent(fl, rows || [], { today: deps.today || '', shop })
  // (v1.0.3427) โปรตอนนี้ (ข้อความแบบที่บอกลูกค้าได้ — ไม่มีงบเซลส์/ค่าคอม) · รหัสที่พักไว้ไม่ต้องเห็น
  if (!a.paused && deps.promos) { const p = await deps.promos().catch(() => ''); if (p) a.promo = String(p).slice(0, 1500) }
  return { status: 200, body: { ok: true, a } }
}
