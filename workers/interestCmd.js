// (v1.0.1997) เซลส์บอกใน LINE ว่าลูกค้าสนใจรุ่นไหน → อัปเดตรุ่นที่สนใจในแอป
// "วิภาสนใจ S07" / (v1.0.2033) "วิภาอยากได้ S07" / "วิภาเล็ง S07" / "วิภาเปลี่ยนใจไป S05" / "วิภา สนใจ AION V" / "วิภาเปลี่ยนไปสนใจ Deepal S05" / "0812345678 สนใจ S07"
const NOT_NAME = /^(?:ลูกค้า|ใคร|คนไหน|ที่|ยัง|มี|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|โทร|ไม่|ทุก|เบอร์|คน|ส่วนใหญ่|หลาย|ลีด|รุ่น|รถ)|แล้ว$/
export function parseInterest(t = '') {
  const s = String(t).trim()
  if (/ใคร|บ้าง|กี่|ไหม|มั้ย|อะไร|ไหน|เท่าไหร่|[?？]/.test(s)) return null
  const m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?|\d{9,10})\s*(?:(?:เปลี่ยน(?:ใจ)?(?:ไป|มา)?\s*)?(?:สนใจ|อยากได้|เล็ง)|เปลี่ยนใจ(?:ไป|มา)?(?:เอา)?|เปลี่ยน(?:รุ่น|รถ)?(?:เป็น|ไป(?:เป็น)?|มา(?:เป็น)?))\s*(?:รุ่น|รถ)?\s*([A-Za-z฀-๿0-9][^\n]{0,40})$/)
  if (!m || NOT_NAME.test(m[1]) || /ไม่$/.test(m[1])) return null
  let model = m[2].trim(), color = ''
  // (v1.0.2084) "วิภาสนใจ S07 สีขาว" → รุ่น + สีที่อยากได้
  { const cm = model.match(/\s*สี\s*([ก-๙A-Za-z]{2,15})\s*$/); if (cm && cm.index > 0) { color = cm[1]; model = model.slice(0, cm.index).trim() } }
  if (!/[A-Za-z0-9]/.test(model)) return null // (v1.0.2033) รุ่นต้องมีอักษรอังกฤษ/ตัวเลข (กัน "อยากได้รถไฟฟ้า")
  if (/^(?:มาก|น้อย|อยู่|ไม่|แต่|ผ่อน|ดาวน์|โปร|ราคา|ส่วนลด|จะ|ครับ|ค่ะ)/.test(model)) return null
  return color ? { q: m[1], model, color } : { q: m[1], model }
}

// (v1.0.2084) สีที่อยากได้ / งบ: "วิภาอยากได้สีขาว" / "วิภาเอาสีเทา" / "วิภาชอบสีดำ" / "วิภางบ 8 แสน" / "วิภามีงบ 1.2 ล้าน"
// → { q, color?, budget? } · สีใช้จับคู่รถเข้าใหม่กับลีด (stockLeads) · งบใช้แนะนำรุ่นที่เข้างบ
export function parseBudgetAmount(s = '') {
  const m = String(s).replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|k|K|m|M)?/)
  if (!m) return 0
  const mul = { 'ล้าน': 1e6, 'แสน': 1e5, 'หมื่น': 1e4, k: 1e3, K: 1e3, m: 1e6, M: 1e6 }[m[2]] || 1
  const n = Math.round(Number(m[1]) * mul)
  return n >= 100000 && n <= 20000000 ? n : 0
}
export function parsePrefCmd(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (!s || s.length > 60 || /ใคร|บ้าง|กี่|ไหม|มั้ย|อะไร|ไหน|เท่าไหร่|เท่าไร|[?？]/.test(s)) return null
  let m
  if ((m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:อยากได้|เอา|ชอบ|เลือก|จะเอา|ขอ)\s*สี\s*([ก-๙A-Za-z]{2,15})$/)) && !NOT_NAME.test(m[1])) return { q: m[1], color: m[2] }
  if ((m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:มี)?\s*งบ(?:ประมาณ)?\s*(?:ไม่เกิน|ประมาณ|ราวๆ|ราว)?\s*([\d,.]+\s*(?:ล้าน|แสน|หมื่น|k|K|m|M)?)(?:\s*บาท)?$/)) && !NOT_NAME.test(m[1])) {
    const budget = parseBudgetAmount(m[2])
    return budget ? { q: m[1], budget } : null
  }
  return null
}
