// (v1.0.3318) LAMI/ไลน์: นัดซ้อน · OT เดือนนี้ใครเยอะ · คะแนนรีวิวบนเน็ต · โพสต์ที่ต้องลงวันนี้ · รถซ่อมเสร็จวันนี้
import { dmy, ymdBangkok } from './format.js'
import { calcDoc } from './invoiceTotal.js'

const day = v => { const s = typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v || ''); return s.length > 10 ? ymdBangkok(s) : s }
const min = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null }
const key = s => String(s || '').toLowerCase().replace(/\s+/g, ''), p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const live = r => (r || []).filter(x => x && !x.deleted)

export function dayAsk(s) {
  if (/(?:นัด|คิว|ทดลองขับ).{0,10}(?:ซ้อน|ชน|ทับ)กัน/.test(s) && !/วันหยุด|ร้านปิด/.test(s)) return { kind: 'clash' }
  if (/(?:ใคร|คนไหน).{0,8}(?:ot|โอที|ล่วงเวลา).{0,8}(?:เยอะ|มาก|บ่อย)|(?:ot|โอที).{0,12}(?:ใคร|คนไหน).{0,6}(?:เยอะ|มาก)/i.test(s)) return { kind: 'ottop', prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s) }
  if (/(?:คะแนน|ดาว|รีวิว).{0,10}(?:google|กูเกิ้?ล|facebook|เฟซ(?:บุ๊ก)?|เพจ|แมพ|maps?)|(?:google|กูเกิ้?ล|facebook|เฟซ(?:บุ๊ก)?).{0,8}(?:คะแนน|กี่ดาว|รีวิว)/i.test(s) && !/เขียน|ร่าง|ตอบ/.test(s)) return { kind: 'webreview' }
  if (/^(?:วันนี้)?\s*(?:มี)?(?:โพสต์|คอนเทนต์|คอนเท้นต์)(?:ของ)?(?:วันนี้|สัปดาห์นี้|อาทิตย์นี้|ที่ค้าง|ค้าง)?\s*(?:มี)?(?:อะไร(?:บ้าง)?|ต้องลง|บ้าง|กี่|ไหน)|(?:วันนี้|สัปดาห์นี้|อาทิตย์นี้)(?:ต้อง|จะ)(?:ลง|โพสต์)(?:อะไร|คอนเทนต์|โพสต์)/.test(s) && !/ลีด|lead|จอง|ลูกค้า|ไลก์|วิว|ปัง|ดีสุด|เยอะ|มากสุด/i.test(s)) return { kind: 'posts' }
  if (/(?:งานซ่อม|รถ(?:ที่)?ซ่อม|ซ่อม|งานศูนย์).{0,4}เสร็จ.{0,4}(?:วันนี้|เมื่อวาน)|(?:วันนี้|เมื่อวาน)(?:ช่าง)?ซ่อมเสร็จ/.test(s)) return { kind: 'jobsdone', prev: /เมื่อวาน/.test(s) }
  if (/^(?:เดือนนี้|เดือนก่อน|วันนี้)?\s*(?:ออก)?(?:ใบกำกับ(?:ภาษี)?|ใบเสร็จ|ใบแจ้งหนี้).{0,6}(?:ออก)?(?:ไป)?(?:แล้ว)?(?:กี่ใบ|กี่ฉบับ)\s*(?:เดือนนี้|เดือนก่อน|วันนี้)?$/.test(s)) return { kind: 'docsn', prev: /เดือนก่อน/.test(s), one: /วันนี้/.test(s) }
  return null
}

/** นัดโชว์รูมและทดลองขับ 7 วันข้างหน้า ที่คนรับนัดคนเดียวกันหรือรถทดลองรุ่นเดียวกัน ห่างกันไม่ถึง 30 นาที */
export function clashes(appts, drives, today) {
  const end = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10), OFF = ['cancelled', 'no_show', 'done', 'completed', 'arrived']
  const l = [...live(appts).map(a => ({ ...a, who: a.salesperson, car: '' })), ...live(drives).map(t => ({ ...t, who: t.staff || t.salesperson, car: t.model || '' }))]
    .filter(x => !OFF.includes(x.status) && day(x.date) >= today && day(x.date) <= end && min(x.time) !== null).map(x => ({ who: x.who || '', car: x.car, d: day(x.date), t: x.time, m: min(x.time), n: x.custName || x.customerName || x.customer || x.name || 'ไม่ระบุชื่อ', p: p9(x.phone) })).sort((a, b) => a.d.localeCompare(b.d) || a.m - b.m)
  const out = []
  l.forEach((a, i) => l.slice(i + 1).forEach(b => {
    if (a.d !== b.d || b.m - a.m >= 30 || (a.p && a.p === b.p) || key(a.n) === key(b.n) && a.n !== 'ไม่ระบุชื่อ') return
    const who = a.who && key(a.who) === key(b.who), car = a.car && key(a.car) === key(b.car)
    if (who || car) out.push({ a, b, why: [who ? a.who : '', car ? `รถทดลอง ${a.car}` : ''].filter(Boolean).join(' · ') })
  }))
  return out
}
export function clashText(l) {
  if (!l.length) return '✅ 7 วันข้างหน้าไม่มีนัดที่เวลาซ้อนกัน'
  return [`⚠️ นัดซ้อนกัน ${l.length} คู่ใน 7 วันข้างหน้า`, ...l.slice(0, 10).map(x => `• ${dmy(x.a.d)} ${x.a.t} ${x.a.n} กับ ${x.b.t} ${x.b.n} (${x.why})`)].join('\n')
}

