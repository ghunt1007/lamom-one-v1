// (v1.0.3314) LAMI: เช็กระยะของรุ่นนี้ทำอะไรบ้าง · แผนงานขาย · บัญชีคนพ้นสภาพ · ใครไม่รับข่าว · สวัสดิการ · เข้าศูนย์ครั้งหน้า · ขายแต่ละบริษัท
import { dmy, ymdBangkok } from './format.js'
import { dayAsk } from './dayAsk.js'
import { checkGroups } from './ruleChecks.js'
import { planItems, stepLabel, stepsFor } from './servicePlan.js'
const baht = n => `฿${Math.round(Number(n) || 0).toLocaleString('en-US')}`, key = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '')

export function planAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length < 4 || s.length > 70 || /(?:ยังไง|ตรงไหน|ที่ไหน)$|^วิธี|เปิดหน้า/.test(s)) return null
  if (/(?:เช็ก|เช็ค)\s*(?:ระยะ|ที่|รอบ)?/.test(s) && /ระยะ|กม|กิโล|\bkm\b|หมื่น|พัน/i.test(s) && /ทำอะไร|มีอะไร|เปลี่ยนอะไร|ต้องทำ|รายการ|เท่าไหร่|เท่าไร|กี่บาท|ราคา/.test(s) && !/ลูกค้า|ใคร|กี่คัน|นัด/.test(s)) return { kind: 'svcplan', km: kmOf(s), raw: s }
  if (/^(?:ดู)?(?:แผนงาน|แผนขาย|แผนการขาย)(?:ขาย)?(?:ของ)?(?:ฉัน|ผม|หนู|เรา|ทีม)?\s*(?:สัปดาห์นี้|อาทิตย์นี้|วันนี้|เดือนนี้|ที่ค้าง|ค้าง|มีอะไร(?:บ้าง)?)*$/.test(s)) return { kind: 'plans', week: /สัปดาห์|อาทิตย์/.test(s), today: /วันนี้/.test(s) }
  if (/(?:ลาออก|พ้นสภาพ|ออกไปแล้ว).{0,16}(?:ยัง)?(?:เข้า|ใช้)(?:ระบบ|แอป)|บัญชี(?:คน|พนักงาน)(?:ที่)?(?:ลาออก|พ้นสภาพ)/.test(s)) return { kind: 'leftlogin' }
  if (/(?:ลูกค้า|ใคร|กี่คน).{0,16}(?:ไม่รับข่าว|ไม่ให้(?:ความ)?ยินยอม|ไม่ยินยอม|ยังไม่(?:ได้)?(?:ให้|ถาม|ตอบ)?(?:ความ)?ยินยอม)|pdpa.{0,10}(?:กี่คน|ใครบ้าง|เหลือ)/i.test(s)) return { kind: 'noconsent' }
  if (/^สวัสดิการ(?:พนักงาน|ของร้าน|ร้าน|เรา|บริษัท)?\s*(?:มี)?(?:อะไร(?:บ้าง)?|บ้าง)?$/.test(s)) return { kind: 'welfare' }
  if (/(?:สาขา|บริษัท)(?:ไหน|ใด).{0,6}(?:ขาย|ส่งมอบ|จอง)|(?:ยอดขาย|ขายได้|ยอด).{0,6}(?:แต่ละ|แยก(?:ตาม)?)(?:สาขา|บริษัท)/.test(s)) return { kind: 'branch', prev: /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s) }
  if (/รถ.{0,10}(?:ยัง)?ไม่(?:ได้)?(?:มี|ถ่าย)รูป|รถ.{0,8}(?:ต้อง|รอ)ถ่ายรูป/.test(s) && !/ลูกค้า/.test(s)) return { kind: 'nophoto' }
  if (/(?:ใคร|พนักงาน|คนไหน).{0,8}(?:ยัง)?ไม่(?:ได้|เคย|ผ่าน)(?:เข้า)?(?:การ)?อบรม/.test(s)) return { kind: 'untrained' }
  if (/(?:ลูกค้า|ใคร|คนไหน).{0,12}(?:มา|เดิน|แวะ).{0,16}(?:สอง|สาม|2|3|หลาย)\s*(?:ครั้ง|รอบ)|(?:ลูกค้า|ใคร|คนไหน).{0,8}(?:มา|แวะ)(?:ดูรถ|ร้าน|โชว์รูม)?ซ้ำ/.test(s)) return { kind: 'revisit' }
  { const d = dayAsk(s); if (d) return d }
  const px = s.match(/(?:รถ|คัน|รุ่น)(?:ใน(?:สต็อก|สต๊อก|ร้าน))?\s*(?:คัน)?(?:ไหน|ใด|ที่)?.{0,4}(แพง|ถูก)(?:ที่)?สุด/)
  if (px && /สต็อก|สต๊อก|ในร้าน|พร้อมขาย|คันไหน/.test(s) && !/ค่างวด|ผ่อน|ดอก|เบี้ย/.test(s)) return { kind: 'pricey', low: px[1] === 'ถูก' }
  if (/(?:ข้อ|รายการ|อะไร|เรื่อง).{0,8}ตรวจ.{0,10}(?:ถึง(?:กำหนด|รอบ)|ไม่ผ่าน|ค้าง)|(?:ถึงรอบ|ถึงกำหนด|ต้อง)ตรวจ(?:อะไร|กฎ|ข้อกำหนด)/.test(s)) return { kind: 'cpdue' }
  if (/รายงาน(?:ใน|ทาง)?(?:ไลน์|line)?.{0,10}(?:ส่ง|เข้า|ออก)(?:ไหม|มั้ย|หรือยัง|รึยัง|สำเร็จ|ไม่|แล้ว|ไป)|รายงาน(?:ไลน์|line).{0,6}(?:หาย|ไม่มา)/i.test(s)) return { kind: 'reportok' }
  if (/บัญชี(?:ผู้ใช้|พนักงาน|คน)?(?:ไหน|ใคร|ใด)?.{0,8}หมดอายุ/.test(s)) return { kind: 'accexp' }
  const t = s.match(/^งานที่(?:มอบหมาย|สั่ง|ให้|ฝาก)(?:ให้|กับ)?\s*(?:คุณ|พี่|น้อง)?\s*(.{2,24}?)\s*(?:ทำ)?(?:ที่)?(?:ค้าง|เสร็จหรือยัง|เหลืออะไร|ถึงไหน|มีอะไร|บ้าง)*$/)
  if (t) return { kind: 'tasksof', who: t[1].trim() }
  const m = s.match(/^(?:ครั้ง(?:หน้า|ต่อไป)|รอบหน้า)\s*(?:รถ)?(?:ของ)?(?:คุณ|พี่|น้อง)?\s*(.{2,24}?)\s*(?:ต้อง)?(?:เข้าศูนย์|เช็กระยะ|เช็คระยะ)/) || s.match(/^(?:คุณ|พี่|น้อง)?\s*(.{2,24}?)\s*(?:ต้อง)?(?:เข้าศูนย์|เช็กระยะ|เช็คระยะ)\s*(?:ครั้ง(?:หน้า|ต่อไป)|รอบหน้า)/)
  if (m && !/^(?:ลูกค้า|ใคร|รถ)$/.test(m[1])) return { kind: 'svcnext', who: m[1].trim() }
  return null
}
/** "20000" · "20,000 กม." · "2 หมื่น" · ไม่บอก = 0 */
export function kmOf(s) {
  const a = String(s).match(/(\d+(?:\.\d+)?)\s*หมื่น/), b = String(s).match(/(\d+)\s*พัน/)
  if (a) return Math.round(a[1] * 10000)
  if (b) return b[1] * 1000
  const all = [...String(s).replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d{4,6}/g)].map(x => +x[0]).filter(x => x >= 1000 && x <= 500000)
  return all[0] || 0
}
/** รุ่นที่ถูกพูดถึง: ชื่อยาวสุดชนะ ไม่ได้บอกรุ่นแต่มีรุ่นเดียว = รุ่นนั้น */
export function planCar(rows, raw) {
  const t = key(raw), cars = [...new Map(rows.filter(r => r && !r.deleted && r.model).map(r => [key(r.brand + r.model), { brand: r.brand, model: r.model }])).values()]
  const hit = cars.filter(c => t.includes(key(c.model))).sort((a, b) => key(b.model).length - key(a.model).length)[0]
  return { car: hit || (cars.length === 1 ? cars[0] : null), cars }
}
export function svcPlanText(rows, a) {
  const { car, cars } = planCar(rows, a.raw)
  if (!cars.length) return '🔧 ยังไม่ได้ตั้งตารางเช็กระยะ\nถ่ายรูปหน้าตารางในคู่มือให้ AI กรอกให้ได้ที่หน้าตารางเช็คระยะ'
  if (!car) return `🔧 ถามของรุ่นไหน มีตารางของ ${cars.map(c => c.model).join(', ')}`
  const steps = stepsFor(rows, car, true), name = [car.brand, car.model].filter(Boolean).join(' '), money = its => its.reduce((x, i) => x + i.partPrice + i.laborPrice, 0)
  const one = a.km ? steps.find(s => +s.intervalKm === a.km) : null
  if (!one) return [a.km ? `🔧 ${name} ไม่มีระยะ ${a.km.toLocaleString('en-US')} กม. ในตาราง มีระยะเหล่านี้` : `🔧 เช็กระยะ ${name}`, ...steps.map(s => { const i = planItems(s), m = money(i); return `• ${stepLabel(s)} — ${i.length} รายการ${m ? ' · ' + baht(m) : ''}` })].join('\n')
  const its = planItems(one), sum = money(its), free = its.filter(i => !(i.partPrice + i.laborPrice)).length
  return [`🔧 ${name} เช็กระยะ ${stepLabel(one)}`, ...its.map(i => `• ${i.name}${i.partPrice + i.laborPrice ? ' ' + baht(i.partPrice + i.laborPrice) : ''}`),
    sum ? `💰 รวม ${baht(sum)}${free ? ` (อีก ${free} รายการยังไม่ได้ใส่ราคา)` : ''}` : '💰 ยังไม่ได้ใส่ราคาในตาราง'].join('\n')
}
export function plansText(rows, { today, week, day, boss }) {
  const end = week ? new Date(Date.parse(today) + ((7 - new Date(today + 'T00:00:00Z').getUTCDay()) % 7) * 864e5).toISOString().slice(0, 10) : day ? today : ''
  const l = rows.filter(r => r && !r.deleted && r.status !== 'done' && (!end || (r.dueDate && r.dueDate <= end))).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
  const head = `📋 แผนงาน${week ? 'ถึงสิ้นสัปดาห์นี้' : day ? 'วันนี้' : 'ที่ยังไม่เสร็จ'}`
  if (!l.length) return `${head} ไม่มีค้าง`
  return [`${head} ${l.length} เรื่อง`, ...l.slice(0, 10).map(r => `• ${r.dueDate ? (r.dueDate < today ? '🔴 เลยกำหนด ' : r.dueDate === today ? '🟡 ' : '') + dmy(r.dueDate) + ' ' : ''}${r.title || r.type || 'งาน'}${r.custName ? ` · ${r.custName}` : ''}${boss && r.salesName ? ` · 👤 ${r.salesName}` : ''}`), ...(l.length > 10 ? [`และอีก ${l.length - 10} เรื่อง`] : [])].join('\n')
}
export function leftText(left) {
  return left.length ? [`⛔ พ้นสภาพแล้วแต่ยังเข้าระบบได้ ${left.length} คน`, ...left.slice(0, 10).map(x => `• ${x.name}`), 'ระงับได้ทีเดียวที่หน้าผู้ใช้'].join('\n') : '✅ คนที่พ้นสภาพแล้วเข้าระบบไม่ได้สักคน'
}
export function consentText(rows) {
  const no = rows.filter(r => r.state === 'no'), un = rows.filter(r => !r.state), bad = rows.filter(r => r.mismatch)
  if (!rows.length) return '🛡 ยังไม่มีลูกค้าในระบบ'
  return [`🛡 ลูกค้า ${rows.length} คน · รับข่าว ${rows.length - no.length - un.length} · ไม่รับ ${no.length} · ยังไม่ได้ถาม ${un.length}`, ...no.slice(0, 8).map(r => `• 🚫 ${r.name}`), ...(bad.length ? [`⚠️ ${bad.length} คนเคยแจ้งไม่รับในทะเบียนเดิม แต่ในแฟ้มยังส่งข่าวให้อยู่`] : [])].join('\n')
}
export function welfareText(rows) {
  const l = rows.filter(r => r && !r.deleted && r.active !== false)
  return l.length ? [`🏥 สวัสดิการพนักงาน ${l.length} อย่าง`, ...l.map(r => `• ${r.name}${r.coverage ? ` — ${r.coverage}` : ''}`)].join('\n') : '🏥 ยังไม่ได้ลงรายการสวัสดิการในระบบ'
}
export function nextServiceText(rows, who, today) {
  const k = key(who), hit = rows.filter(r => r && !r.deleted && !['done', 'cancelled'].includes(r.status) && (key(r.customer).includes(k) || key(r.plate) === k)).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
  if (!hit.length) return `🔔 ยังไม่มีรายการเตือนเข้าศูนย์ของ "${who}"`
  return [`🔔 เข้าศูนย์ครั้งหน้า`, ...hit.slice(0, 5).map(r => `• ${[r.customer, r.model, r.plate].filter(Boolean).join(' · ')}\n   ${r.dueDate ? `${dmy(r.dueDate)}${r.dueDate < today ? ' (เลยกำหนด)' : ''}` : 'ยังไม่กำหนดวัน'}${r.detail ? ` · ${r.detail}` : ''}`)].join('\n')
}
/** rows = แถวขายที่ส่งมอบแล้วของเดือนนั้น */
export function branchText(rows, companies, label) {
  if (companies.length < 2) return `🏬 ในระบบมีบริษัทเดียว ${label}ส่งมอบ ${rows.length} คัน`
  const by = new Map(companies.map(c => [c.id, { name: c.shortName || c.name || c.nameTh || '-', n: 0 }])); let un = 0
  for (const r of rows) { const b = by.get(r.companyId); if (b) b.n++; else un++ }
  const l = [...by.values()].sort((a, b) => b.n - a.n)
  if (!rows.length) return `🏬 ${label}ยังไม่มีรถส่งมอบ`
  return [`🏬 ส่งมอบ${label} แยกบริษัท`, ...l.map((b, i) => `${i + 1}. ${b.name} ${b.n} คัน`), ...(un ? [`ไม่ได้ระบุบริษัท ${un} คัน`] : [])].join('\n')
}
/** cars = photoRows() ที่จำกัดเฉพาะรถพร้อมขาย */
export function photoText(cars) {
  const no = cars.filter(c => !c.n), part = cars.filter(c => c.n && c.next)
  if (!cars.length) return '📷 ไม่มีรถพร้อมขายในสต็อก'
  if (!no.length && !part.length) return `📷 รถพร้อมขาย ${cars.length} คัน ถ่ายรูปครบทุกมุมแล้ว`
  return [`📷 รถพร้อมขาย ${cars.length} คัน · ยังไม่มีรูป ${no.length}${part.length ? ` · ถ่ายไม่ครบมุม ${part.length}` : ''}`, ...[...no, ...part].slice(0, 10).map(c => `• ${c.name}${c.n ? ` — มี ${c.n} มุม` : ''}`)].join('\n')
}
/** staff ที่ยังทำงานอยู่ · people = byPerson(courses) */
export function untrainedText(names, people) {
  const by = new Map(people.map(p => [p.name, p])), never = names.filter(n => !by.get(n)), wait = names.filter(n => by.get(n) && !by.get(n).passed)
  if (!people.length) return '🎓 ยังไม่มีบันทึกการอบรมในระบบ'
  if (!never.length && !wait.length) return '🎓 ทุกคนผ่านการอบรมอย่างน้อย 1 หลักสูตรแล้ว'
  return [...(never.length ? [`🎓 ยังไม่เคยลงอบรม ${never.length} คน`, ...never.slice(0, 12).map(n => `• ${n}`)] : []), ...(wait.length ? [`⏳ ลงแล้วยังไม่ผ่านสักหลักสูตร ${wait.length} คน`, ...wait.slice(0, 12).map(n => `• ${n}`)] : [])].join('\n')
}
export function tasksOfText(rows, who, today) {
  const k = key(who), hit = rows.filter(t => t && !t.deleted && !['done', 'cancelled'].includes(t.status) && key(t.assignedTo).includes(k)).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
  if (!hit.length) return `✅ "${who}" ไม่มีงานที่มอบหมายค้างอยู่`
  return [`📋 งานที่มอบหมายให้${who} ค้าง ${hit.length} งาน`, ...hit.slice(0, 10).map(t => `• ${t.dueDate ? `${t.dueDate < today ? '🔴 เลยกำหนด ' : ''}${dmy(t.dueDate)} ` : ''}${t.title || 'งาน'}`), ...(hit.length > 10 ? [`และอีก ${hit.length - 10} งาน`] : [])].join('\n')
}
/** visits = [{ name, phone, at, staff }] คนเดียวกันดูจากเบอร์ นับวันละครั้ง · booked = Set เบอร์ที่จองแล้ว */
export function revisitText(visits, booked, { boss } = {}) {
  const by = new Map()
  for (const v of visits) {
    const p = String(v.phone || '').replace(/\D/g, '').slice(-9); if (p.length < 9 || !v.at) continue
    const r = by.get(p) || by.set(p, { p, name: v.name, staff: v.staff, days: new Set() }).get(p)
    r.days.add(String(v.at).slice(0, 10)); r.name ||= v.name; r.staff ||= v.staff
  }
  const l = [...by.values()].filter(r => r.days.size > 1 && !booked.has(r.p)).map(r => ({ ...r, last: [...r.days].sort().pop() })).sort((a, b) => b.days.size - a.days.size || b.last.localeCompare(a.last))
  if (!l.length) return '🚶 ยังไม่มีลูกค้าที่มาโชว์รูมเกิน 1 ครั้งแล้วยังไม่จอง'
  return [`🚶 มาโชว์รูมเกิน 1 ครั้งแล้วยังไม่จอง ${l.length} คน`, ...l.slice(0, 10).map(r => `• ${r.name || 'ไม่ระบุชื่อ'} — มา ${r.days.size} วัน ล่าสุด ${dmy(r.last)}${boss && r.staff ? ` · 👤 ${r.staff}` : ''}`), '💡 คนกลุ่มนี้สนใจจริง ควรโทรก่อน'].join('\n')
}
/** รถพร้อมขายเรียงตามราคาขายที่ตั้งไว้ */
export function priceyText(cars, low) {
  const ready = cars.filter(c => c && !c.deleted && (c.status || 'available') === 'available'), l = ready.filter(c => Number(c.price) > 0).sort((a, b) => (low ? 1 : -1) * (a.price - b.price))
  if (!l.length) return ready.length ? `🚗 รถพร้อมขาย ${ready.length} คันยังไม่ได้ตั้งราคาขาย จึงยังเรียงไม่ได้` : '🚗 ตอนนี้ไม่มีรถพร้อมขายในสต็อก'
  return [`🚗 รถพร้อมขายที่${low ? 'ถูก' : 'แพง'}สุด`, ...l.slice(0, 5).map((c, i) => `${i + 1}. ${[c.brand, c.model, c.variant, c.color].filter(Boolean).join(' ')} ${baht(c.price)}`), ...(ready.length > l.length ? [`ยังไม่ได้ตั้งราคา ${ready.length - l.length} คัน`] : [])].join('\n')
}
export function checksText(rows, today) {
  const g = checkGroups(rows.filter(r => r && !r.deleted), today), one = c => `• ${c.title}${c.owner && c.owner !== '-' ? ` (${c.owner})` : ''}${c.nextCheck ? ` กำหนด ${dmy(c.nextCheck)}` : ''}`
  if (!rows.length) return '✅ ยังไม่ได้ตั้งรายการตรวจตามกฎ'
  if (!g.fix.length && !g.due.length) return `✅ ไม่มีข้อตรวจค้าง${g.ok[0]?.nextCheck ? ` ครั้งถัดไป ${dmy(g.ok[0].nextCheck)} ${g.ok[0].title}` : ''}`
  return [...(g.fix.length ? [`❌ ไม่ผ่าน รอแก้ ${g.fix.length} ข้อ`, ...g.fix.slice(0, 8).map(one)] : []), ...(g.due.length ? [`⏰ ถึงรอบตรวจ ${g.due.length} ข้อ`, ...g.due.slice(0, 8).map(one)] : [])].join('\n')
}
const clock = at => new Date(Date.parse(at) + 7 * 36e5).toISOString()
export function reportOkText(st) {
  if (!st?.morningAt && !st?.eveningAt) return '📨 ยังไม่มีบันทึกการส่งรายงาน'
  return ['📨 รายงานรอบล่าสุด', ...[['morning', 'เช้า'], ['evening', 'เย็น']].map(([k, t]) => { const at = st[k + 'At']; if (!at) return `• ${t}: ยังไม่มีบันทึก`; const c = clock(at); return `• ${t} ${dmy(c.slice(0, 10))} ${c.slice(11, 16)} ${st[k + 'Ok'] ? '✅ ส่งสำเร็จ' : `❌ ส่งไม่สำเร็จ ${st[k + 'Error'] || ''}`}` })].join('\n')
}
export function accountExpText(users, today) {
  const l = users.filter(u => u && !u.deleted && u.active !== false && u.accessExpiresAt).map(u => ({ n: u.displayName || u.name || 'ไม่ระบุชื่อ', d: ymdBangkok(u.accessExpiresAt?.toDate ? u.accessExpiresAt.toDate() : u.accessExpiresAt) })).sort((a, b) => a.d.localeCompare(b.d)), past = l.filter(u => u.d < today), soon = l.filter(u => u.d >= today)
  if (!l.length) return '👤 ไม่มีบัญชีที่ตั้งวันหมดอายุไว้'
  return [...(past.length ? [`⛔ หมดอายุแล้ว ${past.length} บัญชี`, ...past.map(u => `• ${u.n} ${dmy(u.d)}`)] : ['👤 ยังไม่มีบัญชีหมดอายุ']), ...(soon.length ? ['⏳ จะหมดอายุ', ...soon.slice(0, 8).map(u => `• ${u.n} ${dmy(u.d)}`)] : [])].join('\n')
}
