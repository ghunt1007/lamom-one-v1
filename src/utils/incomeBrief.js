// (v1.0.1058) "ค่าคอมเดือนนี้เท่าไหร่" / "รายได้เดือนนี้" / "ค่าคอมเดือนก่อน" → LAMI รวมรายได้ที่กรอกจริงตอนส่งมอบให้ทันที (ไม่ต้องรอ AI)
// ใช้สูตรเดียวกับหน้ารายได้รายเซลส์ (summarizeSalesIncome) ตัวเลขจึงตรงกัน · ฟังก์ชันล้วน ทดสอบได้
import { summarizeSalesIncome } from './salesIncome.js'
import { shiftYm, periodLabel } from './dashStats.js'
import { incomeForecast, incomeForecastLine, incomePerCar } from './incomeForecast.js'
import { nextMonthOutlook } from './deliveryForecast.js'

const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const PREV = /เดือน(?:ก่อน|ที่แล้ว)/

export function isIncomeQuestion(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').trim()
  if (!s || s.length > 60) return false
  if (!/ค่าคอม|คอมมิชชั่น|คอมมิชชัน|คอมมิสชั่น|รายได้/.test(s)) return false
  if (/ศูนย์|ซ่อม|เซอร์วิส|บริการ|อะไหล่/.test(s)) return false // (v1.0.1481) รายได้ศูนย์บริการ → servicerev
  if (/โทร|นัด|ลูกค้า|ลีด|ทำไม|ยังไง|อย่างไร|เพราะ|กติกา|อัตรา|เรท|ตาราง|ต่อคัน|คันละ|ขั้นบันได|สูตร|คิดจาก|กรอก|บันทึก|จด |แก้|ยังไม่|ใครบ้าง|ใครรายได้|คนไหน|ไม่พอ|ไม่ถึง|คันไหน|ปีนี้|ปีก่อน|ไตรมาส|วันนี้|พรุ่งนี้|เมื่อวาน|เดือนหน้า|ดาวน์|ผ่อน|ราคา|ศูนย์บริการ|งานซ่อม|เซอร์วิส|ซ่อม|\d/.test(s)) return false
  return true
}

// bookings = ใบจองในขอบเขตที่ผู้ใช้มองเห็น · prev = ถามถึงเดือนก่อน
export function incomeStats({ bookings = [], today, prev = false, month = '' }) {
  // (v1.0.1673) month = 'YYYY-MM' เดือนย้อนหลังที่ระบุชื่อ ("ค่าคอมเดือนตุลาคม") → สรุปแบบเดือนที่ผ่านไปแล้ว
  if (month) prev = true
  const ym = month || (prev ? shiftYm(today.slice(0, 7), -1) : today.slice(0, 7))
  const cur = summarizeSalesIncome(bookings, ym), before = summarizeSalesIncome(bookings, shiftYm(ym, -1))
  let forecast = null
  if (!prev) { try { forecast = incomeForecast({ bookings, today }) } catch { forecast = null } }
  return { ym, label: periodLabel(ym), isPrev: prev, named: !!month, total: cur.total, rows: cur.rows.filter(r => r.delivered), before: before.total, forecast }
}

export const wantsPrevMonth = q => PREV.test(String(q || ''))

