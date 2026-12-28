// (v1.0.2929) สั่งเรื่องนัดทดลองขับ/นัดโชว์รูมที่ลงไว้แล้วจาก LAMI (เดิมทำได้เฉพาะ LINE)
//   "เลื่อนลองขับมาลีเป็นวันอาทิตย์ 14:00" · "ยกเลิกลองขับมาลี" · "มาลีไม่มาตามนัด"
// กติกาเดียวกับ LINE: ทดลองขับห้ามซ้อนทั้งร้าน · นัดโชว์รูมห้ามซ้อนเฉพาะเซลส์คนเดียวกัน
import { suggestNextDue } from './nextFollowup.js'
import { DATE } from './selfRemind.js'
import { mentionedCustomers } from './aiActions.js'
import { dmy } from './format.js'
import { driveClash } from './testDriveDay.js'

const CLOSED = ['done', 'completed', 'cancelled', 'no_show', 'noshow', 'in_progress', 'arrived']
const nameOf = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
const last9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const sq = v => String(v || '').replace(/\s+/g, '').toLowerCase()
const same = (a, b) => sq(a) && sq(a) === sq(b)

/** → การ์ดคำสั่ง | [] */
export function parseApptCmd(q, customers = [], today = '', timeIn = () => '') {
  const s = String(q || '').trim()
  if (!s || s.length > 100 || /ใคร|บ้าง|กี่|ไหม|มั้ย|หรือยัง|รึยัง|หรือเปล่า|ทำไม|[?？]/.test(s)) return []
  const TD = /ลองขับ|เทส\s*ไดร|test\s*drive/i.test(s), SHOW = /โชว์รูม|ดูรถ|เข้าร้าน/.test(s)
  const kind = TD ? 'td' : SHOW ? 'show' : ''
  const act = /ไม่(?:ได้)?มา(?:ตามนัด|(?:ทดลอง|ลอง)ขับ|โชว์รูม|ดูรถ)|ผิดนัด|(?:เบี้ยว|เท)นัด|^\S+(?:\s\S+)?\s*ไม่มา$|^ไม่มา\s/.test(s) ? 'noshow'
    : kind && /ยกเลิก|ไม่ต้อง/.test(s) && /นัด|ขับ/.test(s) && !/ยกเลิกนัดทั้งหมด/.test(s) ? 'cancel'
      : kind && /เลื่อน/.test(s) ? 'move' : ''
  if (!act) return []
  const hits = mentionedCustomers(s, customers, 3)
  if (!hits.length) return []
  let date = ''
  if (act === 'move') {
    // วันใหม่อยู่หลังชื่อ/หลังคำว่า ไป|เป็น เสมอ
    const d = s.replace(/^[^]*?เลื่อน/, '').match(DATE)
    date = (d && suggestNextDue(d[0], today)?.dueDate) || ''
    if (!date || date < today) return []
  }
  const time = act === 'move' ? timeIn(s) : ''
  const what = kind === 'td' ? 'ทดลองขับ' : kind === 'show' ? 'โชว์รูม' : ''
  return hits.map(c => ({
    kind: 'appt', act, apptKind: kind, customer: c, ...(act === 'move' ? { date, time } : {}),
    label: act === 'move' ? `📅 เลื่อนนัด${what} ${nameOf(c)}` : act === 'cancel' ? `🚫 ยกเลิกนัด${what} ${nameOf(c)}` : `👻 ${nameOf(c)} ไม่มาตามนัด`,
    desc: act === 'move' ? `เป็น ${dmy(date)}${time ? ' ' + time + ' น.' : ' (เวลาเดิม)'}` : act === 'cancel' ? 'ปิดนัดนี้ในตารางให้' : 'ลงว่าไม่มา + นัดโทรนัดใหม่ให้',
  }))
}

