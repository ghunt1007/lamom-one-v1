// (v1.0.1679) คำถามที่พนักงานพิมพ์ใน LINE แล้ว LINE ยังตอบเองไม่ได้ (worker เก็บ 50 ล่าสุดไว้ที่ system_integrations/line_unknown_questions)
// ให้เจ้าของโปรแกรมเห็นในหน้า System Health — แตะเพื่อให้ LAMI ในแอปตอบ · ฟังก์ชันล้วน ทดสอบได้
import { escHtml } from './escape.js'

export function parseLineUnknown(doc) {
  let items = []
  try { items = JSON.parse(doc?.items || '[]') } catch { items = [] }
  return (Array.isArray(items) ? items : []).filter(x => x && String(x.q || '').trim()).map(x => ({ q: String(x.q).trim(), at: String(x.at || '') }))
}

// เวลาไทย DD/MM/พ.ศ. HH:mm (24 ชม.)
export function thaiStamp(iso) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const b = new Date(t + 7 * 3600e3).toISOString()
  return `${b.slice(8, 10)}/${b.slice(5, 7)}/${+b.slice(0, 4) + 543} ${b.slice(11, 16)}`
}

export function lineUnknownCard(items = [], { max = 10 } = {}) {
  if (!items.length) return ''
  const rows = items.slice(0, max).map(x => `<div class="lu-row"><button type="button" class="lu-ask" data-q="${escHtml(x.q)}" title="ให้ LAMI ตอบ">${escHtml(x.q)}</button><small>${thaiStamp(x.at)}</small></div>`).join('')
  return `<div class="card lu-card"><div class="lu-head"><b>💬 คำถามใน LINE ที่ยังตอบเองไม่ได้</b><span>${items.length} ข้อ (ล่าสุด)</span></div>
    <div class="lu-note">LINE ส่งลิงก์ให้ไปถาม LAMI ในแอปแทนแล้ว · แตะคำถามเพื่อดูคำตอบของ LAMI</div>${rows}${items.length > max ? `<div class="lu-note">…และอีก ${items.length - max} ข้อ</div>` : ''}</div>`
}
