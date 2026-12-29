// (v1.0.3330) กระทบยอดธนาคาร: เสนอคู่พร้อมเหตุผล ให้คนกดยืนยันก่อนบันทึก และกันนำเข้าไฟล์เดิมซ้ำ
// จับเมื่อยอดตรงถึงสตางค์เท่านั้น · ยอดเดียวกันหลายคู่ที่แยกไม่ออก = บอกว่าไม่แน่ใจ ไม่เดา
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
const DAY = 864e5
const day = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? Date.parse(String(v).slice(0, 10) + 'T00:00:00Z') : NaN
const cents = v => Math.round((Number(v) || 0) * 100)
const flat = v => String(v || '').toLowerCase().replace(/[^0-9a-z\u0E00-\u0E7F]/g, '')
const TITLE = /^(?:นางสาว|นาย|นาง|น\.ส\.|คุณ|บริษัท|บจก\.?|หจก\.?|mr\.?|mrs\.?|ms\.?|miss)\s*/i
// ช่วงวันที่ยอมรับ [ก่อน, หลัง] วันที่ในระบบ
const WINDOW = { pay: [3, 3], claim: [3, 7], invoice: [1, 365], drop: [0, 5], fin: [3, 3], finwait: [3, 120], refund: [3, 7], wage: [5, 5], tax: [3, 5], loan: [3, 3], comm: [3, 3], brand: [3, 3], dep: [3, 3], depout: [3, 5], manual: [3, 3], po: [365, 365], bill: [3, 180], claimwait: [3, 60] }

const rowKey = r => `${String(r.date).slice(0, 10)}|${cents(r.amount)}|${flat(r.desc)}`

/** แถวในไฟล์ที่ยังไม่มีในระบบ · ในไฟล์มียอดเหมือนกัน 2 แถว ในระบบมี 1 = เพิ่มอีก 1 */
export function newBankRows(rows = [], existing = []) {
  const have = new Map()
  for (const r of existing) if (!r.deleted) have.set(rowKey(r), (have.get(rowKey(r)) || 0) + 1)
  const fresh = rows.filter(r => { const k = rowKey(r), n = have.get(k) || 0; if (n) have.set(k, n - 1); return !n })
  return { fresh, dup: rows.length - fresh.length }
}

const whoIn = (desc, name) => {
  const first = flat(String(name || '').trim().replace(TITLE, '').split(/\s+/)[0])
  return first.length >= 4 && desc.includes(first)
}
const noIn = (desc, no) => { const k = flat(no); return k.length >= 5 && /\d{3}/.test(k) && desc.includes(k) }

/** books = [{ id, kind: pay|invoice|claim|po, desc, amount (ออก = ลบ), date, name, no }]
 *  → { sure: [{ t, b, why }], unsure: [{ t, options }] } */
export function suggestMatches(txns = [], books = []) {
  const used = new Set(txns.map(t => t.matched).filter(Boolean))
  const free = books.filter(b => !used.has(b.id) && cents(b.amount)), open = txns.filter(t => !t.matched && !t.deleted && cents(t.amount))
  const pairs = []
  for (const t of open) for (const b of free) {
    if (cents(t.amount) !== cents(b.amount)) continue
    const [before, after] = WINDOW[b.kind] || [365, 365], gap = Math.round((day(t.date) - day(b.date)) / DAY)
    if (Number.isFinite(gap) && (gap < -before || gap > after)) continue
    const d = flat(t.desc), name = whoIn(d, b.name), no = noIn(d, b.no)
    const near = Number.isFinite(gap) && Math.abs(gap) <= 3
    pairs.push({ t, b, score: (no ? 4 : 0) + (name ? 3 : 0) + (b.kind === 'pay' || b.kind === 'claim' || b.kind === 'fin' ? 1 : 0) + (near ? 1 - Math.abs(gap) / 10 : 0),
      hit: no || name, why: ['ยอดตรง', no && 'เลขที่ตรง', name && 'ชื่อตรง', Number.isFinite(gap) && (gap === 0 ? 'วันเดียวกัน' : near && `ห่าง ${Math.abs(gap)} วัน`)].filter(Boolean) })
  }
  const sure = [], doneT = new Set(), doneB = new Set()
  const take = p => { sure.push({ t: p.t, b: p.b, why: p.why }); doneT.add(p.t); doneB.add(p.b) }
  const live = () => pairs.filter(p => !doneT.has(p.t) && !doneB.has(p.b))
  // ชื่อหรือเลขที่ตรง และไม่มีคู่อื่นที่ตรงเท่ากัน
  for (const p of live().filter(p => p.hit).sort((a, z) => z.score - a.score)) {
    if (doneT.has(p.t) || doneB.has(p.b)) continue
    if (!live().some(o => o !== p && o.hit && (o.t === p.t || o.b === p.b))) take(p)
  }
  // เหลือคู่เดียวทั้งสองฝั่ง และวันใกล้กัน (ใบแจ้งหนี้เก่ายอดกลมๆ ตรงกันโดยบังเอิญได้ ต้องให้คนเลือก)
  for (let more = true; more;) {
    more = false
    for (const p of live()) {
      const rest = live()
      if (doneT.has(p.t) || doneB.has(p.b) || !(p.b.kind === 'finwait' && p.b.amount >= 1e5) && !p.why.some(w => w === 'วันเดียวกัน' || w.startsWith('ห่าง'))) continue
      if (rest.some(o => o !== p && (o.t === p.t || o.b === p.b))) continue
      take(p); more = true
    }
  }
  const unsure = []
  for (const t of open) {
    const options = live().filter(p => p.t === t).sort((a, z) => z.score - a.score)
    if (options.length) unsure.push({ t, options: options.map(p => ({ b: p.b, why: p.why })) })
  }
  return { sure, unsure }
}
