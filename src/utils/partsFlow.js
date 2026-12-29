// (v1.0.3265) อะไหล่ครบวงจร: รับของจาก PO → สต็อกเพิ่ม · ใช้ในใบงานซ่อม → สต็อกลด · วิเคราะห์จากการใช้จริง
// ฟังก์ชันล้วน ไม่แตะฐานข้อมูล (หน้าเว็บเป็นคนเขียนด้วย incrementField แบบอะตอมมิก)
import { ymdBangkok } from './format.js'
const num = v => Number(v) || 0
const key = s => String(s || '').replace(/\s+/g, '').toLowerCase()
const ymd = v => ymdBangkok(v)

/** อะไหล่ในใบงาน → รูปเดียว (ของเก่าเป็นข้อความล้วน) */
export const jobParts = j => (Array.isArray(j?.parts) ? j.parts : []).filter(Boolean).map(p => typeof p === 'string'
  ? { partId: '', name: p, qty: 1, price: 0, cost: 0, unit: '' }
  : { partId: p.partId || '', name: p.name || 'อะไหล่', qty: num(p.qty) || 1, price: num(p.price), cost: num(p.cost), unit: p.unit || '' })
export const partsSum = j => { const a = jobParts(j).reduce((s, p) => s + p.price * p.qty, 0); return a || num(j?.partsCost) }
export const jobTotal = j => num(j?.labor) + partsSum(j)

/** ส่วนต่างสต็อกเมื่อแก้รายการอะไหล่ในใบงาน — ลบ = เบิกเพิ่ม · บวก = คืน */
export function stockMoves(before = [], after = []) {
  const m = new Map()
  const add = (rows, sign) => jobParts({ parts: rows }).forEach(p => { if (p.partId) m.set(p.partId, (m.get(p.partId) || 0) + sign * p.qty) })
  add(before, 1); add(after, -1)
  return [...m].filter(([, d]) => d).map(([partId, delta]) => ({ partId, delta }))
}
/** เบิกเกินที่มีในคลังไหม → [{ name, have, need }] */
export const overdrawn = (moves, stock = []) => moves.filter(x => x.delta < 0).map(x => ({ p: stock.find(s => s.id === x.partId), need: -x.delta }))
  .filter(x => x.p && x.need > num(x.p.qty)).map(x => ({ name: x.p.name, have: num(x.p.qty), need: x.need }))

/** หาอะไหล่ในคลังที่ตรงกับบรรทัดใน PO: เลือกไว้ → รหัสตรง → ชื่อตรงทั้งคำ (ชื่อซ้ำหลายตัว = ไม่เดา) */
export function matchPart(item, stock = []) {
  const live = stock.filter(p => p && !p.deleted)
  if (item.partId) { const x = live.find(p => p.id === item.partId); if (x) return x }
  const no = key(item.partNo)
  if (no && !/^new-\d+$/.test(no)) { const x = live.find(p => key(p.sku) === no); if (x) return x }
  const same = live.filter(p => key(p.name) === key(item.name))
  return same.length === 1 ? same[0] : null
}
const r2 = v => Math.round(v * 100) / 100
/** (v1.0.3390) ต้นทุนถัวเฉลี่ย: ของเดิมที่เหลือ + ของที่เข้าใหม่ · ไม่รู้ทุนของใหม่ = คงเดิม · ของเดิมหมดหรือไม่มีทุน = ใช้ทุนใหม่ */
export const averageCost = (p, qty, cost) => {
  const have = Math.max(0, num(p?.qty)), was = num(p?.unitCost)
  return !(cost > 0) ? was : !(have > 0) || !(was > 0) ? r2(cost) : r2((have * was + qty * cost) / (have + qty))
}
/** ราคาขายที่ได้กำไรเป็นสัดส่วนเท่าเดิม ปัดขึ้นเป็นหลักสิบ (ของต่ำกว่า 100 บาทปัดเป็นบาท) */
export const samePrice = (price, was, now) => { const x = num(price) * now / was, step = x < 100 ? 1 : 10; return Math.ceil(Math.round(x * 100) / 100 / step) * step }
/** ทุนเปลี่ยนตั้งแต่ 3% ขึ้นไป และทำให้กำไรต่อชิ้นลดลง → ให้คนดูราคาขาย */
export const costJumps = adds => adds.filter(x => !x.more && x.was > 0 && num(x.part.unitPrice) > 0 && x.newCost >= x.was * 1.03)
  .map(x => { const price = num(x.part.unitPrice), pct = c => Math.round((price - c) / price * 100); return { id: x.part.id, name: x.part.name, was: x.was, now: x.newCost, price, before: pct(x.was), after: pct(x.newCost), suggest: samePrice(price, x.was, x.newCost) } })

