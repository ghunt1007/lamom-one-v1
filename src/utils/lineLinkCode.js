// (v1.0.2559) รหัสผูก LINE + ลิงก์เปิดแชต OA — ฟังก์ชันล้วน ใช้ได้ทั้งแอปและ worker (เดิมอยู่ใน lineLink.js ที่ผูกกับเบราว์เซอร์)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// รหัส 6 ตัวแบบสุ่มจริง (crypto) — ต้องตรงกับรูปแบบที่ worker อ่าน (parseLinkCode)
export function makeLinkCode(rand = null) {
  const bytes = rand ? Array.from({ length: 6 }, () => Math.floor(rand() * 256)) : Array.from(crypto.getRandomValues(new Uint8Array(6)))
  return bytes.map(b => CODE_CHARS[b % CODE_CHARS.length]).join('')
}

// ลิงก์เปิดแชต OA พร้อมข้อความ (LINE URL scheme: oaMessage) — ถ้าไม่รู้ @basicId คืน ''
export function lineLinkUrl(basicId, code) {
  if (!/^@[A-Za-z0-9._-]{2,40}$/.test(String(basicId || '')) || !/^[A-Z0-9]{6}$/.test(String(code || ''))) return ''
  return `https://line.me/R/oaMessage/${encodeURIComponent(basicId)}/?${encodeURIComponent('ผูก ' + code)}`
}
