// (v1.0.3116) "ลูกค้าเทียบกับยี่ห้ออะไรบ่อยสุด" / "คู่แข่งหลักคือใคร" / "เสียลูกค้าให้ยี่ห้อไหน"
// นับยี่ห้อคู่แข่งจากของจริง 3 แหล่ง (180 วัน): ใบเสนอร้านอื่นที่โยนให้ AI อ่าน · ใบจองที่ถอนไปซื้อที่อื่น · ลูกค้าที่เสียดีล (เหตุผลมีชื่อยี่ห้อ)
// ยี่ห้อที่ร้านเราขายเอง (มีในใบจอง) ไม่นับเป็นคู่แข่ง · ฟังก์ชันล้วน ใช้ทั้ง LAMI + LINE
const BRANDS = [
  ['Toyota', /toyota|โตโยต้า/i], ['Honda', /honda|ฮอนด้า/i], ['BYD', /\bbyd\b|บีวายดี/i], ['MG', /\bmg(?=\d|\b)|เอ็มจี/i], ['GWM', /\bgwm\b|haval|ฮาวาล|\bora\b|tank\s*\d|เกรท\s*วอลล์/i],
  ['Nissan', /nissan|นิสสัน/i], ['Mazda', /mazda|มาสด้า/i], ['Isuzu', /isuzu|อีซูซุ/i], ['Mitsubishi', /mitsubishi|มิตซู/i], ['Ford', /\bford\b|ฟอร์ด/i],
  ['Suzuki', /suzuki|ซูซูกิ/i], ['NETA', /\bneta\b|เนต้า/i], ['Changan', /changan|ฉางอาน/i], ['Deepal', /deepal|ดีพอล/i], ['AION', /\baion\b|ไอออน/i],
  ['Xpeng', /xpeng|เสี่ยวเผิง/i], ['Zeekr', /zeekr|ซีคเกอร์/i], ['Tesla', /tesla|เทสล่า/i], ['Hyundai', /hyundai|ฮุนได/i], ['Kia', /\bkia\b|เกีย/i],
  ['Volvo', /volvo|วอลโว่/i], ['BMW', /\bbmw\b|บีเอ็ม/i], ['Mercedes-Benz', /benz|เบนซ์/i], ['Omoda', /omoda|โอโมดะ/i], ['Jaecoo', /jaecoo|เจคู/i],
  ['Chery', /chery|เชอรี่/i], ['Leapmotor', /leapmotor|ลีปมอเตอร์/i], ['Wuling', /wuling|อู่หลิง/i], ['GAC', /\bgac\b/i], ['Geely', /geely|จีลี่/i],
]
export const brandOf = t => (BRANDS.find(([, re]) => re.test(String(t || ''))) || [])[0] || ''

export function isRivalBrandQuestion(q = '') {
  const s = String(q || '').replace(/\s+/g, '')
  if (!s || s.length > 50 || /ถอน|ยกเลิก/.test(s)) return false // ถอนจองไปซื้อยี่ห้อไหน = wdcomp (เดิม)
  return /(?:เทียบ|คู่แข่ง|ไปซื้อ|ไปออก|เสีย(?:ลูกค้า|ดีล)?ให้|แพ้).{0,16}(?:ยี่ห้อ|แบรนด์|เจ้า)(?:ไหน|อะไร)|(?:ยี่ห้อ|แบรนด์)(?:ไหน|อะไร).{0,14}(?:คู่แข่ง|เทียบ|แย่ง|ไปซื้อ)|คู่แข่ง(?:หลัก|ตัวจริง|สำคัญ)?(?:ของเรา|ของร้าน)?(?:คือ|เป็น)?(?:ใคร|ยี่ห้ออะไร|ยี่ห้อไหน|แบรนด์ไหน)|เสียลูกค้าให้(?:ใคร|ยี่ห้อ|แบรนด์)|^(?:ราคา)?(?:ร้าน)?คู่แข่ง(?:ขาย|ให้|เสนอ|ลด)?(?:ราคา|ส่วนลด)?(?:เท่าไ(?:หร่|ร)|กี่บาท)/.test(s)
}

const day = v => String(v?.toDate ? v.toDate().toISOString() : v || '').slice(0, 10)
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)