export function incomeBriefText(s, { scope = '' } = {}) {
  const t = s.total
  const lines = [`💰 รายได้${s.named ? 'เดือน' : s.isPrev ? 'เดือนก่อน' : 'เดือนนี้'} ${s.label}${scope ? ` — ${scope}` : ''}`]
  if (!t.delivered) {
    lines.push(`ยังไม่มีรถส่งมอบ${s.isPrev ? 'ในเดือนนั้น' : 'ในเดือนนี้'} จึงยังไม่มีรายได้`)
    if (s.before.delivered) lines.push(`เดือนก่อนหน้า: ส่งมอบ ${s.before.delivered} คัน · รายได้รวม ${baht(s.before.income)}`)
    if (s.forecast) lines.push(incomeForecastLine(s.forecast))
    if (!s.isPrev) lines.push('💡 รายได้นับเมื่อส่งมอบ/ตัดตัวเลขแล้ว — เร่งใบจองที่รถพร้อมให้ส่งมอบ')
    return lines.join('\n')
  }
  // (v1.0.1482) ส่งมอบแล้วแต่ยังไม่กรอกรายได้เลยสักคัน → ไม่โชว์ ฿0 (ไม่ใช่ตัวเลขจริง)
  if (t.missing >= t.delivered && !t.income) {
    lines.push(`🚗 ส่งมอบ ${t.delivered} คัน · ⚠️ ยังไม่ได้กรอกรายได้ของคันที่ส่งมอบ จึงยังบอกยอดเงินไม่ได้`)
    if (s.forecast) lines.push(incomeForecastLine(s.forecast))
    lines.push('💡 กรอกรายได้ในหน้ารายได้รายเซลส์ (หรือใน Sheet แล้วซิงก์) ตัวเลขจะขึ้นทันที')
    return lines.join('\n')
  }
  const d = t.income - s.before.income
  lines.push(`🚗 ส่งมอบ ${t.delivered} คัน · รายได้รวม ${baht(t.income)}`)
  lines.push(`• คอมเซลส์ ${baht(t.com70)} · คอมไฟแนนซ์ ${baht(t.comFinance)} · มาร์จิ้นคงเหลือ ${baht(t.marginLeft)}`)
  lines.push(`📅 เดือนก่อนหน้า ${s.before.delivered} คัน · ${baht(s.before.income)}${s.before.delivered ? ` (${d === 0 ? 'เท่าเดิม' : (d > 0 ? '▲' : '▼') + baht(Math.abs(d))})` : ''}`)
  if (s.forecast) lines.push(incomeForecastLine(s.forecast))
  if (t.missing) lines.push(`⚠️ ยังไม่กรอกรายได้ ${t.missing} คัน — ตัวเลขรวมยังไม่ครบ`)
  if (s.rows.length > 1) {
    lines.push('🏆 รายเซลส์')
    s.rows.slice(0, 8).forEach((r, i) => lines.push(`${i + 1}. ${r.name} — ${r.delivered} คัน · ${baht(r.income)}${r.missing ? ` (ยังไม่กรอก ${r.missing})` : ''}`))
    if (s.rows.length > 8) lines.push(`…และอีก ${s.rows.length - 8} คน`)
  }
  lines.push(t.missing ? '💡 กรอกรายได้คันที่ค้างในหน้ารายได้รายเซลส์ ตัวเลขจะครบทันที' : `💡 เฉลี่ยคันละ ${baht(t.income / t.delivered)}`)
  return lines.join('\n')
}

// (v1.0.3149) "รายได้ปีนี้เท่าไหร่" / "ค่าคอมทั้งปี" / "รายได้ปีที่แล้ว" → { prev } | null
export function yearIncomeAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').trim()
  if (!s || s.length > 50) return null
  if (!/ค่าคอม|คอมมิชชั่น|คอมมิชชัน|รายได้/.test(s) || !/ปีนี้|ทั้งปี|ปี(?:ก่อน|ที่แล้ว)/.test(s)) return null
  if (/ศูนย์|ซ่อม|เซอร์วิส|บริการ|อะไหล่|ลูกค้า|ต่อคัน|คันละ|เดือน|ไตรมาส|ภาษี|ทวิ|50/.test(s)) return null
  return { prev: /ปี(?:ก่อน|ที่แล้ว)/.test(s) }
}
export function yearIncomeText(bookings = [], today = '', { prev = false, scope = '' } = {}) {
  const y = Number(today.slice(0, 4)) - (prev ? 1 : 0)
  const last = prev ? 12 : Number(today.slice(5, 7))
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
  const months = []
  for (let m = 1; m <= last; m++) { const t = summarizeSalesIncome(bookings, `${y}-${String(m).padStart(2, '0')}`).total; months.push({ m, ...t }) }
  const sum = k => months.reduce((a, r) => a + (Number(r[k]) || 0), 0)
  const delivered = sum('delivered'), income = sum('income'), missing = sum('missing')
  const head = `💰 รายได้ปี ${y + 543}${prev ? '' : ' (ถึงวันนี้)'}${scope ? ` — ${scope}` : ''}`
  if (!delivered) return `${head}\nยังไม่มีรถส่งมอบในปีนี้ จึงยังไม่มีรายได้`
  if (!income) return `${head}\n🚗 ส่งมอบ ${delivered} คัน · ⚠️ ยังไม่ได้กรอกรายได้ของคันที่ส่งมอบ จึงยังบอกยอดเงินไม่ได้\n💡 กรอกรายได้ในหน้ารายได้รายเซลส์ ตัวเลขจะขึ้นทันที`
  const lines = [head, `🚗 ส่งมอบ ${delivered} คัน · รายได้รวม ${baht(income)}`, `• คอมเซลส์ ${baht(sum('com70'))} · คอมไฟแนนซ์ ${baht(sum('comFinance'))} · มาร์จิ้นคงเหลือ ${baht(sum('marginLeft'))}`, '📅 รายเดือน']
  months.filter(r => r.delivered).forEach(r => lines.push(`• ${TH[r.m - 1]} — ${r.delivered} คัน · ${baht(r.income)}${r.missing ? ` (ยังไม่กรอก ${r.missing})` : ''}`))
  const best = months.filter(r => r.income > 0).sort((a, b) => b.income - a.income)[0]
  if (best) lines.push(`🏅 เดือนที่รายได้สูงสุด: ${TH[best.m - 1]} ${baht(best.income)}`)
  lines.push(missing ? `⚠️ ยังไม่กรอกรายได้ ${missing} คัน — ตัวเลขรวมยังไม่ครบ` : `💡 เฉลี่ยคันละ ${baht(income / delivered)}`)
  return lines.join('\n')
}

