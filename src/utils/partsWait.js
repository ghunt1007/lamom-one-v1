// (v1.0.3403) งานซ่อมที่รออะไหล่: รอชิ้นไหน สั่งหรือยัง มาเมื่อไหร่ ของมาแล้วซ่อมต่อได้
// job.waitParts = [{ name, qty, partId? }] · ของในคลังจัดให้งานที่รอนานกว่าก่อน · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { matchPart } from './partsFlow.js'

const num = v => Number(v) || 0, key = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ')
const OPEN = ['pending', 'approved', 'ordered', 'partial']

/** ช่องชื่อกับจำนวน → รายการที่รอ (ชื่อว่างไม่นับ ชื่อซ้ำรวมกัน) */
export function waitList(rows = [], stock = []) {
  const m = new Map()
  for (const r of rows) {
    const name = String(r.name || '').trim(); if (!name) continue
    const p = matchPart({ name, partId: r.partId }, stock), k = p ? p.id : key(name), o = m.get(k)
    if (o) o.qty += Math.max(1, num(r.qty)); else m.set(k, { name: p?.name || name, qty: Math.max(1, num(r.qty)), ...(p ? { partId: p.id } : {}) })
  }
  return [...m.values()]
}

/** → [{ job, days, ready, items: [{ name, qty, st: here|late|coming|none, eta }] }] ซ่อมต่อได้ขึ้นก่อน แล้วรอนานสุด */
export function waitRows(jobs = [], stock = [], orders = [], today = '') {
  const left = new Map(stock.filter(p => p && !p.deleted).map(p => [p.id, num(p.qty)])), coming = []
  for (const o of orders) if (o && !o.deleted && OPEN.includes(o.status)) for (const it of o.items || []) { const n = num(it.qty) - num(it.received); if (n > 0) coming.push({ id: matchPart(it, stock)?.id, k: key(it.name), n, eta: o.expectedDate || '' }) }
  coming.sort((a, b) => (a.eta || '9').localeCompare(b.eta || '9'))
  const since = j => String(j.waitSince || j.createdAt || '')
  return jobs.filter(j => j && !j.deleted && j.status === 'waiting_parts').sort((a, b) => since(a).localeCompare(since(b))).map(job => {
    const items = (job.waitParts || []).map(w => {
      const p = matchPart(w, stock), qty = Math.max(1, num(w.qty))
      if (p && left.get(p.id) >= qty) { left.set(p.id, left.get(p.id) - qty); return { ...w, qty, partId: p.id, st: 'here' } }
      const c = coming.find(x => x.n >= qty && (p ? x.id === p.id : x.k === key(w.name)))
      if (c) c.n -= qty
      return { ...w, qty, ...(p ? { partId: p.id } : {}), st: !c ? 'none' : c.eta && c.eta < today ? 'late' : 'coming', eta: c?.eta || '' }
    })
    const from = Date.parse(since(job).slice(0, 10))
    return { job, items, ready: items.length > 0 && items.every(i => i.st === 'here'), days: from ? Math.max(0, Math.round((Date.parse(today) - from) / 864e5)) : null }
  }).sort((a, b) => b.ready - a.ready)
}

/** ข้อความของชิ้นหนึ่ง · fmt = ตัวแปลงวันที่ */
export const waitText = (i, fmt = x => x) => i.st === 'here' ? 'มีของแล้ว' : i.st === 'none' ? 'ยังไม่ได้สั่ง' : i.st === 'late' ? `เลยกำหนดมา ${fmt(i.eta)}` : i.eta ? `สั่งแล้ว กำหนดมา ${fmt(i.eta)}` : 'สั่งแล้ว'
/** ชิ้นที่ยังไม่ได้สั่ง รวมทุกงาน */
export function toOrder(rows = [], stock = []) {
  return waitList(rows.flatMap(r => r.items.filter(i => i.st === 'none')), stock).map(w => ({ name: w.name, order: w.qty, unitCost: stock.find(p => p.id === w.partId)?.unitCost }))
}
