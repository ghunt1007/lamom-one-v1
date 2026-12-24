// (v1.0.2974) คำถามผู้จัดการ/เซลส์ที่เดิมต้องเปิดหลายหน้า: ส่วนลดเดือนนี้ · เงินที่ต้องเก็บวันรับรถ · ยอดรายรุ่น · เทียบเซลส์ 2 คน
import { dmy } from './format.js'
import { saleTotals, isCashBooking } from './saleDoc.js'
import { isCancelled, isDelivered, isOpenBooking, deliveredMonth } from './bookingStatus.js'

const MAX = 12
const alive = rows => (rows || []).filter(x => x && !x.deleted)
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
const num = v => { const n = Number(String(v ?? '').replace(/[,฿\s]/g, '')); return Number.isFinite(n) ? n : 0 }
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const squash = v => String(v || '').toLowerCase().replace(/[\s.]+/g, '')
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }
const ymText = ym => `${ym.slice(5)}/${Number(ym.slice(0, 4)) + 543}`
const who = b => b.custName || b.bookingNo || 'ลูกค้า'
const more = n => (n > MAX ? [`…และอีก ${n - MAX} คัน`] : [])

/** → { kind, ... } หรือ null */
export function bossAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย)+$/, '')
  if (!s || s.length > 50) return null
  const prev = /เดือน(?:ก่อน|ที่แล้ว)/.test(s)
  if (/^(?:เดือน(?:นี้|ก่อน|ที่แล้ว))(?:เรา|ร้าน|ทีม)?(?:ให้)?(?:ส่วน)?ลด(?:ราคา)?(?:ให้ลูกค้า)?(?:ไป)?(?:แล้ว)?(?:รวม)?(?:เท่าไหร่|เท่าไร|กี่บาท)$|^(?:ยอด|รวม|สรุป)?ส่วนลด(?:ที่ให้)?(?:ไป)?เดือน(?:นี้|ก่อน|ที่แล้ว)(?:รวม)?(?:ให้ไป)?(?:เท่าไหร่|เท่าไร|กี่บาท)?$/.test(s)) return { kind: 'discsum', ...(prev ? { prev } : {}) }
  if (/^(?:(วันนี้|พรุ่งนี้|อาทิตย์นี้|สัปดาห์นี้|เดือนนี้)?(?:มี)?(?:เงิน|ยอด)(?:ที่)?ต้อง(?:เก็บ|รับ)(?:จาก)?(?:ลูกค้า)?|(วันนี้|พรุ่งนี้|อาทิตย์นี้|สัปดาห์นี้|เดือนนี้)?ต้องเก็บเงิน(?:ลูกค้า|ใคร)?)(?:อีก)?(?:วันนี้|พรุ่งนี้|อาทิตย์นี้|สัปดาห์นี้|เดือนนี้)?(?:เท่าไหร่|เท่าไร|กี่บาท|ใคร|มี(?:ใคร|อะไร))?$/.test(s)) return /พรุ่งนี้/.test(s) ? { kind: 'collect', day: 'tomorrow' } : /วันนี้/.test(s) ? { kind: 'collect', day: 'today' } : /อาทิตย์|สัปดาห์/.test(s) ? { kind: 'collectsum', range: 'week' } : /เดือนนี้/.test(s) ? { kind: 'collectsum', range: 'month' } : null // วันนี้/พรุ่งนี้ = kind collect เดิม (opsQuestions.js)
  // (v1.0.2981) ไฟแนนซ์อนุมัติแล้วแต่ให้ยอดไม่เต็ม → ต้องเก็บดาวน์เพิ่ม
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน)(?:ที่)?(?:ต้อง)?(?:(?:เพิ่ม|เติม)(?:เงิน)?ดาวน์|(?:วาง|จ่าย)?(?:เงิน)?ดาวน์(?:เพิ่ม|ไม่(?:พอ|ถึง|ครบยอด)))$|^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|เคสไหน)(?:ที่)?(?:ไฟแนนซ์|แบงก์|ธนาคาร)?(?:อนุมัติ|ให้ยอด|ได้ยอด|ผ่าน)(?:มา)?(?:แต่)?(?:ยอด|วงเงิน)?(?:จัด)?(?:ได้)?ไม่(?:เต็ม|ครบ)(?:ยอด|วงเงิน|จำนวน)?$/.test(s)) return { kind: 'shortloan' }
  let m = s.match(/^(?:เปรียบ)?เทียบ(?:ยอด|ผลงาน)?(?:ของ)?(?:เซลส์?)?([ก-๙]{2,15}?)(?:กับ|และ|vs)([ก-๙]{2,15}?)(?:เดือนนี้|ใครดีกว่า|เป็นไง|ยังไง)?$/i)
  if (m && !/รถ|รุ่น|ราคา|ดอก|เบี้ย|ค่าไฟ|น้ำมัน|เดือน|ปี|โปร|ไฟแนนซ์|ประกัน|ดาวน์|งวด|คู่แข่ง|สด|ใบ/.test(m[1] + m[2])) return { kind: 'sellervs', a: m[1], b: m[2] }
  m = s.match(/^(?:รถ|รุ่น)?((?:deepal|changan|aion|jaecoo|omoda|byd|mg)?[a-z]*\d{1,3}[a-z]{0,3})(?:เรา)?(?:ขาย|ส่งมอบ|จอง|ออก)(?:ได้|ไป)?(?:แล้ว)?(?:ทั้งหมด|รวม)?กี่คัน(?:แล้ว)?(?:เดือนนี้|ปีนี้)?$|^(?:เดือนนี้|ปีนี้)(?:ขาย|ส่งมอบ|จอง)([a-z]*\d{1,3}[a-z]{0,3})(?:ได้|ไป)?(?:แล้ว)?กี่คัน$/i)
  if (m) return { kind: 'modelsales', model: (m[1] || m[2]).toUpperCase() }
  return null
}