// (v1.0.3272) "เดือนหน้าจะได้คอมเท่าไหร่" → คันที่คาดว่าจะส่งมอบเดือนหน้าจากใบจองที่มี × คอมเฉลี่ยต่อคันที่กรอกจริง
export function nextIncomeAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').trim()
  return !!s && s.length <= 50 && /เดือนหน้า/.test(s) && /คอม(?!พ)|รายได้/.test(s) && !/ศูนย์|ซ่อม|เซอร์วิส|บริการ|อะไหล่|ลูกค้า|ลีด|จ่ายวัน|วันไหน|โทร|นัด|กติกา|เรท|อัตรา|คันละ|ต่อคัน/.test(s)
}
export function nextIncomeText(bookings = [], today = '', { scope = '', outlook = null } = {}) {
  const nx = outlook || nextMonthOutlook({ bookings, today }), per = incomePerCar(bookings, today)
  const head = `🔮 คาดรายได้เดือนหน้า (${periodLabel(nx.ym)})${scope ? ` — ${scope}` : ''}`
  if (nx.expectedRaw < 0.5) return `${head}\nใบจองที่มีตอนนี้ยังไม่น่าจะส่งมอบเดือนหน้า จึงยังคาดรายได้ไม่ได้\n💡 ใบจองใหม่ที่ได้ต้นเดือนจะเป็นยอดของเดือนหน้า`
  if (per.n < 3) return `${head}\n🚗 จากใบจองที่มี คาดส่งมอบ ≈ ${nx.expected} คัน\n⚠️ 3 เดือนที่ผ่านมากรอกรายได้ไว้ ${per.n} คัน ยังน้อยไปที่จะบอกเป็นตัวเงิน\n💡 กรอกรายได้ของคันที่ส่งมอบแล้ว ระบบจะคาดให้ทันที`
  const at = (n, k) => { const v = n * per[k]; return baht(v >= 10000 ? Math.round(v / 1000) * 1000 : v) }
  return [head, `🚗 จากใบจองที่มี คาดส่งมอบ ≈ ${nx.expected} คัน (${nx.worst}–${nx.best})`,
    `💰 คอมเซลส์ ≈ ${at(nx.expectedRaw, 'com70')} (${at(nx.worst, 'com70')}–${at(nx.best, 'com70')})`,
    `📊 รายได้รวม ≈ ${at(nx.expectedRaw, 'income')}`,
    `คิดจากเฉลี่ยคันละ ${baht(per.com70)} ของ ${per.n} คันที่กรอกรายได้ใน 3 เดือนก่อน`,
    '💡 เป็นค่าประมาณ ยังไม่รวมใบจองใหม่ที่จะเข้ามา'].join('\n')
}

export function incomeFollowUps(s) {
  return [s.isPrev ? 'ค่าคอมเดือนนี้เท่าไหร่' : 'ค่าคอมเดือนก่อนเท่าไหร่', 'ยอดเดือนนี้เป็นไง', s.isPrev ? '' : 'ใครรอส่งมอบ'].filter(Boolean)
}
