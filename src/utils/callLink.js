// เบอร์โทรที่แตะแล้วโทรออกได้ทันที — ใช้ร่วมกันทุกหน้าที่โชว์เบอร์ลูกค้า (ลดขั้นตอน: ไม่ต้องจำเบอร์ไปกดเอง)
import { escHtml } from './escape.js'

// ตัวเลขล้วนสำหรับ tel: (เก็บ + นำหน้าไว้) — สั้นกว่า 9 หลักถือว่าโทรไม่ได้
export function dialNumber(phone) {
  const n = String(phone ?? '').replace(/[^\d+]/g, '')
  return n.replace(/\D/g, '').length >= 9 ? n : ''
}

// คืน HTML: ลิงก์โทร (class call-pill) ถ้าเบอร์โทรได้ ไม่งั้นคืนข้อความเบอร์ธรรมดา (escape แล้ว) / ว่างถ้าไม่มีเบอร์
// (v1.0.2215) cid = รหัสลูกค้า → วางสายกลับมาแอปถามผลการโทรให้ (callLogger.initCallLinkLogging)
// (v1.0.2360) เบอร์มือถือไทย 10 หลักที่พิมพ์ติดกัน → โชว์ 0xx-xxx-xxxx อ่าน/ทวนกับลูกค้าง่าย (ลิงก์ tel: เหมือนเดิม)
export function prettyPhone(s) {
  const t = String(s ?? '').trim()
  return /^0\d{9}$/.test(t.replace(/[\s-]/g, '')) && /^[\d\s-]+$/.test(t) ? t.replace(/[\s-]/g, '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3') : t
}

export function callLink(phone, name = '', { icon = '📞 ', cid = '' } = {}) {
  const shown = prettyPhone(phone)
  if (!shown) return ''
  const n = dialNumber(shown)
  if (!n) return `${icon}${escHtml(shown)}`
  const log = cid ? ` data-cid="${escHtml(cid)}" data-cname="${escHtml(name || '')}"` : ''
  return `<a class="call-pill" href="tel:${n}"${log} onclick="event.stopPropagation()" aria-label="โทร ${escHtml(shown)} (${escHtml(name || 'ลูกค้า')})">${icon}${escHtml(shown)}</a>`
}

// (v1.0.1134) อีเมลที่แตะแล้วเปิดแอปอีเมลพร้อมหัวเรื่อง/คำทักทาย — คืน '' ถ้าไม่ใช่อีเมลที่ถูกต้อง
export function mailHref(email, { subject = '', body = '' } = {}) {
  const e = String(email ?? '').trim()
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e)) return ''
  const q = [subject && 'subject=' + encodeURIComponent(subject), body && 'body=' + encodeURIComponent(body)].filter(Boolean).join('&')
  return `mailto:${e}${q ? '?' + q : ''}`
}

// (v1.0.1235) แตะแล้วเปิดแอป SMS พร้อมข้อความ — คืน '' ถ้าเบอร์ใช้ไม่ได้
export function smsHref(phone, body = '') {
  const n = dialNumber(phone)
  if (!n) return ''
  return `sms:${n}${body ? '?body=' + encodeURIComponent(body) : ''}`
}
