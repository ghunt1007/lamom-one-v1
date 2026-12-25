// (v1.0.1045) ถามหารายชื่อ: "ลูกค้า hot มีใครบ้าง" / "ใครเงียบเกิน 7 วัน" / "ใครยังไม่มีนัด" / "ลูกค้าสนใจ S05 มีใครบ้าง"
// → LAMI ตอบเป็นรายชื่อจริงพร้อมปุ่มโทร/เปิดทันที (ไม่ต้องรอ AI และ AI ล่มก็ยังตอบได้)
// เลือกจากลูกค้าที่ผู้ใช้เห็นเท่านั้น · ฟังก์ชันล้วน ทดสอบได้
import { thaiNumerals } from './lamiCommands.js'

const SRC_LABEL = { facebook: 'Facebook', line: 'LINE', tiktok: 'TikTok', instagram: 'Instagram', phone: 'โทรเข้า', referral: 'คนแนะนำ', event: 'บูธ/อีเวนต์' }
// (v1.0.1498) 'Facebook' ใน Sheet = 'facebook' ในแอป
const srcNorm = v => String(v || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase()

export const LIST_MAX = 10
const DAY = 86400e3
const dayNum = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY
const bkkDate = v => {
  const t = v?.toDate ? v.toDate() : v ? new Date(v) : null
  return t && !isNaN(t) ? new Date(t.getTime() + 7 * 3600e3).toISOString().slice(0, 10) : ''
}
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
// (v1.0.1091) "ลูกค้า hot ที่ไม่ได้ติดต่อเกิน 7 วัน" (ขึ้นต้นด้วยลูกค้า/ลีด ไม่มีคำถาม) ก็นับเป็นคำถามหารายชื่อ
const ASK = /ใครบ้าง|มีใคร|คนไหน|กี่คน|กี่ราย|รายชื่อ|ขอดู|^(?:ช่วย)?\s*(?:สรุป|ลิสต์|list)\s*(?=ลูกค้า|ลีด|lead)|^ใคร|ลูกค้า\s*ใคร|ลีด\s*ใคร|^(?:ลูกค้า|ลีด|lead)/i

// อ่านคำถาม → เงื่อนไข (null = ไม่ใช่คำถามหารายชื่อ)
export function parseListSpec(q) {
  // (v1.0.1524) "ลูกค้าเย็นทั้งหมด" / "ลูกค้า hot ทั้งหมดมีใครบ้าง" = รายชื่อตามระดับความสนใจ (ตัดคำว่า ทั้งหมด ทิ้ง)
  const s = thaiNumerals(String(q || '').trim()).replace(/[?？]+$/, '').trim().replace(/^(ลูกค้า\s*(?:hot|warm|cold|ร้อน|อุ่น|เย็น|🔥))\s*ทั้งหมด/i, '$1')
  if (!s || s.length > 120 || !ASK.test(s)) return null
  // (v1.0.1115) "ลูกค้าที่ยังไม่ได้โทรหาวันนี้" = รายการโทรวันนี้ ไม่ใช่ลูกค้าเงียบ 7 วัน
  if (/ยังไม่(?:ได้)?\s*โทร/.test(s) && /วันนี้/.test(s)) return null
  // (v1.0.1117) "ลูกค้า hot ของเซลส์หนึ่ง" → กรองตามผู้ดูแล (หาชื่อจริงตอนโหลด ถ้าหาไม่เจอให้ AI ตอบ)
  // (v1.0.1495) "ลูกค้า hot ของวิภา" (ชื่อเปล่า) ก็นับ — ชื่อจริงตรวจกับผู้ดูแลอีกชั้น (findSeller) ไม่เจอ = ไม่ใช่คำถามนี้
  const seller = (/(?:ของ|ที่)\s*(?:เซลส์|เซล|คุณ|พี่|น้อง)\s*\S/.test(s) || /^(?!ฉัน|ผม|เรา|หนู|ใคร|ร้าน|ทีม|วันนี้|ตอนนี้|เดือน|สัปดาห์|ยัง)(?:เซลส์\s*|คุณ\s*|พี่\s*|น้อง\s*)?[ก-๙A-Za-z]{2,}\s*มี\s*(?:ลูกค้า|ลีด)/.test(s) || /ของ\s*(?!ฉัน|ผม|เรา|หนู|ตัวเอง|ทีม|ร้าน|โชว์รูม|เดือน|สัปดาห์|อาทิตย์|วันนี้|ปี|ใคร|แต่ละ)[ก-๙A-Za-z]{2,}/.test(s)) && !/ทีม|ทุกคน|แต่ละ/.test(s)
  if (/(?:ควร|ต้อง)\s*(?:โทร|ตาม|ติดต่อ)|ทุกคน|ทั้งหมด|ยอด|เป้า|พนักงาน|ทีม|ที่สุด|ยังไง|อย่างไร|ทำไม|เพราะ/.test(s) || (!seller && /เซลส์/.test(s))) return null
  const temp = /hot|ร้อน|🔥/i.test(s) ? 'hot' : /warm|อุ่น/i.test(s) ? 'warm' : /\bcold\b|เย็น/i.test(s) ? 'cold' : null
  // (v1.0.1496) "ลีดที่ยังไม่มีใครโทร" / "ลูกค้าใหม่ที่ยังไม่เคยติดต่อ" = ไม่เคยมีบันทึกติดต่อเลย (ไม่ใช่เงียบ 7 วัน)
  const never = /(?:ลีด|lead|ลูกค้า)\s*ใหม่.{0,10}ยัง\s*ไม่(?:ได้)?\s*(?:โทร|ติดต่อ|คุย|ทัก)(?!.{0,6}(?:กลับ|ตาม|\d))|ยังไม่มี\s*ใคร\s*(?:โทร|ติดต่อ|คุย|ทัก)|ยังไม่(?:เคย)?\s*(?:ได้)?\s*(?:ถูก)?\s*(?:โทร|ติดต่อ|คุย|ทัก)\s*(?:หา|กลับ)?\s*(?:เลย|สักครั้ง)|ไม่เคย\s*(?:ได้)?\s*(?:โทร|ติดต่อ|คุย)|ใคร\s*ยังไม่(?:ได้)?\s*(?:โทร|ติดต่อ)\s*(?:หา)?\s*(?:ลูกค้า|ลีด)\s*ใหม่/.test(s) && !/\d{1,3}\s*วัน/.test(s)
  const qm = never ? null : s.match(/(?:เงียบ|ไม่ได้(?:ติดต่อ|คุย|โทร|ติดตาม|ตาม)|หาย)\s*(?:ไป)?\s*(?:เกิน|มา|นาน)?\s*(\d{1,3})?\s*(?:วัน)?/)
  const quietDays = qm ? (+qm[1] || 7) : null
  const newToday = /(?:ลีด|lead|ลูกค้า)\s*ใหม่/i.test(s) && (!never || /วันนี้/.test(s))
  const noFu = /(?:ยัง)?ไม่(?:มี|ได้)\s*นัด/.test(s)
  const mm = s.match(/สนใจ\s*(?:รุ่น)?\s*([A-Za-z0-9ก-๙][A-Za-z0-9ก-๙ .\-]{1,24}?)\s*(?=\s(?:แต่|ยังไม่|ที่ยัง)|แต่|ยังไม่|มีใคร|ใครบ้าง|คนไหน|กี่คน|กี่ราย|มี|บ้าง|$)/)
  let model = mm ? mm[1].trim().toLowerCase() : null
  // (v1.0.1126) "สนใจแต่ติดเรื่องราคา" ไม่ใช่ชื่อรุ่น
  if (model && /^(?:แต่|ที่|และ|ยัง|อยู่|มาก|จะ|แล้ว|ติด)/.test(model)) model = null
  // (v1.0.1491) "ลูกค้าคนนี้สนใจรุ่นอะไร" = ถามข้อมูล ไม่ใช่ชื่อรุ่น
  if (model && /^(?:อะไร|ไหน|รุ่นไหน|รุ่นอะไร|ยี่ห้อ|แบบไหน|คันไหน)/.test(model)) model = null
  // (v1.0.1115) "สนใจรถไฟฟ้า / EV / ไฮบริด" = ประเภทรถ ไม่ใช่ชื่อรุ่น → เทียบกับรุ่นในฐานข้อมูลรถตามชนิดเชื้อเพลิง
  const fuel = model && /^(?:รถ)?\s*(?:ไฟฟ้า|ev|bev)(?:\s*100\s*%)?$/i.test(model) ? 'ev' : model && /^(?:รถ)?\s*(?:ไฮบริด|hybrid|hev|phev|ปลั๊กอิน)/i.test(model) ? 'hybrid' : null
  if (fuel) model = null
  const leadsOnly = /ลีด|lead/i.test(s) && !/prospect/i.test(s)
  // (v1.0.1120) "ลีดจากเฟซบุ๊กที่ยังไม่มีนัด" → กรองช่องทางด้วย (เดิมไม่กรอง ได้ลีดทุกช่องทาง)
  const SRC = [['facebook', /เฟส|เฟซ|facebook|\bfb\b/i], ['line', /ไลน์|\bline\b/i], ['tiktok', /ติ๊?ก\s*ต[็่]?[อ๊]*ก|tiktok/i], ['instagram', /ไอจี|instagram|\big\b/i], ['phone', /โทรเข้า/], ['referral', /แนะนำ|บอกต่อ/], ['event', /บูธ|อีเวนต์|event/i]]
  const source = /จาก|ช่องทาง|ที่มา/.test(s) ? (SRC.find(([, re]) => re.test(s)) || [])[0] || null : null
  if (!temp && !quietDays && !newToday && !noFu && !model && !fuel && !never && !(seller && /ลูกค้า|ลีด/.test(s)) && !(source && !/เดือน|สัปดาห์|อาทิตย์|วันนี้|เมื่อวาน|ปี/.test(s))) return null
  // (v1.0.1498) "ลิสต์ลูกค้าจากเฟสบุ๊ค" / "ลูกค้าจากไลน์ที่ยังไม่จอง" = รายชื่อตามช่องทางอย่างเดียวก็ได้
  return { temp, quietDays, newToday, noFu, model, ...(never ? { never: true } : {}), ...(fuel ? { fuel } : {}), ...(source ? { source } : {}), ...(seller ? { seller: true } : {}), leadsOnly, countOnly: /กี่คน|กี่ราย/.test(s) }
}

export function listLabel(spec) {
  return [spec.newToday ? 'ลีดใหม่วันนี้' : spec.leadsOnly ? 'ลีด' : 'ลูกค้า', spec.temp ? spec.temp.toUpperCase() : '',
    spec.model ? `สนใจ ${spec.model.toUpperCase()}` : '', spec.sellerName ? `ของ ${spec.sellerName}` : '', spec.source ? `จาก ${SRC_LABEL[spec.source]}` : '', spec.fuel ? `สนใจ${spec.fuel === 'ev' ? 'รถไฟฟ้า' : 'รถไฮบริด'}` : '', spec.quietDays ? `เงียบ ≥ ${spec.quietDays} วัน` : '', spec.never ? 'ที่ยังไม่เคยติดต่อเลย' : '', spec.noFu ? 'ยังไม่มีนัด' : ''].filter(Boolean).join(' ')
}

// catalog = รุ่นรถจากฐานข้อมูล [{ model, fuel }] ใช้เมื่อถามตามประเภทรถ (spec.fuel)
export function listTargets({ customers = [], followups = [], today, spec, catalog = [] }) {
  const FUELS = { ev: ['BEV'], hybrid: ['Hybrid', 'PHEV'] }
  const fuelModels = spec?.fuel ? [...new Set(catalog.filter(v => (FUELS[spec.fuel] || []).includes(v.fuel)).map(v => String(v.model || '').toLowerCase().replace(/[\s\-]+/g, '')).filter(m => m.length >= 2))] : []
  if (!spec) return { list: [], total: 0 }
  const pending = new Set(followups.filter(f => f && !f.deleted && f.status === 'pending').map(f => f.customerId))
  const t = dayNum(today)
  const quiet = c => { const last = bkkDate(c.lastContactAt) || bkkDate(c.createdAt); return last ? t - dayNum(last) : 0 }
  const hit = customers.filter(c => {
    if (!c || c.deleted || c.isLost || c.stage === 'delivered' || c.bookingId) return false
    if (spec.leadsOnly ? c.stage !== 'lead' : !['lead', 'pp'].includes(c.stage)) return false
    if (spec.temp && c.temperature !== spec.temp) return false
    if (spec.source && ![spec.source, SRC_LABEL[spec.source]].map(srcNorm).includes(srcNorm(c.source))) return false
    if (spec.newToday && bkkDate(c.createdAt) !== today) return false
    if (spec.fuel && !fuelModels.some(m => String(c.interestedModel || '').toLowerCase().replace(/[\s\-]+/g, '').includes(m))) return false
    if (spec.model && !String(c.interestedModel || '').toLowerCase().replace(/[\s\-]+/g, '').includes(String(spec.model).replace(/[\s\-]+/g, ''))) return false
    if (spec.sellerName && String(c.assignedTo || '').trim() !== spec.sellerName) return false
    if (spec.quietDays && quiet(c) < spec.quietDays) return false
    if (spec.never && (bkkDate(c.lastContactAt) || c.lastCallAt || c.contactCount > 0)) return false
    if (spec.noFu && pending.has(c.id)) return false
    return true
  }).map(c => ({ c, quiet: quiet(c), hasFu: pending.has(c.id) }))
  const rank = { hot: 0, warm: 1, cold: 2 }
  hit.sort((a, b) => (rank[a.c.temperature] ?? 3) - (rank[b.c.temperature] ?? 3) || b.quiet - a.quiet)
  // (v1.0.1631) ไม่มีใครที่ยังคุยอยู่ แต่มีลูกค้าระดับนี้ที่จอง/ส่งมอบแล้ว → บอกให้ชัด (ไม่ใช่ "ไม่มีลูกค้า HOT เลย")
  // (v1.0.1654) ใช้กับรุ่นที่สนใจ/แหล่งที่มาด้วย ("ลูกค้าที่สนใจ S07" แต่ทุกคนจองไปแล้ว)
  const attrs = spec.temp || spec.model || spec.source
  const booked = !hit.length && attrs && !spec.quietDays && !spec.never && !spec.noFu && !spec.newToday ? customers.filter(c => c && !c.deleted && !c.isLost && (c.bookingId || c.stage === 'delivered' || c.stage === 'booked' || c.stage === 'booking')
    && (!spec.temp || c.temperature === spec.temp)
    && (!spec.model || String(c.interestedModel || '').toLowerCase().replace(/[\s\-]+/g, '').includes(String(spec.model).replace(/[\s\-]+/g, '')))
    && (!spec.source || [spec.source, SRC_LABEL[spec.source]].map(srcNorm).includes(srcNorm(c.source)))
    && (!spec.sellerName || String(c.assignedTo || '').trim() === spec.sellerName)).length : 0
  return { list: hit.slice(0, LIST_MAX), total: hit.length, ...(booked ? { booked } : {}) }
}

export function listCommands(list) {
  return list.map(({ c, quiet, hasFu }) => {
    const desc = [c.temperature ? c.temperature.toUpperCase() : '', c.interestedModel ? '🚗 ' + c.interestedModel : '',
      // (v1.0.1496) ไม่เคยติดต่อเลย ≠ "ติดต่อวันนี้"
      !bkkDate(c.lastContactAt) ? `${quiet > 0 ? `เข้ามา ${quiet} วัน` : 'เข้ามาวันนี้'} · ยังไม่เคยติดต่อ` : quiet > 0 ? `เงียบ ${quiet} วัน` : 'ติดต่อวันนี้', hasFu ? 'มีนัดแล้ว' : 'ยังไม่มีนัด'].filter(Boolean).join(' · ')
    const phone = String(c.phone || '').replace(/[^\d+]/g, '')
    return phone.length >= 9
      ? { kind: 'tel', customer: c, phone, label: `📞 ${fullName(c)}`, desc }
      : { kind: 'open', customer: c, label: `👤 ${fullName(c)}`, desc }
  })
}

export function listIntro(spec, { list, total, booked = 0 }) {
  const who = listLabel(spec)
  // (v1.0.1495) ถามแค่ "ลูกค้าของ X" → บอกให้ชัดว่านับเฉพาะคนที่ยังคุยอยู่
  const onlySeller = spec.sellerName && !spec.temp && !spec.quietDays && !spec.newToday && !spec.noFu && !spec.model && !spec.fuel && !spec.source
  if (!total && booked) return `ไม่มี "${who}" ที่ยังคุยอยู่ — ${spec.temp && !spec.model && !spec.source ? 'ลูกค้าระดับนี้' : 'ลูกค้ากลุ่มนี้'} ${booked} คนจอง/ส่งมอบแล้ว (ดูได้ที่หน้าใบจอง)`
  if (!total) return onlySeller ? `👥 ${spec.sellerName} ยังไม่มีลูกค้าที่กำลังคุยอยู่ (ไม่นับที่จอง/ส่งมอบแล้ว หรือเสียดีล)` : `ไม่มีใครตรงเงื่อนไข "${who}" ในรายชื่อที่คุณดูแลตอนนี้`
  if (onlySeller) return `👥 ลูกค้าที่ ${spec.sellerName} กำลังคุยอยู่ — ${total} คน (ไม่นับที่จอง/ส่งมอบแล้ว)${total > list.length ? ` · แสดง ${list.length} คนแรก` : ''}${spec.countOnly ? '' : ' · กดโทรหรือเปิดได้เลย'}`
  return `👥 ${who} — ${total} คน${total > list.length ? ` (แสดง ${list.length} คนแรก เรียงจากร้อนและเงียบนานสุด)` : ''}${spec.countOnly ? '' : ' · กดโทรหรือเปิดได้เลย'}`
}

// คำสั่งต่อยอดที่กดได้ทันที เช่น "นัดลูกค้า hot ทุกคนพรุ่งนี้ 10 โมง"
export function listFollowUp(spec, { total }) {
  if (!total) return ''
  const who = [spec.leadsOnly || spec.newToday ? 'ลีด' : 'ลูกค้า', spec.newToday ? 'ใหม่วันนี้' : '', spec.temp || '', spec.quietDays ? `ที่เงียบเกิน ${spec.quietDays} วัน` : ''].filter(Boolean).join(' ')
  return spec.model || spec.sellerName || spec.fuel || spec.source ? '' : `นัดโทร${who} ทุกคน พรุ่งนี้ 10 โมง`
}
