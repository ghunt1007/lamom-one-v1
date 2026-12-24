// (v1.0.2959) คำถามที่ยังไม่มีคำตอบ: รถมือสองที่ขายได้ · อัตราค่าคอมของร้าน · ค่าแนะนำเพื่อน (LAMI + LINE) · ฟังก์ชันล้วน
import { dmy } from './format.js'
import { referralProgress } from './referralProgress.js'

const MAX = 12
const baht = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')
const alive = rows => (rows || []).filter(x => x && !x.deleted)
const COMM = '(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?|อินเซนทีฟ'

/** → { kind, ... } หรือ null */
export function moreAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง)+$/, '')
  if (!s || s.length > 60) return null
  if (/รถมือ(?:สอง|2)/.test(s) && !/ลูกค้า|สนใจ|เคย|มีรถ(?!มือ)|เทิร์น|โยน|ได้ไหม|แลก/.test(s)) {
    if (/รับซื้อ|ซื้อเข้า|ขาย(?:ได้|ไป)(?:แล้ว)?กี่คัน|เดือนนี้/.test(s)) return { kind: 'usedcars', month: true }
    if (/กี่คัน|มีอะไร|คันไหน|รุ่น(?:ไหน|อะไร)|พร้อมขาย|เหลือ|^(?:ดู|ขอดู|รายการ|สต็อก)?รถมือ(?:สอง|2)(?:ในสต็อก|ทั้งหมด)?$/.test(s)) return { kind: 'usedcars' }
  }
  if (/^รับซื้อรถ(?:เก่า|มือสอง)?(?:มา|เข้า)?(?:แล้ว)?กี่คัน(?:เดือนนี้)?$/.test(s)) return { kind: 'usedcars', month: true }
  const n = s.match(/ขาย(?:ได้|ครบ|ถึง)?(\d{1,2})คัน/)
  if (n && new RegExp(`(?:${COMM}|ได้เงิน|ได้(?:เพิ่ม)?เท่า(?:ไหร่|ไร))`).test(s) && !/อีก/.test(s)) return { kind: 'commrule', units: Number(n[1]) }
  if (new RegExp(`^(?:อัตรา|เรท|ตาราง|กติกา)(?:${COMM})|^(?:${COMM})(?:ต่อคัน|คันละ|คิดยังไง|คิดอย่างไร|คิดแบบไหน|ขั้นบันได|กี่บาทต่อคัน)|^(?:${COMM})(?:รถ)?1คัน`).test(s)) return { kind: 'commrule' }
  if (/^(?:ขาย)?รถ?1คันได้(?:ค่า)?คอมเท่า(?:ไหร่|ไร)/.test(s)) return { kind: 'commrule', units: 1 }
  if (/ค่าแนะนำ|รางวัลแนะนำ/.test(s) && /ใคร|ยังไม่(?:ได้)?จ่าย|ค้าง|รอจ่าย|ต้องจ่าย|จ่ายได้|กี่(?:คน|ราย)/.test(s)) return { kind: 'referpay' }
  if (/^(?:ลูกค้า)?(?:ใคร|คนไหน)แนะนำ(?:เพื่อน|ลูกค้า)(?:มา)?(?:เยอะ|มาก|บ่อย)(?:ที่)?สุด/.test(s) || /^(?:ลูกค้า)?(?:ใคร|คนไหน)(?:เคย)?แนะนำเพื่อน(?:มา)?$/.test(s)) return { kind: 'referrank' }
  return null
}

/** รถมือสอง — ไม่บอกราคาที่รับซื้อมา (ต้นทุน) */
export function usedCarsAnswer(rows, { today = '', month = false } = {}) {
  const list = alive(rows), name = c => [c.brand, c.model !== c.brand && c.model, c.year].filter(Boolean).join(' ') || 'รถมือสอง'
  if (month) {
    const m = today.slice(0, 7), got = list.filter(c => String(c.date || '').slice(0, 7) === m)
    const sold = list.filter(c => c.status === 'sold' && String(c.soldDate || '').slice(0, 7) === m)
    return { n: got.length + sold.length, text: [`🚙 รถมือสองเดือนนี้: รับเข้า ${got.length} คัน${sold.length ? ` · ขายได้ ${sold.length} คัน` : ''}`, ...got.slice(0, MAX).map(c => `• ${name(c)}${c.plate && c.plate !== '-' ? ` · ${c.plate}` : ''} · รับเข้า ${dmy(c.date)}`)].join('\n') }
  }
  const sale = list.filter(c => c.status === 'for_sale').sort((a, b) => (Number(a.asking) || 0) - (Number(b.asking) || 0)), wait = list.filter(c => c.status === 'inspection').length, held = list.filter(c => c.status === 'reserved').length
  if (!sale.length) return { n: 0, text: `🚙 ตอนนี้ไม่มีรถมือสองที่พร้อมขาย${wait ? ` · รอตั้งราคา ${wait} คัน` : ''}${held ? ` · จองแล้ว ${held} คัน` : ''}` }
  return { n: sale.length, text: [`🚙 รถมือสองพร้อมขาย ${sale.length} คัน`, ...sale.slice(0, MAX).map(c => `• ${name(c)}${Number(c.km) > 0 ? ` · ${Number(c.km).toLocaleString('en-US')} กม.` : ''} · ${Number(c.asking) > 0 ? baht(c.asking) : 'ยังไม่ตั้งราคา'}`), ...(sale.length > MAX ? [`…อีก ${sale.length - MAX} คัน`] : []), ...(wait || held ? [`⏳ ${[wait && `รอตั้งราคา ${wait} คัน`, held && `จองแล้ว ${held} คัน`].filter(Boolean).join(' · ')}`] : [])].join('\n') }
}

