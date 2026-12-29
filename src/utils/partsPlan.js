// (v1.0.3311) คลังอะไหล่ฉลาดขึ้น: รู้ว่าใช้เดือนละเท่าไหร่ พออีกกี่วัน กำลังสั่งอยู่เท่าไหร่ แล้วบอกว่าควรสั่งกี่ชิ้น
import { partsAnalysis, matchPart } from './partsFlow.js'
const num = v => Number(v) || 0
export const SOON_DAYS = 14, COVER_DAYS = 60
const RANK = { out: 0, low: 1, soon: 2, ok: 3 }

/** ของที่สั่งแล้วยังไม่มา ต่ออะไหล่หนึ่งตัว */
export function onOrder(orders = [], stock = []) {
  const m = new Map()
  for (const o of orders) {
    if (!o || o.deleted || !['pending', 'approved', 'ordered', 'partial'].includes(o.status)) continue
    for (const it of o.items || []) { const p = matchPart(it, stock), left = num(it.qty) - num(it.received); if (p && left > 0) m.set(p.id, (m.get(p.id) || 0) + left) }
  }
  return m
}
/** jobs ใช้ย้อนหลัง 90 วัน · days = พออีกกี่วัน (ไม่เคยใช้ = null ไม่เดา) · order = ควรสั่งกี่ชิ้น (หักของที่สั่งแล้ว) */
export function partsPlan(stock = [], jobs = [], orders = [], today = '') {
  const use = new Map(partsAnalysis(stock, jobs, { today }).map(r => [r.id, r])), coming = onOrder(orders, stock)
  return stock.filter(p => p && !p.deleted).map(p => {
    const u = use.get(p.id) || { used: 0 }, qty = num(p.qty), min = num(p.minQty), perDay = u.used / 90, days = perDay > 0 ? Math.floor(Math.max(0, qty) / perDay) : null, inc = coming.get(p.id) || 0
    const st = qty <= 0 ? 'out' : qty <= min ? 'low' : days != null && days <= SOON_DAYS ? 'soon' : 'ok'
    const want = Math.max(min + 1, Math.ceil(perDay * COVER_DAYS))
    return { ...p, qty, min, used: u.used, month: Math.round(u.used / 3 * 10) / 10, days, coming: inc, lastUsed: u.lastUsed || '', st, order: st === 'ok' ? 0 : Math.max(0, want - Math.max(0, qty) - inc) }
  }).sort((a, b) => RANK[a.st] - RANK[b.st] || String(a.name || '').localeCompare(String(b.name || ''), 'th'))
}
/** ประวัติปรับยอด เก็บล่าสุด 30 ครั้ง */
export const stockLog = (p, e) => [e, ...(p.log || [])].slice(0, 30)
