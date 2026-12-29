import { carOf, modelOf } from './carLabel.js'
// ตัวเลขธุรกิจจากใบจอง/ลูกค้าจริง สำหรับให้ LAMI ตอบคำถามผู้จัดการ เช่น "ใครขายเก่งสุดเดือนนี้" "Lead จากไหนปิดได้ดีสุด"
// ฟังก์ชันล้วน ไม่แตะฐานข้อมูล · ไม่มีเบอร์/นามสกุลลูกค้า (นัดส่งมอบรายคันใช้แค่ชื่อต้น)
import { DELIVERED_STATUSES } from './deliveryIncome.js'
import { bangkokDate, STALE_LEAD_DAYS } from './myDay.js'
import { classifyLostReason, LOST_REASON_LABELS } from './lostReason.js'
import { stockAgeDays } from './stockAge.js'
import { deliveryForecast } from './deliveryForecast.js'
import { bookingPace, paceNote } from './bookingPace.js'
import { deepalPortalFacts } from './deepalPortal.js'
import { commandMorningLine, stageDurationText, ackSpeedText } from './commandCenter.js'

import { CANCELLED_STATUSES as CANCELLED, cancelledMonth, deliveredMonth } from './bookingStatus.js'
const SOURCE_TH = { facebook: 'Facebook', line: 'LINE', tiktok: 'TikTok', 'walk-in': 'Walk-in', referral: 'แนะนำ', google: 'Google', website: 'เว็บไซต์', phone: 'โทรเข้า', event: 'บูธ/อีเวนต์', other: 'อื่นๆ' }

const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }

