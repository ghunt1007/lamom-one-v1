// (v1.0.3320) LAMI/ไลน์: รถเลขตัวถังนี้อยู่ไหน · ใครรอคิวรถรุ่นที่ยังไม่มี · แบตรถคันไหนควรดู
import { dmy, ymdBangkok } from './format.js'
import { isCancelled } from './bookingStatus.js'
import { carOf } from './carLabel.js'
import { modelKey } from './orderNeeds.js'
import { findModels } from './modelQuestions.js'
import { isOurs, rivalsOf, compareCars, vName } from './rivalMatch.js'
import { batteryCars, oldToCheck, BATTERY_STATUS } from './evBattery.js'

const live = l => (l || []).filter(x => x && !x.deleted), flat = v => String(v || '').replace(/[^0-9A-Z]/gi, '').toUpperCase()
export const STOCK_WORD = { available: '🟢 ว่างพร้อมขาย', reserved: '📌 มีคนจองแล้ว', sold: '✅ ขายแล้ว', transit: '🚚 กำลังมา', pdi: '🔍 กำลังตรวจสภาพ', demo: '🚙 รถทดลองขับ' }

const RV = /^(?:รถ)?\s*(.{1,24}?)\s*(?:เทียบ|สู้|ชน|แข่ง|เหนือกว่า|ดีกว่า|ต่างจาก|เจอ)\s*(?:กับ)?\s*คู่แข่ง(?!.*(?:ไปซื้อ|กี่คน))|^คู่แข่ง(?:ของ)?\s*(?:รถ)?\s*(.{1,24}?)\s*(?:มี|คือ|เป็น)?\s*(?:รุ่น)?\s*(?:อะไร|ไหน|ใคร)?(?:บ้าง)?$/

export function carAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  const v = /^(?:รถ)?\s*(?:vin|เลข\s*(?:ตัว)?\s*ถัง|ตัวถัง)\s*(?:เลขท้าย|ลงท้าย|ท้าย)?\s*([A-Za-z0-9-]{4,20})\s*(?:คัน)?(?:นี้)?\s*(?:อยู่(?:ที่)?ไหน|อยู่ตรงไหน|สถานะ(?:อะไร|เป็นไง)?|รุ่นอะไร|สีอะไร|ว่างไหม|มาถึงยัง|ขายยัง|ขายแล้วยัง)$/i.exec(s)
  if (v && /\d/.test(v[1])) return { kind: 'carvin', vin: v[1].toUpperCase() }
  if (/(?:ใคร|ลูกค้า|กี่คน|กี่คิว|มีคน).{0,8}(?:รอ|ต่อ)คิวรถ|(?:รอ|จอง)คิวรถ.{0,10}(?:ใคร|กี่คน|กี่คิว|บ้าง)/.test(s) && !/ล้าง|ซ่อม|ทดลอง|ศูนย์|ชาร์จ/.test(s)) return { kind: 'waitcar' }
  if (/^(?:รถ)?รุ่นไหน.{0,6}(?:ควร|น่า|ต้อง)(?:ดัน|เร่ง|รีบ|โปรโมต|โปรโมท|เชียร์)(?:ขาย)?|^(?:ควร|ต้อง)(?:ดัน|เร่ง)ขาย(?:รถ)?(?:รุ่น)?ไหน/.test(s)) return { kind: 'pushcar' }
  if (/^แบต(?:เตอรี่)?(?:รถ|ev|รถไฟฟ้า)?.{0,6}(?:คันไหน|ใคร).{0,10}(?:เสื่อม|ต่ำ|เช็ก|เช็ค|ตรวจ|แย่|ดู)|(?:รถ)?คันไหน.{0,4}แบต.{0,8}(?:เสื่อม|ต่ำ|แย่)/i.test(s)) return { kind: 'battery' }
  const rv = RV.exec(s), car = (rv?.[1] || rv?.[2] || '').trim()
  if (car && /[a-z0-9]/i.test(car)) return { kind: 'rival', car }
  if (/^(?:ใคร|เซลส์(?:คน)?ไหน|คนไหน)\s*ขาย\s*(?:ฟิล์ม|ของแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?|กล้อง|พรม)\S*\s*(?:ได้)?\s*(?:เยอะ|มาก|ดี|เก่ง)?(?:ที่)?สุด/.test(s)) return { kind: 'acctop', item: (/ฟิล์ม|กล้อง|พรม/.exec(s) || [''])[0], prev: /เดือน(?:ที่แล้ว|ก่อน)/.test(s) }
  return null
}

