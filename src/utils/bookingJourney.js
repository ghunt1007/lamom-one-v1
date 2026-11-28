// (v1.0.1582) ใบจองนี้ถึงขั้นไหนแล้ว ตั้งแต่จองจนส่งมอบ: "🧭 จอง 01/11 → ยื่นไฟแนนซ์ 03/11 → อนุมัติ 05/11 → ถัดไป: เซ็นสัญญา"
// ใช้วันที่จาก Sheet · ขั้นที่ร้านไม่เคยกรอกเลย (ทุกใบว่าง) ไม่นับ เพื่อไม่ให้ "ถัดไป" ค้างผิด · ซื้อสดข้ามขั้นไฟแนนซ์
// ใช้ได้ทั้งเว็บและ worker — ห้าม import ไฟล์ที่ผูกกับเบราว์เซอร์
import { dmy } from './format.js'
import { isFinancePassed, isCashBooking } from './finance.js'
import { isCancelled } from './bookingStatus.js'

export const JOURNEY_STEPS = [
  { f: 'bookingDate', label: 'จอง' },
  { f: 'submitDate', label: 'ยื่นไฟแนนซ์', fin: true },
  { f: 'approveDate', label: 'อนุมัติ', fin: true, passed: true },
  { f: 'signDate', label: 'เซ็นสัญญา', fin: true },
  { f: 'allocateDate', label: 'Allocate' },
  { f: 'cutDate', label: 'ตัดตัวเลข' },
  { f: 'actualDeliveryDate', label: 'ส่งมอบ' },
]
const ymd = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }
const ddmm = s => dmy(s).slice(0, 5)

export function bookingJourney(b, bookings = []) {
  if (!b || b.deleted || isCancelled(b)) return null
  const live = (bookings || []).filter(x => x && !x.deleted)
  const used = JOURNEY_STEPS.filter(s => s.f === 'bookingDate' || s.f === 'actualDeliveryDate' || live.some(x => ymd(x[s.f])) || ymd(b[s.f]))
  const cash = isCashBooking(b)
  const delivered = b.status === 'ส่งมอบแล้ว'
  const steps = used.filter(s => !(cash && s.fin)).map(s => {
    const d = ymd(b[s.f])
    const done = !!d || (s.passed && isFinancePassed(b)) || (s.f === 'actualDeliveryDate' && delivered)
    return { label: s.label, date: d, done }
  })
  const lastDone = steps.map(s => s.done).lastIndexOf(true)
  // ขั้นก่อนหน้าขั้นที่ทำแล้ว ถือว่าผ่านมาแล้ว (ไม่มีวันที่ใน Sheet ก็ตาม)
  steps.forEach((s, i) => { if (i < lastDone) s.done = true })
  const next = steps.find(s => !s.done) || null
  return { steps, next: next ? next.label : '', done: steps.filter(s => s.done).length, total: steps.length }
}

export function bookingJourneyLine(b, bookings = []) {
  const j = bookingJourney(b, bookings)
  if (!j) return ''
  const shown = j.steps.filter(s => s.done).map(s => s.date ? `${s.label} ${ddmm(s.date)}` : `${s.label} ✓`)
  if (!shown.length) return ''
  return `🧭 ${shown.join(' → ')}${j.next ? ` → ถัดไป: ${j.next}` : ' ✅'}`
}

// (v1.0.1584) ใบจองที่ค้างขั้นปัจจุบันนานกว่าปกติของร้าน — ปกติ = มัธยฐานวันระหว่าง 2 ขั้นติดกัน (ใบที่มีวันที่ทั้งคู่ ≥ 5 ใบ)
// ค้าง = นับจากวันที่ของขั้นล่าสุดที่ทำแล้ว · ผิดปกติเมื่อ > ปกติ×1.5 และเกินปกติ ≥ 3 วัน · ข้อมูลไม่พอ = ไม่เดา
const dayN = s => Date.parse(s + 'T00:00:00Z') / 86400000
const med = a => { const x = [...a].sort((p, q) => p - q); return x.length % 2 ? x[(x.length - 1) / 2] : Math.round((x[x.length / 2 - 1] + x[x.length / 2]) / 2) }
export function journeyStuck(bookings = [], today, { keep = null, min = 5 } = {}) {
  const live = (bookings || []).filter(x => x && !x.deleted)
  const gaps = new Map()
  for (const b of live) {
    const j = bookingJourney(b, live)
    if (!j) continue
    for (let i = 1; i < j.steps.length; i++) {
      const a = j.steps[i - 1], c = j.steps[i]
      if (a.date && c.date && c.date >= a.date) { const k = a.label + '→' + c.label; if (!gaps.has(k)) gaps.set(k, []); gaps.get(k).push(dayN(c.date) - dayN(a.date)) }
    }
  }
  const usual = new Map([...gaps].filter(([, g]) => g.length >= min).map(([k, g]) => [k, med(g)]))
  const rows = []
  for (const b of live) {
    if (b.status === 'ส่งมอบแล้ว' || (keep && !keep(b))) continue
    const j = bookingJourney(b, live)
    if (!j || !j.next) continue
    const i = j.steps.findIndex(s => !s.done)
    const prev = j.steps[i - 1]
    if (!prev || !prev.date) continue
    const u = usual.get(prev.label + '→' + j.next)
    if (u == null) continue
    const days = dayN(today) - dayN(prev.date)
    if (days > u * 1.5 && days - u >= 3) rows.push({ b, from: prev.label, next: j.next, days, usual: u })
  }
  rows.sort((x, y) => (y.days - y.usual) - (x.days - x.usual))
  return { rows, usual }
}

export function journeyStuckText(bookings = [], today, { keep = null, max = 10 } = {}) {
  const { rows, usual } = journeyStuck(bookings, today, { keep })
  if (!usual.size) return { n: 0, text: '🧭 ข้อมูลวันที่แต่ละขั้นในใบจองยังน้อยเกินไป (ต้องมีอย่างน้อย 5 ใบต่อช่วง) จึงยังบอกไม่ได้ว่าขั้นไหนช้าผิดปกติ' }
  const norm = `ℹ️ ปกติของร้าน: ${[...usual].map(([k, v]) => `${k} ~${v} วัน`).join(' · ')}`
  if (!rows.length) return { n: 0, text: `✅ ไม่มีใบจองที่ค้างขั้นนานผิดปกติ\n${norm}` }
  const nm = b => String(b.custName || 'ลูกค้า').trim()
  return { n: rows.length, text: [`🐢 ใบจองค้างขั้นนานกว่าปกติ ${rows.length} ใบ`,
    ...rows.slice(0, max).map(r => `• ${nm(r.b)}${r.b.model ? ' · ' + r.b.model : ''} — ${r.from}แล้ว ${r.days} วัน ยังไม่${r.next} (ปกติ ~${r.usual} วัน)${r.b.salesName ? ' · ' + r.b.salesName : ''}`),
    ...(rows.length > max ? [`…และอีก ${rows.length - max} ใบ`] : []), norm].join('\n') }
}
