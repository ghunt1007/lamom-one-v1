// (v1.0.2932) "เคลมมานะถึงไหน" / "PDI รถมานะผ่านไหม" / "รถมานะมีปัญหาอะไรไหม"
// → เคลม · เรื่องร้องเรียน · นัดศูนย์ · งานซ่อม · PDI ของลูกค้าคนเดียว (รวมที่มาจากเอกสารที่โยนให้ AI) · ฟังก์ชันล้วน LINE + LAMI
import { dmy, ymdBangkok } from './format.js'
import { rightLeft, rightEnded } from './serviceRights.js'

const N = '(?:คุณ\\s*)?([ก-๙A-Za-z.]{2,30}?)'
const STATE = '(?:ถึงไหน|ไปถึงไหน|เป็นไง|เป็นยังไง|ว่าไง|เสร็จ(?:หรือ)?ยัง|ผ่าน(?:หรือ)?(?:ยัง|ไหม|มั้ย)|เรียบร้อย(?:หรือ)?(?:ยัง|ไหม)|มี(?:อะไร)?ไหม)(?:แล้ว|บ้าง)?'
const NOT = /^(?:ชน|เฉี่ยว|น้ำท่วม|กระจก|รถ|ลูกค้า|ใคร|คัน|ใหม่|ที่|ทั้งหมด|วันนี้|เดือน|ค้าง|ประกัน|ศูนย์|ร้าน|ของ|ใน|ต้อง|ทำ|ไหน|คนไหน|เรา|ลูกค้าเรา)/
const RULES = [
  ['claim', `^(?:ใบ)?เคลม(?:ประกัน)?\\s*(?:ของ|รถ)*\\s*${N}\\s*${STATE}$`],
  ['pdi', `^(?:ผล)?\\s*(?:pdi|ตรวจรถ|พีดีไอ)\\s*(?:ของ|รถ)*\\s*${N}\\s*${STATE}$`],
  ['pdi', `^(?:รถ)?${N}\\s*(?:ผ่าน|ตรวจ)\\s*(?:pdi|พีดีไอ)\\s*(?:แล้ว)?(?:หรือ)?(?:ยัง|ไหม|มั้ย)$`],
  // (v1.0.3361) สิทธิ์บริการที่แถมหรือซื้อไว้
  ['right', `^${N}\\s*(?:มี|เหลือ)\\s*(?:สิทธิ์?|เช็[กค]ระยะฟรี|แพ็กเกจ)(?:บริการ|ฟรี|ศูนย์|สิทธิ์?|เช็[กค]ระยะ|แพ็กเกจ|เหลือ|อยู่|อะไร|กี่ครั้ง|เท่าไ(?:ร|หร่)|ไหม|มั้ย|บ้าง|\\s)*$`],
  ['right', `^(?:สิทธิ์?|เช็[กค]ระยะฟรี|แพ็กเกจ)\\s*(?:บริการ|ศูนย์|เช็[กค]ระยะ|ฟรี)*\\s*(?:ของ)?\\s*${N}\\s*(?:เหลือ|มี)(?:บริการ|ฟรี|ศูนย์|สิทธิ์?|เช็[กค]ระยะ|แพ็กเกจ|เหลือ|อยู่|อะไร|กี่ครั้ง|เท่าไ(?:ร|หร่)|ไหม|มั้ย|บ้าง|\\s)*$`],
  ['repair', `^(?:งานซ่อม|ซ่อมรถ|รถซ่อม)\\s*(?:ของ|รถ)*\\s*${N}\\s*${STATE}$`],
  ['complaint', `^เรื่องร้องเรียน\\s*(?:ของ)?\\s*${N}\\s*${STATE}$`],
  // (v1.0.2933) ของแต่ง/ที่ชาร์จ: ติดหรือยัง · ประกันถึงเมื่อไหร่
  ['gear', `^(?:ที่ชาร์จ(?:บ้าน)?|wall\\s*charger|ฟิล์ม(?:กรองแสง)?|เคลือบแก้ว|ของแต่ง|อุปกรณ์(?:เสริม)?|กล้อง(?:ติดรถ)?)\\s*(?:ของ|รถ|บ้าน)*\\s*${N}\\s*(?:ติด(?:ตั้ง)?|ทำ|เสร็จ)\\s*(?:แล้ว)?(?:หรือ)?(?:ยัง|ไหม|เมื่อไหร่|วันไหน)$`],
  // (v1.0.2942) "ฟิล์มมาลีรับประกันถึงเมื่อไหร่"
  ['gear', `^(?:ที่ชาร์จ(?:บ้าน)?|wall\\s*charger|ฟิล์ม(?:กรองแสง)?|เคลือบแก้ว|ของแต่ง|กล้อง(?:ติดรถ)?)\\s*(?:ของ|รถ|บ้าน)*\\s*${N}\\s*(?:รับ)?ประกัน\\s*(?:ถึง|หมด|เหลือ)\\s*(?:อายุ)?\\s*(?:อีก)?\\s*(?:เมื่อไหร่|วันไหน|กี่(?:วัน|เดือน|ปี))$`],
  ['gear', `^(?:รับ)?ประกัน(?:ของ)?(?:ที่ชาร์จ(?:บ้าน)?|wall\\s*charger|ฟิล์ม(?:กรองแสง)?|เคลือบแก้ว|ของแต่ง|กล้อง(?:ติดรถ)?)\\s*(?:ของ|รถ)*\\s*${N}\\s*(?:ถึง|หมด|เหลือ)\\s*(?:อายุ)?\\s*(?:เมื่อไหร่|วันไหน|กี่(?:วัน|เดือน|ปี))$`],
  ['all', `^รถ\\s*(?:ของ)?\\s*${N}\\s*(?:มี|เจอ)\\s*ปัญหา\\s*(?:อะไร)?\\s*(?:ไหม|มั้ย|บ้าง|หรือเปล่า)*$`],
].map(([k, r]) => [k, new RegExp(r, 'i')])

