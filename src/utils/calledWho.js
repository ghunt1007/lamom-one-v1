// (v1.0.2918) "เมื่อวานโทรหาใครบ้าง" / "วันนี้คุยกับใครไปแล้วบ้าง" → รายชื่อที่ติดต่อจริงจากบันทึกการติดต่อ
import { dmy, ymdBangkok } from './format.js'

/** → { day: 0 | -1, calls: ถามเฉพาะโทร } | null */
export function calledWhoAsk(t = '') {
  const s = String(t).replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ|[?？])+$/, '')
  const D = '(วันนี้|เมื่อวาน(?:นี้)?)', ME = '(?:ฉัน|ผม|หนู|เรา|เซลส์|ทีม|ใคร)?', V = '(โทร(?:หา|คุย|ไป(?:หา)?)?|คุย(?:กับ)?|ติดต่อ|ทัก(?:หา)?)'
  const m = s.match(new RegExp(`^${D}${ME}${V}(?:ใคร|ลูกค้า(?:คนไหน)?)(?:ไป)?(?:แล้ว)?(?:บ้าง)?$`)) || null
  const r = !m && s.match(new RegExp(`^${ME}${V}(?:ใคร|ลูกค้าคนไหน)(?:ไป)?(?:แล้ว)?(?:บ้าง)?${D}$`))
  if (!m && !r) return null
  // "วันนี้โทรหาใคร" = ถามว่าควรโทรใคร (งานวันนี้) — ต้องบอกว่าทำไปแล้ว
  const day = (m ? m[1] : r[2]).startsWith('วันนี้') ? 0 : -1
  if (!day && !/ไป|แล้ว/.test(s.replace(/โทรไปหา/, 'โทร'))) return null
  return { day, calls: /^โทร/.test(m ? m[2] : r[1]) }
}

const ICON = { call: '📞', line: '💚', visit: '🏬', email: '✉️' }
export function calledWhoAnswer(logs = [], customers = [], { today, day = 0, calls = false }) {
  const d = day ? new Date(Date.parse(today + 'T00:00:00Z') + day * 864e5).toISOString().slice(0, 10) : today, label = day ? 'เมื่อวาน' : 'วันนี้'
  const by = new Map((customers || []).filter(Boolean).map(c => [c.id, c]))
  const rows = (logs || []).filter(l => l && !l.deleted && l.createdAt && ymdBangkok(l.createdAt) === d && (!calls || l.type === 'call') && by.has(l.customerId))
  if (!rows.length) return { n: 0, text: `📞 ${label} (${dmy(d)}) ยังไม่มีบันทึก${calls ? 'โทร' : 'การติดต่อ'}ลูกค้า\n💡 โทรแล้วพิมพ์ "โทรแล้ว <ชื่อ> <ผล>" ระบบจดและนัดครั้งต่อไปให้` }
  const per = new Map()
  for (const l of rows) { const k = l.customerId; if (!per.has(k)) per.set(k, l) } // บันทึกล่าสุดของแต่ละคน
  const staff = new Set(rows.map(l => l.createdBy).filter(Boolean))
  const nm = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
  const list = [...per.values()]
  return { n: list.length, text: [`📞 ${label} (${dmy(d)}) ติดต่อลูกค้า ${list.length} คน · ${rows.length} ครั้ง`,
    ...list.slice(0, 12).map(l => `${ICON[l.type] || '•'} ${nm(by.get(l.customerId))}${l.note ? ` — ${String(l.note).replace(/\s+/g, ' ').slice(0, 60)}` : ''}${staff.size > 1 && l.createdBy ? ` (${l.createdBy})` : ''}`),
    ...(list.length > 12 ? [`…และอีก ${list.length - 12} คน`] : [])].join('\n') }
}