/** (v1.0.3323) รุ่นของเราเทียบคู่แข่งใกล้เคียงจากแคตตาล็อก — บอกทั้งข้อที่เหนือกว่าและข้อที่เขาดีกว่า */
export function rivalText(car, vehicles = []) {
  const name = findModels(car, vehicles.filter(isOurs))[0]
  if (!name) return `🥊 ไม่พบรุ่น "${car}" ในรถที่ร้านขาย`
  const mine = vehicles.filter(v => isOurs(v) && String(v.model).trim() === name && Number(v.price) > 0).sort((a, b) => a.price - b.price)[0], l = rivalsOf(mine, vehicles, { max: 3 })
  if (!l.length) return `🥊 ${vName(mine)} ยังไม่มีคู่แข่งราคาใกล้กันในแคตตาล็อก`
  return [`🥊 ${vName(mine)} เทียบคู่แข่งราคาใกล้กัน`, ...l.map(v => { const c = compareCars(mine, v); return `\n• ${vName(v)} ราคา ฿${Number(v.price).toLocaleString('en-US')}\n${c.ahead.length ? `✅ เรา${c.ahead.slice(0, 3).join(' · ')}` : 'เรายังไม่มีข้อที่เหนือกว่าชัดเจน'}${c.behind.length ? `\n⚠️ เขา${c.behind.slice(0, 3).join(' · ')}` : ''}` }), '\nℹ️ จากแคตตาล็อกในระบบ ราคาและโปรคู่แข่งเปลี่ยนได้ เช็กก่อนบอกลูกค้า'].join('\n')
}

/** ใครขายของแต่งได้มากสุดในเดือน (ใบขายที่ไม่ถูกยกเลิก) */
export function accTopText(sales, ym, label, item = '') {
  const by = new Map()
  for (const x of live(sales)) {
    if (x.cancelled || (ymdBangkok(x.createdAt) || '').slice(0, 7) !== ym) continue
    for (const i of x.items || []) {
      if (item && !String(i.name || '').includes(item)) continue
      const k = x.soldBy || 'ไม่ระบุคนขาย', r = by.get(k) || by.set(k, { k, n: 0, sum: 0 }).get(k), qty = Number(i.qty) || 1
      r.n += qty; r.sum += qty * (Number(i.price) || 0)
    }
  }
  const l = [...by.values()].sort((a, b) => b.sum - a.sum || b.n - a.n), what = item || 'ของแต่ง'
  if (!l.length) return `🛍 ${label}ยังไม่มีใบขาย${what}จากหน้าร้านของแต่ง`
  return [`🛍 ขาย${what}${label}`, ...l.slice(0, 8).map((r, i) => `${i + 1}. ${r.k} ${r.n} ชิ้น · ฿${r.sum.toLocaleString('en-US')}`), 'ℹ️ นับจากหน้าร้านของแต่ง ไม่รวมของแถมในใบจอง'].join('\n')
}

export function carVinText(cars, vin) {
  const hit = live(cars).filter(c => flat(c.vin).endsWith(flat(vin)))
  if (!hit.length) return `🔎 ไม่พบเลขตัวถังลงท้าย ${vin} ในสต็อก`
  return [`🔎 เลขตัวถัง ${vin}`, ...hit.slice(0, 8).map(c => `• ${carOf(c) || 'ไม่ระบุรุ่น'}${c.color ? ' ' + c.color : ''} · ${STOCK_WORD[c.status || 'available'] || c.status}${c.location && c.location !== '-' ? ' · 📍 ' + c.location : ''}${c.status === 'transit' && c.eta ? ' · ถึง ' + dmy(c.eta) : ''}`), ...(hit.length > 8 ? [`… อีก ${hit.length - 8} คัน พิมพ์เลขเพิ่มอีกหน่อย`] : [])].join('\n')
}

