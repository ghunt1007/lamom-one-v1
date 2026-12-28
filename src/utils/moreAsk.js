// (v1.0.2959) คำถามที่ยังไม่มีคำตอบ: รถมือสองที่ขายได้ · อัตราค่าคอมของร้าน · ค่าแนะนำเพื่อน (LAMI + LINE) · ฟังก์ชันล้วน
import { dmy } from './format.js'
import { referralProgress } from './referralProgress.js'
import { flatMonthly } from './installment.js'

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
  // (v1.0.3256) "ถ้าขายได้อีก 3 คันจะได้คอมเท่าไหร่" → คิดต่อจากที่ส่งมอบไปแล้วเดือนนี้ ตามขั้นบันไดจริง
  const a = s.match(/(?:ขาย|ส่ง(?:มอบ)?|ปิด)(?:ได้|เพิ่ม)*อีก(\d{1,2})คัน|อีก(\d{1,2})คัน/)
  if (a && new RegExp(COMM).test(s) && /เท่า(?:ไหร่|ไร)|กี่บาท|ได้(?:ค่า)?คอม/.test(s) && !/ขาด|ถึงเป้า/.test(s)) return { kind: 'commrule', units: Number(a[1] || a[2]), more: true }
  if (new RegExp(`^(?:อัตรา|เรท|ตาราง|กติกา)(?:${COMM})|^(?:${COMM})(?:ต่อคัน|คันละ|คิดยังไง|คิดอย่างไร|คิดแบบไหน|ขั้นบันได|กี่บาทต่อคัน)|^(?:${COMM})(?:รถ)?1คัน`).test(s)) return { kind: 'commrule' }
  if (/^(?:ขาย)?รถ?1คันได้(?:ค่า)?คอมเท่า(?:ไหร่|ไร)/.test(s)) return { kind: 'commrule', units: 1 }
  // (v1.0.2960) ใบคำขอที่ยังไม่ส่งธนาคาร · วันนี้ส่งกี่เคส · ใครรายได้ไม่ถึงรุ่นที่อยากได้
  if (/ใบ(?:ยื่น|คำขอ|สมัคร)(?:ไฟแนนซ์|สินเชื่อ|กู้)?/.test(s) && /ร่าง|ยังไม่(?:ได้)?(?:ส่ง|ยื่น)|ค้างส่ง|รอส่ง/.test(s)) return { kind: 'findraft' }
  if (/^(?:วันนี้|เมื่อวาน|(?:สัปดาห์|อาทิตย์)นี้|เดือนนี้)?(?:เรา|ทีม|ฉัน)?(?:ส่ง|ยื่น)(?:เคส)?(?:ไฟแนนซ์|สินเชื่อ|เคส)?(?:ไป)?(?:แล้ว)?กี่(?:เคส|ราย|คน|ใบ)(?:วันนี้|เมื่อวาน|(?:สัปดาห์|อาทิตย์)นี้|เดือนนี้)?(?:แล้ว)?$/.test(s) && /ไฟแนนซ์|เคส|สินเชื่อ/.test(s)) return { kind: 'finsent', day: /เมื่อวาน/.test(s) ? 'yesterday' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : /เดือน/.test(s) ? 'month' : 'today' }
  { const m = s.match(/^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน|ลูกค้า)(?:ที่)?(?:(รายได้|งบ|เงินเดือน)(ไม่|ยังไม่)?(?:ถึง|พอ)|(?:น่าจะ)?(?:ผ่อน|กู้)(ไม่)?(?:ไหว|ได้|ผ่าน))(?:ผ่อน|ออกรถ|ซื้อรถ|รุ่นที่สนใจ)?$/); if (m) return { kind: 'canafford', no: !!(m[2] || m[3]) } }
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
/** (v1.0.3256) คันที่ส่งมอบ/ตัดตัวเลขเดือนนี้ในใบจองที่ผู้ถามเห็น — เห็นหลายเซลส์ (เจ้าของ/หัวหน้า) = null เพราะขั้นบันไดคิดรายคน */
export function soldThisMonth(bookings, today) {
  const rows = alive(bookings).filter(b => ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ'].includes(b.status) && String(b.cutDate || b.actualDeliveryDate || '').startsWith(today.slice(0, 7)))
  return new Set(alive(bookings).map(b => String(b.salesName || '').trim()).filter(Boolean)).size > 1 ? null : rows.length
}
export function commRuleAnswer(rules, { units = 0, more = false, sold = null } = {}) {
  const on = alive(rules).filter(r => r.active)
  if (!on.length) return { n: 0, text: '💸 ร้านยังไม่ได้ตั้งอัตราค่าคอมในระบบ\n📥 การเงินโยนประกาศอัตราค่าคอมให้ AI อ่านได้เลย' }
  const tier = on.find(r => r.key === 'tiered_monthly' && r.tiers?.length), out = []
  if (units) {
    const sum = carCommission(units, on)
    if (sum != null && more && sold != null) {
      const all = carCommission(sold + units, on), now = carCommission(sold, on)
      out.push(`💸 ขายเพิ่มอีก ${units} คัน ได้ค่าคอมรถเพิ่ม ${baht(all - now)}`, `📊 เดือนนี้ส่งมอบแล้ว ${sold} คัน (${baht(now)}) → รวมเป็น ${sold + units} คัน ${baht(all)}`)
    } else if (sum != null) out.push(`💸 ขาย ${units} คัน ได้ค่าคอมรถ ${baht(sum)}`)
  }
  if (tier) out.push('📶 ขั้นบันไดต่อเดือน', ...tier.tiers.map(t => `• คันที่ ${t.from}${t.to >= 99 ? ' ขึ้นไป' : t.to > t.from ? `–${t.to}` : ''}: ${baht(t.amt)}/คัน`))
  for (const r of on) {
    if (r === tier || (tier && r.key === 'per_unit_base')) continue
    out.push(`• ${r.name}: ${r.detail || (r.type === 'percent' ? `${r.value}%` : baht(r.value))}`)
  }
  if (units && more && sold == null) out.push('ℹ️ คิดต่อเซลส์หนึ่งคน นับจากคันแรกของเดือน')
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

// ---------- (v1.0.2960) ไฟแนนซ์ ----------
const ymd = v => String(v?.toDate ? new Date(+v.toDate() + 7 * 36e5).toISOString() : v || '').slice(0, 10)
/** ใบยื่นที่ยังเป็นร่าง = ยังไม่ส่งธนาคาร */
export function finDraftAnswer(apps, today = '') {
  const l = alive(apps).filter(a => a.status === 'draft').sort((a, b) => ymd(a.submittedDate).localeCompare(ymd(b.submittedDate)))
  if (!l.length) return { n: 0, text: '✅ ไม่มีใบคำขอที่ค้างยังไม่ส่งธนาคาร' }
  const days = a => { const d = ymd(a.submittedDate); return d && today ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : 0 }
  return { n: l.length, text: [`📤 ใบคำขอที่ยังไม่ส่งธนาคาร ${l.length} ราย`, ...l.slice(0, MAX).map(a => `• ${a.custName || 'ลูกค้า'} · ${a.bank || 'ยังไม่เลือกธนาคาร'}${a.vehicle ? ` · ${a.vehicle}` : ''}${days(a) > 0 ? ` · ค้าง ${days(a)} วัน` : ''}`), '💡 ส่งแล้วพิมพ์ "ชื่อลูกค้า + ส่งไฟแนนซ์แล้ว" หรือกด "📤 ส่งธนาคาร" ในหน้ายื่นไฟแนนซ์'].join('\n') }
}
export function finSentAnswer(apps, { day = 'today', today = '' } = {}) {
  const back = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10)
  const from = day === 'yesterday' ? back(1) : day === 'week' ? back((new Date(today).getUTCDay() + 6) % 7) : day === 'month' ? today.slice(0, 8) + '01' : today, to = day === 'yesterday' ? from : today
  const l = alive(apps).filter(a => !['draft', 'cancelled'].includes(a.status) && ymd(a.submittedDate) >= from && ymd(a.submittedDate) <= to)
  const label = { today: 'วันนี้', yesterday: 'เมื่อวาน', week: 'สัปดาห์นี้', month: 'เดือนนี้' }[day], ok = l.filter(a => a.status === 'approved').length, no = l.filter(a => a.status === 'rejected').length
  const draft = alive(apps).filter(a => a.status === 'draft').length, tail = draft ? [`📤 ยังเป็นร่าง ไม่ได้ส่งอีก ${draft} ราย`] : []
  if (!l.length) return { n: 0, text: [`🏦 ${label}ยังไม่ได้ส่งเคสไฟแนนซ์`, ...tail].join('\n') }
  return { n: l.length, text: [`🏦 ${label}ส่งเคสไฟแนนซ์ ${l.length} ราย · ✅ ผ่าน ${ok} · ❌ ไม่ผ่าน ${no} · ⏳ รอผล ${l.length - ok - no}`, ...l.slice(0, MAX).map(a => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` · ${a.bank}` : ''}`), ...tail].join('\n') }
}
/** รายได้ลูกค้า เทียบค่างวดรุ่นที่สนใจ (ดาวน์ 20% 84 งวด) · priceOf(ลูกค้า) = ราคารุ่นที่สนใจ · pct = ผ่อนได้กี่ % ของรายได้ */
export function canAffordAnswer(customers, { no = false, priceOf = () => 0, pct = 40, rate: real = null } = {}) {
  const rate = real ?? 2.79
  const rows = alive(customers).filter(c => !c.isLost && !c.bookingId && Number(c.monthlyIncome) > 0).map(c => {
    const price = Number(priceOf(c)) || 0, cap = Math.max(0, Math.round(c.monthlyIncome * pct / 100) - (Number(c.monthlyDebt) || 0)), monthly = price ? flatMonthly(price, 20, 84, rate).monthly : 0
    return { c, price, cap, monthly, down: price ? Math.ceil((1 - cap * 84 / (price * (1 + rate * 7 / 100))) * 100) : 0 }
  }).filter(r => r.price)
  const l = rows.filter(r => no ? r.monthly > r.cap : r.monthly <= r.cap).sort((a, b) => no ? a.down - b.down : (a.monthly / a.cap) - (b.monthly / b.cap)), name = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
  const basis = `ℹ️ คิดที่ดาวน์ 20% 84 งวด ${real == null ? 'สมมติ' : ''}ดอก ${rate}% ผ่อนไม่เกิน ${pct}% ของรายได้ — เฉพาะคนที่มีรายได้และรุ่นที่สนใจในระบบ (${rows.length} คน)`
  if (!l.length) return { n: 0, text: [rows.length ? (no ? '✅ ทุกคนที่มีข้อมูลรายได้ ผ่อนรุ่นที่สนใจไหว' : '⚠️ ยังไม่มีใครที่รายได้ถึงรุ่นที่สนใจ') : '💼 ยังไม่มีลูกค้าที่มีทั้งรายได้และรุ่นที่สนใจ — โยนสลิปเงินเดือนหรือใบคำขอสินเชื่อให้ AI ระบบเติมให้เอง', ...(rows.length ? [basis] : [])].join('\n') }
  return { n: l.length, text: [no ? `⚠️ รายได้ยังไม่ถึงรุ่นที่สนใจ ${l.length} คน (แก้ง่ายสุดก่อน)` : `✅ รายได้ผ่อนรุ่นที่สนใจไหว ${l.length} คน`, ...l.slice(0, MAX).map(r => `• ${name(r.c)} · ${r.c.interestedModel || ''} · ผ่อนไหว ${baht(r.cap)} / ค่างวด ${baht(r.monthly)}${no ? (r.cap > 0 && r.down <= 60 ? ` → ดาวน์ ${r.down}% ถึงจะไหว` : ' → เสนอรุ่นราคาต่ำลงหรือหาผู้กู้ร่วม') : ''}`), basis].join('\n') }
}
