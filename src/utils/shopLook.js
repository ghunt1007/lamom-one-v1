// (v1.0.2972) คำถามหน้างานที่เดิมต้องไปเปิดหาเอง: ใบขับขี่ใครหมดอายุ · ใครทำประกันกับเรา · ป้ายแดงแผ่นไหนว่าง · คันไหนยังไม่รู้ทุน
import { dmy } from './format.js'
import { deliveredOn } from './plateList.js'
import { tdNoBookAnswer } from './opsQuestions.js'

const MAX = 12
const alive = rows => (rows || []).filter(x => x && !x.deleted)
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const more = n => (n > MAX ? [`…และอีก ${n - MAX} รายการ`] : [])
const key = v => String(v || '').replace(/[\s-]+/g, '').toLowerCase()

/** → { kind } หรือ null */
export function shopLookAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง)+$/, '')
  if (!s || s.length > 50) return null
  if (/ใบขับขี่/.test(s) && /หมด(?:อายุ)?|ขาด/.test(s) && /ใคร|คนไหน|ลูกค้า|กี่คน|^ใบขับขี่(?:ใกล้)?หมดอายุ$/.test(s)) return { kind: 'licexp' }
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|กี่คน)(?:ที่)?(?:ซื้อ|ทำ|ต่อ|มี)(?:ประกัน|กรมธรรม์)(?:ภัย|รถ)?(?:กับ(?:เรา|ร้าน)|ที่ร้าน)?(?:ไว้)?(?:แล้ว)?(?:กี่คน)?$|^(?:ลูกค้า|รายชื่อ(?:ลูกค้า)?)ประกัน(?:ของร้าน|ทั้งหมด)$/.test(s)) return { kind: 'insured' }
  if (/ป้ายแดง/.test(s) && /ว่าง|เหลือ(?:กี่|แผ่น|ป้าย|ไหม|มั้ย)|แผ่นไหนใช้ได้|(?:มี|ใช้อยู่|อยู่กับลูกค้า)กี่(?:ป้าย|แผ่น)|อยู่กับใคร|ใคร.{0,6}ถือ/.test(s) && !/\d{2,}/.test(s)) return { kind: 'redplates' }
  // (v1.0.2973) มาดูรถแล้วยังไม่จอง (เดินเข้ามา + มาตามนัด + ทดลองขับ)
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|คนที่|กี่คน)(?:ที่)?(?:เคย)?(?:เข้า|แวะ)?(?:มา)?(?:ดูรถ|ที่?(?:ร้าน|โชว์รูม)|โชว์รูม|ร้าน|หน้าร้าน)(?:ไป)?(?:แล้ว)?(?:แต่)?(?:ก็)?(?:ยัง)?ไม่(?:ได้)?(?:จอง|ซื้อ|ปิด|ตัดสินใจ)(?:เลย|สักที|รถ)?(?:กี่คน)?$/.test(s)) return { kind: 'visitnobook' }
  if (/(?:คัน|รุ่น|รถ|ใบจอง|ใบ)(?:ไหน|ที่)?.{0,12}(?:ยังไม่|ไม่)(?:รู้|มี|ได้ใส่|ใส่|กรอก|ได้กรอก|ลง)(?:ราคา)?(?:ต้น)?ทุน/.test(s)) return { kind: 'nocost' }
  return null
}

const full = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
export function licExpAnswer(customers = [], { today = '' } = {}) {
  const lim = add(today, 30), l = alive(customers).filter(c => !c.isLost && day(c.licenseExpiry) && day(c.licenseExpiry) <= lim).sort((a, b) => day(a.licenseExpiry).localeCompare(day(b.licenseExpiry)))
  if (!l.length) return { n: 0, text: '✅ ไม่มีลูกค้าที่ใบขับขี่หมดอายุหรือใกล้หมดใน 30 วัน (นับจากใบขับขี่ที่ AI อ่านแล้ว)' }
  return { n: l.length, text: [`🪪 ใบขับขี่หมดอายุ/ใกล้หมด ${l.length} คน`, ...l.slice(0, MAX).map(c => `• ${full(c)} · ${day(c.licenseExpiry) < today ? '⛔ หมด' : '⏳ จะหมด'} ${dmy(day(c.licenseExpiry))}`), ...more(l.length), '💡 ใบขับขี่หมดอายุ ให้คนที่มีใบขับขี่ขับแทนตอนทดลองขับ'].join('\n') }
}

