// (v1.0.3311) หาลูกค้าซ้ำ · คนที่มีใบจองเป็นรายการหลัก แล้วค่อยดูว่าใครมาก่อน · ไฟล์ล้วน
import { toDate } from './format.js'
const tel = p => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
export const pairKey = ids => [...ids].sort().join('|')
export function dupGroups(customers = [], notDup = new Set()) {
  const used = new Set(), out = [], at = c => toDate(c.createdAt)?.getTime() || 0
  const group = (why, key) => {
    const m = new Map()
    for (const c of customers) { if (used.has(c.id)) continue; const k = key(c); if (k) m.set(k, [...(m.get(k) || []), c]) }
    for (const list of m.values()) {
      if (list.length < 2) continue
      list.forEach(c => used.add(c.id))
      if (notDup.has(pairKey(list.map(c => c.id)))) continue
      out.push({ id: pairKey(list.map(c => c.id)), why, records: list.sort((a, b) => !!b.bookingId - !!a.bookingId || at(a) - at(b)) })
    }
  }
  group('phone', c => { const p = tel(c.phone); return p.length >= 9 && !/^(\d)\1+$/.test(p) ? p : '' })
  group('name', c => c.firstName && c.lastName ? `${c.firstName}${c.lastName}`.replace(/\s+/g, '').toLowerCase() : '')
  return out
}
