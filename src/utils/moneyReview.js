// (v1.0.3330) ตรวจรายจ่ายให้เอง: จ่ายซ้ำข้ามหน้า · ค่าใช้จ่ายประจำที่เดือนนี้ยังไม่ลง · อะไรทำให้ยอดเดือนนี้ต่างจากเดิม
// แค่ชี้ให้คนดู ไม่ห้าม ไม่แก้ข้อมูล · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { ymdBangkok } from './format.js'
import { opexEntries, OPEX_LABELS } from './opex.js'

const DAY = 864e5
const n = v => Number(v) || 0
const at = v => Date.parse(`${v}T00:00:00Z`)
const dead = r => !r || r.deleted || ['rejected', 'cancelled'].includes(r.status)
const flat = v => String(v || '').toLowerCase().replace(/[^0-9a-z\u0E00-\u0E7F]/g, '')
export const addMonth = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}` }
const SAME_CAT = { travel: 'transport', meal: 'meals', utilities: 'utility', other_exp: 'other', supplies: 'office' }

/** รายจ่ายทุกที่ในรูปแบบเดียวกัน (รวมที่ยังรออนุมัติ) */
export function spendItems({ claims = [], petty = [], approvals = [], manual = [] } = {}) {
  const out = []
  const add = (from, col, r, date, who, text) => { if (!dead(r) && n(r.amount) > 0 && date) out.push({ id: r.id, col, from, date, who: String(who || '').replace(/^—$/, '').trim(), text: String(text || '').trim(), amt: n(r.amount), cat: SAME_CAT[r.cat] || r.cat || '', ...(r.status ? { status: r.status } : {}), ...(r.billHash ? { bill: r.billHash } : {}), ...(r.billUrl ? { url: r.billUrl } : {}) }) }
  for (const r of claims) add('ใบเบิก', 'expense_claims', r, String(r.date || '').slice(0, 10), r.staffName, r.desc)
  for (const r of petty) if (r.type === 'out') add('เงินสดย่อย', 'petty_cash', r, ymdBangkok(r.time), r.by, r.desc)
  for (const r of approvals) add('อนุมัติค่าใช้จ่าย', 'expense_approvals', r, ymdBangkok(r.submitDate || r.createdAt), r.submittedBy, r.title)
  for (const r of manual) if (r.type === 'expense') add('กระแสเงินสด', 'cash_flow', r, String(r.date || '').slice(0, 10), '', r.desc)
  return out
}

// ข้อความพูดเรื่องเดียวกัน: อีกอันอยู่ในอันนี้ หรือคู่อักษรซ้ำกันเกินครึ่ง (ภาษาไทยไม่มีเว้นวรรค)
export function sameText(a, b) {
  const x = flat(a), y = flat(b)
  if (x.length < 4 || y.length < 4) return false
  if (x.includes(y) || y.includes(x)) return true
  const grams = s => { const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g }
  const p = grams(x), q = grams(y), both = [...p].filter(g => q.has(g)).length
  return 2 * both / (p.size + q.size) >= 0.6
}

/** รายการที่น่าจะจ่ายซ้ำกับ item: ยอดเท่ากัน ห่างไม่เกิน 7 วัน และเรื่องหรือคนเดียวกัน
 *  ค่าใช้จ่ายที่จ่ายยอดเดิมเป็นปกติ (เช่น เติมน้ำมัน 500 ทุกสัปดาห์) ไม่เตือน เว้นแต่วันเดียวกัน */
export function doublesOf(item, all = []) {
  const near = o => Math.abs(at(o.date) - at(item.date)) / DAY
  const alike = o => sameText(o.text, item.text) || (!!o.who && o.who === item.who && o.cat === item.cat)
  const same = all.filter(o => !(o.id === item.id && o.col === item.col) && o.amt === item.amt && alike(o))
  const habit = new Set([item, ...same].map(o => o.date)).size >= 4
  return same.filter(o => near(o) <= (habit ? 0 : 7)).sort((a, b) => near(a) - near(b))
}

/** คู่ซ้ำทั้งเดือน ไม่นับคู่เดิมสองครั้ง · [{ a, b }] a = ใบที่มาก่อน */
export function doublesIn(all, ym) {
  const seen = new Set(), out = []
  for (const a of all) if (a.date.startsWith(ym)) for (const b of doublesOf(a, all)) {
    const k = [a.col + a.id, b.col + b.id].sort().join('|')
    if (seen.has(k)) continue
    seen.add(k); out.push(a.date <= b.date ? { a, b } : { a: b, b: a })
  }
  return out.sort((x, y) => y.a.amt - x.a.amt)
}

/** (v1.0.3332) ใบที่รออนุมัติซึ่งยอดซ้ำกับรายจ่ายอื่น → { 'expense_claims/id': 'อาจซ้ำกับเงินสดย่อย วิภา 03/12/2569' } */
export function pendingDoubles(raw = {}) {
  const all = spendItems(raw), wait = new Set([...(raw.claims || []), ...(raw.petty || []), ...(raw.approvals || [])].filter(r => r?.status === 'pending').map(r => r.id)), out = {}
  for (const i of all) {
    const d = wait.has(i.id) && doublesOf(i, all)[0]
    if (d) out[`${i.col}/${i.id}`] = `อาจซ้ำกับ${d.from}${d.who ? ` ${d.who}` : ''} ${d.date.slice(8)}/${d.date.slice(5, 7)}/${+d.date.slice(0, 4) + 543}`
  }
  return out
}

const entriesOf = r => opexEntries(r.claims, r.petty, r.partners, r.bills, r.approvals, r.manual)
const monthSum = (list, ym, cat) => list.filter(e => e.month === ym && e.cat === cat).reduce((a, e) => a + e.amt, 0)

/** ค่าใช้จ่ายประจำ: มีครบ 3 เดือนก่อนเดือน base และยอดใกล้กัน แต่เดือน ym ยังไม่มี · day = วันที่ลงช้าสุดที่ผ่านมา
 *  → [{ cat, label, usual, day }] */
export function regularCosts(raw, ym, base = ym) {
  const list = entriesOf(raw), prev = [1, 2, 3].map(k => addMonth(base, -k)), out = []
  for (const cat of new Set(list.map(e => e.cat))) {
    if (!OPEX_LABELS[cat] || cat === 'other') continue
    const sums = prev.map(m => monthSum(list, m, cat)), mid = [...sums].sort((a, b) => a - b)[1]
    if (sums.some(s => s <= 0 || Math.abs(s - mid) > mid * 0.3) || monthSum(list, ym, cat) > 0) continue
    const day = Math.max(...prev.map(m => Math.min(...list.filter(e => e.month === m && e.cat === cat).map(e => +e.date.slice(8)))))
    out.push({ cat, label: OPEX_LABELS[cat], usual: Math.round(sums.reduce((a, b) => a + b, 0) / 3), day })
  }
  return out.sort((a, b) => b.usual - a.usual)
}
/** ที่ยังไม่ลงทั้งที่ควรลงแล้ว · เดือนปัจจุบันรอเลยวันที่เคยลงก่อน */
export const missingRegular = (raw, ym, today) => ym > today.slice(0, 7) ? [] : regularCosts(raw, ym).filter(m => ym < today.slice(0, 7) || +today.slice(8) > m.day)

/** หมวดที่ต่างจากค่าเฉลี่ย 3 เดือนก่อนมากที่สุด พร้อมรายการใหญ่สุดที่ทำให้เพิ่ม
 *  เดือนที่ยังไม่จบ บอกเฉพาะที่สูงกว่าปกติแล้ว · ข้อมูลเก่าไม่ครบ 3 เดือน = ยังเทียบไม่ได้ */
export function monthDrivers(raw, ym, today) {
  const list = entriesOf(raw), prev = [1, 2, 3].map(k => addMonth(ym, -k)), items = spendItems(raw)
  if (prev.some(m => !list.some(e => e.month === m))) return []
  const running = ym >= today.slice(0, 7), out = []
  for (const cat of new Set(list.map(e => e.cat))) {
    const now = monthSum(list, ym, cat), avg = prev.reduce((a, m) => a + monthSum(list, m, cat), 0) / 3, diff = now - avg
    if (Math.abs(diff) < Math.max(1000, avg * 0.2) || (running && diff < 0)) continue
    const top = diff > 0 ? items.filter(i => i.date.startsWith(ym) && i.cat === cat).sort((a, b) => b.amt - a.amt)[0] : null
    out.push({ cat, label: OPEX_LABELS[cat] || OPEX_LABELS.other, now, avg: Math.round(avg), diff: Math.round(diff), top: top ? `${top.text || top.who || top.from} ${top.amt.toLocaleString('en-US')} บาท` : '' })
  }
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 4)
}

/** (v1.0.3341) ปิดงบแล้วตัวเลขไหนเปลี่ยน: เก็บยอดแต่ละบรรทัดไว้ตอนปิด แล้วเทียบกับตอนนี้ */
export const closeLines = (p, extra = 0) => ({ 'ขายรถ': p.revenue, 'ต้นทุนรถ': -p.cogs, 'รายได้อื่น': p.other, ...(p.svc != null ? { 'กำไรงานซ่อม': p.svc } : {}), 'เงินเดือน': -p.wages, 'รายการกรอกเอง': extra, ...Object.fromEntries(p.opexBy.map(([k, v]) => [k, -v])) })
export const closeDiff = (was, now) => !was ? [] : [...new Set([...Object.keys(was), ...Object.keys(now)])]
  .map(k => ({ label: k, was: Number(was[k]) || 0, now: Number(now[k]) || 0 })).map(x => ({ ...x, diff: x.now - x.was }))
  .filter(x => Math.abs(x.diff) >= 1).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
