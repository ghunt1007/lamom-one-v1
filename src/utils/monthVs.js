// (v1.0.2984) "รถคันไหนมีรอย" · "เดือนนี้เทียบเดือนก่อน" / "ทำไมยอดเดือนนี้ตก" · "เดือนนี้รับมัดจำกี่ราย"
import { dmy } from './format.js'
import { isCancelled, deliveredMonth } from './bookingStatus.js'

const alive = rows => (rows || []).filter(x => x && !x.deleted)
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
const num = v => { const n = Number(String(v ?? '').replace(/[,฿\s]/g, '')); return Number.isFinite(n) ? n : 0 }
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }
const ymText = ym => `${ym.slice(5)}/${Number(ym.slice(0, 4)) + 543}`

/** → { kind:'cardamage' } · { kind:'monthvs' } · { kind:'depsum', prev } · { kind:'cartax' } หรือ null */
export function monthVsAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย)+$/, '')
  if (!s || s.length > 45) return null
  if (/^(?:มี)?(?:รถ|คัน)(?:ใหม่|ที่เข้า|ที่มาส่ง)?(?:คันไหน|ไหน|อะไร)?(?:ที่)?(?:มี|เป็น)?(?:รอย|ตำหนิ|ของขาด)(?:ขีดข่วน)?(?:อยู่)?(?:กี่คัน|ไหม|มั้ย)?$/.test(s) || /^คันไหน(?:มี|เป็น)(?:รอย|ตำหนิ)/.test(s)) return { kind: 'cardamage' }
  if (/^ยอด(?:ขาย|จอง)?(?:เปรียบ)?เทียบ(?:กับ)?เดือน(?:ก่อน|ที่แล้ว)(?:เป็น(?:ไง|ยังไง))?$/.test(s)) return { kind: 'monthvs' } // (v1.0.3317) ไม่ได้พูดว่า "เดือนนี้" ก็หมายถึงเดือนนี้
  if (/^(?:เปรียบ)?(?:เทียบ)?(?:ยอด)?(?:ขาย|จอง)?เดือนนี้(?:เปรียบ)?(?:เทียบ|กับ|เทียบกับ)เดือน(?:ก่อน|ที่แล้ว)(?:เป็น(?:ไง|ยังไง|อย่างไร))?$/.test(s)
    || /^(?:ทำไม)?(?:ยอด)?(?:ขาย|จอง)?เดือนนี้(?:ยอด)?(?:ขาย|จอง)?(?:ถึง)?(?:ตก|ลด|น้อย|ดี|แย่|มาก)(?:ลง|ขึ้น|กว่า)*(?:เดือน(?:ก่อน|ที่แล้ว))?(?:ไหม|มั้ย)?$/.test(s) && /ทำไม|กว่า/.test(s)) return { kind: 'monthvs' }
  if (/^(?:ลูกค้า|มี)?(?:ใคร|รถใคร|คนไหน|คันไหน|รถคันไหน|รถลูกค้าคันไหน)?(?:ที่)?ภาษีรถ(?:ของ)?(?:ใคร|คันไหน)?(?:ที่)?(?:ใกล้|จะ|กำลังจะ)?(?:หมด|ขาด)(?:อายุ)?(?:แล้ว)?(?:เดือนนี้)?$/.test(s) || /^(?:ใคร|ลูกค้าคนไหน|คันไหน|รถคันไหน)(?:ที่)?(?:ต้อง|ใกล้|ยังไม่)(?:ได้)?ต่อภาษี(?:รถ)?(?:ประจำปี)?(?:เดือนนี้|เดือนหน้า|บ้าง)?$/.test(s) || /^ภาษีรถ(?:ลูกค้า|ของลูกค้า)(?:คันไหน|ใคร)?(?:ใกล้|จะ|กำลังจะ)?(?:หมด|ขาด)(?:อายุ)?(?:บ้าง|แล้ว)?$/.test(s)) return { kind: 'cartax' } // (v1.0.3118) + เดือนนี้/ภาษีรถลูกค้าใกล้หมด
  // (v1.0.3219) "รถที่ต้องต่อภาษี" / "ใครต้องต่อภาษีรถ" / "ต่อภาษีรถเดือนนี้มีใคร" (เดิม AI ตอบ)
  if (/^(?:ลูกค้า|มี)?(?:ใคร|รถใคร|คนไหน|คันไหน|รถคันไหน|รถลูกค้า(?:คันไหน)?|รถ)?(?:ที่)?(?:ต้อง|ถึงรอบ|ครบรอบ|ใกล้)?ต่อ(?:ภาษี|ทะเบียน|พรบ|พ\.ร\.บ\.)(?:รถ)?(?:ของ)?(?:ใคร|คันไหน)?(?:เดือนนี้|เดือนหน้า)?(?:มี)?(?:ใคร|กี่คัน|กี่คน|คันไหน)?$/.test(s)) return { kind: 'cartax' }
  const m = s.match(/^(เดือนนี้|เดือนก่อน|เดือนที่แล้ว)?(?:เรา|ร้าน|ฉัน)?(?:รับ|ได้|เก็บ)(?:เงิน)?(?:มัดจำ|จอง|ค่าจอง|เงินจอง)(?:มา|ไป)?(?:แล้ว)?(?:รวม)?(?:กี่ราย|กี่คน|เท่าไหร่|เท่าไร|กี่บาท)(?:แล้ว)?(เดือนนี้|เดือนก่อน|เดือนที่แล้ว)?$/)
  if (m && (m[1] || m[2])) return { kind: 'depsum', prev: /ก่อน|ที่แล้ว/.test(m[1] || m[2]) }
  return null
}

