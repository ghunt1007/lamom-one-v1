// (v1.0.2876) 📒 สมุด/ตารางติดตามลูกค้าหลายคน (ผลคุย + นัดครั้งหน้า) → จดลงแฟ้มลูกค้าที่มีอยู่แล้ว + นัดติดตามตามวันที่เขียน
// เดิมอ่านเป็นรายชื่อลีด คนที่มีในระบบแล้วถูกข้าม ผลคุยกับวันนัดหายไป · ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js)
import { looseDate, looseTime, looseText } from './looseRead.js'
import { dmy } from './format.js'

export const FOLLOW_LOG_PROMPT = `7.1) ถ้าตาราง/สมุดนั้นจดผลการคุยหรือวันนัดครั้งหน้าไว้ด้วย ให้ใส่ในแต่ละคนเพิ่ม: "note":"ผลคุย/สถานะล่าสุดตามที่เขียน","next":"YYYY-MM-DD วันที่จะโทร/นัดครั้งหน้า ถ้าเขียนไว้ (ห้ามเดา)","nextTime":"HH:MM ถ้ามี" — คนที่ไม่มีเบอร์ในตารางก็ใส่ได้ถ้ามีผลคุยหรือวันนัด`

const p9 = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const nm = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
const full = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || 'ลูกค้า'
const lid = v => String(v || '').replace(/^@/, '').trim().toLowerCase()

/** ช่องเพิ่มของแต่ละคนในรายชื่อ */
export function cleanFollowRow(x = {}) {
  const next = looseDate(x.next), nextTime = next ? looseTime(x.nextTime) : ''
  return { ...(next ? { next } : {}), ...(nextTime ? { nextTime } : {}) }
}

/**
 * จับคู่แถวกับลูกค้าที่มีอยู่: เบอร์ → LINE ID → ชื่อเต็ม/ชื่อหน้าที่มีคนเดียว (เบอร์ในแถวไม่ตรงกับลูกค้า = ไม่จับจากชื่อ)
 * can(c) = คนที่ผู้ส่งแก้แฟ้มได้ → { hits, unknown (ไม่มีเบอร์และหาไม่เจอ), locked (ลูกค้าของเซลส์คนอื่น) }
 */
export function followLogPlan(leads = [], customers = [], { can = () => true, today = '' } = {}) {
  const live = (customers || []).filter(c => c && !c.deleted)
  const hits = [], unknown = [], locked = [], used = new Set()
  for (const x of leads || []) {
    if (!x?.note && !x?.next) continue
    const ph = p9(x.phone), li = lid(x.lineId), n = nm(x.name)
    let c = (ph && live.find(k => p9(k.phone) === ph)) || (li && live.find(k => lid(k.lineId) === li)) || null
    if (!c && !ph && !li && n.length >= 2) {
      const f = live.filter(k => nm(full(k)) === n), g = f.length ? f : live.filter(k => nm(k.firstName) === n || nm(k.nickname) === n)
      if (g.length === 1) c = g[0]
    }
    if (!c) { if (!ph && !li) unknown.push(x.name); continue }
    if (!can(c)) { locked.push(full(c)); continue }
    if (used.has(c.id)) { const h = hits.find(k => k.c.id === c.id); if (x.note && !h.note.includes(x.note)) h.note = [h.note, x.note].filter(Boolean).join(' · '); h.next ||= x.next || ''; continue }
    used.add(c.id)
    hits.push({ c, note: x.note || '', next: x.next || '', nextTime: x.nextTime || '', past: !!(x.next && today && x.next < today) })
  }
  return { hits, unknown, locked }
}

/** โน้ตในแฟ้มลูกค้า ('' = ไม่มีผลคุย มีแต่วันนัด) */
export const followLogNote = h => h.note ? `📒 จากสมุดติดตาม: ${h.note}`.slice(0, 400) : ''

/** นัดติดตามตามวันที่เขียน · วันที่ผ่านมาแล้ว / มีนัดวันนั้นอยู่แล้ว = null */
export function followLogTask(h, { today = '', followups = [] } = {}) {
  if (!h?.next || !h.c?.id || h.past || (today && h.next < today)) return null
  if ((followups || []).some(f => f && !f.deleted && f.customerId === h.c.id && f.status === 'pending' && String(f.dueDate || '').slice(0, 10) === h.next)) return null
  const c = h.c
  return { customerId: c.id, customerName: full(c), phone: c.phone || '', vehicleModel: c.interestedModel || '', salesperson: c.assignedTo || '', type: 'call', purpose: 'ติดตามตามที่นัดไว้',
    note: (h.note || 'นัดจากสมุดติดตาม').slice(0, 300), dueDate: h.next, ...(h.nextTime ? { time: h.nextTime } : {}), status: 'pending', result: '', via: 'ai-doc' }
}

/** บรรทัดก่อนกดบันทึก ([] = ไม่มีคนที่มีอยู่แล้ว) */
export function followLogLines(p, max = 8) {
  if (!p) return []
  const out = []
  if (p.hits.length) out.push(`📒 มีในระบบแล้ว ${p.hits.length} คน — จดผลคุย${p.hits.some(h => h.next && !h.past) ? ' + นัดติดตาม' : ''}ให้`, ...p.hits.slice(0, max).map(h => `• ${full(h.c)}${h.note ? `: ${looseText(h.note).slice(0, 80)}` : ''}${h.next ? ` · 📅 ${dmy(h.next)}${h.nextTime ? ` ${h.nextTime} น.` : ''}${h.past ? ' (ผ่านแล้ว ไม่นัด)' : ''}` : ''}`), ...(p.hits.length > max ? [`…และอีก ${p.hits.length - max} คน`] : []))
  if (p.unknown.length) out.push(`❓ ไม่มีเบอร์และหาในระบบไม่เจอ: ${p.unknown.slice(0, 6).join(', ')}${p.unknown.length > 6 ? ` +${p.unknown.length - 6}` : ''}`)
  if (p.locked.length) out.push(`🔒 ลูกค้าของเซลส์คนอื่น (ไม่จดให้): ${p.locked.slice(0, 6).join(', ')}`)
  return out
}
