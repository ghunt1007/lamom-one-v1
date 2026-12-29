// (v1.0.3357) ทุนจริงของรถมือสอง = ราคารับซื้อ + ค่าปรับสภาพ · เดิมกำไรไม่หักค่าซ่อม และกำไรรถมือสองไม่เข้ากำไรขาดทุนของร้านเลย
// fixes: [{ what, cost, date, shop, booked }] · booked = 'yes' ลงเป็นรายจ่ายในระบบแล้ว (ใบเบิก เงินสดย่อย ใบสั่งซื้อ) จึงไม่หักซ้ำในกำไรของร้าน · ไฟล์ล้วน
const n = v => Number(v) || 0
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const gap = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5))
export const SLOW_PREP = 7, SLOW_SALE = 60

export const fixCost = (c, day = '') => (c?.fixes || []).filter(x => !day || !ymd(x.date) || ymd(x.date) <= day).reduce((a, x) => a + n(x.cost), 0)
/** ทุนรวม · null = ยังไม่รู้ราคารับซื้อ */
export const usedCost = c => n(c?.appraisal) > 0 ? n(c.appraisal) + fixCost(c) : null
/** กำไร (ขายแล้วใช้ราคาจริง ยังไม่ขายใช้ราคาตั้ง) · null = ยังบอกไม่ได้ */
export function usedProfit(c) {
  const cost = usedCost(c), price = c?.status === 'sold' ? n(c.sold) : n(c?.asking)
  return cost == null || !price ? null : price - cost
}
/** อยู่กับร้านกี่วัน และช้ากว่าที่ควรไหม → { days, prep, late, text } */
export function usedDays(c, today) {
  const start = ymd(c?.date), ready = ymd(c?.readyDate)
  if (!start) return null
  const days = gap(start, ymd(c.soldDate) || today), prep = ready ? gap(start, ready) : null
  if (c.status === 'sold') return ymd(c.soldDate) ? { days, prep, late: false, text: `ขายได้ใน ${days} วัน` } : null
  if (c.status === 'inspection') return { days, prep, late: days > SLOW_PREP, text: `รอทำพร้อมขายมา ${days} วัน` }
  return { days, prep, late: days > SLOW_SALE, text: `อยู่กับร้าน ${days} วัน${prep != null ? ` (ใช้เวลาทำพร้อมขาย ${prep} วัน)` : ''}` }
}
/** สรุปทั้งหน้า · ขายแล้วที่ไม่รู้ทุนไม่นับในกำไร บอกจำนวนแทน */
export function usedSummary(rows) {
  const sold = (rows || []).filter(c => c?.status === 'sold'), p = sold.map(usedProfit), prep = (rows || []).filter(c => ymd(c?.date) && ymd(c?.readyDate)).map(c => gap(ymd(c.date), ymd(c.readyDate)))
  return { profit: p.reduce((a, x) => a + (x || 0), 0), blind: p.filter(x => x == null).length, prep: prep.length ? Math.round(prep.reduce((a, x) => a + x, 0) / prep.length * 10) / 10 : null }
}

const sales = rows => (rows || []).filter(c => c && !c.deleted && c.status === 'sold' && ymd(c.soldDate) && n(c.sold) > 0)
const own = c => n(c.appraisal) + (c.fixes || []).filter(x => x.booked !== 'yes').reduce((a, x) => a + n(x.cost), 0)
const label = c => [c.brand, c.model !== c.brand && c.model, c.plate !== '-' && c.plate].filter(Boolean).join(' ')
/** กำไรรถมือสองที่เข้ากำไรขาดทุนของร้าน (ติดลบได้) · ไม่รู้ทุน = ไม่นับ */
export const usedIncome = rows => sales(rows).filter(c => n(c.appraisal) > 0).map(c => ({ id: c.id, date: ymd(c.soldDate), month: ymd(c.soldDate).slice(0, 7), amt: n(c.sold) - own(c), desc: `กำไรรถมือสอง ${label(c)}`.trim() }))
/** เงินเข้าออกของรถมือสอง ลงวันขายแบบเดียวกับรถใหม่ */
export const usedCash = rows => sales(rows).flatMap(c => [{ id: c.id, date: ymd(c.soldDate), type: 'income', cat: 'vehicle_sale', desc: `ขายรถมือสอง ${label(c)}`, amt: n(c.sold) },
  { id: 'C-' + c.id, date: ymd(c.soldDate), type: 'expense', cat: 'cogs', desc: `ต้นทุนรถมือสอง ${label(c)}${n(c.appraisal) > 0 ? '' : ' (ยังไม่กรอก ใส่เท่าราคาขายไว้ก่อน)'}`, amt: n(c.appraisal) > 0 ? own(c) : n(c.sold), est: !(n(c.appraisal) > 0) }])

