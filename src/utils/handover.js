// (v1.0.2815) 🤝 โอนลูกค้า — เซลส์ลาออก/ย้ายสาขา: โอนลูกค้าและงานที่ค้างทั้งหมดให้คนใหม่ (หรือแบ่งหลายคนเท่าๆ กัน) ในหน้าเดียว
// เดิมต้องเปิดแก้ผู้ดูแลทีละคน · ไม่แตะใบจอง (ค่าคอมเป็นของคนขายเดิม และ Google Sheet เป็นหลัก)
import { normName } from '../core/hierarchy.js'

export const HANDOVER_COLS = {
  followups: { field: 'salesperson', open: ['pending'], label: 'นัดโทร' },
  quotations: { field: 'salesperson', open: ['draft', 'sent'], label: 'ใบเสนอ' },
  test_drives: { field: 'staff', open: ['scheduled', 'confirmed'], label: 'นัดทดลองขับ' },
  appointments: { field: 'salesperson', open: ['scheduled', 'confirmed'], label: 'นัดโชว์รูม' },
}
const STAGE = { booking: 0, pp: 1, lead: 2, delivered: 3 }, TEMP = { hot: 0, warm: 1 }
const live = c => c && !c.deleted && !c.isLost

/** คนที่มีลูกค้าอยู่ในมือ เรียงจากมากไปน้อย */
export function sellersWithCustomers(customers = []) {
  const by = new Map()
  for (const c of customers) {
    const name = String(c?.assignedTo || '').trim(), k = normName(name)
    if (!live(c) || !k) continue
    const x = by.get(k) || { name, n: 0 }; x.n++; by.set(k, x)
  }
  return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'th'))
}

/** ชื่อที่ใช้ในช่องผู้ดูแลของพนักงานคนนี้ (ชื่อเต็ม ชื่อเล่น ชื่อหน้า) — ชื่อหน้า/ชื่อเล่นใช้เมื่อตรงเป๊ะเท่านั้น */
export function matchSeller(sellers = [], staffName = '', nickname = '') {
  const full = normName(staffName), first = full.split(' ')[0]
  return sellers.find(s => normName(s.name) === full) || sellers.find(s => nickname && normName(s.name) === normName(nickname)) || sellers.find(s => first && normName(s.name) === first) || null
}

/** แผนการโอน → { writes: [{ col, id, field, from, to }], per: [{ name, n }], counts } · แบ่งคนละเท่าๆ กัน ลูกค้าร้อน/ใกล้จองกระจายทั่วถึง */
export function planHandover({ from, to = [], customers = [], ...data }) {
  const k = normName(from), names = [...new Set(to.map(n => String(n || '').trim()).filter(n => n && normName(n) !== k))]
  const out = { writes: [], per: names.map(name => ({ name, n: 0 })), counts: { customers: 0 } }
  if (!k || !names.length) return out
  const owner = new Map(customers.filter(c => c?.id && !c.deleted).map(c => [c.id, String(c.assignedTo || '').trim()]))
  customers.filter(c => live(c) && normName(c.assignedTo) === k)
    .sort((a, b) => (STAGE[a.stage] ?? 2) - (STAGE[b.stage] ?? 2) || (TEMP[a.temperature] ?? 2) - (TEMP[b.temperature] ?? 2) || String(a.id).localeCompare(String(b.id)))
    .forEach((c, i) => {
      const p = out.per[i % names.length]; p.n++
      owner.set(c.id, p.name)
      out.writes.push({ col: 'customers', id: c.id, field: 'assignedTo', from: c.assignedTo, to: p.name })
      out.counts.customers++
    })
  let i = 0
  for (const [col, def] of Object.entries(HANDOVER_COLS)) {
    out.counts[col] = 0
    for (const d of data[col] || []) {
      if (!d?.id || d.deleted || !def.open.includes(d.status) || normName(d[def.field]) !== k) continue
      const own = owner.get(d.customerId) // งานตามไปอยู่กับคนที่ได้ลูกค้าคนนั้น
      out.writes.push({ col, id: d.id, field: def.field, from: d[def.field], to: own && normName(own) !== k ? own : names[i++ % names.length] })
      out.counts[col]++
    }
  }
  return out
}

export function handoverSummary(counts = {}) {
  return [`ลูกค้า ${counts.customers || 0} คน`, ...Object.entries(HANDOVER_COLS).filter(([c]) => counts[c]).map(([c, d]) => `${d.label} ${counts[c]}`)].join(' · ')
}

/** เขียนทีละชุด → { done: [writes ที่สำเร็จ], failed: n } */
export async function applyHandover(writes = [], update, onProgress = () => {}) {
  const done = []; let failed = 0
  for (let i = 0; i < writes.length; i += 10) {
    await Promise.all(writes.slice(i, i + 10).map(async w => { try { await update(w.col, w.id, { [w.field]: w.to }); done.push(w) } catch { failed++ } }))
    onProgress(Math.min(i + 10, writes.length), writes.length)
  }
  return { done, failed }
}
export const reverseHandover = done => done.map(w => ({ ...w, from: w.to, to: w.from || '' }))