export function rivalBrandsAnswer({ docs = [], bookings = [], customers = [] } = {}, { today, days = 180 } = {}) {
  const from = addDays(today, -(days - 1)), inR = d => d && d >= from && d <= today
  const ours = new Set((bookings || []).filter(b => b && !b.deleted && !/ถอน|ยกเลิก/.test(b.status || '')).map(b => brandOf(b.brand) || brandOf(b.model)).filter(Boolean))
  const g = {}
  const add = (brand, k) => { if (!brand || ours.has(brand)) return; const r = (g[brand] ||= { quote: 0, lostBk: 0, lostCust: 0 }); r[k]++ }
  ;(docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote' && d.rival && inR(day(d.createdAt))).forEach(d => add(brandOf(d.rival.brand) || brandOf(d.rival.model) || brandOf(d.rival.dealer), 'quote'))
  ;(bookings || []).filter(b => b && !b.deleted && /ถอน|ยกเลิก/.test(b.status || '') && b.cancelCompetitor && inR(day(b.cancelDate || b.bookingDate))).forEach(b => add(brandOf(b.cancelCompetitor), 'lostBk'))
  ;(customers || []).filter(c => c && !c.deleted && c.isLost && inR(day(c.lostAt || c.updatedAt))).forEach(c => add(brandOf([c.lostReason, c.lostNote, c.lostCompetitor].filter(Boolean).join(' ')), 'lostCust'))
  const rows = Object.entries(g).map(([b, r]) => ({ b, ...r, n: r.quote + r.lostBk + r.lostCust })).sort((a, b) => b.n - a.n || (b.lostBk + b.lostCust) - (a.lostBk + a.lostCust))
  const span = `${days} วันล่าสุด (${dmy(from)}–${dmy(today)})`
  if (!rows.length) return { n: 0, text: `🥊 ยังไม่พบชื่อยี่ห้อคู่แข่งในข้อมูล ${span}\n💡 ได้ข้อมูลจาก: ใบเสนอราคาร้านอื่นที่ลูกค้าส่งมา (โยนให้ AI อ่าน) · ถอนจองแล้วกรอก "ไปซื้อที่" · ลูกค้าเสียดีลที่เขียนยี่ห้อในเหตุผล` }
  const part = r => [r.quote ? `ใบเสนอ ${r.quote}` : '', r.lostBk ? `ถอนจองไป ${r.lostBk}` : '', r.lostCust ? `เสียดีล ${r.lostCust}` : ''].filter(Boolean).join(' · ')
  // (v1.0.3286) ราคาจริงจากใบเสนอร้านอื่นที่ลูกค้าเอามาให้ดู ใหม่สุดก่อน
  const baht = n => Number(n).toLocaleString('en-US') + ' บาท'
  const quotes = (docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote' && d.rival && Number(d.rival.price) > 0 && inR(day(d.createdAt))).sort((a, b) => day(b.createdAt).localeCompare(day(a.createdAt))).slice(0, 4)
  const top = rows[0], lost = rows.filter(r => r.lostBk + r.lostCust).sort((a, b) => (b.lostBk + b.lostCust) - (a.lostBk + a.lostCust))[0]
  return { n: rows.length, text: [`🥊 ยี่ห้อคู่แข่งที่ลูกค้าเทียบ/ไปซื้อ — ${span}`,
    ...rows.slice(0, 8).map((r, i) => `${i + 1}. ${r.b} — ${r.n} ครั้ง (${part(r)})`),
    ...(quotes.length ? ['💰 ราคาที่ร้านอื่นเสนอล่าสุด', ...quotes.map(d => `• ${[d.rival.brand, d.rival.model].filter(Boolean).join(' ') || d.rival.dealer || 'ร้านอื่น'} ${baht(d.rival.price)}${Number(d.rival.discount) > 0 ? ` ลด ${baht(d.rival.discount)}` : ''} (${dmy(day(d.createdAt))})`)] : []),
    `💡 คู่แข่งหลักคือ ${top.b}${lost && lost.b !== top.b ? ` · แต่เสียลูกค้าให้ ${lost.b} มากสุด` : ''} — ถาม "${top.b} มีโปรอะไร" เพื่อเทียบโปร`].join('\n') }
}
const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}`
