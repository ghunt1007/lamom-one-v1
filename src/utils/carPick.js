// (v1.0.1070) แนะนำรถตามงบ/ความต้องการ: "รถไฟฟ้าไม่เกิน 1 ล้าน" / "SUV 7 ที่นั่ง งบ 1.2 ล้าน" / "แนะนำรถงบ 8 แสน"
// → LAMI คัดรุ่นจากฐานข้อมูลรถทันที ให้ยี่ห้อที่โชว์รูมขายขึ้นก่อน · ฟังก์ชันล้วน ทดสอบได้
import { thaiNumerals } from './thaiNumerals.js'
import { carLabel } from './carLabel.js'

const ASK = /แนะนำ|รถอะไรดี|รุ่นไหนดี|คันไหนดี|ตัวไหนดี|เหมาะ|ควรซื้อ|มีรุ่นไหน|มีรถอะไร|รถอะไรบ้าง|รุ่นอะไรบ้าง/
const BUDGET = /งบ|ไม่เกิน|ต่ำกว่า|ไม่ถึง|ราคาประมาณ|ประมาณ|ช่วงราคา|ราว|แถว/
// คำที่บอกว่าเป็นเรื่องอื่น
const OTHER = /ลูกค้า|ลีด|lead|โทร|นัด|บันทึก|จด |แล้ว|ใบจอง|ส่งมอบ|ยอดขาย|เป้า|ค่าคอม|รายได้|ผ่อน|ค่างวด|ดาวน์|สต็อก|สต๊อก|พร้อมขาย|พร้อมส่ง|ค้าง|โปร|อะไหล่|มือสอง/

const FUEL = [
  [/ไฟฟ้า|อีวี|\bev\b|bev/i, ['BEV']],
  [/ปลั๊กอิน|phev|reev|erev/i, ['PHEV']],
  [/ไฮบริด|hybrid|hev/i, ['Hybrid', 'PHEV']],
  [/ดีเซล|diesel/i, ['Diesel']],
  [/เบนซิน|น้ำมัน|petrol/i, ['Petrol', 'Hybrid']],
]
const BODY = [
  [/suv|เอสยูวี|อเนกประสงค์/i, 'SUV'], [/เก๋ง|ซีดาน|sedan/i, 'Sedan'], [/แฮทช์|hatch|รถเล็ก|คันเล็ก/i, 'Hatchback'],
  [/mpv|รถครอบครัว|รถตู้|เอ็มพีวี/i, 'MPV'], [/กระบะ|pickup|ปิคอัพ|ปิกอัพ/i, 'Pickup'],
]

