// (v1.0.3063) กรอกเลขบัตรประชาชน/ธนาคาร/เลขบัญชี/วันเริ่มงาน ของพนักงานทีเดียวจาก Excel
// แบบฟอร์มมีรหัสพนักงานกำกับทุกแถว (จับคู่แม่น) · ไม่มีรหัส → จับชื่อ-นามสกุลที่ตรงคนเดียว · ช่องว่าง = ไม่แก้ค่าเดิม
import { validateThaiId } from './thaiId.js'

export const PII_COLS = ['รหัส', 'ชื่อ', 'นามสกุล', 'ชื่อเล่น', 'เลขบัตรประชาชน', 'ธนาคาร', 'เลขบัญชี', 'วันเริ่มงาน (วว/ดด/ปปปป)']
const full = s => `${s?.firstName || ''} ${s?.lastName || ''}`.replace(/\s+/g, ' ').trim()
const dmy = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : ''

export function piiTemplateRows(staff = [], pii = {}, { withSalary = false } = {}) {
  return (staff || []).filter(s => s && !s.deleted && s.status !== 'inactive').map(s => ({
    'รหัส': s.id, 'ชื่อ': s.firstName || '', 'นามสกุล': s.lastName || '', 'ชื่อเล่น': s.nickname || '',
    'เลขบัตรประชาชน': pii[s.id]?.nationalId || '', 'ธนาคาร': pii[s.id]?.bankName || '', 'เลขบัญชี': pii[s.id]?.bankAccount || '',
    'วันเริ่มงาน (วว/ดด/ปปปป)': dmy(s.startDate),
    ...(withSalary ? { 'เงินเดือน': Number(s.salary) > 0 ? Number(s.salary) : '' } : {}), // (v1.0.3065)
  }))
}

// "01/06/2567" / "1/6/2024" / "2024-06-01" → YYYY-MM-DD (พ.ศ. แปลงให้)
export function parseStartDate(v) {
  const t = String(v ?? '').trim()
  if (!t) return ''
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  let y, mo, d
  if (m) [, y, mo, d] = m
  else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [, d, mo, y] = m
  else return null
  y = +y; if (y > 2400) y -= 543
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const dt = new Date(iso + 'T00:00:00Z')
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso ? iso : null
}

export function piiImportPlan(rows = [], staff = [], pii = {}) {
  const live = (staff || []).filter(s => s && !s.deleted)
  const byId = new Map(live.map(s => [s.id, s]))
  const updates = [], unknown = [], invalid = []
  for (const r of rows || []) {
    const id = String(r['รหัส'] || '').trim()
    const name = `${String(r['ชื่อ'] || '').trim()} ${String(r['นามสกุล'] || '').trim()}`.trim()
    let s = id ? byId.get(id) : null
    if (!s && name) { const hit = live.filter(x => full(x) === name.replace(/\s+/g, ' ')); if (hit.length === 1) s = hit[0] }
    if (!s) { if (name || id) unknown.push(name || id); continue }
    const who = full(s) || s.nickname || s.id
    const nid = String(r['เลขบัตรประชาชน'] || '').replace(/[-\s]/g, '')
    const bank = String(r['ธนาคาร'] || '').trim(), acc = String(r['เลขบัญชี'] || '').replace(/[^\d-]/g, '').trim()
    const sd = parseStartDate(r['วันเริ่มงาน (วว/ดด/ปปปป)'] ?? r['วันเริ่มงาน'])
    const bad = []
    if (nid && !validateThaiId(nid).valid) bad.push('เลขบัตรไม่ถูกต้อง')
    if (sd === null) bad.push('วันเริ่มงานอ่านไม่ออก')
    const salRaw = String(r['เงินเดือน'] ?? '').replace(/[,\s฿บาท]/g, '')
    const sal = salRaw ? Number(salRaw) : 0
    if (salRaw && !(sal > 0 && sal < 10000000)) bad.push('เงินเดือนไม่ใช่ตัวเลข')
    if (bad.length) { invalid.push(`${who}: ${bad.join(', ')}`); continue }
    const cur = pii[s.id] || {}
    const p = {}
    if (nid && nid !== cur.nationalId) p.nationalId = nid
    if (bank && bank !== cur.bankName) p.bankName = bank
    if (acc && acc !== cur.bankAccount) p.bankAccount = acc
    const start = sd && sd !== String(s.startDate || '').slice(0, 10) ? sd : ''
    const salary = sal > 0 && sal !== Number(s.salary || 0) ? sal : 0
    if (Object.keys(p).length || start || salary) updates.push({ id: s.id, name: who, pii: p, startDate: start, companyId: s.companyId ?? null, ...(salary ? { salary } : {}) })
  }
  return { updates, unknown, invalid }
}
