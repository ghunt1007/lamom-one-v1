// (v1.0.2863) 📚 ไฟล์เดียวมีหลายเอกสาร (สแกนรวม: ใบจอง + สลิป + บัตรประชาชน, สลิป 2 ใบในรูปเดียว, เอกสารของลูกค้า 2 คน)
// เดิม AI เลือกได้ประเภทเดียว → เอกสารที่เหลือหายไปเงียบๆ
// ตอนนี้ AI บอกฉบับที่เหลือใน "others" → ระบบอ่านไฟล์เดิมซ้ำทีละฉบับ แยกบันทึกคนละที่
// ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js)
import { nearName } from './personKey.js'
import { looseText, looseCategory } from './looseRead.js'

export const MULTI_MAX = 6 // อ่านต่อให้เองไม่เกินกี่ฉบับ (LINE ใช้ 3 — ต้องตอบทันเวลา)
// ตารางหลายแถวที่เป็นเอกสารฉบับเดียวอยู่แล้ว — AI ชอบเผลอนับแต่ละแถวเป็นคนละฉบับ
const LISTS = ['lead_list', 'delivery_plan', 'plate_list', 'booking_list', 'stock_list', 'commission_list', 'finance_list', 'finance_payout', 'price_list', 'accessory_list']

export const OTHERS_PROMPT = `1.1) ไฟล์เดียวอาจมีเอกสารหลายฉบับรวมกัน (สแกนรวม หรือถ่ายหลายใบ) เช่น ใบจอง + สลิปโอนเงิน + บัตรประชาชน, สลิป 2 ใบ, เอกสารของลูกค้า 2 คน
ให้ category และข้อมูลทั้งหมดเป็นของฉบับแรก/ฉบับหลักฉบับเดียว แล้วใส่ฉบับที่เหลือใน "others":[{"category":"ประเภทตามข้อ 1","title":"ชื่อสั้นๆ ที่แยกจากฉบับอื่นได้ (เช่น สลิป 5,000 บาท 21/12)","who":"ชื่อลูกค้าในฉบับนั้น","pages":"เลขหน้า เช่น 3-4"}] (สูงสุด 6)
ไม่นับเป็นหลายฉบับ: เอกสารหลายหน้าเรื่องเดียวกัน · ตารางหลายแถว · บัตรประชาชน/ทะเบียนบ้าน/สลิปเงินเดือน/Statement ของคนเดียวกัน (รวมเป็น customer_doc ฉบับเดียว ใส่ครบใน docTypes) · แคมเปญหลายข้อในประกาศเดียว · มีฉบับเดียว = "others":[]`

/** คำตอบ AI → รายการฉบับที่เหลือ (ตัดของซ้ำ/ของที่ไม่ใช่คนละฉบับ) */
export function cleanOthers(raw, category, cats = {}, { who = '' } = {}) {
  if (!Array.isArray(raw)) return []
  const seen = new Set(), out = []
  const nm = s => looseText(s).replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, ' ').trim()
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const cat = looseCategory(x.category, cats)
    if (!cat || cat === 'other') continue
    if (cat === category && LISTS.includes(cat)) continue
    const o = { category: cat, title: looseText(x.title).slice(0, 80), who: nm(x.who).slice(0, 80), pages: looseText(x.pages).replace(/[^\d,\-– ]/g, '').trim().slice(0, 20) }
    // เอกสารไฟแนนซ์ของคนเดียวกัน = ฉบับเดียว (docTypes รวมไว้แล้ว)
    if (cat === 'customer_doc' && category === 'customer_doc' && (!o.who || !nm(who) || nearName(o.who, nm(who)))) continue
    const key = cat === 'customer_doc' ? `${cat}|${o.who}` : `${cat}|${o.title}|${o.who}|${o.pages}`
    if (seen.has(key)) continue
    seen.add(key); out.push(o)
    if (out.length >= MULTI_MAX) break
  }
  return out
}

export const partLabel = (o = {}, cats = {}) => `${cats[o.category]?.icon || '📄'} ${o.title || cats[o.category]?.label || 'เอกสาร'}${o.who && !String(o.title || '').includes(o.who) ? ` · ${o.who}` : ''}${o.pages ? ` (หน้า ${o.pages})` : ''}`

/** คำสั่งตอนอ่านไฟล์เดิมซ้ำ: เอาเฉพาะฉบับนี้ */
export function partHint(o = {}, cats = {}) {
  return `ไฟล์นี้มีเอกสารหลายฉบับ รอบนี้ให้อ่านเฉพาะฉบับนี้เท่านั้น: "${o.title || cats[o.category]?.label || ''}"${o.who ? ` ของ ${o.who}` : ''}${o.pages ? ` (หน้า ${o.pages})` : ''} ประเภท ${o.category} — ข้อมูลทุกช่องต้องมาจากฉบับนี้ ห้ามเอาของฉบับอื่นมาปน และใส่ "others":[]`
}

export const pagesHint = n => `มี ${n} รูป เรียงตามลำดับ — ถ้าเป็นเอกสารฉบับเดียวกันหลายหน้าให้อ่านรวมกัน ถ้าเป็นคนละฉบับให้อ่านฉบับแรก แล้วใส่ที่เหลือใน others ตามข้อ 1.1 (pages = รูปที่เท่าไร)`

export function othersLine(list = [], cats = {}, doing = 'กำลังอ่านต่อให้ทีละฉบับ') {
  return list.length ? `📚 ไฟล์นี้มี ${list.length + 1} เอกสาร — ${doing}: ${list.map(o => partLabel(o, cats)).join(' · ')}` : ''
}
