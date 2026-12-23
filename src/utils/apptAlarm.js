// (v1.0.2016) ⏰ เตือนก่อนถึงเวลานัด 10 นาที ระหว่างเปิดแอปอยู่ (ฟรี ไม่ใช้โควตา LINE)
// นัดโทร (followups ที่ใส่เวลา) · ทดลองขับ · นัดเข้าโชว์รูม ของ "ตัวเอง" วันนี้ → แถบมุมล่าง + ปุ่มโทร/เปิดลูกค้า
// เตือนครั้งเดียวต่อนัด (จำใน localStorage) · โหลดข้อมูลใหม่ทุก 15 นาที / ตอนกลับมาที่แท็บ
import { normName } from '../core/hierarchy.js'
import { escHtml } from './escape.js'

export const LEAD_MIN = 10
const SEEN_KEY = 'lamom_appt_alarm_seen'
const toMin = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null }

// rows → รายการนัดของฉันวันนี้ที่มีเวลา { key, time, kind, name, phone, nav }
export function myTimedItems({ followups = [], testDrives = [], appointments = [], tasks = [] }, { today, me }) {
  const mine = n => normName(n || '') === normName(me || '')
  const out = []
  followups.filter(f => f && !f.deleted && f.status === 'pending' && String(f.dueDate || '').slice(0, 10) === today && toMin(f.time) != null && mine(f.salesperson))
    .forEach(f => out.push({ key: 'fu:' + f.id, time: f.time, kind: '📞 นัดโทร', name: f.customerName || 'ลูกค้า', phone: f.phone || '', nav: f.customerId ? `/crm/customers?id=${f.customerId}` : '/crm/followup' }))
  testDrives.filter(t => t && !t.deleted && String(t.date || '').slice(0, 10) === today && ['scheduled', 'confirmed'].includes(t.status || 'scheduled') && toMin(t.time) != null && mine(t.staff))
    .forEach(t => out.push({ key: 'td:' + t.id, time: t.time, kind: '🚙 ทดลองขับ', name: t.customerName || 'ลูกค้า', phone: t.phone || '', nav: '/crm/testdrive' }))
  appointments.filter(a => a && !a.deleted && String(a.date || '').slice(0, 10) === today && !['done', 'completed', 'cancelled', 'no_show', 'noshow', 'arrived'].includes(a.status) && toMin(a.time) != null && mine(a.salesperson))
    .forEach(a => out.push({ key: 'ap:' + a.id, time: a.time, kind: '🏬 นัดโชว์รูม', name: a.custName || a.customerName || 'ลูกค้า', phone: a.phone || '', nav: '/crm/showroom' }))
  // (v1.0.2927) งานส่วนตัวที่ตั้งเตือนไว้พร้อมเวลา
  tasks.filter(t => t && !t.deleted && !['done', 'cancelled'].includes(t.status) && String(t.dueDate || '').slice(0, 10) === today && toMin(t.time) != null && mine(t.assignedTo))
    .forEach(t => out.push({ key: 'tk:' + t.id, time: t.time, kind: '✅ งาน', name: t.title || 'งานของฉัน', phone: '', nav: '/tasks' }))
  return out.sort((a, b) => a.time.localeCompare(b.time))
}

// นัดที่ถึงช่วงเตือน (ก่อนเวลา LEAD_MIN นาที ถึงเลยเวลาไม่เกิน 5 นาที) และยังไม่เคยเตือน
export function dueAlarms(items, nowMin, seen = new Set()) {
  return items.filter(i => { const t = toMin(i.time); return t != null && nowMin >= t - LEAD_MIN && nowMin <= t + 5 && !seen.has(i.key) })
}

const readSeen = today => { try { const o = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); return new Set(o.day === today ? o.keys : []) } catch { return new Set() } }
const writeSeen = (today, set) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify({ day: today, keys: [...set].slice(-200) })) } catch {} }
const bangkokNow = () => { const d = new Date(Date.now() + 7 * 3600e3); return { today: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() } }

export function showAlarm(it, navigate) {
  const id = 'appt-alarm-' + it.key.replace(/[^\w-]/g, '_')
  if (document.getElementById(id)) return
  const bar = document.createElement('div')
  bar.id = id
  bar.setAttribute('role', 'alert')
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:950;max-width:420px;margin:0 auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--surface);border:1px solid var(--warning);border-left:4px solid var(--warning);border-radius:var(--radius-md);padding:10px 12px;box-shadow:var(--shadow-lg,0 8px 24px rgba(0,0,0,.35));font-size:0.85rem'
  const tel = String(it.phone || '').replace(/[^\d+]/g, '')
  bar.innerHTML = `<span style="flex:1 1 180px;min-width:0;overflow-wrap:anywhere">⏰ <b>${escHtml(it.time)}</b> ${escHtml(it.kind)} · ${escHtml(it.name)}</span>
    ${tel ? `<a class="btn btn-success btn-sm" href="tel:${escHtml(tel)}" style="white-space:nowrap">📞 โทร</a>` : ''}
    <button class="btn btn-secondary btn-sm aa-open" style="white-space:nowrap">เปิด</button>
    <button class="btn btn-ghost btn-sm aa-x" aria-label="ปิด">✕</button>`
  document.body.appendChild(bar)
  bar.querySelector('.aa-open').addEventListener('click', () => { bar.remove(); navigate(it.nav) })
  bar.querySelector('.aa-x').addEventListener('click', () => bar.remove())
  setTimeout(() => bar.remove(), 15 * 60 * 1000)
}

let items = [], loadedAt = 0, timer = null
export function initApptAlarm({ getUser, navigate }) {
  if (timer) return
  const load = async () => {
    const me = getUser()?.displayName
    if (!me) return
    const { today } = bangkokNow()
    const [{ listDocs }, { companyScopeFilters }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js')])
    const f = companyScopeFilters()
    const [followups, testDrives, appointments, tasks] = await Promise.all([
      listDocs('followups', [...f, ['dueDate', '==', today]], 'dueDate', 'asc', 500).catch(() => []),
      listDocs('test_drives', [...f, ['date', '==', today]], 'date', 'asc', 200).catch(() => []),
      listDocs('appointments', [...f, ['date', '==', today]], 'date', 'asc', 200).catch(() => []),
      listDocs('tasks', [...f, ['dueDate', '==', today]], 'dueDate', 'asc', 200).catch(() => []),
    ])
    items = myTimedItems({ followups, testDrives, appointments, tasks }, { today, me })
    loadedAt = Date.now()
  }
  const tick = async () => {
    if (document.hidden) return
    if (Date.now() - loadedAt > 15 * 60 * 1000) { try { await load() } catch { return } }
    const { today, min } = bangkokNow()
    const seen = readSeen(today)
    const due = dueAlarms(items, min, seen)
    due.forEach(it => { showAlarm(it, navigate); seen.add(it.key) })
    if (due.length) writeSeen(today, seen)
  }
  setTimeout(tick, 20000)
  timer = setInterval(tick, 60000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() })
}
