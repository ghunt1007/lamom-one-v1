// (v1.0.3301) LAMI: เงินเข้าออก · ยอดคงเหลือ · ปิดงบหรือยัง · ลูกค้าอยู่จังหวัดไหน · ใครรอรับรางวัล — ส่วนล้วน (โหลดข้อมูลใน lamiCommandCard.js)
import { monFull } from './monthShort.js'
import { consignMoney } from './consign.js'
import { partnerPay } from './opex.js'
import { isCashBooking } from './saleDoc.js'
import { isCancelled } from './bookingStatus.js'
import { ymdBangkok } from './format.js'

const baht = n => `${n < 0 ? '−' : ''}฿${Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US')}`

export function moneyAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length < 4 || s.length > 50) return null
  if (/รถฝากขาย|ฝากขาย/.test(s) && !/(?:ยังไง|วิธี|เปิดหน้า|สัญญา)/.test(s)) return { kind: 'consign' }
  if (/พาร์ทเนอร์|พาร์ตเนอร์|นายหน้า/.test(s) && /ค่า(?:แนะนำ|คอม|นายหน้า)|ค้างจ่าย|ต้องจ่าย/.test(s) && !/(?:ยังไง|วิธี|เปิดหน้า)/.test(s)) return { kind: 'partner' }
  if (/คิวล้าง(?:รถ)?|รถ(?:รอ|ที่รอ)ล้าง|ล้างรถ.{0,8}(?:กี่คัน|คิว)/.test(s) && !/(?:ยังไง|วิธี|เปิดหน้า|ราคา)/.test(s)) return { kind: 'washq' }
  if (/^(?:ลูกค้า|ใบจอง|คน)?(?:ที่)?\s*(?:ซื้อ|จ่าย|ออก)(?:เงิน)?สด(?:เดือนนี้|ปีนี้|มี|ทั้งหมด)*\s*(?:กี่(?:คน|ใบ|ราย|คัน|เปอร์เซ็นต์|%)|เปอร์เซ็นต์)|สัดส่วน.{0,14}(?:สด|ผ่อน)|(?:สด|ผ่อน)(?:กับ|หรือ)(?:สด|ผ่อน).{0,8}(?:กี่|เท่าไหร่|มากกว่า|เยอะกว่า)/.test(s)) return { kind: 'paytype' }
  const prev = /เดือน\s*(?:ก่อน|ที่แล้ว)/.test(s)
  if (/ปิดงบ.{0,16}(?:หรือยัง|รึยัง|แล้วยัง|ยังไง?บ้าง|เหลืออะไร)|(?:เหลือ|ต้องทำ)อะไร.{0,8}ก่อนปิดงบ/.test(s)) return { kind: 'close', prev: prev || !/เดือนนี้/.test(s) }
  if (/ลูกค้า|รถ|ใคร|งบ(?:แถม|โฆษณา|การตลาด)|เงินสดย่อย|มัดจำ|เงินจอง|โบนัส|สลิป|จุดรับเงิน/.test(s) === false
    && (/เงินเข้า.{0,6}(?:เงิน)?ออก|กระแสเงินสด.{0,14}(?:เท่าไหร่|เท่าไร|เป็นไง|ยังไง|เดือน)|^กระแสเงินสด$|(?:เงิน|บัญชี)(?:ใน)?(?:ร้าน|บัญชี)?\s*(?:เหลือ|คงเหลือ)(?:อยู่)?(?:เท่าไหร่|เท่าไร|กี่บาท)|^(?:เดือน(?:นี้|ก่อน|ที่แล้ว)\s*)?เงินเหลือ/.test(s))) return { kind: 'cash', prev }
  if (/ลูกค้า.{0,14}จังหวัด.{0,6}(?:ไหน|อะไร)|จังหวัดไหน.{0,12}(?:ลูกค้า|จอง|ซื้อ)/.test(s)) return { kind: 'province' }
  if (/(?:ใคร|มีใคร|คนไหน).{0,8}รอ(?:รับ)?\s*(?:ของ)?รางวัล|(?:ของ)?รางวัล.{0,8}(?:ค้าง|รอ)(?:มอบ|ส่ง|แจก|รับ)/.test(s)) return { kind: 'rewards' }
  return null
}

