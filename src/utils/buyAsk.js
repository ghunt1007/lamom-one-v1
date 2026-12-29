// (v1.0.3320) LAMI/ไลน์: รายได้ของคนซื้อ · กี่วันกว่าจะจอง · ลูกค้าที่ใช้รถมานาน · ใครมีงานค้าง · ซื้ออะไหล่เดือนนี้
import { dmy, ymdBangkok } from './format.js'
import { carOf } from './carLabel.js'
import { partsAsOrders } from './vendorBook.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { bayBoard } from './bayBoard.js'
import { whtFigures } from './taxFigures.js'

const day = v => ymdBangkok(v) || '', p9 = v => { const t = String(v || '').replace(/\D/g, ''); return t.length >= 9 ? t.slice(-9) : '' }, live = l => (l || []).filter(x => x && !x.deleted)
const baht = n => '฿' + Math.round(n).toLocaleString('en-US'), flat = s => String(s || '').toLowerCase().replace(/[\s-]/g, '')
const at = (l, q) => l[Math.min(l.length - 1, Math.floor(l.length * q))]

export function buyAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  let m = /^(?:ลูกค้า|คน)(?:ที่)?.{0,6}(?:เงินเดือน|รายได้).{0,10}(?:เท่าไหร่|เท่าไร|กี่บาท|ประมาณไหน).{0,6}(?:ซื้อ|จอง|ออก)\s*(?:รถ|รุ่น)?\s*([A-Za-z0-9+ -]{0,16})(?:ได้)?$|^(?:ลูกค้า|คน)(?:ที่)?(?:ซื้อ|จอง)\s*(?:รถ|รุ่น)?\s*([A-Za-z0-9+ -]{0,16}?)\s*(?:ส่วนใหญ่)?\s*(?:มี)?(?:เงินเดือน|รายได้).{0,10}(?:เท่าไหร่|เท่าไร|กี่บาท|ประมาณไหน)$/.exec(s)
  if (m) return { kind: 'buyincome', car: (m[1] || m[2] || '').trim() }
  if (/(?:กี่วัน|นาน(?:แค่ไหน|เท่าไหร่|เท่าไร|ไหม)).{0,10}(?:ปิดการขาย|ปิดได้|จะจอง|ตัดสินใจ)|(?:ปิดการขาย|ตัดสินใจจอง|ตัดสินใจซื้อ).{0,10}(?:กี่วัน|นาน(?:แค่ไหน|เท่าไหร่|เท่าไร))/.test(s) && !/รอรถ|ได้รถ|ส่งมอบ|เซลส์คนไหน|ใคร/.test(s)) return { kind: 'closedays' }
  if ((m = /ลูกค้า.{0,14}(?:ซื้อ|ใช้|ออก|ถือ)?.{0,3}รถ.{0,10}(?:เกิน|มากกว่า|ครบ|มาแล้ว)\s*(\d{1,2})\s*ปี/.exec(s))) return { kind: 'longown', years: +m[1] }
  if (/^ใคร.{0,4}(?:ยังไม่ปิดงาน|(?:มี)?งานค้าง|ค้างงาน|ยังไม่(?:ส่ง|เคลียร์)งาน)|งานค้าง.{0,8}(?:ใครเยอะ|ของใครเยอะ|แต่ละคน)/.test(s)) return { kind: 'openwork' }
  if (/(?:งานซ่อม|ซ่อมรถ|รถซ่อม|งานศูนย์).{0,8}(?:เฉลี่ย|ปกติ|โดยเฉลี่ย).{0,10}(?:กี่วัน|นาน)|(?:เฉลี่ย|ปกติ).{0,6}ซ่อม.{0,8}(?:กี่วัน|นานแค่ไหน|นานเท่าไหร่)/.test(s)) return { kind: 'repairdays' }
  if (/(?:ช่องซ่อม|เบย์|bay).{0,8}(?:ว่าง|เต็ม)|ว่างกี่(?:ช่องซ่อม|เบย์)|คิวซ่อม(?:วันนี้|ตอนนี้)?(?:.{0,3}(?:กี่คัน|เป็นไง|ยาว(?:ไหม|แค่ไหน)))?$/i.test(s)) return { kind: 'bays' }
  // (v1.0.3328) ภ.ง.ด.3 / 53 ของเดือน
  if ((m = /^(?:ภาษี)?\s*ภ\.?\s*ง\.?\s*ด\.?\s*(3|53)(?!\d)(?:\s*(?:เดือน.{0,12}|เท่าไหร่|เท่าไร|กี่บาท|ยอด.{0,10}|ต้องจ่าย.{0,10}))+$/.exec(s))) return { kind: 'wht', type: 'pnd' + m[1], prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) }
  if (/(?:ซื้อ|สั่ง|เติม)อะไหล่.{0,10}(?:เท่าไหร่|เท่าไร|กี่บาท)/.test(s)) return { kind: 'partsbuy', prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) }
  return null
}

