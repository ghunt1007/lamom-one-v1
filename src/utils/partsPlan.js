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
    const u = use.get(p.id) || { used: 0 }, qty = num(p.qty), min = num(p.minQty), miss = lostSales(p, today), perDay = (u.used + miss.qty) / 90, days = perDay > 0 ? Math.floor(Math.max(0, qty) / perDay) : null, inc = coming.get(p.id) || 0
    const st = qty <= 0 ? 'out' : qty <= min ? 'low' : days != null && days <= SOON_DAYS ? 'soon' : 'ok'
    const want = Math.max(min + 1, Math.ceil(perDay * COVER_DAYS))
    return { ...p, qty, min, used: u.used, month: Math.round(u.used / 3 * 10) / 10, days, coming: inc, lost: miss, lastUsed: u.lastUsed || '', st, order: st === 'ok' ? 0 : Math.max(0, want - Math.max(0, qty) - inc) }
  }).sort((a, b) => RANK[a.st] - RANK[b.st] || String(a.name || '').localeCompare(String(b.name || ''), 'th'))
}
/** (v1.0.3352) ลูกค้าถามหาแต่ของไม่มี ใน 90 วัน (lost sales) นับเป็นความต้องการจริงด้วย ไม่งั้นของที่หมดบ่อยจะดูเหมือนขายไม่ได้ */
export function lostSales(p, today = '') {
  const from = today ? Date.parse(today) - 90 * 864e5 : 0, l = (p?.asks || []).filter(a => Date.parse(a?.at) >= from)
  return { times: l.length, qty: l.reduce((a, x) => a + (num(x.qty) || 1), 0) }
}
/** ประวัติปรับยอด เก็บล่าสุด 30 ครั้ง */
export const stockLog = (p, e) => [e, ...(p.log || [])].slice(0, 30)

// (v1.0.3331) นับสต็อกทีละน้อย (cycle count): ตัวที่เงินหมุนมากนับบ่อย แทนการปิดร้านนับทั้งคลัง
// A = มูลค่าที่ใช้ 90 วันรวมกัน 80% แรก นับทุก 30 วัน · B = ถึง 95% ทุก 60 วัน · C = ที่เหลือที่ยังมีของ ทุก 180 วัน
export const COUNT_WHY = 'นับสต็อกจริง'
const EVERY = { A: 30, B: 60, C: 180 }
const iso = v => typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v || '')
export const lastCount = p => (p.log || []).filter(l => l?.why === COUNT_WHY).map(l => iso(l.at)).sort().pop() || ''
/** rows จาก partsPlan → [{ ...p, abc, counted, over }] ที่ถึงรอบนับแล้ว ตัวสำคัญและค้างนานขึ้นก่อน */
export function countDue(rows = [], today = '') {
  const worth = p => num(p.used) * num(p.unitCost), total = rows.reduce((a, p) => a + worth(p), 0), abc = new Map()
  let run = 0
  for (const p of [...rows].sort((a, b) => worth(b) - worth(a))) { abc.set(p.id, worth(p) > 0 && run < total * 0.8 ? 'A' : worth(p) > 0 && run < total * 0.95 ? 'B' : 'C'); run += worth(p) }
  return rows.map(p => {
    const counted = lastCount(p), from = counted || iso(p.createdAt), days = from ? Math.floor((Date.parse(today + 'T00:00:00Z') - Date.parse(from.slice(0, 10) + 'T00:00:00Z')) / 864e5) : Infinity
    return { ...p, abc: abc.get(p.id), counted, over: days - EVERY[abc.get(p.id)] }
  }).filter(p => p.over >= 0 && (p.qty > 0 || p.abc !== 'C')).sort((a, b) => a.abc.localeCompare(b.abc) || (b.over > a.over ? 1 : b.over < a.over ? -1 : 0))
}

// (v1.0.3345) อะไหล่ที่เงินจม: มีของแต่ไม่ถูกใช้หรือรับเข้าเกิน 180 วัน เงินที่จมมากขึ้นก่อน · ไม่รู้วันเริ่ม = ไม่เดา
export const IDLE_DAYS = 180
export function idleParts(rows = [], today = '') {
  return rows.map(p => {
    const last = [iso(p.lastUsed), iso(p.createdAt), ...(p.log || []).filter(l => l?.why !== COUNT_WHY).map(l => iso(l.at))].map(x => x.slice(0, 10)).filter(Boolean).sort().pop()
    return { ...p, idle: last ? Math.floor((Date.parse(today) - Date.parse(last)) / 864e5) : null, tied: num(p.qty) * num(p.unitCost) }
  }).filter(p => p.qty > 0 && p.idle >= IDLE_DAYS).sort((a, b) => b.tied - a.tied || b.idle - a.idle)
}

// (v1.0.3376) สุขภาพคลัง 3 ตัวที่ผู้ค้ารถใช้คุมอะไหล่: หมุนกี่รอบต่อปี · ถามแล้วมีของกี่เปอร์เซ็นต์ · เงินที่จมในของนิ่ง
/** rows จาก partsPlan · ตัวที่ข้อมูลไม่พอคืน null ไม่เดา */
export function partsHealth(rows = [], today = '') {
  const value = rows.reduce((a, p) => a + Math.max(0, num(p.qty)) * num(p.unitCost), 0)
  const cost = rows.reduce((a, p) => a + num(p.used) * num(p.unitCost), 0), used = rows.reduce((a, p) => a + num(p.used), 0), lost = rows.reduce((a, p) => a + num(p.lost?.qty), 0)
  return {
    turns: value > 0 && cost > 0 ? Math.round(cost * 365 / 90 / value * 10) / 10 : null,
    fill: used + lost > 0 ? Math.round(used / (used + lost) * 100) : null, lost,
    idlePct: value > 0 ? Math.round(idleParts(rows, today).reduce((a, p) => a + p.tied, 0) / value * 100) : null,
  }
}
