// (v1.0.2945) 🎁 ใบเบิก/ใบสรุปของแถม-ของแต่งของลูกค้าที่จองแล้ว → รายการของในใบจอง (ข้อมูลการขาย)
// ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE ผ่าน docLinks.js · ไม่ทับยอดที่คนกรอกไว้แล้ว
import { saleOf, saleTotals } from './saleDoc.js'

const k = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const num = v => Number(String(v ?? '').replace(/,/g, '')) || 0
const baht = n => `${Number(n || 0).toLocaleString('en-US')} บาท`
const label = i => `${i.name}${i.detail && i.detail !== 'แถม' ? ` (${i.detail})` : ''}`

/** รายการใหม่ + ยอดที่เปลี่ยน + คำเตือน (patch ว่าง = ลงครบแล้ว) */
export function giftPlan(x, b) {
  const s = saleOf(b), items = s.items.map(i => ({ ...i })), rows = [], warn = []
  const t0 = saleTotals(b, s)
  let added = 0
  for (const g of x.items || []) {
    const free = g.free || !(g.price > 0), field = free ? 'giftValue' : 'salePrice'
    const old = items.find(i => k(i.name) === k(g.name) && (!k(g.detail) || !k(i.detail) || k(i.detail) === 'แถม' || k(i.detail) === k(g.detail)))
    const have = old && (num(old.giftValue) > 0 || num(old.salePrice) > 0 || old.campaign)
    if (have) {
      if (g.price > 0 && num(old[field]) !== g.price) warn.push(`${g.name}: ในใบจองเป็น${num(old.salePrice) > 0 ? `ขาย ${baht(old.salePrice)}` : `แถม${num(old.giftValue) > 0 ? ` ${baht(old.giftValue)}` : ''}`} แต่ในใบนี้เป็น${free ? 'แถม' : 'ขาย'} ${baht(g.price)} — ไม่แก้ให้ ตรวจอีกครั้ง`)
      continue
    }
    const detail = g.detail || old?.detail || (free && !(g.price > 0) ? 'แถม' : '')
    const next = { cost: '', giftValue: '', salePrice: '', campaign: false, ...(old || { name: g.name }), detail, ...(g.price > 0 ? { [field]: g.price } : {}) }
    if (old && old.detail === next.detail && !(g.price > 0)) continue
    if (old) Object.assign(old, next); else items.push(next)
    if (!free) added += g.price
    if (g.price >= 100000) warn.push(`${g.name} ${baht(g.price)} สูงผิดปกติ — ตรวจตัวเลขก่อนบันทึก`)
    rows.push(`${free ? '🎁 แถม' : '🛒 ลูกค้าซื้อ'} ${label(next)}${g.price > 0 ? ` ${baht(g.price)}` : ''}`)
  }
  if (!rows.length) return { patch: {}, rows, warn }
  const sale = { ...(b.sale || {}), items }
  // ใบที่ทำจากใบเสนอราคา: จำส่วนต่างที่อยู่ในยอดจัดไว้ ของที่เพิ่มทีหลังจึงเก็บเพิ่มวันรับรถ ไม่หลุดเข้ายอดจัด
  if (s.loanShift == null && t0.inLoan) sale.loanShift = t0.inLoan
  const t1 = saleTotals(b, saleOf({ ...b, sale }))
  if (added > 0) rows.push(`ยอดที่ต้องเก็บวันรับรถเพิ่มขึ้น ${baht(added)}`)
  if (added > 0 && num(b.accessories) > 0 && !s.items.some(i => num(i.salePrice) > 0)) warn.push(`ใบจองมีค่าของแต่งรวม ${baht(b.accessories)} อยู่แล้ว — ตรวจว่าไม่ใช่รายการเดียวกัน`)
  if (num(s.giftBudget) > 0 && t1.giftLeft < 0) warn.push(`ของแถมรวมเกินงบ ${baht(-t1.giftLeft)}`)
  return { patch: { sale }, rows, warn, names: rows.length }
}