export function businessFacts({ customers = [], bookings = [] }, today) {
  const ym = today.slice(0, 7), pm = prevMonth(ym)
  const bk = bookings.filter(b => b && !b.deleted)
  const booked = m => bk.filter(b => String(b.bookingDate || bangkokDate(b.createdAt)).slice(0, 7) === m && !CANCELLED.includes(b.status))
  const delivered = m => bk.filter(b => deliveredMonth(b) === m)
  const cancelled = bk.filter(b => cancelledMonth(b) === ym).length

  // รายเซลส์เดือนนี้: จอง/ส่งมอบ
  const per = {}
  booked(ym).forEach(b => { const n = (b.salesName || 'ไม่ระบุ').trim(); (per[n] ||= { b: 0, d: 0 }).b++ })
  delivered(ym).forEach(b => { const n = (b.salesName || 'ไม่ระบุ').trim(); (per[n] ||= { b: 0, d: 0 }).d++ })
  const perLine = Object.entries(per).sort((a, b) => (b[1].d - a[1].d) || (b[1].b - a[1].b)).slice(0, 12)
    .map(([n, v]) => `${n} จอง ${v.b} ส่งมอบ ${v.d}`).join(' · ')

  // Lead เดือนนี้ตามที่มา และอัตราที่กลายเป็นใบจอง (นับจากลูกค้าที่เข้ามา 90 วันล่าสุด)
  const cs = customers.filter(c => c && !c.deleted)
  const since = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) - 90)).toISOString().slice(0, 10)
  const src = {}
  cs.filter(c => bangkokDate(c.createdAt) >= since).forEach(c => {
    const k = SOURCE_TH[c.source] || c.source || 'ไม่ระบุ'
    const o = (src[k] ||= { n: 0, won: 0 }); o.n++
    if (['booking', 'delivered'].includes(c.stage)) o.won++
  })
  const srcLine = Object.entries(src).sort((a, b) => b[1].n - a[1].n).slice(0, 8)
    .map(([k, v]) => `${k} ${v.n} ราย ปิดเป็นใบจอง ${v.won} (${Math.round(v.won / v.n * 100)}%)`).join(' · ')

  const stage = s => cs.filter(c => c.stage === s && !c.isLost).length
  // เหตุผลเสียดีล 90 วันล่าสุด (ตามวันที่กดเสียดีล) — ให้ LAMI ตอบได้ว่า "ทำไมเสียดีล ควรแก้อะไร"
  const lostWhy = {}
  cs.filter(c => c.isLost && (bangkokDate(c.lostAt) || bangkokDate(c.updatedAt)) >= since).forEach(c => {
    const k = LOST_REASON_LABELS[classifyLostReason(c.lostReason)] || 'อื่นๆ'
    lostWhy[k] = (lostWhy[k] || 0) + 1
  })
  const lostLine = Object.entries(lostWhy).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')
  // ใบจองที่ยังค้าง (ยังไม่ส่งมอบ/ไม่ถอน) แยกตามสถานะ + ค้างนานสุดกี่วัน — ให้ตอบ "ตอนนี้มีใบจองค้างอะไรบ้าง ติดตรงไหน"
  const DAY = 86400000, t0 = Date.parse(today + 'T00:00:00Z')
  const open = bk.filter(b => !CANCELLED.includes(b.status) && !DELIVERED_STATUSES.includes(b.status))
  const byStatus = {}
  open.forEach(b => {
    const k = b.status || 'ไม่ระบุสถานะ'
    const d = Date.parse(String(b.bookingDate || bangkokDate(b.createdAt) || '').slice(0, 10) + 'T00:00:00Z')
    const o = (byStatus[k] ||= { n: 0, max: 0 }); o.n++
    if (!isNaN(d)) o.max = Math.max(o.max, Math.round((t0 - d) / DAY))
  })
  const openLine = Object.entries(byStatus).sort((a, b) => b[1].n - a[1].n)
    .map(([k, v]) => `${k} ${v.n}${v.max ? ` (นานสุด ${v.max} วัน)` : ''}`).join(' · ')
  // แนวโน้ม 6 เดือน (จอง/ส่งมอบ) — ให้ตอบ "ยอดขายช่วงนี้ขึ้นหรือลง"
  const months = [ym]; for (let i = 0; i < 5; i++) months.unshift(prevMonth(months[0]))
  const trendLine = months.map(m => `${m} จอง ${booked(m).length}/ส่งมอบ ${delivered(m).length}`).join(' · ')
  // รุ่นที่ถูกจองมากสุด 90 วันล่าสุด — ให้ตอบ "รุ่นไหนขายดี ควรสั่งรถรุ่นไหนเพิ่ม"
  const byModel = {}
  bk.filter(b => !CANCELLED.includes(b.status) && String(b.bookingDate || bangkokDate(b.createdAt)).slice(0, 10) >= since).forEach(b => {
    const m = String(b.model || '').trim(); if (!m) return
    const k = modelOf(b)
    byModel[k] = (byModel[k] || 0) + 1
  })
  // ใบจอง 90 วันล่าสุดแยกช่องทางที่ลูกค้ามา (ช่อง "ที่มา" ในใบจอง) — ให้ตอบ "ช่องทางไหนได้ลูกค้าจริงมากสุด ควรลงงบที่ไหน"
  const bySrc = {}
  bk.filter(b => !CANCELLED.includes(b.status) && String(b.bookingDate || bangkokDate(b.createdAt)).slice(0, 10) >= since).forEach(b => {
    const raw = String(b.source || '').trim(); if (!raw) return
    const k = SOURCE_TH[raw.toLowerCase()] || raw
    bySrc[k] = (bySrc[k] || 0) + 1
  })
  const bkSrcLine = Object.entries(bySrc).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(' · ')
  const modelLine = Object.entries(byModel).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(' · ')
  // กำหนดส่งมอบ: เลยกำหนดแล้วยังไม่ส่ง + ภายใน 7 วันข้างหน้า — ให้ตอบ "สัปดาห์นี้ต้องส่งรถกี่คัน มีคันไหนเลยกำหนด"
  const in7 = new Date(t0 + 7 * DAY).toISOString().slice(0, 10)
  const due = open.map(b => String(b.deliveryDate || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
  const late = due.filter(d => d < today).length, soon = due.filter(d => d >= today && d <= in7).length
  // รายคัน (ชื่อต้นลูกค้า + รุ่น + วัน + สถานะ + เซลส์) — ให้ตอบ "สัปดาห์นี้ส่งมอบใครบ้าง" ได้ ไม่ส่งเบอร์/นามสกุล
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const dueList = open.map(b => ({ b, d: String(b.deliveryDate || '').slice(0, 10) })).filter(x => x.d >= today && x.d <= in7)
    .sort((x, y) => x.d.localeCompare(y.d)).slice(0, 10)
    .map(({ b, d }) => `${d === today ? 'วันนี้' : d} · ${first(b.custName)} · ${carOf(b) || 'ไม่ระบุรุ่น'}${b.status ? ` · ${b.status}` : ''}${b.salesName ? ` · เซลส์ ${b.salesName}` : ''}`).join('\n')
  const lateList = open.map(b => ({ b, d: String(b.deliveryDate || '').slice(0, 10) })).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.d < today)
    .sort((x, y) => x.d.localeCompare(y.d)).slice(0, 8)
    .map(({ b, d }) => `นัด ${d} (เลยมา ${Math.round((t0 - Date.parse(d + 'T00:00:00Z')) / DAY)} วัน) · ${first(b.custName)} · ${carOf(b) || 'ไม่ระบุรุ่น'}${b.status ? ` · ${b.status}` : ''}${b.salesName ? ` · เซลส์ ${b.salesName}` : ''}`).join('\n')
  // จังหวะเดือนนี้ → คาดการณ์สิ้นเดือน + เป้าแนะนำ (เฉลี่ย 3 เดือนก่อน +10%) — ให้ตอบ "เดือนนี้จะได้กี่คัน ถึงเป้าไหม"
  const dayN = +today.slice(8, 10), dim = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()
  const nowB = booked(ym).length, p3 = [pm, prevMonth(pm), prevMonth(prevMonth(pm))]
  const avg3 = p3.reduce((a, m) => a + booked(m).length, 0) / 3, goal = Math.max(1, Math.ceil(avg3 * 1.1))
  // (v1.0.1400) คาดจากรูปแบบการจองของ 6 เดือนก่อน (บางร้านจองหนักปลายเดือน) — ประวัติไม่พอใช้เส้นตรง
  const pace = bookingPace(bk.filter(b => !CANCELLED.includes(b.status)).map(b => String(b.bookingDate || bangkokDate(b.createdAt)).slice(0, 10)), today)
  const hist = pace?.method === 'history'
  const paceLine = `ผ่านไป ${dayN}/${dim} วัน จองแล้ว ${nowB} ใบ → ${hist ? '' : 'ถ้ารักษาจังหวะนี้ '}สิ้นเดือนน่าจะได้ราว ${hist ? Math.max(nowB, pace.expected) : Math.round(nowB / dayN * dim)} ใบ`
    + (hist && pace.high > pace.low ? ` (ช่วง ${Math.max(nowB, pace.low)}–${Math.max(nowB, pace.high)})` : '') + (hist ? ` · ${paceNote(pace)}` : '')
    + (avg3 > 0 ? ` · เป้าแนะนำ ${goal} ใบ (เฉลี่ย 3 เดือนก่อน ${avg3.toFixed(1)} +10%) ${nowB >= goal ? 'ถึงเป้าแล้ว' : `ขาดอีก ${goal - nowB} ใบ`}` : '')
  // Lead/Prospect ที่ไม่ได้ติดต่อ 3 วันขึ้นไป แยกตามเซลส์ (นับอย่างเดียว ไม่มีชื่อลูกค้า) — ให้ตอบ "ใครปล่อยลูกค้าค้าง ควรตามใครก่อน"
  const quiet = {}
  cs.filter(c => ['lead', 'pp'].includes(c.stage) && !c.isLost).forEach(c => {
    const last = [c.lastContactAt, c.updatedAt, c.stageChangedAt, c.createdAt].map(bangkokDate).filter(Boolean).sort().pop()
    const d = last ? Math.round((t0 - Date.parse(last + 'T00:00:00Z')) / DAY) : NaN
    if (!(d >= STALE_LEAD_DAYS)) return
    const o = (quiet[(c.assignedTo || 'ยังไม่มีเจ้าของ').trim()] ||= { n: 0, max: 0 }); o.n++; o.max = Math.max(o.max, d)
  })
  const quietN = Object.values(quiet).reduce((a, v) => a + v.n, 0)
  const quietLine = Object.entries(quiet).sort((a, b) => (b[1].n - a[1].n) || (b[1].max - a[1].max)).slice(0, 12).map(([k, v]) => `${k} ${v.n} ราย (นานสุด ${v.max} วัน)`).join(' · ')
  // (v1.0.1387) คาดการณ์ส่งมอบสิ้นเดือน (สูตรเดียวกับหน้า คาดการณ์ส่งมอบ) — ให้ LAMI ตอบ "เดือนนี้จะส่งได้กี่คัน ใบไหนเสี่ยง"
  const fc = deliveryForecast({ bookings: bk, today })
  const fcLine = fc.open && fc.daysLeft > 0
    ? `ส่งมอบ(ตัดตัวเลข)แล้ว ${fc.delivered} คัน · คาดว่าสิ้นเดือนได้ราว ${fc.expected} คัน (แย่สุด ${fc.worst} ดีสุด ${fc.best}) · ค่อนข้างแน่ ${fc.tiers.sure} ใบ น่าจะได้ ${fc.tiers.likely} ใบ ลุ้น ${fc.tiers.maybe} ใบ · เสี่ยงหลุด ${fc.atRisk.length} ใบ`
      + (fc.atRisk.length ? ` (${fc.atRisk.slice(0, 5).map(i => `${first(i.name)} ${i.car} — ${i.risk}`).join('; ')})` : '')
    : ''
  return {
    ...(fcLine ? { 'คาดการณ์ส่งมอบสิ้นเดือนนี้': fcLine } : {}),
    ...(late || soon ? { 'กำหนดส่งมอบ (ใบจองที่ยังไม่ส่ง)': `เลยกำหนดแล้ว ${late} คัน · ภายใน 7 วันข้างหน้า ${soon} คัน` } : {}),
    ...(dueList ? { 'นัดส่งมอบ 7 วันข้างหน้า (รายคัน)': dueList } : {}),
    ...(lateList ? { 'เลยกำหนดส่งมอบแล้ว (เก่าสุดก่อน สูงสุด 8 คัน)': lateList } : {}),
    ...(modelLine ? { 'รุ่นที่ถูกจองมากสุด 90 วันล่าสุด': modelLine } : {}),
    'ใบจองเดือนนี้ (จากระบบจองรถ)': `จอง ${booked(ym).length} ใบ (เดือนก่อน ${booked(pm).length}) · ส่งมอบ/ตัดตัวเลข ${delivered(ym).length} คัน (เดือนก่อน ${delivered(pm).length})${cancelled ? ` · ถอนจองเดือนนี้ ${cancelled}` : ''}`,
    ...(perLine ? { 'ผลงานรายเซลส์เดือนนี้': perLine } : {}),
    ...(openLine ? { [`ใบจองที่ยังค้าง ${open.length} ใบ แยกตามสถานะ`]: openLine } : {}),
    'คาดการณ์ยอดจองสิ้นเดือน': paceLine,
    'แนวโน้ม 6 เดือน (จอง/ส่งมอบ)': trendLine,
    ...(srcLine ? { 'Lead 90 วันล่าสุดแยกตามที่มา': srcLine } : {}),
    ...(bkSrcLine ? { 'ใบจอง 90 วันล่าสุดแยกช่องทางที่ลูกค้ามา': bkSrcLine } : {}),
    ...(quietN ? { [`Lead/Prospect ที่ไม่ได้ติดต่อ ${STALE_LEAD_DAYS} วันขึ้นไป ${quietN} ราย แยกตามเซลส์`]: quietLine } : {}),
    ...(lostLine ? { 'เหตุผลเสียดีล 90 วันล่าสุด': lostLine } : {}),
    ...deepalPortalFacts(bk),
    ...((l => l ? { 'ความเร็วการรับเรื่องแจ้งฝ่าย (ตอบ "ฝ่ายไหนรับเรื่องช้า")': l } : {})(ackSpeedText(bk))),
    ...((l => l ? { 'แต่ละช่วงงานใช้เวลากี่วัน (ค่ากลาง จากรถที่ส่งมอบ 90 วันล่าสุด — ตอบ "ขั้นไหนช้าสุด/ส่งมอบใช้เวลากี่วัน")': l } : {})(stageDurationText(bk, today))),
    ...((l => l ? { 'งานค้างรายฝ่าย (ศูนย์บัญชาการ /crm/command — ใบจองแต่ละใบค้างที่ฝ่ายไหน)': l } : {})(commandMorningLine(bk, today))),
    'ลูกค้าในแต่ละขั้น': `Lead ${stage('lead')} · Prospect ${stage('pp')} · จองแล้ว ${stage('booking')} · เสียดีล ${cs.filter(c => c.isLost).length}`,
  }
}