export function waitCarText(rows, cars, today) {
  const l = live(rows).filter(r => ['active', 'deposit', 'confirmed'].includes(r.status) && (r.status === 'confirmed' || !r.expiry || r.expiry >= today)).sort((a, b) => String(a.created || '').localeCompare(String(b.created || '')))
  if (!l.length) return '📋 ตอนนี้ไม่มีใครรอคิวรถ'
  const ready = live(cars).filter(c => (c.status || 'available') === 'available'), n = r => { const k = modelKey({ brand: '', model: r.model }); return k ? ready.filter(c => modelKey(c) === k).length : 0 }
  return [`📋 รอคิวรถ ${l.length} คน`, ...l.slice(0, 12).map((r, i) => `${i + 1}. ${r.customer || 'ไม่ระบุชื่อ'} · ${r.model || 'ยังไม่เลือกรุ่น'}${r.color ? ' ' + r.color : ''}${n(r) ? ` · 🟢 มีรถว่างแล้ว ${n(r)} คัน` : ''}`), ...(l.length > 12 ? [`… อีก ${l.length - 12} คน`] : [])].join('\n')
}

export function batteryText(checks, old, today) {
  const cars = batteryCars([...live(old).map(oldToCheck), ...live(checks)], today), low = cars.filter(c => ['fair', 'poor'].includes(c.status)), late = cars.filter(c => c.late && !low.includes(c))
  if (!cars.length) return '🔋 ยังไม่เคยบันทึกผลตรวจแบต'
  if (!low.length && !late.length) return `🔋 ตรวจไว้ ${cars.length} คัน ไม่มีคันที่น่าห่วง`
  const one = c => `• ${c.plate || c.vin} ${c.model}`.trim() + (c.customer ? ` · ${c.customer}` : '') + ` · ${c.health}%`
  return ['🔋 แบตที่ควรดู', ...low.slice(0, 8).map(c => `${one(c)} ${BATTERY_STATUS[c.status].label}`), ...late.slice(0, 5).map(c => `${one(c)} · เลยกำหนดตรวจ ${dmy(c.next)}`)].join('\n')
}

/** รุ่นที่ควรดันขาย: มีรถว่างค้าง เทียบกับยอดจอง 90 วันของรุ่นนั้น (รถว่างพอขายกี่เดือน) */
export function pushCarText(cars, bookings, today) {
  const by = new Map(), from = new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10), day = v => ymdBangkok(v) || ''
  for (const c of live(cars)) {
    const k = modelKey(c); if (!k || (c.status || 'available') !== 'available') continue
    const x = by.get(k) || by.set(k, { name: carOf(c), n: 0, old: 0, book: 0 }).get(k), a = day(c.arrivedAt || c.receivedDate || c.createdAt); x.n++
    if (a) x.old = Math.max(x.old, Math.round((Date.parse(today) - Date.parse(a)) / 864e5))
  }
  if (!by.size) return '🚗 ตอนนี้ไม่มีรถว่างในสต็อก'
  for (const b of live(bookings)) { const x = by.get(modelKey(b)); if (x && !isCancelled(b) && day(b.bookingDate || b.createdAt) >= from) x.book++ }
  const l = [...by.values()].map(x => ({ ...x, months: x.book ? x.n / (x.book / 3) : Infinity })).sort((a, b) => b.months - a.months || b.old - a.old), hot = l.filter(x => x.months > 2 || x.old >= 60)
  if (!hot.length) return `👍 รถว่างทุกรุ่นยังหมุนทัน (${l.length} รุ่น) ไม่มีรุ่นไหนต้องเร่งเป็นพิเศษ`
  return ['📣 รุ่นที่ควรดันขายตอนนี้', ...hot.slice(0, 6).map((x, i) => `${i + 1}. ${x.name} ว่าง ${x.n} คัน${x.old ? ` · ค้างนานสุด ${x.old} วัน` : ''} · 90 วันจอง ${x.book} ใบ${x.book ? ` · พอขายอีก ${Math.max(1, Math.round(x.months))} เดือน` : ''}`)].join('\n')
}