// ── พิมพ์สั่งใน LINE/LAMI: "แถมฟิล์มให้วิภา" · "ใส่ของแถมวิภา ฟิล์ม 8000 พรม" · "วิภาซื้อชุดแต่งเพิ่ม 15000" ──
const GOODS = '(?:ฟิล์ม|พรม|กล้อง|ชุดแต่ง|เคลือบ|ที่ชาร์จ|วอลล์?ชาร์จ|wall\\s*(?:box|charge)|กรอบป้าย|ผ้ายาง|ถาดท้าย|ม่าน|กันสาด|คิ้ว|สปอยเลอร์|ล้อแม็กซ?์?|ร่ม|ประกัน(?:ภัย)?|พ\\.?ร\\.?บ\\.?|บัตรเติม|ค่าจดทะเบียน|ผ้าคลุม|เบาะ|แร็ค|บันไดข้าง|v2l)'
const WHO = '(?:คุณ\\s*|ลูกค้า\\s*|พี่\\s*|น้อง\\s*)?([ก-๙]{2,20}?(?:\\s[ก-๙]{2,20}?)?|0\\d{8,9}|[A-Za-z]{1,5}-?\\d{3,})'
const NOT_WHO = /^(?:ลูกค้า|ใคร|ทุก|รถ|ของ|อะไร|เท่า|ผม|ฉัน|หนู|เรา|เขา|แล้ว|ไม่|มี|โปร|แคมเปญ|ด้วย|ให้|ขอ|อยาก|จะ|ยัง|เดือน|วัน|รุ่น|คน|ร้าน|เซลส์|ทีม)/
const PRICE = '([\\d,]+(?:\\.\\d+)?)\\s*(หมื่น|พัน|k)?\\s*(?:บาท)?'
const money = (n, u) => Math.round(num(n) * ({ หมื่น: 1e4, พัน: 1e3, k: 1e3 }[String(u || '').toLowerCase()] || 1))
const SPLIT = new RegExp(`\\s*(?:,(?!\\d{3})|\\+|และ|กับ|\\s(?=${GOODS}))\\s*`, 'i')
function goods(txt, free) {
  return String(txt || '').trim().split(SPLIT).map(p => {
    const m = p.trim().match(new RegExp(`^(${GOODS}.*?)(?:\\s*${PRICE})?$`, 'i'))
    // ตัวเลขน้อยกว่า 100 = จำนวน/สเปก ไม่ใช่ราคา ("ฟิล์ม 60")
    if (!m) return null
    const price = m[2] ? money(m[2], m[3]) : 0
    return price && price < 100 ? { name: p.trim(), detail: '', price: 0, free } : { name: m[1].trim(), detail: '', price, free }
  })
}
const TYPED = [
  [new RegExp(`^(?:ช่วย|รบกวน)?\\s*(?:ใส่|เพิ่ม|ลง|บันทึก)\\s*(?:รายการ)?\\s*ของ(แถม|แต่ง)\\s*(?:ให้|ของ)?\\s*${WHO}\\s+(${GOODS}.*)$`, 'i'), m => [m[2], m[3], m[1] === 'แถม']],
  [new RegExp(`^(?:ช่วย)?\\s*(?:แถม|ฟรี)\\s*(${GOODS}.*?)\\s*ให้\\s*${WHO}$`, 'i'), m => [m[2], m[1], true]],
  [new RegExp(`^(?:เรา)?\\s*แถมให้\\s*${WHO}\\s+(${GOODS}.*)$`, 'i'), m => [m[1], m[2], true]],
  [new RegExp(`^${WHO}\\s*(?:ขอ)?\\s*(?:ซื้อ|สั่ง|เอา)\\s*(${GOODS}[^\\d]*?)\\s*(?:เพิ่ม)?\\s*${PRICE}$`, 'i'), m => [m[1], `${m[2]} ${m[3]}${m[4] || ''}`, false]],
]

/** → { q, items:[{name,price,free}] } | null (คำถามหรือไม่รู้จักของชิ้นใดชิ้นหนึ่ง = ไม่ใช่คำสั่ง) */
export function parseGiftCmd(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim().replace(/\s*(?:แล้ว|นะ|ครับ|ค่ะ|คะ|จ้า|ด้วย)+$/, '').trim()
  if (!s || s.length > 140 || /[?？\n]|ใคร|ไหม|มั้ย|กี่|บ้าง|อะไร|ยังไง|เท่าไ|หรือยัง|ไม่/.test(s)) return null
  for (const [re, pick] of TYPED) {
    const m = s.match(re)
    if (!m) continue
    const [q, txt, free] = pick(m), items = goods(txt, free)
    if (NOT_WHO.test(q) || !items.length || items.some(i => !i)) continue
    if (!free && items.some(i => !i.price)) continue // ของที่ลูกค้าซื้อต้องรู้ราคา
    return { q: q.trim(), items }
  }
  return null
}

/** { patch, text } · patch ว่าง = ไม่มีอะไรต้องแก้ */
export function giftText(cmd, b) {
  const p = giftPlan({ items: cmd.items }, b), who = [String(b.custName || '').trim() || 'ลูกค้า', b.bookingNo].filter(Boolean).join(' · ')
  return { patch: p.patch, text: [p.rows.length ? `🎁 ลงในใบจอง ${who} แล้ว` : `ℹ️ ใบจอง ${who} มีรายการนี้อยู่แล้ว`, ...p.rows, ...p.warn.map(w => `⚠️ ${w}`)].join('\n') }
}
