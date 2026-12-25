// (v1.0.1312) คำสั่ง LINE "สต็อก" — รถในสต็อกตอนนี้ แยกรุ่น/สี: พร้อมขาย (รวม PDI) · กำลังมา · จองแล้ว (ไฟล์ stockLine.js คนละตัว = บรรทัดสต็อกให้ AI)
// "สต็อก S07" = เฉพาะรุ่นที่มีคำนี้ · รถทดลองขับ/ขายแล้ว/ลบแล้ว ไม่นับ · ไม่โชว์ราคา/ต้นทุน
import { colorMatch } from './stockLeads.js'
import { modelKey } from './orderNeeds.js'
const COLOR_TAIL = /สี\s*\S+|(?:^|\s)(?:ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|เหลือง|ส้ม|น้ำตาล|ครีม|ม่วง|ชมพู|ทอง)\s*$/
const READY = ['available', 'pdi', 'พร้อมขาย']
const TRANSIT = ['transit', 'ระหว่างขนส่ง']
const RESERVED = ['reserved', 'จอง', 'จองแล้ว']

// (v1.0.3147) "S07 สีขาวมีในสต็อกไหม" → "S07 สีขาว" (เดิมสีที่จับได้คือ "ขาวมีในสต็อก" เลยหาไม่เจอ)
export const cleanStockQ = q => String(q || '').trim().replace(/[?？]+$/, '')
  .replace(/\s*(?:ยัง)?\s*(?:มี|เหลือ|ว่าง|พร้อมขาย)?\s*(?:อยู่)?\s*(?:ใน)?\s*(?:สต็อก|สต๊อก|สต็อค)?\s*(?:อยู่)?\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า|บ้าง|กี่คัน|ครับ|คะ|ค่ะ)*$/, '').trim()
const nameOf = v => [v.brand, v.model, v.variant].map(x => String(x || '').trim()).filter(Boolean).join(' ')
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '')

export function stockGroups(vehicles = [], q = '') {
  q = cleanStockQ(q)
  // (v1.0.1809) "สต็อก สีขาว" / "S07 สีเทา" → กรองสีด้วย (ส่วนที่เหลือ = ชื่อรุ่น)
  const cm = String(q || '').match(/สี\s*([^\s]+)/) || String(q || '').match(/(?:^|\s)(ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|เหลือง|ส้ม|น้ำตาล|ครีม|ม่วง|ชมพู|ทอง)\s*$/)
  const nc = cm ? norm(cm[1]) : ''
  const nq = norm(cm ? String(q).replace(cm[0], '') : q)
  const groups = new Map()
  for (const v of vehicles || []) {
    if (!v || v.deleted) continue
    const kind = READY.includes(v.status) ? 'ready' : TRANSIT.includes(v.status) ? 'transit' : RESERVED.includes(v.status) ? 'reserved' : null
    if (!kind) continue
    const name = nameOf(v) || 'ไม่ระบุรุ่น'
    if (nq && !norm(name).includes(nq)) continue
    if (nc && !colorMatch(v.color, nc)) continue
    if (!groups.has(name)) groups.set(name, { name, key: modelKey(v), ready: {}, transit: {}, reserved: 0 })
    const g = groups.get(name)
    if (kind === 'reserved') { g.reserved++; continue }
    const color = String(v.color || '').trim() || 'ไม่ระบุสี'
    g[kind][color] = (g[kind][color] || 0) + 1
  }
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0)
  return [...groups.values()].map(g => ({ ...g, readyN: sum(g.ready), transitN: sum(g.transit) }))
    .sort((a, b) => b.readyN - a.readyN || b.transitN - a.transitN || a.name.localeCompare(b.name))
}

// leadCounts (ไม่บังคับ) = Map(modelKey → จำนวนลูกค้าที่สนใจรุ่นนั้น) จาก stockLeads.leadCountByModel (v1.0.1424)
export function stockLineAnswer(vehicles = [], { q = '', max = 15, leadCounts = null } = {}) {
  q = cleanStockQ(q)
  const gs = stockGroups(vehicles, q)
  // (v1.0.2910) สีที่ถามไม่มี → บอกสีอื่นของรุ่นนั้นที่พร้อมขาย
  const noColor = !gs.length && COLOR_TAIL.test(q) ? stockGroups(vehicles, q.replace(COLOR_TAIL, '').trim()).filter(g => g.readyN) : []
  if (noColor.length && q.replace(COLOR_TAIL, '').trim()) return `📭 ไม่มี ${q} ในสต็อกตอนนี้ครับ\n💡 สีอื่นที่พร้อมขาย: ${noColor.slice(0, 5).map(g => `${g.name} ${Object.entries(g.ready).map(([c, n]) => `${c} ×${n}`).join(', ')}`).join(' · ')}`
  if (!gs.length) return q ? (/^สี/.test(String(q).trim()) ? `📭 ไม่มีรถ${String(q).trim()}ในสต็อกตอนนี้ครับ` : `📭 ไม่พบรถรุ่น "${q}" ในสต็อกครับ`) : '📭 ยังไม่มีรถในสต็อกครับ (บันทึกรถได้ที่เมนู สต็อกรถ ในแอป)'
  const tot = k => gs.reduce((a, g) => a + (k === 'reserved' ? g.reserved : g[k + 'N']), 0)
  const colors = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ×${n}`).join(', ')
  const lines = [`🚗 รถในสต็อก${q ? ` (${String(q).replace(/\s*(?:เหลือ|มี)$/, '')})` : ''}: พร้อมขาย ${tot('ready')} คัน · กำลังมา ${tot('transit')} · จองแล้ว ${tot('reserved')}`]
  for (const g of gs.slice(0, max)) {
    lines.push('', `▪️ ${g.name}`)
    if (g.readyN) lines.push(`  ✅ พร้อมขาย: ${colors(g.ready)}`)
    const lc = g.readyN && leadCounts ? leadCounts.get(g.key) || 0 : 0
    if (lc) lines.push(`  🎯 ลูกค้าสนใจรุ่นนี้ ${lc} คน (ดูรายชื่อที่หน้าสต็อกในแอป)`)
    if (g.transitN) lines.push(`  🚢 กำลังมา: ${colors(g.transit)}`)
    if (g.reserved) lines.push(`  📝 จองแล้ว ${g.reserved} คัน`)
  }
  if (gs.length > max) lines.push('', `…และอีก ${gs.length - max} รุ่น (พิมพ์ "สต็อก ชื่อรุ่น" เพื่อดูเฉพาะรุ่น)`)
  return lines.join('\n')
}
