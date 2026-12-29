// (v1.0.3320) LAMI/ไลน์: รถเลขตัวถังนี้อยู่ไหน · ใครรอคิวรถรุ่นที่ยังไม่มี · แบตรถคันไหนควรดู
import { dmy, ymdBangkok } from './format.js'
import { isCancelled } from './bookingStatus.js'
import { carOf } from './carLabel.js'
import { modelKey } from './orderNeeds.js'
import { batteryCars, oldToCheck, BATTERY_STATUS } from './evBattery.js'

const live = l => (l || []).filter(x => x && !x.deleted), flat = v => String(v || '').replace(/[^0-9A-Z]/gi, '').toUpperCase()
export const STOCK_WORD = { available: '🟢 ว่างพร้อมขาย', reserved: '📌 มีคนจองแล้ว', sold: '✅ ขายแล้ว', transit: '🚚 กำลังมา', pdi: '🔍 กำลังตรวจสภาพ', demo: '🚙 รถทดลองขับ' }

export function carAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  const v = /^(?:รถ)?\s*(?:vin|เลข\s*(?:ตัว)?\s*ถัง|ตัวถัง)\s*(?:เลขท้าย|ลงท้าย|ท้าย)?\s*([A-Za-z0-9-]{4,20})\s*(?:คัน)?(?:นี้)?\s*(?:อยู่(?:ที่)?ไหน|อยู่ตรงไหน|สถานะ(?:อะไร|เป็นไง)?|รุ่นอะไร|สีอะไร|ว่างไหม|มาถึงยัง|ขายยัง|ขายแล้วยัง)$/i.exec(s)
  if (v && /\d/.test(v[1])) return { kind: 'carvin', vin: v[1].toUpperCase() }
  if (/(?:ใคร|ลูกค้า|กี่คน|กี่คิว|มีคน).{0,8}(?:รอ|ต่อ)คิวรถ|(?:รอ|จอง)คิวรถ.{0,10}(?:ใคร|กี่คน|กี่คิว|บ้าง)/.test(s) && !/ล้าง|ซ่อม|ทดลอง|ศูนย์|ชาร์จ/.test(s)) return { kind: 'waitcar' }
  if (/^(?:รถ)?รุ่นไหน.{0,6}(?:ควร|น่า|ต้อง)(?:ดัน|เร่ง|รีบ|โปรโมต|โปรโมท|เชียร์)(?:ขาย)?|^(?:ควร|ต้อง)(?:ดัน|เร่ง)ขาย(?:รถ)?(?:รุ่น)?ไหน/.test(s)) return { kind: 'pushcar' }
  if (/^แบต(?:เตอรี่)?(?:รถ|ev|รถไฟฟ้า)?.{0,6}(?:คันไหน|ใคร).{0,10}(?:เสื่อม|ต่ำ|เช็ก|เช็ค|ตรวจ|แย่|ดู)|(?:รถ)?คันไหน.{0,4}แบต.{0,8}(?:เสื่อม|ต่ำ|แย่)/i.test(s)) return { kind: 'battery' }
  return null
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