/** นัดของลูกค้าคนนี้ที่ยังเปิดอยู่ · noshow = วันนี้หรือ 7 วันที่ผ่านมา · อื่นๆ = วันนี้เป็นต้นไป */
export function openApptsOf(rows = [], c = {}, today = '', act = 'move') {
  const from = act === 'noshow' ? new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10) : today
  const ph = last9(c.phone), nm = sq(nameOf(c))
  return rows.filter(r => r && !r.deleted && !r.result && !CLOSED.includes(r.status || 'scheduled'))
    .filter(r => { const d = String(r.date || '').slice(0, 10); return d >= from && (act !== 'noshow' || d <= today) })
    .filter(r => r.customerId ? r.customerId === c.id : ph.length === 9 && last9(r.phone) ? last9(r.phone) === ph : sq(r.customerName || r.custName) === nm)
    .sort((a, b) => act === 'noshow' ? `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`) : `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
}

/** นัดอื่นที่เวลาชนกัน | null */
export function apptClash(rows = [], r, date, time) {
  // (v1.0.3304) ทดลองขับ: ชนเมื่อรุ่นหรือเซลส์ซ้ำและเวลาทับกัน (คนละรุ่นคนละเซลส์นัดพร้อมกันได้)
  if (r._col !== 'appointments') return driveClash(rows.filter(x => x._col === r._col), { ...r, date, time })?.t || null
  const who = x => x.salesperson
  return rows.find(x => x._col === r._col && x.id !== r.id && !x.deleted && String(x.date || '').slice(0, 10) === date && x.time === time && !CLOSED.includes(x.status) && same(who(x), who(r))) || null
}

export async function runApptCmd(cmd, { db, me = '', filters = [], today, followup } = {}) {
  const c = cmd.customer, name = nameOf(c)
  const cols = cmd.apptKind === 'td' ? ['test_drives'] : cmd.apptKind === 'show' ? ['appointments'] : ['test_drives', 'appointments']
  const all = (await Promise.all(cols.map(async col => (await db.listDocs(col, filters, 'date', 'desc', 500) || []).map(r => ({ ...r, _col: col }))))).flat()
  const open = openApptsOf(all, c, today, cmd.act)
  const label = r => `${r._col === 'appointments' ? '🏬 นัดโชว์รูม' : '🚙 ทดลองขับ'} ${dmy(String(r.date).slice(0, 10))}${r.time ? ' ' + r.time + ' น.' : ''}`
  if (!open.length) return `🔍 ไม่พบนัด${cmd.apptKind === 'td' ? 'ทดลองขับ' : cmd.apptKind === 'show' ? 'โชว์รูม' : ''}ที่ยังเปิดอยู่ของ ${name} — ยังไม่ได้แก้อะไร`
  const r = open[0], now = new Date().toISOString()
  if (cmd.act === 'noshow') {
    await db.updateDocData(r._col, r.id, r._col === 'test_drives' ? { status: 'no_show', result: null, resultAt: now, resultVia: 'lami' } : { status: 'noshow', noshowAt: now, noshowVia: 'lami' })
    const ok = followup ? await followup(r, c) : false
    return `👻 ลงว่า ${name} ไม่มาตามนัดแล้ว (${label(r)})${ok ? '\n📞 นัดโทรนัดใหม่ให้แล้ว ดูได้ในหน้าติดตามลูกค้า' : ''}`
  }
  if (cmd.act === 'cancel') {
    await db.updateDocData(r._col, r.id, { status: 'cancelled', cancelledAt: now, cancelledVia: 'lami', ...(me ? { cancelledBy: me } : {}) })
    return `🚫 ยกเลิก${label(r).slice(3)} ของ ${name} แล้ว${open.length > 1 ? ` · ยังเหลืออีก ${open.length - 1} นัด` : ''}`
  }
  const time = cmd.time || r.time || '10:00', hit = apptClash(all, r, cmd.date, time)
  if (hit) return `❗ ${dmy(cmd.date)} ${time} น. มีนัดของ ${hit.customerName || hit.custName || 'ลูกค้าคนอื่น'} อยู่แล้ว — ยังไม่ได้เลื่อน เลือกเวลาอื่นได้เลย`
  await db.updateDocData(r._col, r.id, { date: cmd.date, time, rescheduledAt: now, rescheduledVia: 'lami', custConfirmedAt: '' })
  return `📅 เลื่อนนัด ${name} แล้ว\n${label(r)} → ${dmy(cmd.date)} ${time} น.`
}