/** รถที่ยังมีจุดบกพร่องค้างในใบตรวจ PDI (รวมรอยจากใบส่งรถ) */
export function carDamageAnswer(pdis, bookings = []) {
  const tail = v => String(v || '').replace(/\s/g, '').toUpperCase().slice(-8)
  const rows = alive(pdis).filter(p => p.defects?.length && !['passed', 'cancelled'].includes(p.status))
  if (!rows.length) return { n: 0, text: '✅ ไม่มีรถที่มีรอยหรือจุดบกพร่องค้างอยู่ในใบตรวจรถ' }
  return { n: rows.length, text: [`🔍 รถที่มีรอย/จุดบกพร่องยังไม่ผ่านตรวจ ${rows.length} คัน`, ...rows.slice(0, 12).map(p => {
    const b = tail(p.vin).length >= 6 ? alive(bookings).find(b => !isCancelled(b) && tail(b.vin) === tail(p.vin)) : null
    return `• ${[p.model || 'รถ', p.color && `สี${String(p.color).replace(/^สี/, '')}`, p.vin && `…${String(p.vin).slice(-6)}`].filter(Boolean).join(' ')}: ${p.defects.slice(0, 4).join(', ')}${p.defects.length > 4 ? ` และอีก ${p.defects.length - 4} จุด` : ''}${b ? ` — ของ ${b.custName || b.bookingNo}${day(b.deliveryDate) ? ` นัดรับ ${dmy(day(b.deliveryDate))}` : ''}` : ''}`
  }), ...(rows.length > 12 ? [`…และอีก ${rows.length - 12} คัน`] : [])].join('\n') }
}

/** ยอดเดือนนี้ถึงวันนี้ เทียบเดือนก่อนช่วงวันเดียวกัน (เทียบทั้งเดือนจะดูตกเสมอเพราะเดือนยังไม่จบ) */
export function monthVsAnswer(bookings, customers = [], { today = '' } = {}) {
  const ym = today.slice(0, 7), pm = prevYm(ym), dd = today.slice(8, 10)
  const upTo = (d, m) => d.startsWith(m) && (m === ym || d.slice(8, 10) <= dd)
  const bk = alive(bookings), cnt = (rows, f) => [rows.filter(x => upTo(f(x), ym)).length, rows.filter(x => upTo(f(x), pm)).length]
  const live = bk.filter(b => !isCancelled(b)), booked = b => day(b.bookingDate)
  const book = cnt(live, booked), lead = cnt(alive(customers), c => day(typeof c.createdAt === 'string' ? c.createdAt : c.createdAt?.toDate ? c.createdAt.toDate().toISOString() : ''))
  const lost = [bk.filter(b => isCancelled(b) && upTo(booked(b), ym)).length, bk.filter(b => isCancelled(b) && upTo(booked(b), pm)).length]
  const out1 = b => { const m = deliveredMonth(b); return m ? day(b.cutDate) || day(b.actualDeliveryDate) || `${m}-01` : '' }, sent = cnt(live, out1)
  const line = (icon, name, [a, b], tail = '') => `${icon} ${name} ${a} · เดือนก่อน ${b}${a === b ? ' (เท่ากัน)' : a > b ? ` (📈 +${a - b})` : ` (📉 -${b - a})`}${tail}`
  const by = new Map(); for (const b of live) { const k = b.salesName || ''; if (!k) continue; const v = by.get(k) || [0, 0]; if (upTo(booked(b), ym)) v[0]++; if (upTo(booked(b), pm)) v[1]++; by.set(k, v) }
  const md = new Map(); for (const b of live) { const k = String(b.model || '').trim(); if (!k) continue; const v = md.get(k) || [0, 0]; if (upTo(booked(b), ym)) v[0]++; if (upTo(booked(b), pm)) v[1]++; md.set(k, v) }
  const down = m => [...m.entries()].map(([k, [a, b]]) => ({ k, d: a - b, a, b })).filter(x => x.d < 0).sort((x, y) => x.d - y.d).slice(0, 3)
  const drop = book[0] < book[1], out = [`📊 ${ymText(ym)} เทียบ ${ymText(pm)} (วันที่ 1–${Number(dd)} เหมือนกัน)`, line('📝', 'จอง', book), line('🚗', 'ส่งมอบ', sent), line('👥', 'ลูกค้าใหม่', lead), line('❌', 'ถอนจอง (จากใบที่จองช่วงนี้)', lost)]
  if (drop) {
    const dm = down(md), ds = by.size > 1 ? down(by) : [], t = x => `${x.k} ${x.b}→${x.a}`
    if (dm.length) out.push(`🔎 รุ่นที่จองลดลง: ${dm.map(t).join(' · ')}`)
    if (ds.length) out.push(`👤 ลดลงจาก: ${ds.map(t).join(' · ')}`)
    out.push(lead[0] < lead[1] ? '💡 ลูกค้าใหม่น้อยลงด้วย ลองเพิ่มลีดก่อน' : '💡 ลูกค้าใหม่ไม่ได้ลด ลองไล่ตามลีดที่ยังไม่ปิด')
  }
  return { n: book[0] + book[1] + lead[0], text: out.join('\n') }
}

