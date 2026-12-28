// (v1.0.3266) หาคู่แข่งของรถเราจากแคตตาล็อกจริงในระบบ + เทียบทีละข้อ — เดิมหน้าคู่แข่งใช้สเปก/ราคาที่พิมพ์ค้างไว้ในโค้ดและเก่าแล้ว
// ฟังก์ชันล้วน · ช่องไหนฝั่งใดฝั่งหนึ่งไม่มีข้อมูล = ไม่ตัดสินว่าใครดีกว่า
import { DEALER_BRANDS } from '../data/vehicleList.js'
const n = v => (Number(v) > 0 ? Number(v) : null)
export const kwh = v => { const m = String(v?.battery || '').match(/(\d+(?:\.\d+)?)\s*kWh/i); return m ? Number(m[1]) : null }
export const isOurs = v => DEALER_BRANDS.some(d => String(v?.brand || '').toLowerCase().includes(d))
export const vName = v => [v.brand, v.model, v.variant].filter(Boolean).join(' ')
const plug = f => (/BEV|EV$/i.test(f || '') && !/PHEV|REEV|HEV/i.test(f || '') ? 'ev' : /PHEV|REEV|EREV/i.test(f || '') ? 'plug' : 'fuel')

/** คู่แข่งใกล้เคียง: ตัวถังเดียวกัน ราคาใกล้กันก่อน รุ่นละ 1 ตัวย่อย */
export function rivalsOf(car, all = [], { max = 6, band = 0.3 } = {}) {
  if (!car || !n(car.price)) return []
  const best = new Map()
  for (const v of all) {
    if (!v || isOurs(v) || !n(v.price) || v.bodyType !== car.bodyType) continue
    const gap = Math.abs(v.price - car.price) / car.price
    if (gap > band) continue
    const score = gap + (plug(v.fuel) === plug(car.fuel) ? 0 : 0.2), k = `${v.brand}|${v.model}`
    if (!best.has(k) || best.get(k).score > score) best.set(k, { v, score })
  }
  return [...best.values()].sort((a, b) => a.score - b.score).slice(0, max).map(x => x.v)
}

const F = [
  ['price', 'ราคา', v => n(v.price), x => '฿' + x.toLocaleString('th-TH'), 'low', d => `ถูกกว่า ฿${d.toLocaleString('th-TH')}`],
  ['range', 'ระยะวิ่ง', v => n(v.range), x => `${x.toLocaleString('th-TH')} กม.`, 'high', d => `วิ่งไกลกว่า ${d} กม.`],
  ['battery', 'แบตเตอรี่', kwh, x => `${x} kWh`, 'high', d => `แบตใหญ่กว่า ${Math.round(d * 10) / 10} kWh`],
  ['power', 'กำลัง', v => n(v.power), x => `${x} แรงม้า`, 'high', d => `แรงกว่า ${d} แรงม้า`],
  ['dc', 'ชาร์จเร็ว DC', v => n(v.chargeDC), x => `${x} kW`, 'high', d => `ชาร์จเร็วกว่า ${d} kW`],
  ['wheelbase', 'ฐานล้อ', v => n(v.wheelbase), x => `${x.toLocaleString('th-TH')} มม.`, 'high', d => `ฐานล้อยาวกว่า ${d} มม.`],
  ['boot', 'ที่เก็บของท้าย', v => n(v.bootSpace), x => `${x} ลิตร`, 'high', d => `ท้ายใหญ่กว่า ${d} ลิตร`],
  ['airbags', 'ถุงลม', v => n(v.airbags), x => `${x} ใบ`, 'high', d => `ถุงลมมากกว่า ${d} ใบ`],
]
/** → { rows: [{ label, a, b, win }], ahead, behind } · win = 'a' | 'b' | '' */
export function compareCars(a, b) {
  const rows = [], ahead = [], behind = []
  // ระยะวิ่งวัดคนละแบบ (ไฟฟ้าล้วน vs ปลั๊กอิน/น้ำมัน) เทียบกันตรงๆ ไม่ได้
  const sameType = plug(a.fuel) === plug(b.fuel)
  for (const [key, label, get, fmt, dir, say] of F) {
    const x = get(a), y = get(b)
    if (x == null && y == null) continue
    const fair = x != null && y != null && (sameType || !['range', 'battery', 'dc'].includes(key))
    const win = !fair || x === y ? '' : (dir === 'low' ? x < y : x > y) ? 'a' : 'b'
    if (win === 'a') ahead.push(say(Math.abs(x - y)))
    if (win === 'b') behind.push(say(Math.abs(x - y)))
    rows.push({ key, label, a: x == null ? '—' : fmt(x), b: y == null ? '—' : fmt(y), win })
  }
  if (a.warranty || b.warranty) rows.push({ key: 'warranty', label: 'รับประกัน', a: a.warranty || '—', b: b.warranty || '—', win: '' })
  return { rows, ahead, behind, sameType }
}
/** ข้อความให้เซลส์คัดลอก — มีเฉพาะข้อที่เราเหนือกว่าจริง */
export function pitchText(a, b) {
  const { ahead } = compareCars(a, b)
  return [`${vName(a)} เทียบกับ ${vName(b)}`, ...ahead.map(x => `✅ ${x}`), a.warranty ? `🛡 รับประกัน ${a.warranty}` : '', 'ราคาและโปรโมชันขอเช็กยืนยันให้อีกครั้งก่อนตัดสินใจนะครับ/ค่ะ'].filter(Boolean).join('\n')
}