export function insuredAnswer(renewals = [], policies = [], { today = '' } = {}) {
  const seen = new Set(), l = [
    ...alive(renewals).map(r => ({ who: r.customerName, plate: r.vehiclePlate, car: r.vehicleModel, by: r.insurer, end: day(r.expiryDate), no: r.policyNo, st: r.status })),
    ...alive(policies).map(p => ({ who: p.custName, plate: p.plate, car: [p.brand, p.model].filter(Boolean).join(' '), by: p.insurer, end: day(p.endDate), no: p.policyNo, st: p.status })),
  ].filter(x => x.who && !['cancelled', 'lost'].includes(x.st) && x.end >= today)
    .filter(x => { const k = key(x.no) || key(x.who) + key(x.plate); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => a.end.localeCompare(b.end))
  if (!l.length) return { n: 0, text: '🛡️ ยังไม่มีกรมธรรม์ที่คุ้มครองอยู่ในระบบ\n📥 โยนรูปกรมธรรม์ให้ AI อ่าน แล้วระบบจะเตือนต่อประกันให้เอง' }
  return { n: l.length, text: [`🛡️ ลูกค้าที่ประกันยังคุ้มครองอยู่ ${l.length} กรมธรรม์`, ...l.slice(0, MAX).map(x => `• ${x.who}${x.car ? ` · ${x.car}` : ''}${x.by ? ` · ${x.by}` : ''} · หมด ${dmy(x.end)}`), ...more(l.length)].join('\n') }
}

/** ป้ายแดงจากช่องป้ายแดงในใบจอง: ใบล่าสุดที่ใช้แผ่นนั้น · ได้ป้ายขาวแล้ว/ถอนจอง = น่าจะคืนแล้ว */
export function redPlatesAnswer(bookings = [], { today = '' } = {}) {
  const last = new Map()
  for (const b of alive(bookings)) {
    const k = key(b.redPlate); if (!/\d/.test(k)) continue
    const at = day(deliveredOn(b)) || day(b.deliveryDate) || day(b.bookingDate), old = last.get(k)
    if (!old || at > old.at) last.set(k, { b, at })
  }
  const rows = [...last.values()], back = x => String(x.b.whitePlate || '').trim() || ['ถอนจอง', 'ยกเลิก'].includes(x.b.status)
  const free = rows.filter(back), out = rows.filter(x => !back(x)).sort((a, b) => a.at.localeCompare(b.at))
  if (!rows.length) return { n: 0, text: '🟥 ยังไม่มีเลขป้ายแดงในใบจองเลย\n📥 ถ่ายรูปสมุดคุมป้ายแดงโยนให้ AI อ่านได้ ระบบใส่เลขป้ายให้ทุกคัน' }
  const days = x => (x.at && x.at <= today ? ` · ${Math.round((Date.parse(today) - Date.parse(x.at)) / 864e5)} วันแล้ว` : '')
  return { n: rows.length, text: [
    `🟥 ป้ายแดงในระบบ ${rows.length} แผ่น · อยู่กับลูกค้า ${out.length} · น่าจะว่าง ${free.length}`,
    ...(free.length ? [`✅ น่าจะว่าง: ${free.slice(0, 20).map(x => String(x.b.redPlate).trim()).join(' · ')}`] : []),
    ...(out.length ? ['📍 อยู่กับลูกค้า', ...out.slice(0, MAX).map(x => `• ${String(x.b.redPlate).trim()} · ${x.b.custName || x.b.bookingNo || 'ลูกค้า'}${days(x)}`), ...more(out.length)] : []),
    'ℹ️ นับจากเลขป้ายในใบจอง (ว่าง = คันนั้นได้ป้ายขาวแล้วหรือถอนจอง) เช็กแผ่นจริงก่อนจ่าย',
  ].join('\n') }
}

export function noCostAnswer(bookings = [], { today = '' } = {}) {
  const sold = alive(bookings).filter(b => b.status === 'ส่งมอบแล้ว'), l = sold.filter(b => !(Number(b.cost) > 0)).sort((a, b) => day(deliveredOn(b)).localeCompare(day(deliveredOn(a))))
  const m = today.slice(0, 7), mine = l.filter(b => day(deliveredOn(b)).startsWith(m))
  if (!l.length) return { n: 0, text: sold.length ? `✅ รถที่ส่งมอบแล้วทั้ง ${sold.length} คันใส่ต้นทุนครบ` : 'ยังไม่มีรถที่ส่งมอบแล้วในระบบ' }
  return { n: l.length, text: [`💰 ส่งมอบแล้วแต่ยังไม่ใส่ต้นทุน ${l.length} จาก ${sold.length} คัน${mine.length ? ` · เดือนนี้ ${mine.length} คัน` : ''}`, ...(mine.length ? mine : l).slice(0, MAX).map(b => `• ${b.custName || b.bookingNo || 'ลูกค้า'} · ${[b.model, b.variant].filter(Boolean).join(' ')}${b.vin ? ` · ${String(b.vin).slice(-6)}` : ''}`), ...more((mine.length ? mine : l).length), '📥 โยนใบกำกับภาษีค่ารถจากแบรนด์ให้ AI อ่าน ระบบใส่ต้นทุนให้รายคัน', 'ℹ️ คันที่ยังไม่มีทุน หน้ากำไรใช้ตัวเลขประมาณ'].join('\n') }
}

/** (v1.0.2973) ใครมาดูรถแล้วยังไม่จอง 30 วัน: สมุดเยี่ยมชม + นัดโชว์รูมที่มาแล้ว + ทดลองขับ (คนเดียวกันนับครั้งล่าสุด) */
export function visitNoBookAnswer({ walkIns = [], appointments = [], drives = [], bookings = [], customers = [] }, { today = '' } = {}) {
  const RES = { hot: 'interested', warm: 'maybe' }
  const rows = [
    ...alive(walkIns).filter(w => w.outcome !== 'book').map(w => ({ date: day(w.visitTime), customerName: w.name, phone: w.phone, customerId: w.customerId, model: w.interestedIn === 'ยังไม่แน่ใจ' ? '' : w.interestedIn, staff: w.staff === 'ยังไม่ระบุ' ? '' : w.staff, result: RES[w.interest] })),
    ...alive(appointments).filter(a => ['arrived', 'done'].includes(a.status) && !/deliver|ส่งมอบ|รับรถ/.test(a.purpose || '')).map(a => ({ date: day(a.date), customerName: a.customerName || a.custName, phone: a.phone, customerId: a.customerId, model: a.model, staff: a.salesperson })),
    ...alive(drives),
  ]
  const r = tdNoBookAnswer(rows, bookings, { today, range: 30, customers })
  return { n: r.n, text: r.n ? r.text.replace('🚗 ทดลองขับแล้วยังไม่จอง', '🏬 มาดูรถแล้วยังไม่จอง').replaceAll(' · ขับ ', ' · มา ') : r.text.replace('🚗 ลูกค้าที่ทดลองขับใน', '🏬 ลูกค้าที่มาดูรถใน').replace('ยังไม่มีนัดทดลองขับ', 'ยังไม่มีบันทึกคนมาดูรถ\n📥 ถ่ายสมุดเยี่ยมชมโยนให้ AI อ่านได้') }
}
