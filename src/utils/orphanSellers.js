// (v1.0.3088) ลูกค้าที่ผู้ดูแล (assignedTo) เป็นพนักงานที่ลาออกแล้ว → ควรโอนให้คนที่ยังอยู่
import { normName } from './salesMetrics.js'
export function orphanSellers(customers = [], staff = []) {
  const full = s => `${s.firstName || ''} ${s.lastName || ''}`.trim()
  const active = new Set((staff || []).filter(s => s && !s.deleted && s.status !== 'inactive').map(s => normName(full(s))))
  const gone = new Map()
  ;(staff || []).filter(s => s && !s.deleted && s.status === 'inactive' && full(s)).forEach(s => { const k = normName(full(s)); if (!active.has(k)) gone.set(k, full(s)) })
  if (!gone.size) return []
  const cnt = new Map()
  ;(customers || []).forEach(c => {
    if (!c || c.deleted || ['lost', 'closed_lost'].includes(c.stage)) return
    const k = normName(c.assignedTo)
    if (k && gone.has(k)) cnt.set(k, (cnt.get(k) || 0) + 1)
  })
  return [...cnt].map(([k, n]) => ({ name: gone.get(k), n })).sort((a, b) => b.n - a.n)
}
