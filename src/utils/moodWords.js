// (v1.0.3305) อ่านอารมณ์ลูกค้าจากคำในบันทึก: บอกคำที่เจอจริงเสมอ ไม่ให้คะแนนเป็นเปอร์เซ็นต์ที่ไม่มีที่มา · ไฟล์ล้วน
// เดิมนับคำซ้อนกัน: "ไม่พอใจ" มีคำว่าพอใจ จึงออกมากลาง ๆ · "ไม่ประทับใจ" ออกมาบวก · "พรุ่งนี้เช้า" มีคำว่าช้า จึงออกมาลบ
const BAD = [
  ['ไม่พอใจ', /ไม่(?:ค่อย)?(?:พอใจ|ประทับใจ|โอเคกับ)|ผิดหวัง|โกรธ|โมโห|หงุดหงิด|เซ็ง|ร้องเรียน|(?:ลูกค้า|เขา)?บ่น|ตำหนิ|ต่อว่า|แย่(?!ง)/g],
  ['รอนาน', /รอ[^\s,.]{0,10}นาน|ล่าช้า|(?:^|[^เ])ช้า(?!ง)|ไม่(?:มีใคร)?(?:ตอบ|โทรกลับ|ติดต่อกลับ)เลย|ไม่มีใคร(?:ติดต่อ|โทร|แจ้ง)/g],
  ['การบริการ', /(?:บริการ|พูดจา|พูด)ไม่ดี|ไม่สุภาพ|ไม่ใส่ใจ|ไม่(?:ค่อย)?ดูแล/g],
  ['รถมีปัญหา', /มีปัญหา|เจอปัญหา|รถเสีย(?!ภาษี)|เสียกลางทาง|พัง|ซ่อมไม่หาย|เสียงดังผิดปกติ/g],
  ['กังวล', /กังวล|ไม่(?:ค่อย)?(?:สบายใจ|มั่นใจ|ไว้ใจ)|กลัวว่า/g],
]
const GOOD = /ประทับใจ|พอใจ|ดีมาก|ดีเยี่ยม|ยอดเยี่ยม|ถูกใจ|ชอบ|บริการดี|ดูแลดี|สบายใจ|ชื่นชม|แนะนำเพื่อนมา/g

/** @returns { mood: 'bad'|'good'|'', topics: [หัวข้อ], words: [คำที่เจอจริง] } */
export function moodOf(text) {
  const t = String(text || '').replace(/ไม่(?:มี|ติด|เจอ)ปัญหา|หมดปัญหา|แก้ปัญหา(?:ให้)?(?:แล้ว|เรียบร้อย)/g, ' ')
  const topics = [], words = []
  for (const [topic, re] of BAD) { const hit = t.match(re); if (hit) { topics.push(topic); words.push(...hit.map(w => w.replace(/^[^ก-๙]+/, '').replace(/^[^ช]ช้า$/, 'ช้า'))) } }
  if (words.length) return { mood: 'bad', topics, words: [...new Set(words)] }
  const good = t.replace(/ไม่(?:ค่อย)?(?:ประทับใจ|พอใจ|ถูกใจ|ชอบ|สบายใจ)/g, ' ').match(GOOD)
  return good ? { mood: 'good', topics: [], words: [...new Set(good)] } : { mood: '', topics: [], words: [] }
}

/** แถวที่อ่านแล้ว ใหม่สุดก่อน · notes = [{ id, customerId, customer, phone, text, date, by, from }] · รีวิวที่ให้ดาวใช้ดาวเป็นหลัก */
export function moodRows(notes, since) {
  return (notes || []).filter(n => n && n.text && String(n.date || '') >= since).map(n => {
    const m = moodOf(n.text), s = Number(n.score) || 0
    return { ...n, ...m, mood: s ? s <= 2 ? 'bad' : s >= 4 && m.mood !== 'bad' ? 'good' : m.mood : m.mood }
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)))
}
/** ลูกค้าที่ควรโทรหา: บันทึกล่าสุดที่บอกอารมณ์ยังเป็นด้านลบ (มีบันทึกดีทีหลัง = คลี่คลายแล้ว) */
export function worried(rows) {
  const seen = new Set(), out = []
  for (const r of rows) { if (!r.mood) continue; const k = r.customerId || `${r.customer}|${r.phone || ''}`; if (seen.has(k)) continue; seen.add(k); if (r.mood === 'bad') out.push(r) }
  return out
}