export function buyIncomeText(customers, bookings, car) {
  const by = new Map(live(customers).map(c => [c.id, c])), tel = new Map(live(customers).map(c => [p9(c.phone), c])), seen = new Set(), got = []
  for (const b of live(bookings)) {
    if (isCancelled(b) || (car && !flat(carOf(b)).includes(flat(car)))) continue
    const c = by.get(b.customerId) || (p9(b.phone) && tel.get(p9(b.phone)))
    if (!c || seen.has(c.id)) continue
    seen.add(c.id); if (Number(c.monthlyIncome) > 0) got.push(Number(c.monthlyIncome))
  }
  const what = car ? `คนที่จอง ${car.toUpperCase()}` : 'คนที่จองรถ'
  if (got.length < 3) return `💰 ${what} กรอกรายได้ไว้ ${got.length} จาก ${seen.size} คน ยังน้อยไปที่จะสรุป\n💡 ใส่รายได้ต่อเดือนในแฟ้มลูกค้า ช่วยดูด้วยว่าผ่อนไหวไหม`
  got.sort((a, b) => a - b)
  return [`💰 ${what} รายได้ตรงกลาง ${baht(at(got, 0.5))} ต่อเดือน`, `• ครึ่งหนึ่งอยู่ช่วง ${baht(at(got, 0.25))} ถึง ${baht(at(got, 0.75))}`, `• น้อยสุด ${baht(got[0])} มากสุด ${baht(got.at(-1))}`, `ดูจาก ${got.length} จาก ${seen.size} คนที่กรอกรายได้ไว้`].join('\n')
}

export function repairDaysText(jobs, today) {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 180 * 864e5).toISOString().slice(0, 10)
  const l = live(jobs).filter(j => isClosedJob(j) && closedDay(j) >= from).map(j => ({ a: day(j.createdAt), b: closedDay(j) })).filter(x => x.a && x.b >= x.a).map(x => Math.round((Date.parse(x.b) - Date.parse(x.a)) / 864e5)).sort((a, b) => a - b)
  if (l.length < 3) return `🔧 ใน 180 วันมีงานที่ปิดแล้ว ${l.length} งาน ยังน้อยไปที่จะสรุป`
  const d = n => n ? `${n} วัน` : 'เสร็จในวัน'
  return [`🔧 งานซ่อมปกติใช้ ${d(at(l, 0.5))} (${l.length} งานใน 180 วัน)`, `• เสร็จในวัน ${l.filter(x => !x).length} งาน`, `• 8 ใน 10 งานเสร็จภายใน ${d(at(l, 0.8))}`, `• นานสุด ${d(l.at(-1))}`].join('\n')
}

export function closeDaysText(customers, bookings, today) {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 180 * 864e5).toISOString().slice(0, 10), first = new Map()
  for (const b of live(bookings)) { const d = String(b.bookingDate || '').slice(0, 10) || day(b.createdAt); if (isCancelled(b) || !b.customerId || d < from) continue; if (!first.has(b.customerId) || d < first.get(b.customerId)) first.set(b.customerId, d) }
  const l = []
  for (const c of live(customers)) { const b = first.get(c.id), a = day(c.createdAt); if (b && a && b >= a) l.push(Math.round((Date.parse(b) - Date.parse(a)) / 864e5)) }
  if (l.length < 3) return '⏱ ยังมีลูกค้าที่รู้ทั้งวันเข้ามาและวันจองไม่พอสรุป'
  l.sort((a, b) => a - b)
  const same = l.filter(x => x === 0).length, late = l.filter(x => x > 30).length
  return [`⏱ จากเข้ามาจนจอง ปกติใช้ ${at(l, 0.5)} วัน (${l.length} คนใน 180 วัน)`, `• จองวันเดียวกัน ${same} คน`, `• เกิน 30 วัน ${late} คน`, `💡 3 ใน 4 จองภายใน ${at(l, 0.75)} วัน เลยจากนั้นควรโทรถามอีกครั้ง`].join('\n')
}

export function longOwnText(bookings, years, today) {
  const end = `${+today.slice(0, 4) - years}${today.slice(4)}`, by = new Map()
  for (const b of live(bookings)) { if (!isDelivered(b)) continue; const d = String(b.actualDeliveryDate || b.cutDate || b.bookingDate || '').slice(0, 10), k = p9(b.phone) || flat(b.custName); if (!d || !k) continue; const x = by.get(k); if (!x || d > x.d) by.set(k, { d, n: b.custName || 'ไม่ระบุชื่อ', car: carOf(b), s: b.salesName }) }
  const l = [...by.values()].filter(x => x.d <= end).sort((a, b) => a.d.localeCompare(b.d))
  if (!l.length) return `🚗 ยังไม่มีลูกค้าที่รับรถจากเราไปเกิน ${years} ปี`
  return [`🚗 ลูกค้าที่ใช้รถคันล่าสุดจากเรามาเกิน ${years} ปี ${l.length} คน`, ...l.slice(0, 12).map(x => `• ${x.n} · ${x.car || 'ไม่ระบุรุ่น'} · รับรถ ${dmy(x.d)}${x.s ? ` · ${x.s}` : ''}`), ...(l.length > 12 ? [`… อีก ${l.length - 12} คน`] : [])].join('\n')
}

