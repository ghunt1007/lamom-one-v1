// (v1.0.2931) "นับสต็อกล่าสุดเป็นไง" / "รถหายกี่คัน" → ผลตรวจนับรอบล่าสุด (LINE + LAMI) · ฟังก์ชันล้วน
import { dmy } from './format.js'

const COUNT = /(?:ตรวจ)?นับ\s*(?:สต็?อก|รถ)|stock\s*audit/i
const LOST = /^(?:ตอนนี้)?\s*(?:มี)?\s*รถ\s*(?:ใน)?(?:สต็?อก)?\s*(?:คันไหน|กี่คัน)?\s*(?:หาย|หาไม่เจอ)\s*(?:ไป)?\s*(?:กี่คัน|คันไหน|ไหม|มั้ย|บ้าง|หรือเปล่า)?(?:บ้าง)?$/
export function isStockCountAsk(q = '') {
  const s = String(q).trim().replace(/\s*(?:ครับ|ค่ะ|คะ|[?？])+$/, '')
  if (s.length > 50 || /วิธี|ยังไง(?:$|ดี)|เตือน|ต้อง|จะ|พรุ่งนี้/.test(s) && !/เป็นยังไง/.test(s)) return false
  return LOST.test(s) || (COUNT.test(s) && /ล่าสุด|ผล|เมื่อไหร่|เมื่อไร|วันไหน|เป็นไง|เป็นยังไง|ครบ|หาย|หรือยัง|รึยัง/.test(s))
}

export function stockCountAnswer(rows = [], today = '') {
  const l = (rows || []).filter(a => a && !a.deleted && a.date).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  const how = '💡 นับแล้วถ่ายรูปใบนับ (หรือส่ง Excel) โยนให้ AI ได้เลย ระบบเทียบกับสต็อกให้'
  if (!l.length) return { n: 0, text: `📋 ยังไม่เคยบันทึกผลตรวจนับสต็อก\n${how}` }
  const a = l[0], miss = a.missing || [], extra = a.extra || []
  const days = Math.round((Date.parse(today) - Date.parse(String(a.date).slice(0, 10))) / 864e5)
  return { n: miss.length, text: [
    `📋 ตรวจนับล่าสุด ${dmy(String(a.date).slice(0, 10))}${days > 0 ? ` (${days} วันก่อน)` : ''}${a.by ? ` · ${a.by}` : ''}${a.place ? ` · เฉพาะ${a.place}` : a.partial ? ' · นับบางส่วน' : ''}`,
    `พบ ${Number(a.found) || 0}/${Number(a.total) || 0} คัน${a.moved ? ` · อยู่ผิดที่ ${a.moved}` : ''}`,
    ...(miss.length ? [`🚨 หาไม่เจอ ${miss.length} คัน:`, ...miss.slice(0, 10).map(v => `• ${v.model || 'รถ'} …${String(v.vin || '-').slice(-6)}`), ...(miss.length > 10 ? [`• …และอีก ${miss.length - 10} คัน`] : [])] : ['✅ ไม่มีคันที่หาไม่เจอ']),
    ...(extra.length ? [`❓ นับเจอแต่ไม่มีในสต็อก ${extra.length} คัน`] : []),
    ...(days > 35 ? [how] : []),
  ].join('\n') }
}

/** "มีรถเดโมไหม" → คันที่ตั้งสถานะทดลองขับในสต็อก */
export function demoCarAnswer(cars = []) {
  const l = (cars || []).filter(v => v && !v.deleted && v.status === 'demo')
  if (!l.length) return { n: 0, text: '🚗 ในสต็อกยังไม่มีคันที่ตั้งสถานะ "ทดลองขับ" — ตั้งได้ที่หน้าสต็อก แตะคันนั้น แล้วเปลี่ยนสถานะ' }
  return { n: l.length, text: [`🚗 รถทดลองขับ ${l.length} คัน`,
    ...l.slice(0, 12).map(v => `• ${[v.model, v.variant].filter(Boolean).join(' ') || 'รถ'}${v.color ? ` สี${String(v.color).replace(/^สี/, '')}` : ''}${v.location ? ` · 📍 ${v.location}` : ''}`),
    ...(l.length > 12 ? [`• …และอีก ${l.length - 12} คัน`] : [])].join('\n') }
}

