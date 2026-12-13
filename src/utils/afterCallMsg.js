// pure (worker import ได้) — แยกจาก callLogger.js ที่ import ฝั่งเบราว์เซอร์
// (v1.0.2201) ข้อความ LINE ส่งลูกค้าหลังวางสาย ตามผลการโทร (ไม่สนใจ = ไม่มีข้อความ)
// c = ลูกค้า · seller = ชื่อเซลส์ · shop = ชื่อร้าน — pure ทดสอบได้
export function afterCallMessage(k, c = {}, { seller = '', shop = '' } = {}) {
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