export function cashText({ rows, ym, balance, startDate, missing = [], label = {} }) {
  const list = rows.filter(r => r.date.startsWith(ym)), sum = t => list.reduce((a, r) => a + (r.type === t ? r.amount : 0), 0), inn = sum('income'), out = sum('expense')
  const top = t => { const by = {}; for (const r of list) if (r.type === t) by[r.cat] = (by[r.cat] || 0) + r.amount; return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `• ${label[k] || k} ${baht(v)}`) }
  return [`💸 เงินเข้าออก${monFull(ym)}`, `💰 เข้า ${baht(inn)}`, ...top('income'), `💸 ออก ${baht(out)}`, ...top('expense'), `📊 สุทธิ ${baht(inn - out)}`,
    balance == null ? (startDate ? '' : '🏦 ยังบอกยอดคงเหลือไม่ได้ เพราะยังไม่ตั้งยอดยกมา') : `🏦 คงเหลือตอนนี้ ${baht(balance)}`, missing.length ? `⚠️ อ่านไม่ได้: ${missing.join(', ')}` : ''].filter(Boolean).join('\n')
}

export function closeText({ ym, p, closed, left }) {
  const net = p.net == null ? 'ยังบอกกำไรไม่ได้ เพราะยังไม่กรอกต้นทุนรถ' : `กำไรสุทธิ ${baht(p.net)}`
  return [closed ? `🔒 ปิดงบ${monFull(ym)}แล้ว โดย ${closed.closedBy || 'ไม่ระบุชื่อ'} กำไรที่บันทึกไว้ ${baht(closed.netProfit)}` : `📅 ยังไม่ได้ปิดงบ${monFull(ym)} · ${net}`,
    ...(left.length ? [closed ? 'ยังไม่เสร็จ' : 'ก่อนปิดเหลือ', ...left.map(c => `• ${c.label} — ${c.detail}`)] : closed ? [] : ['✅ งานก่อนปิดงบเสร็จครบ กดปิดได้เลย'])].join('\n')
}

export function provinceText(rows, people) {
  if (!people) return '🗺 ยังไม่มีใบจองในระบบ'
  const known = rows.filter(r => r.name !== 'ไม่ระบุจังหวัด'), un = rows.find(r => r.name === 'ไม่ระบุจังหวัด')
  if (!known.length) return `🗺 ใบจองของลูกค้า ${people} คนยังไม่ได้ใส่จังหวัดเลย จึงยังบอกไม่ได้\n💡 ใส่จังหวัดในใบจอง แล้วแผนที่ลูกค้าจะขึ้นให้เอง`
  return [`🗺 ลูกค้าที่จองรถอยู่ ${known[0].name} มากสุด ${known[0].customers} คน`, ...known.slice(1, 6).map(r => `• ${r.name} ${r.customers} คน`), ...(un ? [`ℹ️ อีก ${un.customers} คนยังไม่ได้ใส่จังหวัด`] : [])].join('\n')
}

export function consignText(rows, today, { money = true } = {}) {
  const sell = rows.filter(r => r.status === 'selling'), owe = rows.filter(r => r.status === 'sold' && !r.ownerPaidDate)
  if (!sell.length && !owe.length) return '🤝 ตอนนี้ไม่มีรถฝากขาย และไม่มีเงินค้างจ่ายเจ้าของรถ'
  const days = r => r.start ? Math.max(0, Math.round((Date.parse(today) - Date.parse(r.start)) / 864e5)) : 0
  return [`🤝 รถฝากขายที่กำลังขาย ${sell.length} คัน`, ...sell.sort((a, b) => days(b) - days(a)).slice(0, 8).map(r => `• ${r.model}${r.plate ? ` ${r.plate}` : ''} — ตั้ง ${baht(r.ask)} · ฝากมา ${days(r)} วัน`),
    ...(money && owe.length ? [`💸 ขายแล้วแต่ยังไม่ได้บันทึกว่าจ่ายเจ้าของ ${owe.length} คัน รวม ${baht(owe.reduce((a, r) => a + consignMoney(r).toOwner, 0))}`, ...owe.slice(0, 6).map(r => `• ${r.owner} (${r.model}) ${baht(consignMoney(r).toOwner)}`)] : [])].join('\n')
}