// รถพร้อมขายในสต็อก แยกรุ่น/สี (ไม่มีเลขตัวถัง) — ให้ LAMI/AI ตอบได้ว่า "S07 สีขาวมีพร้อมส่งไหม"
// ส่ง today มาด้วย จะได้รายการรถที่ค้างสต็อก 60 วันขึ้นไปเพิ่ม — ให้ตอบ "คันไหนค้างนาน ควรเร่งขาย"
export function stockFacts(vehicles = [], today) {
  const live = vehicles.filter(v => v && !v.deleted)
  const ready = live.filter(v => v.status === 'available')
  const transit = live.filter(v => v.status === 'transit').length
  const by = {}
  ready.forEach(v => {
    const m = carOf(v, true) || 'ไม่ระบุรุ่น'
    const c = String(v.color || '').trim() || 'ไม่ระบุสี'
    ;((by[m] ||= {})[c] = (by[m][c] || 0) + 1)
  })
  const line = Object.entries(by).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 20)
    .map(([m, cs]) => `${m}: ${Object.entries(cs).map(([c, n]) => `${c} ${n}`).join(', ')}`).join(' · ')
  const out = { 'รถพร้อมขายในสต็อก (แยกรุ่น/สี)': `${ready.length} คัน${line ? ` — ${line}` : ''}${transit ? ` · กำลังขนส่งมา ${transit} คัน` : ''}` }
  if (today) {
    const aged = ready.map(v => ({ v, d: stockAgeDays(v.arrivedAt, today) })).filter(x => x.d >= 60).sort((a, b) => b.d - a.d)
    if (aged.length) out['รถพร้อมขายค้างสต็อก 60 วันขึ้นไป'] = `${aged.length} คัน — ` + aged.slice(0, 8)
      .map(({ v, d }) => `${carOf(v)} ${v.color || ''} ${d} วัน`.replace(/\s+/g, ' ')).join(' · ')
  }
  return out
}