/** ค่าคอมรถของ n คัน ตามกติกาที่เปิดใช้ (คิดแบบเดียวกับ calcCommission: ขั้นบันไดก่อน แล้วค่อยต่อคัน) · null = ไม่มีกติกา */
export function carCommission(units, rules = []) {
  const on = alive(rules).filter(r => r.active), tier = on.find(r => r.key === 'tiered_monthly' && r.tiers?.length)
  if (tier) { let sum = 0; for (let u = 1; u <= units; u++) sum += Number(tier.tiers.find(t => u >= t.from && u <= t.to)?.amt) || 0; return sum }
  const base = on.find(r => r.key === 'per_unit_base' && Number(r.value) > 0)
  return base ? units * Number(base.value) : null
}
export function commRuleAnswer(rules, { units = 0 } = {}) {
  const on = alive(rules).filter(r => r.active)
  if (!on.length) return { n: 0, text: '💸 ร้านยังไม่ได้ตั้งอัตราค่าคอมในระบบ\n📥 การเงินโยนประกาศอัตราค่าคอมให้ AI อ่านได้เลย' }
  const tier = on.find(r => r.key === 'tiered_monthly' && r.tiers?.length), out = []
  if (units) {
    const sum = carCommission(units, on)
    if (sum != null) out.push(`💸 ขาย ${units} คัน ได้ค่าคอมรถ ${baht(sum)}`)
  }
  if (tier) out.push('📶 ขั้นบันไดต่อเดือน', ...tier.tiers.map(t => `• คันที่ ${t.from}${t.to >= 99 ? ' ขึ้นไป' : t.to > t.from ? `–${t.to}` : ''}: ${baht(t.amt)}/คัน`))
  for (const r of on) {
    if (r === tier || (tier && r.key === 'per_unit_base')) continue
    out.push(`• ${r.name}: ${r.detail || (r.type === 'percent' ? `${r.value}%` : baht(r.value))}`)
  }
  if (units) out.push('💡 ยังไม่รวมค่าคอมไฟแนนซ์ ประกัน ของแต่ง และโบนัส')
  return { n: on.length, text: [...(units ? [] : ['💸 อัตราค่าคอมของร้าน']), ...out].join('\n') }
}

/** ค่าแนะนำเพื่อนที่ยังไม่จ่าย: เพื่อนรับรถแล้วขึ้นก่อน */
export function referPayAnswer(refs, bookings) {
  const wait = alive(refs).filter(r => ['pending', 'qualified'].includes(r.status)).map(r => ({ r, p: referralProgress(r, bookings) }))
  if (!wait.length) return { n: 0, text: '🤝 ไม่มีค่าแนะนำเพื่อนที่ค้างจ่าย' }
  const ready = wait.filter(x => x.p?.state === 'delivered'), rest = wait.filter(x => x.p?.state !== 'delivered')
  const line = ({ r, p }) => `• ${r.referrer} แนะนำ ${r.referee}${Number(r.reward) > 0 ? ` · ${baht(r.reward)}` : ''} · ${p ? p.text : 'เพื่อนยังไม่จอง'}`
  return { n: wait.length, text: [...(ready.length ? [`💰 จ่ายค่าแนะนำได้แล้ว ${ready.length} ราย (เพื่อนรับรถแล้ว)`, ...ready.slice(0, MAX).map(line)] : ['🤝 ยังไม่มีรายที่จ่ายได้ (รอเพื่อนรับรถก่อน)']), ...(rest.length ? [`⏳ รอเพื่อน ${rest.length} ราย`, ...rest.slice(0, 8).map(line)] : [])].join('\n') }
}
export function referRankAnswer(refs) {
  const by = new Map()
  for (const r of alive(refs)) { const k = String(r.referrer || '').trim(); if (!k) continue; const o = by.get(k) || { n: 0, ok: 0 }; o.n++; if (r.status === 'paid') o.ok++; by.set(k, o) }
  const list = [...by].sort((a, b) => b[1].n - a[1].n)
  if (!list.length) return { n: 0, text: '🤝 ยังไม่มีบันทึกการแนะนำเพื่อน\n📥 โยนใบแนะนำเพื่อนให้ AI อ่าน หรือกด + บันทึกการแนะนำ' }
  return { n: list.length, text: ['🤝 ลูกค้าที่แนะนำเพื่อนมากสุด', ...list.slice(0, 10).map(([k, o], i) => `${i + 1}. ${k} · แนะนำ ${o.n} คน${o.ok ? ` · จ่ายแล้ว ${o.ok}` : ''}`)].join('\n') }
}