// (v1.0.3117) "รถทดลองขับคันไหนว่าง" / "ใครยืมรถทดลองขับอยู่" / "รถทดลองขับวิ่งไปกี่กิโล" → จากหน้ารถทดลองขับ (demo_fleet)
export function isDemoFleetAsk(q = '') {
  const s = String(q || '').replace(/\s+/g, '')
  if (s.length <= 40 && /(?:ทดลองขับ|เดโม|demo)(?:คัน|ตัว)(?:ไหน|ไร)ว่าง|(?:คัน|ตัว)(?:ไหน|ไร)ว่าง.{0,6}(?:ทดลองขับ|ลองขับ)/i.test(s)) return true // (v1.0.3138) "S07 ทดลองขับคันไหนว่าง"
  return s.length <= 50 && /รถ(?:ทดลองขับ|เดโม|demo|เทสไดร(?:ฟ|ฟ์|์ฟ))/i.test(s) && /ว่าง|ใช้อยู่|ใครใช้|ยืม|ออกไป|กี่กิโล|กี่โล|ไมล์|แบต|ชาร์จ|สถานะ|อยู่ไหน|พร้อม|คันไหน|กี่คัน|ประกัน|ล้าง/.test(s) && !/นัด|จอง|ลูกค้า(?:คน)?ไหน.*(?:ขับ|ลอง)|ผล/.test(s)
}
const ST_TH = { available: '✅ ว่าง', in_use: '🚗 ออกทดลองขับอยู่', charging: '🔌 ชาร์จอยู่', maintenance: '🛠 ซ่อม/ดูแล' }
export function demoFleetAnswer(cars = [], { today = '' } = {}) {
  const l = (cars || []).filter(c => c && !c.deleted)
  if (!l.length) return { n: 0, text: '🚗 ยังไม่ได้ใส่รถทดลองขับในแอป — เพิ่มได้ที่หน้า "รถทดลองขับ" (เมนูสต็อก)' }
  const free = l.filter(c => c.status === 'available'), out = l.filter(c => c.status === 'in_use')
  const line = c => `• ${c.model || 'รถ'}${c.plate ? ` (${c.plate})` : ''} — ${ST_TH[c.status] || c.status || '-'}${Number(c.soc) >= 0 && c.soc !== '' && c.soc != null ? ` · แบต ${Math.round(Number(c.soc))}%` : ''}${Number(c.mileage) > 0 ? ` · ${Number(c.mileage).toLocaleString('en-US')} กม.` : ''}${c.status === 'in_use' && c.note ? `\n   ${String(c.note).slice(0, 120)}` : ''}`
  const dn = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5
  const insSoon = today ? l.filter(c => /^\d{4}-\d{2}-\d{2}/.test(String(c.insuranceExp || '')) && dn(c.insuranceExp) - dn(today) <= 30) : []
  return { n: l.length, text: [`🚗 รถทดลองขับ ${l.length} คัน · ว่าง ${free.length} · ออกอยู่ ${out.length}`, ...l.slice(0, 15).map(line),
    ...insSoon.map(c => `⚠️ ประกัน ${c.model || 'รถ'}${c.plate ? ` (${c.plate})` : ''} ${dn(c.insuranceExp) < dn(today) ? 'หมดแล้ว' : 'หมด'} ${String(c.insuranceExp).slice(8, 10)}/${String(c.insuranceExp).slice(5, 7)}/${Number(String(c.insuranceExp).slice(0, 4)) + 543}`),
    free.length ? '' : '💡 ตอนนี้ไม่มีคันว่าง — นัดลูกค้าหลังคันที่ออกอยู่กลับมา'].filter(Boolean).join('\n') }
}