/** เงินจองที่รับในเดือน (นับจากช่องเงินจองในใบจอง ตามวันที่จอง) */
export function depSumAnswer(bookings, { today = '', prev = false } = {}) {
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7), rows = alive(bookings).filter(b => day(b.bookingDate).startsWith(ym))
  const got = rows.filter(b => num(b.bookingDeposit) > 0), off = got.filter(isCancelled), none = rows.filter(b => !isCancelled(b) && !(num(b.bookingDeposit) > 0)).length
  if (!got.length) return { n: 0, text: `💵 เดือน ${ymText(ym)} ยังไม่มีใบจองที่ใส่ยอดเงินจอง${rows.length ? ` (มีใบจอง ${rows.length} ใบ)` : ''}` }
  return { n: got.length, text: [`💵 เงินจองเดือน ${ymText(ym)}: ${got.length} ราย รวม ${baht(got.reduce((t, b) => t + num(b.bookingDeposit), 0))}`, ...(off.length ? [`❌ ในนี้ถอนจองแล้ว ${off.length} ราย ${baht(off.reduce((t, b) => t + num(b.bookingDeposit), 0))}`] : []), ...(none ? [`⚠️ อีก ${none} ใบยังไม่ได้ใส่ยอดเงินจอง`] : []), 'ℹ️ นับจากช่องเงินจองในใบจอง ตามวันที่จอง'].join('\n') }
}

/** (v1.0.2985) ภาษีรถลูกค้าที่หมดแล้วหรือจะหมดใน 60 วัน (จากป้ายภาษี/ใบเสร็จที่โยนให้ AI) */
export function carTaxAnswer(followups, { today = '' } = {}) {
  const max = new Date(Date.parse(today) + 60 * 864e5).toISOString().slice(0, 10), all = alive(followups).filter(f => day(f.taxUntil))
  const rows = all.filter(f => f.taxUntil <= max && f.status !== 'done').sort((a, b) => a.taxUntil.localeCompare(b.taxUntil))
  if (!rows.length) return { n: 0, text: all.length ? '✅ ไม่มีรถลูกค้าที่ภาษีจะหมดใน 60 วัน (จากใบที่เคยโยนให้ AI)' : '🏷️ ยังไม่มีข้อมูลภาษีรถของลูกค้า\n💡 ถ่ายรูปป้ายภาษีหรือใบเสร็จต่อภาษีโยนให้ AI ระบบนัดโทรเตือนก่อนหมด 30 วันให้เอง' }
  return { n: rows.length, text: [`🏷️ ภาษีรถลูกค้าที่หมดแล้วหรือจะหมดใน 60 วัน ${rows.length} คัน`, ...rows.slice(0, 12).map(f => `• ${f.taxUntil < today ? '🔴 หมดแล้ว' : 'หมด'} ${dmy(f.taxUntil)} ${[f.customerName, f.vehicleModel, (String(f.note || '').match(/ทะเบียน ([^·]+)/) || [])[1]?.trim(), f.phone].filter(Boolean).join(' · ')}`), ...(rows.length > 12 ? [`…และอีก ${rows.length - 12} คัน`] : [])].join('\n') }
}