export function custWorkAsk(q = '') {
  const s = String(q).replace(/\s+/g, ' ').trim().replace(/\s*(?:ครับ|ค่ะ|คะ|[?？])+$/, '')
  if (s.length < 6 || s.length > 60) return null
  for (const [topic, re] of RULES) { const m = s.match(re); if (m && !NOT.test(m[1]) && !/[A-Za-z]\d/.test(m[1])) return { cust: m[1].trim(), topic } }
  return null
}

const CLAIM = { reported: '📋 แจ้งเคลม', surveying: '🔍 สำรวจภัย', approved: '✅ อนุมัติ', repairing: '🔧 กำลังซ่อม', completed: '🏁 เสร็จแล้ว', closed: '🏁 ปิดเรื่องแล้ว', rejected: '❌ ไม่อนุมัติ' }
const PDI = { pending: '⏳ รอตรวจ', inprogress: '🔧 กำลังตรวจ', failed: '❌ ไม่ผ่าน', rectified: '🔁 แก้แล้ว รอตรวจซ้ำ', passed: '✅ ผ่านแล้ว' }
const JOB = { waiting: '⏳ รอรับรถ', checkin: '🔑 รับรถแล้ว', diagnosing: '🔍 วินิจฉัย', inprogress: '🔧 กำลังซ่อม', waiting_parts: '📦 รออะไหล่', qc: '✅ ตรวจสอบก่อนส่ง', done: '🏁 เสร็จแล้ว รอรับรถ', delivered: '🚗 ส่งคืนแล้ว' }
const COMP = { open: '🔴 ยังไม่แก้', investigating: '🔍 กำลังตรวจสอบ', escalated: '⚠️ ส่งต่อหัวหน้า', resolved: '✅ แก้แล้ว', closed: '✅ ปิดเรื่องแล้ว' }
const tel = v => String(v || '').replace(/\D/g, '').slice(-9)
const key = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/[\s\-.]/g, '').toUpperCase()
const alive = l => (l || []).filter(x => x && !x.deleted)
const ymd = v => ymdBangkok(v)
const isFit = x => /^ติดตั้ง/.test(x.note || '') || /^ติดตั้ง/.test(x.type || '')
const full = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim()

export const custFull = full
/** ชื่อ → ลูกค้าคนเดียว { c } · ไม่เจอ/หลายคน = { n, text } (ลูกค้ากรองสิทธิ์มาแล้ว) */
export function pickOneCustomer(customers = [], who = '') {
  const w = key(who)
  const cs = alive(customers).filter(c => key(full(c)).startsWith(w) || key(c.nickname) === w)
  const exact = cs.filter(c => key(c.firstName) === w || key(full(c)) === w), hit = exact.length ? exact : cs
  if (!hit.length) return { n: 0, text: `🔍 ไม่พบลูกค้า "${who}" ที่คุณดูแล` }
  if (hit.length > 1) return { n: hit.length, text: [`🔍 "${who}" ตรงกับ ${hit.length} คน — พิมพ์ชื่อเต็มครับ`, ...hit.slice(0, 6).map(c => `• ${full(c)}${c.interestedModel ? ` · ${c.interestedModel}` : ''}`)].join('\n') }
  return { c: hit[0] }
}
export const bookingsOfCustomer = (c, bookings = []) => alive(bookings).filter(b => (b.customerId && b.customerId === c.id) || (c.bookingId && b.id === c.bookingId) || (tel(c.phone).length === 9 && tel(b.phone) === tel(c.phone)))