export function openWorkText(tasks, today) {
  const by = new Map(), l = live(tasks).filter(t => !['done', 'cancelled'].includes(t.status))
  for (const t of l) { const k = t.assignedTo || 'ยังไม่มีคนรับ', x = by.get(k) || by.set(k, { n: 0, late: 0 }).get(k); x.n++; if (t.dueDate && String(t.dueDate).slice(0, 10) < today) x.late++ }
  if (!l.length) return '✅ ไม่มีงานที่มอบหมายค้างอยู่'
  return [`📋 งานที่มอบหมายยังไม่ปิด ${l.length} งาน`, ...[...by].sort((a, b) => b[1].late - a[1].late || b[1].n - a[1].n).slice(0, 12).map(([k, x]) => `• ${k} ${x.n} งาน${x.late ? ` · 🔴 เลยกำหนด ${x.late}` : ''}`)].join('\n')
}

export function baysText(defs, jobs) {
  const b = bayBoard(defs, jobs), busy = b.bays.filter(x => x.jobs.length || x.old), who = j => [j.plate, j.customerName].filter(Boolean).join(' ') || j.jobNo || 'ใบสั่งซ่อม'
  return [b.free.length ? `🔧 ช่องซ่อมว่าง ${b.free.length} จาก ${b.bays.length} ช่อง: ${b.free.map(x => x.id).join(', ')}` : `🔧 ช่องซ่อมเต็มทั้ง ${b.bays.length} ช่อง`,
    ...busy.slice(0, 10).map(x => `• ${x.id} · ${x.jobs.length ? x.jobs.map(who).join(', ') : x.old.car || x.old.job}`), b.queue.length ? `⏳ รอเข้าช่อง ${b.queue.length} คัน: ${b.queue.slice(0, 5).map(who).join(', ')}` : '✅ ไม่มีรถรอเข้าช่อง'].join('\n')
}

/** parts = parts_orders (หน้าสั่งอะไหล่) · orders = purchase_orders ที่เป็นหมวดอะไหล่ */
export function partsBuyText(parts, orders, ym, label) {
  const mine = partsAsOrders(live(parts))
  const l = [...mine, ...live(orders)].filter(o => o.cat === 'parts' && day(o.requestDate || o.createdAt).startsWith(ym) && o.status !== 'cancelled' && o.status !== 'rejected'), sum = r => r.reduce((a, o) => a + (Number(o.amount) || 0), 0), wait = l.filter(o => o.status === 'pending')
  if (!l.length) return `📦 ${label}ยังไม่มีใบสั่งซื้ออะไหล่`
  return [`📦 สั่งซื้ออะไหล่${label} ${baht(sum(l))} (${l.length} ใบ)`, ...(wait.length ? [`⏳ ในนี้รออนุมัติ ${wait.length} ใบ ${baht(sum(wait))}`] : []), ...l.sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 6).map(o => `• ${o.title || 'ใบสั่งซื้อ'}${o.supplier ? ` · ${o.supplier}` : ''} · ${baht(Number(o.amount) || 0)}`)].join('\n')
}

/** ยอด ภ.ง.ด.3 / 53 ของเดือน จากหนังสือรับรองที่ออกในระบบ — ตัวเลขเดียวกับหน้าภาษี */
export function whtText(certs, m, today) {
  const y = +today.slice(0, 4), mo = +today.slice(5, 7) - (m.prev ? 2 : 1), ym = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7), due = new Date(Date.UTC(y, mo + 1, 7)).toISOString().slice(0, 10)
  const name = m.type === 'pnd53' ? 'ภ.ง.ด.53 (นิติบุคคล)' : 'ภ.ง.ด.3 (บุคคลธรรมดา)', label = `งวด ${ym.slice(5)}/${+ym.slice(0, 4) + 543}`
  const f = whtFigures(certs, ym, m.type)
  if (!f) return `🧾 ${name} ${label} ยังไม่มีหนังสือรับรองหัก ณ ที่จ่ายในระบบ`
  return [`🧾 ${name} ${label} ภาษีที่หักไว้ ${baht(f.vatAmount)}`, `• เงินที่จ่าย ${baht(f.taxBase)}`, `• ${f.notes}`, `📅 ยื่นภายใน ${dmy(due)} (ออนไลน์ถึงวันที่ 15)`].join('\n')
}
