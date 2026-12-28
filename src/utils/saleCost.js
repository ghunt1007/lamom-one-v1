// ต้นทุนรถต่อคัน: ใช้ "ต้นทุนรถ" ที่กรอกในใบจองถ้ามี
// (v1.0.3281) คันที่ยังไม่กรอก เดิมสมมติทุน 82% ของราคาขายทุกคัน (= กำไร 18% ที่ไม่มีใครบอก) กำไรจึงสูงเกินจริง
// ตอนนี้ประมาณจากคันที่กรอกแล้วของร้านเอง (รุ่นเดียวกัน 3 คันขึ้นไป หรือทั้งร้าน 5 คันขึ้นไป) ถ้ายังไม่พอ = ยังไม่นับกำไรของคันนั้น
// รวมไว้ที่เดียว ทุกหน้า (กำไร/กระแสเงินสด/รายงาน) จะได้ใช้ตัวเลขเดียวกัน
import { modelKey } from './orderNeeds.js'

const n = v => Number(v) || 0
const mid = a => { const v = [...a].sort((x, y) => x - y), h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2 }

/** ใส่ costRatio (ทุน ÷ ราคาขาย ค่ากลางของร้าน) ให้แถวที่ยังไม่กรอกต้นทุน */
export function withCostRatio(rows = []) {
  const by = new Map(), all = []
  for (const r of rows) {
    if (!(n(r?.cost) > 0) || !(n(r.salePrice) > 0)) continue
    const x = n(r.cost) / n(r.salePrice), k = modelKey(r)
    if (x < 0.5 || x > 1.3) continue // ตัวเลขพิมพ์ผิด (ทุน 80,000 ราคา 800,000) ไม่เอามาเป็นฐาน
    all.push(x); by.set(k, [...(by.get(k) || []), x])
  }
  if (all.length < 3) return rows
  const shop = all.length >= 5 ? mid(all) : 0
  return rows.map(r => {
    if (!isCostEstimated(r)) return r
    const own = by.get(modelKey(r)) || [], ratio = own.length >= 3 ? mid(own) : shop
    return ratio ? { ...r, costRatio: ratio } : r
  })
}

export function saleCost(s) {
  return n(s?.cost) > 0 ? n(s.cost) : Math.round(n(s?.salePrice) * (s?.costRatio > 0 ? s.costRatio : 1))
}

export function isCostEstimated(s) {
  return !(n(s?.cost) > 0) && n(s?.salePrice) > 0
}

/** กำไรของคันที่รู้ต้นทุน (กรอกเองหรือประมาณจากของร้าน) → { cost, gross, pct } · ไม่รู้สักคัน = null ทุกช่อง */
export function knownGross(rows = []) {
  const k = rows.filter(r => n(r?.salePrice) > 0 && (n(r.cost) > 0 || r.costRatio > 0)), rev = k.reduce((a, r) => a + n(r.salePrice), 0), cost = k.reduce((a, r) => a + saleCost(r), 0)
  return k.length ? { cost, gross: rev - cost, pct: Math.round((rev - cost) / rev * 1000) / 10 } : { cost: null, gross: null, pct: null }
}

/** รู้ต้นทุนคันนี้ไหม (กรอกแล้ว หรือประมาณจากคันอื่นของร้านได้) · ไม่มีราคาขายเลย = ไม่ต้องนับว่าขาด */
export const knowsCost = r => !(n(r?.salePrice) > 0) || n(r.cost) > 0 || r.costRatio > 0

/** ข้อความล้วน บอกว่ากี่คันยังไม่กรอกต้นทุน และคิดให้ยังไง (ว่างถ้ากรอกครบ) */
export function costGapText(sales) {
  const rows = (sales || []).filter(isCostEstimated), est = rows.filter(r => r.costRatio > 0).length, none = rows.length - est, c = v => v.toLocaleString('en-US')
  return [est && `${c(est)} คันยังไม่ได้กรอกต้นทุนรถ ประมาณจากคันอื่นของร้านที่กรอกแล้ว`, none && `${c(none)} คันยังไม่ได้กรอกต้นทุนรถ จึงยังไม่นับกำไรของคันนั้น`].filter(Boolean).join(' · ')
}
export function costEstimateNote(sales) {
  const t = costGapText(sales)
  return t ? `<div class="cost-est-note" style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">ℹ️ ${t} <button type="button" class="btn btn-xs btn-secondary" data-cost-fill>✏️ ใส่ต้นทุน</button></div>` : ''
}

// (v1.0.2819) หน้ากำไร "ต่อคัน": คันที่ยังไม่กรอกต้นทุนหรือราคา ห้ามคิดกำไรจากทุน 0 (จะได้กำไรเท่าราคาขายเต็ม)
export const hasCost = (cost, price) => Number(cost) > 0 && Number(price) > 0
export function costedNote(rows = [], costOf = s => s.cost, priceOf = s => s.salePrice) {
  const n = rows.filter(r => hasCost(costOf(r), priceOf(r))).length
  return n === rows.length ? '' : n ? `กำไรนับ ${n}/${rows.length} คันที่กรอกต้นทุนแล้ว` : 'ยังไม่ได้กรอกต้นทุนรถ จึงยังคิดกำไรไม่ได้'
}