/** d = { customers, bookings, insurance_claims, complaints, service_appointments, job_cards, pdi } (ลูกค้า/ใบจองกรองสิทธิ์มาแล้ว) */
export function custWorkAnswer({ cust: who = '', topic = 'all' } = {}, d = {}, today = '') {
  const p = pickOneCustomer(d.customers, who)
  if (!p.c) return p
  const c = p.c, bks = bookingsOfCustomer(c, d.bookings)
  const vins = new Set(bks.map(b => key(b.vin)).filter(v => v.length >= 6)), plates = new Set(bks.flatMap(b => [key(b.whitePlate), key(b.redPlate)]).concat(key(c.plate)).filter(v => v.length >= 3))
  // เบอร์/ทะเบียน/เลขรถ/รหัสลูกค้าตรง = ใช่ · ชื่อต้องตรงทั้งชื่อและนามสกุล (กันคนชื่อซ้ำ)
  const mine = (x, name) => (x.customerId && x.customerId === c.id) || (tel(x.phone).length === 9 && tel(x.phone) === tel(c.phone)) || vins.has(key(x.vin)) || plates.has(key(x.plate || x.vehiclePlate)) || (c.lastName && key(name) === key(full(c)))
  const rows = [
    ...alive(d.insurance_claims).filter(x => mine(x, x.customer)).map(x => ({ k: 'claim', d: ymd(x.reported) || ymd(x.createdAt), t: `🛡 เคลม${x.insurer && x.insurer !== '—' ? ' ' + x.insurer : ''}${x.claimNo ? ` เลข ${x.claimNo}` : ''} · ${CLAIM[x.status] || CLAIM.reported}`, open: !/completed|closed|rejected/.test(x.status) })),
    ...alive(d.vehicle_warranties).filter(x => x.type === 'gear' && mine(x, x.customerName)).map(x => ({ k: 'gear', d: ymd(x.startDate), t: `🧩 ${x.item || x.notes || 'ของแต่ง'} ${today && ymd(x.endDate) < today ? `หมดรับประกันแล้ว ${dmy(ymd(x.endDate))}` : `รับประกันถึง ${dmy(ymd(x.endDate))}`} · ติดตั้ง`, open: ymd(x.endDate) >= today })),
    ...alive(d.job_cards).filter(x => mine(x, x.custName)).map(x => ({ k: 'repair', d: ymd(x.createdAt) || ymd(x.date), t: `🔧 งานซ่อม${x.jobNo ? ' ' + x.jobNo : ''} · ${JOB[x.status] || JOB.inprogress}`, open: x.status !== 'delivered' })),
    ...alive(d.service_appointments).filter(x => mine(x, x.custName) && !['cancelled', 'noshow', 'no_show'].includes(x.status)).map(x => ({ k: isFit(x) ? 'gear' : 'repair', d: ymd(x.date), t: `📅 นัด${isFit(x) ? 'ติดตั้ง' : 'ศูนย์'}${x.time ? ` ${String(x.time).slice(0, 5)} น.` : ''}${x.note ? ` · ${String(x.note).slice(0, 50)}` : ''}`, open: ymd(x.date) >= today })),
    ...alive(d.service_rights).filter(x => mine(x, x.customer)).map(x => { const n = rightLeft(x), dead = rightEnded(x, today); return { k: 'right', d: '', t: `🎫 ${x.name} ${dead ? 'หมดอายุแล้ว' : n ? `เหลือ ${n} จาก ${x.total} ครั้ง` : 'ใช้ครบแล้ว'}${x.expires && !dead ? ` ใช้ได้ถึง ${dmy(x.expires)}` : ''}`, open: n > 0 && !dead } }),
    ...alive(d.complaints).filter(x => mine(x, x.custName)).map(x => ({ k: 'complaint', d: ymd(x.openDate) || ymd(x.createdAt), t: `📢 ${x.subject || 'เรื่องร้องเรียน'} · ${COMP[x.status] || COMP.open}`, open: !/resolved|closed/.test(x.status) })),
    ...alive(d.pdi).filter(x => vins.has(key(x.vin))).map(x => ({ k: 'pdi', d: ymd(x.startDate) || ymd(x.createdAt), t: `🔍 PDI · ${PDI[x.status] || PDI.pending}${(x.defects || []).length ? ` · จุดที่ต้องแก้ ${x.defects.length}` : ''}`, open: x.status !== 'passed' })),
  ].filter(r => topic === 'all' || r.k === topic).sort((a, b) => Number(b.open) - Number(a.open) || b.d.localeCompare(a.d))
  const L = { right: 'สิทธิ์บริการ', claim: 'เคลมประกัน', pdi: 'ผลตรวจ PDI', repair: 'งานซ่อม/นัดศูนย์', complaint: 'เรื่องร้องเรียน', gear: 'ใบติดตั้ง/ใบรับประกันของแต่ง', all: 'เคลม งานซ่อม เรื่องร้องเรียน หรือ PDI' }[topic]
  if (!rows.length) return { n: 0, text: `${['gear', 'pdi', 'right'].includes(topic) ? 'ℹ️' : '✅'} ${full(c)} ยังไม่มี${L} ในระบบ${topic === 'pdi' && !vins.size ? ' (ใบจองยังไม่มีเลขตัวถัง)' : ''}\n💡 มีเอกสารหรือรูป โยนให้ AI อ่านได้เลย ระบบลงให้เอง` }
  return { n: rows.length, text: [`👤 ${full(c)}`, ...rows.slice(0, 8).map(r => `${r.t}${r.d ? ` (${dmy(r.d)})` : ''}`), ...(rows.length > 8 ? [`…และอีก ${rows.length - 8} รายการ`] : [])].join('\n') }
}