/** ส่วนลดเพิ่มเติม (นอกแคมเปญ) ที่ให้ในใบจองของเดือน */
export function discSumAnswer(bookings, { today = '', prev = false } = {}) {
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7), off = b => Math.abs(num(b.extraDiscount)) || num(b.sale?.discount)
  const rows = alive(bookings).filter(b => !isCancelled(b) && day(b.bookingDate).startsWith(ym)), got = rows.map(b => ({ b, v: off(b) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v)
  if (!rows.length) return { n: 0, text: `💸 เดือน ${ymText(ym)} ยังไม่มีใบจอง` }
  if (!got.length) return { n: 0, text: `💸 ใบจองเดือน ${ymText(ym)} ทั้ง ${rows.length} ใบ ยังไม่มีใบไหนใส่ส่วนลด\nℹ️ นับจากช่อง "ส่วนลดเพิ่มเติม" ในใบจอง ถ้าให้ไปแล้วแต่ไม่ได้กรอก จะไม่ขึ้นตรงนี้` }
  const sum = got.reduce((t, x) => t + x.v, 0), by = new Map()
  for (const { b, v } of got) { const k = String(b.salesName || 'ไม่ระบุเซลส์').trim(); by.set(k, (by.get(k) || 0) + v) }
  return { n: got.length, text: [`💸 ส่วนลดเดือน ${ymText(ym)} รวม ${baht(sum)} · ให้ ${got.length} จาก ${rows.length} ใบ · เฉลี่ยใบละ ${baht(sum / got.length)}`,
    ...(by.size > 1 ? ['👤 ' + [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${baht(v)}`).join(' · ')] : []),
    ...got.slice(0, 5).map(({ b, v }) => `• ${who(b)} · ${b.model || ''} · ${baht(v)}`), 'ℹ️ นับส่วนลดเพิ่มเติมในใบจอง ไม่รวมส่วนลดจากแคมเปญ'].join('\n') }
}

/** เงินที่ต้องเก็บจากลูกค้าในวันรับรถ ตามวันนัดส่งมอบ */
export function collectSumAnswer(bookings, { today = '', range = 'month' } = {}) {
  const from = today, to = range === 'week' ? add(today, 6) : today.slice(0, 7) + '-31'
  const label = range === 'week' ? 'ใน 7 วัน' : 'ถึงสิ้นเดือนนี้'
  const open = alive(bookings).filter(b => !isCancelled(b) && b.status !== 'ส่งมอบแล้ว' && !b.rightsOnly), inR = open.filter(b => { const d = day(b.deliveryDate); return d && d >= from && d <= to })
  // ยังไม่ระบุว่าผ่อนหรือซื้อสด = ยังไม่รู้ว่าต้องเก็บดาวน์หรือเต็มราคา → ไม่เดา
  const unsure = b => isCashBooking(b) && b.finStatus !== 'ซื้อสด' && b.financeCo !== 'ซื้อสด', vague = inR.filter(b => num(b.price) > 0 && unsure(b)).length
  const rows = inR.filter(b => num(b.price) > 0 && !unsure(b)).map(b => ({ b, v: saleTotals(b).balance })).filter(x => x.v >= 1).sort((x, y) => day(x.b.deliveryDate).localeCompare(day(y.b.deliveryDate)))
  const noPrice = inR.filter(b => !(num(b.price) > 0)).length, late = range === 'month' ? open.filter(b => day(b.deliveryDate) && day(b.deliveryDate) < today).length : 0
  const tail = [...(noPrice ? [`⚠️ อีก ${noPrice} คันยังไม่ได้ใส่ราคารถในใบจอง จึงยังไม่รวม`] : []), ...(vague ? [`⚠️ อีก ${vague} คันยังไม่ได้ระบุว่าผ่อนหรือซื้อสด จึงยังไม่รวม`] : []), ...(late ? [`⚠️ เลยวันส่งมอบแล้วยังไม่ปิด ${late} คัน ไม่รวมในยอดนี้`] : [])]
  if (!rows.length) return { n: 0, text: [`💵 ${label}ไม่มีเงินที่ต้องเก็บจากลูกค้าในวันรับรถ`, ...tail].join('\n') }
  return { n: rows.length, text: [`💵 เงินที่ต้องเก็บวันรับรถ ${label}: ${baht(rows.reduce((t, x) => t + x.v, 0))} · ${rows.length} คัน`, ...rows.slice(0, MAX).map(({ b, v }) => `• ${dmy(day(b.deliveryDate)).slice(0, 5)} ${who(b)} · ${b.model || ''} · ${baht(v)}`), ...more(rows.length), ...tail, 'ℹ️ หักเงินจองและยอดที่การเงินยืนยันแล้ว'].join('\n') }
}

/** ไฟแนนซ์อนุมัติต่ำกว่าที่ขอ และลูกค้ายังไม่รับรถ/ไม่ถอนจอง → ต้องดาวน์เพิ่มคนละเท่าไหร่ */
export function shortLoanAnswer(apps, bookings, { today = '' } = {}) {
  const done = alive(bookings).filter(b => isDelivered(b) || isCancelled(b)), tel = v => String(v || '').replace(/\D/g, '')
  const from = add(today, -120)
  const rows = alive(apps).filter(a => a.status === 'approved' && num(a.approvedLoan) > 0 && num(a.askedLoan) - num(a.approvedLoan) >= 1000 && (day(a.approvedDate) || day(a.submittedDate) || today) >= from)
    .filter(a => !done.some(b => (a.bookingId ? b.id === a.bookingId : (a.customerId && b.customerId === a.customerId) || (tel(a.phone).length >= 9 && tel(b.phone) === tel(a.phone))) && (a.bookingId || day(b.bookingDate) >= (day(a.submittedDate) || from))))
    .map(a => ({ a, v: num(a.askedLoan) - num(a.approvedLoan) })).sort((x, y) => y.v - x.v)
  if (!rows.length) return { n: 0, text: '🏦 ตอนนี้ไม่มีลูกค้าที่ไฟแนนซ์ให้ยอดต่ำกว่าที่ขอครับ\n(นับจากใบยื่นไฟแนนซ์ที่มีทั้งยอดที่ขอและยอดที่อนุมัติ — ถ่ายผลอนุมัติส่งมา AI ใส่ยอดให้เอง)' }
  return { n: rows.length, text: [`🏦 ไฟแนนซ์ให้ยอดไม่เต็ม ต้องดาวน์เพิ่ม ${rows.length} ราย`, ...rows.slice(0, MAX).map(({ a, v }) => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` · ${a.bank}` : ''} · ขาด ${baht(v)}${num(a.downPayment) > 0 ? ` (ดาวน์รวม ${baht(num(a.downPayment))})` : ''}`), ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} ราย`] : []), '💡 คุยได้ 3 ทาง: เพิ่มดาวน์ · หาคนค้ำ · ลองยื่นอีกไฟแนนซ์'].join('\n') }
}

// ส่งมอบ/ตัดตัวเลขแล้ว นับแบบเดียวกับยอดเดือนของทั้งแอป (bookingStatus.js)
const counts = (rows, ym) => ({ b: rows.filter(b => !isCancelled(b) && day(b.bookingDate).startsWith(ym)).length, d: rows.filter(b => isDelivered(b) && deliveredMonth(b).startsWith(ym)).length })
export function modelSalesAnswer(bookings, { today = '', model = '' } = {}) {
  const rows = alive(bookings).filter(b => squash(`${b.brand || ''}${b.model || ''}`).includes(squash(model)))
  if (!rows.length) return { n: 0, text: `🚗 ยังไม่มีใบจองรุ่น ${model} ในระบบ` }
  const ym = today.slice(0, 7), y = today.slice(0, 4), m = counts(rows, ym), p = counts(rows, prevYm(ym)), yr = counts(rows, y), open = rows.filter(isOpenBooking).length
  return { n: rows.length, text: [`🚗 ${model}`, `• เดือนนี้: ส่งมอบ ${m.d} คัน · จองใหม่ ${m.b} ใบ`, `• เดือนก่อน: ส่งมอบ ${p.d} คัน · จองใหม่ ${p.b} ใบ`, `• ปีนี้: ส่งมอบ ${yr.d} คัน · จองใหม่ ${yr.b} ใบ`, `📝 รอส่งมอบอยู่ ${open} คัน`].join('\n') }
}

/** เทียบเซลส์ 2 คน เดือนนี้ + เดือนก่อน (ผู้จัดการเท่านั้น) */
export function sellerVsAnswer(bookings, customers, { today = '', a = '', b = '' } = {}) {
  const live = alive(bookings), names = [...new Set([...live.map(x => x.salesName), ...alive(customers).map(c => c.assignedTo)].map(n => String(n || '').trim()).filter(Boolean))]
  const find = k => names.filter(n => squash(n) === squash(k))[0] || (l => (l.length === 1 ? l[0] : ''))(names.filter(n => squash(n).startsWith(squash(k))))
  const A = find(a), B = find(b)
  if (!A || !B) return { n: 0, text: `🔍 ไม่พบเซลส์ชื่อ "${!A ? a : b}" ในใบจองหรือลูกค้า (หรือมีหลายคนชื่อซ้ำกัน)\n👤 ที่มี: ${names.slice(0, 10).join(' · ') || '-'}` }
  const ym = today.slice(0, 7), stat = n => { const r = live.filter(x => String(x.salesName || '').trim() === n), c = alive(customers).filter(x => String(x.assignedTo || '').trim() === n); return { m: counts(r, ym), p: counts(r, prevYm(ym)), open: r.filter(isOpenBooking).length, hot: c.filter(x => x.temperature === 'hot' && !x.isLost && !['booked', 'booking', 'delivered'].includes(x.stage)).length, talk: c.filter(x => !x.isLost && !['booked', 'booking', 'delivered'].includes(x.stage)).length } }
  const x = stat(A), y = stat(B), row = (label, f) => `• ${label}: ${f(x)} | ${f(y)}`
  return { n: 2, text: [`⚖️ ${A} | ${B}`, row('ส่งมอบเดือนนี้', s => s.m.d), row('จองเดือนนี้', s => s.m.b), row('ส่งมอบเดือนก่อน', s => s.p.d), row('จองเดือนก่อน', s => s.p.b), row('รอส่งมอบ', s => s.open), row('ลูกค้าที่คุยอยู่', s => s.talk), row('ลูกค้า Hot', s => s.hot)].join('\n') }
}
