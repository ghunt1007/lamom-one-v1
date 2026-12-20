// pure (worker import ได้) — แยกจาก callLogger.js ที่ import ฝั่งเบราว์เซอร์
// (v1.0.2201) ข้อความ LINE ส่งลูกค้าหลังวางสาย ตามผลการโทร (ไม่สนใจ = ไม่มีข้อความ)
// c = ลูกค้า · seller = ชื่อเซลส์ · shop = ชื่อร้าน — pure ทดสอบได้
// (v1.0.2481) promo = { lines, until } โปรของรุ่นที่ลูกค้าสนใจวันนี้ → ต่อท้ายข้อความ (สนใจ/ขอคิดดูก่อน)
export function afterCallMessage(k, c = {}, { seller = '', shop = '', promo = null } = {}) {
  const base = afterCallBase(k, c, { seller, shop })
  const pl = (promo?.lines || []).filter(Boolean)
  if (!base || !pl.length || !['interested', 'thinking'].includes(k)) return base
  const u = /^\d{4}-\d{2}-\d{2}/.test(promo.until || '') ? `${promo.until.slice(8, 10)}/${promo.until.slice(5, 7)}/${+promo.until.slice(0, 4) + 543}` : ''
  return `${base}\n\n🎁 โปร${String(c.interestedModel || '').trim() ? ' ' + String(c.interestedModel).trim() : ''}ตอนนี้${u ? ` (ถึง ${u})` : ''}\n${pl.map(x => '• ' + x).join('\n')}`
}
function afterCallBase(k, c = {}, { seller = '', shop = '' } = {}) {
  const raw = String(c.firstName || c.name || c.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const hi = `สวัสดีครับ${raw ? 'คุณ' + raw : ''}`
  const model = String(c.interestedModel || '').trim()
  const me = seller ? `ผม${seller}${shop ? ' จาก ' + shop : ''}` : (shop ? `จาก ${shop}` : '')
  const sign = seller ? `\n— ${seller}${shop ? ' · ' + shop : ''}` : ''
  if (k === 'interested') return `${hi} ขอบคุณที่สละเวลาคุยกันนะครับ 😊${model ? ` เรื่อง ${model}` : ''} ถ้าสะดวกมาดูรถตัวจริงหรือทดลองขับที่โชว์รูม บอกวันเวลาไว้ได้เลยครับ ผมจะเตรียมรถไว้ให้${sign}`
  if (k === 'thinking') return `${hi} ขอบคุณที่คุยกันนะครับ 😊 ไม่ต้องรีบตัดสินใจครับ ระหว่างนี้ถ้ามีคำถามเรื่องราคา ค่างวด หรือโปรโมชัน${model ? ` ของ ${model}` : ''} ทักมาได้ตลอดเลยครับ${sign}`
  if (k === 'noanswer') return `${hi}${me ? ` ${me}` : ''} โทรหา${model ? `เรื่อง ${model} ` : ''}เมื่อสักครู่ครับ 🙏 สะดวกให้โทรกลับช่วงไหน ตอบไว้ได้เลยครับ`
  return ''
}