// นัดทดลองขับ 7 วันข้างหน้า + ลองขับแล้วจองกี่ % (90 วันล่าสุด) — ให้ LAMI ตอบ "สัปดาห์นี้มีใครมาลองขับ" ได้
// ใช้แค่ชื่อต้น ไม่ส่งเบอร์โทรออกไป
export function testDriveFacts(tds = [], today) {
  const DAY = 86400000
  const add = n => new Date(Date.parse(today + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
  const live = tds.filter(t => t && !t.deleted && t.date)
  const until = add(7), since = add(-90)
  const up = live.filter(t => t.date >= today && t.date <= until && !['done', 'cancelled', 'no_show'].includes(t.status))
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const list = up.slice(0, 10).map(t => `${t.date === today ? 'วันนี้' : t.date} ${t.time || ''} · ${first(t.customerName)} · ${t.model || 'ไม่ระบุรุ่น'}${t.staff ? ` · ${t.staff}` : ''}`.replace(/\s+·/g, ' ·')).join('\n')
  const done = live.filter(t => t.date >= since && t.date <= today && t.status === 'done')
  const booked = done.filter(t => t.result === 'booked').length
  const out = { 'นัดทดลองขับ 7 วันข้างหน้า': up.length ? `${up.length} นัด\n${list}` : 'ยังไม่มีนัด' }
  if (done.length) out['ทดลองขับแล้วจอง (90 วันล่าสุด)'] = `ลองขับ ${done.length} ครั้ง จองแล้ว ${booked} ครั้ง (${Math.round(booked / done.length * 100)}%)`
  return out
}