function money(s) {
  s = String(s).replace(/(?<!\d)0\d[\d -]{7,11}(?!\d)/g, ' ') // เบอร์โทรไม่ใช่งบ
  const m = s.match(/(\d+(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น)/)
  if (m) return Math.round(+m[1] * { ล้าน: 1e6, แสน: 1e5, หมื่น: 1e4 }[m[2]])
  const n = s.match(/(\d{1,3}(?:,\d{3})+|\d{6,8})/)
  return n ? Number(n[1].replace(/,/g, '')) : null
}

// (v1.0.1490) "รถไฟฟ้าวิ่งได้ไกลสุด" → เรียงตามระยะทาง · "แนะนำรุ่นให้ลูกค้างบ 8 แสน" ("ให้ลูกค้า" ไม่ใช่คำถามเรื่องลูกค้า)
const FAR = /(?:วิ่ง\s*)?(?:ได้\s*)?ไกล\s*(?:สุด|ที่สุด)|วิ่งได้ไกล|ระยะ(?:ทาง|วิ่ง)?\s*(?:ไกล|เยอะ|มาก)\s*(?:สุด|ที่สุด)?|range\s*(?:ไกล|เยอะ|มาก)/i
const forCustomer = s => s.replace(/(?:ให้|สำหรับ)\s*ลูกค้า\s*(?:ที่)?\s*(?:มี)?\s*(?=งบ|ต้องการ|อยากได้|ชอบ)/g, ' ')
/** "ลูกค้าอยากได้ SUV 7 ที่นั่ง" → "แนะนำ SUV 7 ที่นั่ง" */
export const custWant = q => String(q || '').replace(/^(?:มี)?ลูกค้า\s*(?:อยากได้|ต้องการ|มองหา|หา|สนใจ|ถามหา)\s*(?=.*(?:suv|mpv|ที่นั่ง|ไฟฟ้า|ไฮบริด|เก๋ง|กระบะ|ครอบครัว))/i, 'แนะนำ ')

// (v1.0.2893) "รถวิ่งได้เกิน 500 กม. มีรุ่นไหน" → ระยะวิ่งขั้นต่ำ
const minRangeOf = s => { const m = String(s).match(/(?:รถ|ev|รุ่น|คัน).*?วิ่ง(?:ได้)?(?:ไกล)?\s*(?:เกิน|มากกว่า|อย่างน้อย|ถึง|สัก)?\s*(\d{3})\s*(?:กม|กิโล|โล|km)/i); return m && +m[1] >= 200 ? +m[1] : 0 }

export function maybeCarPick(q) {
  const s = forCustomer(String(q || ''))
  if (minRangeOf(s) && !OTHER.test(s) && s.length <= 90) return true
  if (s.length < 4 || s.length > 90 || OTHER.test(s)) return false
  return ASK.test(s) || (BUDGET.test(s) && /รถ|suv|ev|ไฟฟ้า|ไฮบริด|ที่นั่ง|เก๋ง|กระบะ|mpv/i.test(s)) || (FAR.test(s) && /รถ|รุ่น|ev|ไฟฟ้า|คัน/i.test(s))
}

export function parseCarPick(q) {
  if (!maybeCarPick(q)) return null
  const s = forCustomer(thaiNumerals(String(q).trim()).replace(/[?？]+$/, ''))
  const far = FAR.test(s)
  const minRange = minRangeOf(s)
  const fuel = FUEL.find(([re]) => re.test(s))?.[1] || (far || minRange ? ['BEV'] : null)
  const body = BODY.find(([re]) => re.test(s))?.[1] || null
  const sm = s.match(/(\d)\s*ที่นั่ง/)
  const seats = sm ? +sm[1] : /ครอบครัวใหญ่|7 คน/.test(s) ? 7 : null
  let max = null, min = null
  const amt = money(s)
  if (amt && amt >= 100000) {
    if (/ไม่เกิน|ต่ำกว่า|ไม่ถึง|ไม่เกินกว่า/.test(s)) max = amt
    else if (/ขึ้นไป|มากกว่า|เกินกว่า|อย่างน้อย/.test(s)) min = amt
    else { max = Math.round(amt * 1.1); min = Math.round(amt * 0.8) } // "งบ 1 ล้าน" = ราว 0.8–1.1 ล้าน
  }
  if (!fuel && !body && !seats && max == null && min == null) return null
  return { fuel, body, seats, max, min, ...(far || minRange ? { sort: 'range' } : {}), ...(minRange ? { minRange } : {}) }
}

// สร้างคำถามกลับจากเงื่อนไข (ใช้เป็นปุ่มถามต่อ) — แปลงกลับด้วย parseCarPick ได้
const FUEL_WORD = { BEV: 'รถไฟฟ้า', Hybrid: 'ไฮบริด', PHEV: 'ปลั๊กอินไฮบริด', Diesel: 'ดีเซล', Petrol: 'เบนซิน' }
const millions = n => `${Math.round(n / 1e5) / 10} ล้าน`
export function pickQuery(spec) {
  const parts = [spec.fuel ? FUEL_WORD[spec.fuel[0]] : 'แนะนำรถ', spec.body || '', spec.seats ? `${spec.seats} ที่นั่ง` : '']
  if (spec.max != null && spec.min == null) parts.push(`ไม่เกิน ${millions(spec.max)}`)
  else if (spec.min != null && spec.max == null) parts.push(`${millions(spec.min)} ขึ้นไป`)
  else if (spec.max != null) parts.push(`งบ ${millions((spec.max / 1.1 + spec.min / 0.8) / 2)}`)
  if (spec.sort === 'range') parts.push('วิ่งได้ไกลสุด')
  const q = parts.filter(Boolean).join(' ')
  return /แนะนำ|ไม่เกิน|งบ|ไกลสุด/.test(q) ? q : q + ' แนะนำ'
}

const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const short = m => String(m || '').replace(/\s*\(\d{4}\)\s*$/, '')

// vehicles มาจาก getVehicles() (เรียงยี่ห้อที่โชว์รูมขายก่อนแล้ว) · dealerRank บอกว่ายี่ห้อไหนโชว์รูมขาย (< 6)
export function carPick(spec, vehicles = [], { dealerRank = () => 99, dealerCount = 6 } = {}) {
  // (v1.0.2893) ปีล่าสุดของรุ่นนั้นไม่เข้าเงื่อนไข = ไม่หยิบสเปคปีเก่ามาแนะนำแทน
  const latest = {}
  vehicles.forEach(v => { if (v?.model && Number(v.price) > 0) { const k = v.brand + '|' + short(v.model); latest[k] = Math.max(latest[k] || 0, Number(v.year) || 0) } })
  const fit = vehicles.filter(v => v && Number(v.price) > 0 && v.model && (Number(v.year) || 0) === latest[v.brand + '|' + short(v.model)]
    && (!spec.fuel || spec.fuel.includes(v.fuel))
    && (!spec.body || v.type === spec.body)
    && (!spec.seats || Number(v.seats) >= spec.seats)
    && (spec.max == null || v.price <= spec.max)
    && (spec.min == null || v.price >= spec.min)
    && (!spec.minRange || Number(v.range) >= spec.minRange))
  // รวมเป็นรายรุ่น (เอารุ่นย่อยที่เข้าเงื่อนไขทั้งหมด) · ตัดรุ่นปีเก่าถ้ามีปีใหม่ชื่อเดียวกัน
  const by = new Map()
  fit.forEach(v => {
    const k = v.brand + '|' + short(v.model)
    const cur = by.get(k)
    if (!cur) by.set(k, { brand: v.brand, model: short(v.model), year: Number(v.year) || 0, vs: [v] })
    else if ((Number(v.year) || 0) > cur.year) by.set(k, { ...cur, year: Number(v.year) || 0, vs: [v] })
    else if ((Number(v.year) || 0) === cur.year) cur.vs.push(v)
  })
  const groups = [...by.values()].map(g => ({ ...g, vs: g.vs.sort((a, b) => a.price - b.price), ours: dealerRank(g.brand) < dealerCount }))
  const rng = g => Math.max(0, ...g.vs.map(x => Number(x.range) || 0))
  const byRange = spec.sort === 'range' ? (a, b) => rng(b) - rng(a) : null
  const ours = groups.filter(g => g.ours && (!byRange || rng(g) > 0)).sort(byRange || ((a, b) => dealerRank(a.brand) - dealerRank(b.brand) || a.vs[0].price - b.vs[0].price))
  const others = groups.filter(g => !g.ours && (!byRange || rng(g) > 0)).sort(byRange || ((a, b) => a.vs[0].price - b.vs[0].price))
  const want = [
    spec.fuel ? (spec.fuel.includes('BEV') && spec.fuel.length === 1 ? 'รถไฟฟ้า' : spec.fuel.join('/')) : '',
    spec.body || '', spec.seats ? `${spec.seats} ที่นั่งขึ้นไป` : '',
    spec.max != null && spec.min != null ? `ราว ${baht(spec.min)}–${baht(spec.max)}` : spec.max != null ? `ไม่เกิน ${baht(spec.max)}` : spec.min != null ? `ตั้งแต่ ${baht(spec.min)}` : '',
    spec.minRange ? `วิ่งได้ ${spec.minRange} กม. ขึ้นไป` : byRange ? 'เรียงวิ่งได้ไกลสุดก่อน' : '',
  ].filter(Boolean).join(' · ')
  if (byRange && groups.length && !ours.length && !others.length) return { text: `🔎 ${want}: ฐานข้อมูลรถยังไม่มีระยะวิ่งของรุ่นที่ตรงเงื่อนไข`, next: [], copy: '', top: [] }
  if (!groups.length) {
    // ปุ่มถามต่อ: ขยับงบขึ้น 20% (เงื่อนไขเดิม) และลองตัดจำนวนที่นั่ง/ประเภทตัวถังออก
    const next = []
    if (spec.max != null) next.push(pickQuery({ ...spec, min: null, max: Math.round(spec.max * 1.2 / 1e5) * 1e5 }))
    if (spec.seats || spec.body) next.push(pickQuery({ ...spec, seats: null, body: spec.seats ? spec.body : null }))
    return { text: `🔎 ไม่พบรุ่นที่ตรง: ${want}\nลองขยับงบหรือลดเงื่อนไขดูครับ`, next: [...new Set(next)].filter(Boolean), copy: '', top: [] }
  }
  const row = g => {
    const v = g.vs[0], hi = g.vs[g.vs.length - 1]
    const price = g.vs.length > 1 && hi.price !== v.price ? `${baht(v.price)}–${baht(hi.price)}` : baht(v.price)
    const extra = [Number(v.range) > 0 && /BEV|PHEV/.test(v.fuel) ? `${Math.max(...g.vs.map(x => Number(x.range) || 0))} กม.` : '', v.seats ? `${v.seats} ที่นั่ง` : '', v.type || ''].filter(Boolean).join(' · ')
    return `${carLabel(g.brand, g.model)} · ${price}${extra ? ' · ' + extra : ''}`
  }
  const lines = [`🔎 รถที่ตรง: ${want}`]
  if (ours.length) { lines.push(`🏢 รุ่นที่โชว์รูมขาย (${ours.length})`); ours.slice(0, 8).forEach(g => lines.push('• ' + row(g))) }
  if (others.length) { lines.push(`${ours.length ? '🚗 ยี่ห้ออื่นในตลาด' : '🚗 ในตลาด'} (${others.length})`); others.slice(0, ours.length ? 4 : 8).forEach(g => lines.push('• ' + row(g))) }
  lines.push('ℹ️ ราคาจากฐานข้อมูลรถในระบบ ตรวจกับใบราคาล่าสุดก่อนยืนยันกับลูกค้า')
  const top = (ours.length ? ours : others).slice(0, 3)
  const copy = ours.length ? [`รุ่นที่แนะนำ${want ? ` (${want})` : ''}`, ...ours.slice(0, 5).map(g => '• ' + row(g)), 'สนใจรุ่นไหน นัดทดลองขับได้เลยค่ะ/ครับ'].join('\n') : ''
  const next = [...top.slice(0, 2).map(g => `ราคา ${g.model} เท่าไหร่`), ...(top.length >= 2 ? [`เทียบ ${top[0].model} กับ ${top[1].model}`] : [])]
  return { text: lines.join('\n'), next, copy, top }
}

// (v1.0.1118) "รุ่นไหนวิ่งไกลสุด / ถูกสุด / แรงสุด / ท้ายใหญ่สุด / ชาร์จเร็วสุด" → จัดอันดับจากฐานข้อมูลรถ
// เฉพาะยี่ห้อที่โชว์รูมขาย (ถ้าไม่ได้ถาม "ทุกยี่ห้อ/ในตลาด") · ค่าของรุ่น = ดีที่สุดในรุ่นย่อย (ราคาใช้ถูกสุด)
const RANKS = [
  ['range', /วิ่ง(?:ได้)?ไกล|ระยะทาง(?:ไกล|มาก|เยอะ)/, 'วิ่งได้ไกลสุด', v => Number(v.range) || 0, n => `${n} กม./ชาร์จ`, 'desc'],
  ['elec', /ค่าไฟ\s*(?:ถูก|ต่ำ|น้อย)|ประหยัดไฟ|กินไฟ\s*น้อย/, 'ค่าไฟต่อกิโลถูกสุด (ชาร์จบ้าน หน่วยละ ~5 บาท)', v => { const k = parseFloat(v.battery), r = Number(v.range); return k > 0 && r > 0 ? k * 1.1 * 5 / r : 0 }, n => `${n.toFixed(2)} บาท/กม. · เดือนละ ~${baht(Math.round(n * 1500))} ถ้าขับ 1,500 กม.`, 'asc'], // (v1.0.3136)
  ['cheap', /ถูก|ราคาต่ำ|ราคาน้อย|ประหยัดงบ/, 'ราคาเริ่มต้นถูกสุด', v => Number(v.price) || 0, n => baht(n), 'asc'],
  ['dear', /แพง|ราคาสูง/, 'ราคาสูงสุด', v => Number(v.price) || 0, n => baht(n), 'desc'],
  ['power', /แรง(?!งาน)|แรงม้า|อัตราเร่ง/, 'แรงสุด', v => Number(v.power) || 0, n => `${n} แรงม้า`, 'desc'],
  ['boot', /ท้าย|ที่เก็บของ|เก็บของ/, 'ท้ายรถจุสุด', v => Number(v.bootSpace) || 0, n => `${n} ลิตร`, 'desc'],
  ['charge', /ชาร์จ(?:ไฟ)?เร็ว/, 'ชาร์จ DC เร็วสุด', v => Number(v.chargeDC) || 0, n => `DC ${n} kW`, 'desc'],
  ['seats', /นั่งได้(?:เยอะ|มาก)|ที่นั่ง(?:เยอะ|มาก)/, 'ที่นั่งเยอะสุด', v => Number(v.seats) || 0, n => `${n} ที่นั่ง`, 'desc'],
  ['size', /ใหญ่|ยาว/, 'ตัวรถยาวสุด', v => Number(v.length) || 0, n => `ยาว ${Number(n).toLocaleString('en-US')} มม.`, 'desc'],
]
export function parseRankPick(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '')
  if (s.length < 6 || s.length > 70 || /ลูกค้า|ลีด|ใบจอง|ส่งมอบ|ขายดี|ยอด|สต็อก|สต๊อก|โปร|ผ่อน|ดาวน์|กำไร|ดอกเบี้ย|ดอก\s*(?:ถูก|ต่ำ)|ไฟแนนซ์/.test(s)) return null
  // (v1.0.3122) "รถไฟฟ้าวิ่งได้กี่กิโล" / "แต่ละรุ่นวิ่งได้กี่กิโล" ไม่ระบุรุ่น → ทุกรุ่นที่ขาย ไกลสุดก่อน
  if (/^(?:รถ\s*(?:ไฟฟ้า|ev|อีวี)?|แต่ละรุ่น|ทุกรุ่น)\s*(?:แต่ละรุ่น|ทุกรุ่น|ของเรา|ที่ขาย)?\s*วิ่ง(?:ได้)?\s*(?:จริง)?\s*(?:กี่\s*(?:กิโล|กม)|ไกล(?:แค่ไหน|เท่าไหร่))/i.test(s)) return { by: 'range', all: /ทุกยี่ห้อ|ในตลาด/.test(s), fuel: null, list: true }
  // (v1.0.3136) "ค่าไฟชาร์จต่อเดือนเท่าไหร่" ไม่ระบุรุ่น → ทุกรุ่นไฟฟ้าที่ขาย ถูกสุดก่อน
  if (/^ค่าไฟ\s*(?:ชาร์จ)?\s*(?:รถ\s*(?:ไฟฟ้า|ev|อีวี)?)?\s*(?:แต่ละรุ่น|ทุกรุ่น)?\s*(?:ต่อ|ตก)?\s*(?:เดือน|กิโล|กม\.?)?\s*(?:ละ)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท|ประมาณเท่าไหร่)?$/i.test(s) && s.length >= 8 && /ชาร์จ|รถ|กิโล|กม/.test(s)) return { by: 'elec', all: false, fuel: null, list: true }
  if (!/(?:รุ่น|คัน|ตัว|รถ|ยี่ห้อ)\s*(?:ไหน|อะไร|ที่)|อันดับ|^รถ/.test(s) || !/สุด|ที่สุด|มากสุด|อันดับ/.test(s)) return null
  const r = RANKS.find(([, re]) => re.test(s))
  if (!r) return null
  return { by: r[0], all: /ทุกยี่ห้อ|ในตลาด|ยี่ห้ออื่น|ทั้งตลาด/.test(s), fuel: FUEL.find(([re]) => re.test(s))?.[1] || null }
}
export function rankPick(spec, vehicles = [], { dealerRank = () => 99, dealerCount = 6 } = {}) {
  const [, , label, val, fmt, dir] = RANKS.find(r => r[0] === spec.by)
  const by = new Map()
  vehicles.filter(v => v && v.model && val(v) > 0 && (!spec.fuel || spec.fuel.includes(v.fuel)) && (spec.all || dealerRank(v.brand) < dealerCount)).forEach(v => {
    const k = v.brand + '|' + short(v.model), y = Number(v.year) || 0
    const cur = by.get(k)
    if (!cur || y > cur.year) by.set(k, { brand: v.brand, model: short(v.model), year: y, vs: [v] })
    else if (y === cur.year) cur.vs.push(v)
  })
  const rows = [...by.values()].map(g => {
    const best = g.vs.reduce((a, v) => (dir === 'asc' ? val(v) < val(a) : val(v) > val(a)) ? v : a)
    return { ...g, best, n: val(best) }
  }).sort((a, b) => dir === 'asc' ? a.n - b.n : b.n - a.n)
  const scope = spec.all ? 'ทุกยี่ห้อในฐานข้อมูล' : 'รุ่นที่โชว์รูมขาย'
  if (!rows.length) return { text: `🔎 ยังไม่มีข้อมูลพอจัดอันดับ "${label}" (${scope})`, next: [], top: [] }
  const top = rows.slice(0, spec.list ? 12 : 5)
  const lines = [`🏁 ${label} — ${scope}${spec.fuel ? ' · ' + (FUEL_WORD[spec.fuel[0]] || spec.fuel.join('/')) : ''}`,
    ...top.map((g, i) => `${i + 1}. ${carLabel(g.brand, g.model)}${g.best.variant ? ' ' + g.best.variant : ''} — ${fmt(g.n)}${spec.by !== 'cheap' && spec.by !== 'dear' && g.best.price ? ` · ${baht(g.best.price)}` : ''}`),
    'ℹ️ จากฐานข้อมูลรถในระบบ ตรวจกับใบราคา/สเปกล่าสุดก่อนยืนยันกับลูกค้า']
  const nm = g => carLabel(g.brand, g.model)
  const next = top.length >= 2 ? [`เทียบ ${nm(top[0])} กับ ${nm(top[1])}`, `ราคา ${nm(top[0])} เท่าไหร่`] : [`ราคา ${nm(top[0])} เท่าไหร่`]
  return { text: lines.join('\n'), next, top: top.map(g => ({ ...g, vs: [g.best] })) }
}