export function otTopText(rows, ym, label) {
  const by = new Map(); let wait = 0
  for (const r of live(rows)) {
    if (!day(r.date).startsWith(ym) || r.status === 'rejected' || r.status === 'cancelled') continue
    if (r.status === 'pending') { wait++; continue }
    by.set(r.staff || 'ไม่ระบุชื่อ', (by.get(r.staff || 'ไม่ระบุชื่อ') || 0) + (Number(r.hours) || 0))
  }
  const l = [...by].sort((a, b) => b[1] - a[1]), w = wait ? [`⏳ รออนุมัติอีก ${wait} ใบ ยังไม่นับ`] : []
  if (!l.length) return [`🕘 ${label}ยังไม่มี OT ที่อนุมัติ`, ...w].join('\n')
  return [`🕘 OT ${label} รวม ${+l.reduce((a, x) => a + x[1], 0).toFixed(1)} ชม.`, ...l.slice(0, 8).map(([n, h], i) => `${i + 1}. ${n} ${+h.toFixed(1)} ชม.`), ...w].join('\n')
}

const NAME = { google: 'Google', facebook: 'Facebook', tiktok: 'TikTok' }
export function webReviewText(rows) {
  const by = new Map()
  for (const r of live(rows)) { const k = String(r.platform || '').toLowerCase(), n = Number(r.rating); if (!NAME[k] || !(n >= 1 && n <= 5)) continue; const x = by.get(k) || by.set(k, { n: 0, sum: 0, low: 0, wait: 0 }).get(k); x.n++; x.sum += n; if (n <= 3) x.low++; if (!r.reply && r.status !== 'replied') x.wait++ }
  if (!by.size) return '⭐ ยังไม่มีรีวิวบนเน็ตที่บันทึกไว้\n💡 แคปหน้ารีวิวแล้วโยนให้ AI ระบบเก็บดาวและร่างคำตอบให้'
  return ['⭐ รีวิวที่บันทึกไว้ในระบบ', ...[...by].map(([k, x]) => `• ${NAME[k]} เฉลี่ย ${(x.sum / x.n).toFixed(1)} จาก ${x.n} รีวิว${x.low ? ` · 3 ดาวลงมา ${x.low}` : ''}${x.wait ? ` · ยังไม่ตอบ ${x.wait}` : ''}`), 'ℹ️ นับเฉพาะรีวิวที่นำเข้ามา อาจไม่เท่ากับคะแนนรวมบนหน้าร้าน'].join('\n')
}

export function postsText(rows, today) {
  const wk = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10), l = live(rows).filter(r => r.status !== 'published').map(r => ({ t: r.title || 'ไม่มีหัวข้อ', d: day(r.publishDate), w: r.author || '' })).sort((a, b) => (a.d || '9').localeCompare(b.d || '9'))
  const late = l.filter(r => r.d && r.d < today), now = l.filter(r => r.d === today), soon = l.filter(r => r.d > today && r.d <= wk), one = r => `• ${r.d === today ? '' : dmy(r.d) + ' '}${r.t}${r.w ? ` (${r.w})` : ''}`
  if (!late.length && !now.length && !soon.length) return '🗓 7 วันนี้ยังไม่มีโพสต์ในแผน'
  return [now.length ? `🗓 โพสต์ที่ต้องลงวันนี้ ${now.length} เรื่อง` : '🗓 วันนี้ไม่มีโพสต์ในแผน', ...now.slice(0, 8).map(one), ...(late.length ? [`⚠️ เลยวันแล้วยังไม่ลง ${late.length} เรื่อง`, ...late.slice(-5).map(one)] : []), ...(soon.length ? [`⏭ ใน 7 วัน ${soon.length} เรื่อง`, ...soon.slice(0, 5).map(one)] : [])].join('\n')
}

export function jobsDoneText(jobs, d, label) {
  const l = live(jobs).filter(j => day(j.doneAt || j.deliveredAt) === d)
  if (!l.length) return `🔧 ${label}ยังไม่มีงานซ่อมที่เสร็จ`
  return [`🔧 ${label}ซ่อมเสร็จ ${l.length} งาน · ส่งคืนแล้ว ${l.filter(j => ['delivered', 'closed'].includes(j.status)).length}`, ...l.slice(0, 10).map(j => `• ${[j.plate, j.model, j.custName].filter(Boolean).join(' · ') || j.jobNo || 'ไม่ระบุรถ'}`)].join('\n')
}

const DOC = { invoice: 'ใบแจ้งหนี้', receipt: 'ใบเสร็จ', tax_invoice: 'ใบกำกับภาษี', credit_note: 'ใบลดหนี้' }
/** pre = '2026-12' หรือวันเต็ม · ไม่นับฉบับร่างและที่ยกเลิก */
export function docsNText(rows, pre, label) {
  const l = live(rows).filter(d => DOC[d.type] && !d.isDraft && d.status !== 'cancelled' && day(d.date).startsWith(pre))
  if (!l.length) return `🧾 ${label}ยังไม่ได้ออกเอกสารการเงิน`
  return [`🧾 เอกสารที่ออก${label} ${l.length} ใบ`, ...Object.keys(DOC).map(k => [k, l.filter(d => d.type === k)]).filter(x => x[1].length).map(([k, r]) => `• ${DOC[k]} ${r.length} ใบ รวม ฿${Math.round(r.reduce((a, d) => a + (Number(calcDoc(d).total) || 0), 0)).toLocaleString('en-US')}`)].join('\n')
}