// (v1.0.3376) รถมือสองยิ่งจอดนานยิ่งเสียราคา ผู้ค้ารถทั่วโลกทบทวนราคาตั้งขายทุก 2 สัปดาห์
export const PRICE_REVIEW = 14
/** ราคาตั้งขายเปลี่ยน → ฟิลด์ที่ต้องบันทึกเพิ่ม (เก็บล่าสุด 20 ครั้ง) */
export const askChange = (c, asking, today) => c && n(asking) > 0 && n(c.asking) > 0 && n(asking) !== n(c.asking) ? { askLog: [...(c.askLog || []), { at: today, from: n(c.asking), to: n(asking) }].slice(-20) } : {}
/** ราคานี้ตั้งมากี่วัน และถึงเวลาทบทวนไหม → { days, due, was } · null = ไม่ได้ตั้งขายอยู่ */
export function priceAge(c, today) {
  const last = (c?.askLog || []).at(-1), from = ymd(last?.at) || ymd(c?.readyDate) || ymd(c?.date)
  if (c?.status !== 'for_sale' || !from || !(n(c.asking) > 0)) return null
  const days = gap(from, today)
  return { days, due: days >= PRICE_REVIEW, was: last ? n(last.from) : 0 }
}
/** รถที่ยังไม่ขายแยกตามจำนวนวันที่อยู่กับร้าน → [ไม่เกิน 30, 31-60, เกิน 60] */
export function usedAges(rows, today) {
  const a = [0, 0, 0]
  for (const c of rows || []) if (c && !c.deleted && c.status !== 'sold' && ymd(c.date)) { const d = gap(ymd(c.date), today); a[d <= 30 ? 0 : d <= 60 ? 1 : 2]++ }
  return a
}

// (v1.0.3382) ขั้นเตรียมรถก่อนขาย แบบโปรแกรมปรับสภาพรถต่างประเทศ: รู้ว่าคันไหนค้างขั้นไหน กี่วัน · prep: { check: { at, by } }
export const PREP = [['check', 'ตรวจสภาพ'], ['repair', 'ซ่อมและทำสี'], ['clean', 'ล้างและถ่ายรูป'], ['paper', 'เอกสารครบ']]
/** → { steps: [{ key, label, at, by }], now, stuck, done } · stuck = วันที่ค้างอยู่ขั้นปัจจุบัน · ไม่ใช่รถที่กำลังเตรียม = null */
export function prepState(c, today) {
  if (c?.status !== 'inspection') return null
  const steps = PREP.map(([key, label]) => ({ key, label, at: ymd(c.prep?.[key]?.at), by: c.prep?.[key]?.by || '' })), now = steps.find(s => !s.at) || null
  const from = steps.map(s => s.at).filter(Boolean).sort().at(-1) || ymd(c.date)
  return { steps, now, stuck: from ? gap(from, today) : null, done: !now }
}
/** กด 1 ครั้ง = เสร็จ กดซ้ำ = ยกเลิก */
export const prepTap = (c, key, today, by = '') => ({ prep: { ...(c.prep || {}), [key]: ymd(c.prep?.[key]?.at) ? { at: '', by: '' } : { at: today, by } } })
/** ขั้นที่กินเวลาที่สุด จากรถที่ทำครบทุกขั้นแล้วอย่างน้อย 3 คัน → { label, days } */
export function slowStep(rows) {
  const by = {}, full = (rows || []).filter(c => c && !c.deleted && ymd(c.date) && PREP.every(([k]) => ymd(c.prep?.[k]?.at)))
  if (full.length < 3) return null
  for (const c of full) { let from = ymd(c.date); for (const s of PREP.map(([k, l]) => ({ l, at: ymd(c.prep[k].at) })).sort((a, b) => a.at.localeCompare(b.at))) { (by[s.l] ||= []).push(gap(from, s.at)); from = s.at } }
  const [label, days] = Object.entries(by).map(([l, a]) => [l, Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10]).sort((a, b) => b[1] - a[1])[0]
  return days > 0 ? { label, days } : null
}