export function partnerText(rows) {
  const wait = rows.filter(r => r.status === 'pending'), ok = rows.filter(r => r.status === 'approved'), sum = l => l.reduce((a, r) => a + partnerPay(r), 0)
  if (!wait.length && !ok.length) return '🤝 ไม่มีค่าแนะนำพาร์ทเนอร์ค้างจ่าย'
  return [...(ok.length ? [`💸 อนุมัติแล้วรอโอนให้พาร์ทเนอร์ ${ok.length} ราย รวม ${baht(sum(ok))}`, ...ok.slice(0, 8).map(r => `• ${r.partner || 'ไม่ระบุชื่อ'} ${baht(partnerPay(r))}`)] : []),
    ...(wait.length ? [`⏳ รออนุมัติ ${wait.length} ราย รวม ${baht(sum(wait))}`, ...wait.slice(0, 8).map(r => `• ${r.partner || 'ไม่ระบุชื่อ'} ${baht(partnerPay(r))}`)] : [])].join('\n')
}

export function washText(rows, services, today) {
  const on = rows.filter(r => r.status === 'waiting' || r.status === 'washing').sort((a, b) => (a.status === 'washing' ? 0 : 1) - (b.status === 'washing' ? 0 : 1) || String(a.startTime || '').localeCompare(String(b.startTime || '')))
  const done = rows.filter(r => ['done', 'delivered'].includes(r.status) && ymdBangkok(r.doneAt || r.startTime) === today).length, tail = done ? [`✅ วันนี้ล้างเสร็จแล้ว ${done} คัน`] : []
  if (!on.length) return ['🚿 ตอนนี้ไม่มีรถรอล้าง', ...tail].join('\n')
  return [`🚿 คิวล้างรถ ${on.length} คัน`, ...on.slice(0, 10).map(r => `• ${[r.plate, r.model !== '—' && r.model].filter(Boolean).join(' ')} — ${services[r.service]?.label || 'ล้างรถ'} · ${r.status === 'washing' ? `กำลังล้าง${r.staff ? ` (${r.staff})` : ''}` : 'รอคิว'}`), ...tail].join('\n')
}

/** ซื้อสดหรือผ่อน นับเฉพาะใบที่ระบุไว้ชัด ใบที่ยังไม่ระบุบอกแยก */
export function payTypeText(bookings, year) {
  const rows = bookings.filter(b => b && !b.deleted && !b.rightsOnly && !isCancelled(b) && String(b.bookingDate || '').startsWith(year))
  if (!rows.length) return `💳 ปี ${+year + 543} ยังไม่มีใบจอง`
  const cash = rows.filter(b => isCashBooking(b) && (b.finStatus === 'ซื้อสด' || b.financeCo === 'ซื้อสด')).length, loan = rows.filter(b => !isCashBooking(b)).length, un = rows.length - cash - loan, known = cash + loan
  if (!known) return `💳 ใบจองปี ${+year + 543} ทั้ง ${rows.length} ใบยังไม่ได้ระบุว่าซื้อสดหรือผ่อน\n💡 ใส่ในช่องไฟแนนซ์ของใบจอง แล้วจะนับให้`
  return [`💳 ใบจองปี ${+year + 543} (ไม่นับที่ถอน)`, `• ซื้อสด ${cash} ใบ (${Math.round(cash / known * 100)}%)`, `• ผ่อนไฟแนนซ์ ${loan} ใบ (${Math.round(loan / known * 100)}%)`, ...(un ? [`ℹ️ อีก ${un} ใบยังไม่ได้ระบุ จึงยังไม่นับ`] : [])].join('\n')
}

export function rewardText(list) {
  const w = list.filter(x => x.status === 'pending')
  return w.length ? [`🎁 รอมอบของรางวัล ${w.length} ชิ้น`, ...w.slice(0, 10).map(x => `• ${x.staff} — ${x.reward}`)].join('\n') : '🎁 ไม่มีใครรอรับของรางวัล'
}