/** รับของ: got = จำนวนที่รับรอบนี้ต่อบรรทัด · freight = ค่าส่งของรอบนี้ เฉลี่ยเข้าทุนตามมูลค่า
 *  → { adds: [{ part, qty, cost, was, newCost }], creates: [{ item, qty, cost }] } */
export function receiveMoves(items = [], got = [], stock = [], freight = 0) {
  const adds = [], creates = [], n = items.map((it, i) => Math.max(0, Math.min(num(got[i]), num(it.qty) - num(it.received))))
  const worth = items.reduce((a, it, i) => a + n[i] * num(it.unitCost), 0)
  // บรรทัดที่ไม่มีราคาซื้อ ไม่ใส่ค่าส่ง เพราะจะกลายเป็นว่าทุนมีแค่ค่าส่ง
  const landed = it => worth > 0 && num(it.unitCost) > 0 ? r2(num(it.unitCost) * (1 + Math.max(0, num(freight)) / worth)) : num(it.unitCost)
  items.forEach((it, i) => {
    const qty = n[i]
    if (!qty) return
    const part = matchPart(it, stock)
    if (part) {
      const prev = adds.filter(x => x.part.id === part.id).pop(), base = prev ? { qty: prev.after, unitCost: prev.newCost } : part // อะไหล่ตัวเดียวกันสองบรรทัด คิดต่อกัน
      if (prev) prev.more = true
      adds.push({ part, qty, cost: landed(it), was: num(part.unitCost), newCost: averageCost(base, qty, landed(it)), after: Math.max(0, num(base.qty)) + qty })
    }
    else creates.push({ item: it, qty, cost: landed(it) })
  })
  return { adds, creates }
}

export const CLASS_DAYS = 120
/** วิเคราะห์จากคลังจริง + ที่เบิกในใบงานจริงช่วง days วัน · ไม่รู้ = null ไม่เดา */
export function partsAnalysis(stock = [], jobs = [], { today = '', days = 90 } = {}) {
  const t = Date.parse(today + 'T00:00:00Z'), use = new Map()
  const age = d => { const x = Date.parse(ymd(d) + 'T00:00:00Z'); return Number.isFinite(x) && Number.isFinite(t) ? Math.round((t - x) / 864e5) : null }
  for (const j of jobs) {
    if (!j || j.deleted) continue
    const at = ymd(j.doneAt || j.createdAt), a = age(at)
    for (const p of jobParts(j)) {
      const k = p.partId || 'n:' + key(p.name), u = use.get(k) || { qty: 0, revenue: 0, profit: 0, last: '' }
      if (a != null && a >= 0 && a <= days) { u.qty += p.qty; u.revenue += p.price * p.qty; if (p.cost > 0) u.profit += (p.price - p.cost) * p.qty }
      if (at > u.last) u.last = at
      use.set(k, u)
    }
  }
  return stock.filter(p => p && !p.deleted).map(p => {
    const u = use.get(p.id) || use.get('n:' + key(p.name)) || { qty: 0, revenue: 0, profit: 0, last: '' }
    const qty = num(p.qty), cost = num(p.unitCost), price = num(p.unitPrice)
    const idle = age([u.last, ymd(p.lastReceivedAt), ymd(p.createdAt)].filter(Boolean).sort().pop())
    const turn = qty > 0 ? Math.round(u.qty / (days / 30) / qty * 10) / 10 : null
    return { id: p.id, name: p.name || 'อะไหล่', sku: p.sku || '', unit: p.unit || 'ชิ้น', used: u.qty, revenue: u.revenue, profit: u.profit, stock: qty, cost, price,
      margin: price > 0 && cost > 0 ? Math.round((price - cost) / price * 100) : null, idle, turn, lastUsed: u.last,
      cls: qty <= 0 ? 'out' : idle != null && idle > CLASS_DAYS ? 'dead' : turn >= 1 ? 'fast' : 'slow' }
  })
}
