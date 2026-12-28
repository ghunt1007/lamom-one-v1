// (v1.0.3301) LAMI: เงินเข้าออก · ยอดคงเหลือ · ปิดงบหรือยัง · ลูกค้าอยู่จังหวัดไหน · ใครรอรับรางวัล — ส่วนล้วน (โหลดข้อมูลใน lamiCommandCard.js)
import { monFull } from './monthShort.js'

const baht = n => `${n < 0 ? '−' : ''}฿${Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US')}`

export function moneyAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length < 4 || s.length > 50) return null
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

export function rewardText(list) {
  const w = list.filter(x => x.status === 'pending')
  return w.length ? [`🎁 รอมอบของรางวัล ${w.length} ชิ้น`, ...w.slice(0, 10).map(x => `• ${x.staff} — ${x.reward}`)].join('\n') : '🎁 ไม่มีใครรอรับของรางวัล'
}
