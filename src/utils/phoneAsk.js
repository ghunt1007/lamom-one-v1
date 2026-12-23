// (v1.0.2925) ถามหาลูกค้าด้วยเบอร์ใน LAMI: พิมพ์เบอร์เฉยๆ · "หาลูกค้า 082…" · "เบอร์นี้ลูกค้าใคร 082…" · "ลูกค้าเบอร์ลงท้าย 0005" (LINE ทำได้อยู่แล้ว) — ฟังก์ชันล้วน
const HEAD = '(?:(?:ช่วย|ขอ)?\\s*(?:ดู|หา|ค้นหา|เช็ค|เช็ก|เปิด|ขอ)?\\s*(?:ข้อมูล)?\\s*(?:ลูกค้า|ใคร|คน)?\\s*(?:ที่)?\\s*(?:ใช้)?\\s*(?:เบอร์|หมายเลข|โทร)?\\s*(?:โทร|นี้)?\\s*(?:ของ)?\\s*(?:ลูกค้า)?\\s*(?:ใคร|คนไหน)?)'
const TAIL = '\\s*(?:(?:คือ|ของ|เป็น|ลูกค้า|เบอร์|อยู่กับ)*\\s*(?:ใคร|คนไหน)|มีไหม|มีมั้ย|มีในระบบไหม|เคยมาไหม)?\\s*(?:ครับ|ค่ะ|คะ|นะ|บ้าง)*\\s*[?？]*'
const FULL = new RegExp(`^${HEAD}\\s*(0[\\d -]{8,13}\\d)${TAIL}$`)
const END = new RegExp(`^${HEAD}\\s*(?:ที่)?\\s*(?:ลง|ต่อ)?ท้าย(?:ด้วย)?\\s*(?:เบอร์)?\\s*(\\d{3,6})${TAIL}$`)
const dig = v => String(v || '').replace(/\D/g, '').replace(/^66(?=\d{8,9}$)/, '0')

/** → { digits, end } · end = ถามด้วยเลขท้าย · null = ไม่ใช่คำถามแบบนี้ */
export function phoneAsk(q) {
  const s = String(q || '').trim(), m = s.match(FULL)
  if (m && /^0\d{8,9}$/.test(dig(m[1]))) return { digits: dig(m[1]), end: false }
  const e = s.match(END)
  return e ? { digits: e[1], end: true } : null
}

/** ลูกค้าที่เบอร์ตรง (เบอร์หลัก + เบอร์สำรอง) */
export function customersByPhone(customers, ask) {
  if (!ask) return []
  return (customers || []).filter(c => c && !c.deleted && [c.phone, c.phone2, c.mobile].some(p => { const d = dig(p); return d && (ask.end ? d.endsWith(ask.digits) : d === ask.digits) }))
}

/** ไม่พบ / ตรงหลายคน → ข้อความตอบ (พบคนเดียว = '' ให้การ์ดลูกค้าตอบ) */
export function phoneAskText(hits, ask) {
  if (hits.length === 1) return ''
  const what = ask.end ? `เบอร์ลงท้าย ${ask.digits}` : `เบอร์ ${ask.digits}`
  if (!hits.length) return `🔍 ไม่พบลูกค้า${what} ในรายชื่อที่คุณดูได้${ask.end ? '' : `\n➕ ลูกค้าใหม่ พิมพ์ "ลีดใหม่ ชื่อ ${ask.digits} สนใจ S05" บันทึกได้เลย`}`
  return `🔍 ${what} ตรงกับ ${hits.length} คน\n${hits.slice(0, 8).map(c => `• ${[c.firstName, c.lastName].filter(Boolean).join(' ') || '(ไม่มีชื่อ)'} · ${c.phone || '-'}${c.interestedModel ? ` · ${c.interestedModel}` : ''}`).join('\n')}${hits.length > 8 ? `\n…อีก ${hits.length - 8} คน` : ''}`
}
