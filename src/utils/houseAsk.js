// (v1.0.3303) LAMI: เรื่องในร้านที่เดิมถามแล้วไม่มีคำตอบ — งบ · มูลค่าอะไหล่ · รถสำรอง · รถเช่า · ตัวชี้วัด · คะแนนความพอใจ · คำชม · การแข่ง · พาร์ทเนอร์ · โบนัส
// ส่วนล้วน (โหลดข้อมูลใน houseLoad.js)
import { dmy } from './format.js'
import { planAsk } from './planAsk.js'
import { carAsk } from './carAsk.js'
import { buyAsk } from './buyAsk.js'

const baht = n => `฿${Math.round(Number(n) || 0).toLocaleString('en-US')}`, alive = r => (r || []).filter(x => x && !x.deleted), num = v => Number(v) || 0

export function houseAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length < 4 || s.length > 50 || /ยังไง$|วิธี|เปิดหน้า/.test(s) && !/เป็นยังไง$|คู่แข่ง/.test(s)) return null
  if (/^งบ(?:ประมาณ)?(?:ค่าใช้จ่าย|ของร้าน|ร้าน|ปีนี้)*\s*(?:ยัง)?(?:เหลือ|ใช้ไป|เกิน)|ใช้(?:เงิน)?เกินงบ/.test(s)) return { kind: 'budget' }
  if (/อะไหล่.{0,14}(?:มูลค่า|รวมกี่บาท)|มูลค่า.{0,8}อะไหล่/.test(s)) return { kind: 'partsvalue' }
  if (/(?:พาร์ท|พาร์ต)เนอร์.{0,10}(?:ส่ง|พา|แนะนำ).{0,10}(?:เยอะ|มาก)/.test(s)) return { kind: 'partnertop' }
  if (/รถสำรอง.{0,10}(?:ว่าง|เหลือ|กี่คัน|ใคร|อยู่กับ)|ใครยืมรถสำรอง|รถสำรอง.*(?:ยังไม่คืน|เลยกำหนด)/.test(s)) return { kind: 'loaner' }
  if (/^(?:สัญญา)?รถเช่า.{0,16}(?:ใคร|กี่คัน|กี่สัญญา|บ้าง)|(?:ใคร|บริษัทไหน)เช่ารถ/.test(s)) return { kind: 'lease' }
  if (/^(?:kpi|ตัวชี้วัด)(?:ของ)?(?:ร้าน)?\s*(?:เดือนนี้|ตอนนี้|ร้าน)?\s*(?:เป็นไง|เป็นยังไง|ถึงไหน|ได้กี่|เท่าไหร่|ผ่านไหม|ข้อไหน)?/i.test(s) && !/ช่าง|พนักงาน|เซลส์|ของ[ก-๙]{2,}/.test(s.replace('ของร้าน', ''))) return { kind: 'kpi' }
  if (/ลูกค้าชม|คำชม(?:จาก)?/.test(s)) return { kind: 'praise' }
  if (/(?:ความ)?(?:พอใจ|พึงพอใจ).{0,14}(?:กี่|คะแนน|เท่าไหร่|เป็นไง)|คะแนน(?:ความ)?พึงพอใจ|\bnps\b/i.test(s) && !/ช่าง|เซลส์/.test(s)) return { kind: 'voice' }
  if (/(?:แข่ง|ชาเลนจ์|ภารกิจ).{0,14}(?:ใครนำ|ใครชนะ|ถึงไหน|ใครที่ ?1)|ใครนำ.{0,8}แข่ง/.test(s)) return { kind: 'contest' }
  if (/^โบนัส(?:พนักงาน|ทีม)?\s*(?:ปีนี้|เดือนนี้)\s*(?:จ่าย|รวม)?(?:ไป)?(?:แล้ว)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท|ใครบ้าง)|^จ่ายโบนัส(?:ไป)?(?:แล้ว)?เท่าไหร่/.test(s)) return { kind: 'bonus', month: /เดือนนี้/.test(s) }
  return carAsk(s) || buyAsk(s) || planAsk(s)
}
export const MANAGER_KINDS = new Set(['wht', 'openwork', 'partsbuy', 'docsn', 'ottop', 'leftlogin', 'accexp', 'reportok', 'noconsent', 'branch', 'budget', 'partsvalue', 'partnertop', 'lease', 'kpi', 'bonus'])

export function partsValueText(parts) {
  const has = alive(parts).filter(p => num(p.qty) > 0), known = has.filter(p => num(p.unitCost) > 0), sum = known.reduce((a, p) => a + p.qty * p.unitCost, 0), no = has.length - known.length
  if (!has.length) return '📦 ยังไม่มีอะไหล่ในสต็อก'
  return [`📦 อะไหล่ในสต็อก ${has.length} รายการ มูลค่าทุน ${baht(sum)}`, ...known.sort((a, b) => b.qty * b.unitCost - a.qty * a.unitCost).slice(0, 5).map(p => `• ${p.name} ${p.qty} ${p.unit || 'ชิ้น'} ${baht(p.qty * p.unitCost)}`), ...(no ? [`ℹ️ อีก ${no} รายการยังไม่ได้ใส่ราคาทุน จึงยังไม่นับ`] : [])].join('\n')
}

export function partnerTopText(rows) {
  const l = rows.filter(r => r.deals > 0 || r.talking > 0).sort((a, b) => b.deals - a.deals || b.value - a.value || b.talking - a.talking)
  if (!l.length) return '🤝 ยังไม่มีดีลที่พาร์ทเนอร์ส่งมา'
  return [l[0].deals ? `🤝 พาร์ทเนอร์ที่ส่งดีลมากสุด ${l[0].name} ${l[0].deals} ดีล` : '🤝 ยังไม่มีดีลที่ปิดได้ แต่มีที่กำลังคุย', ...l.slice(0, 8).map((r, i) => `${i + 1}. ${r.name} — ${r.deals} ดีล${r.value ? ` ${baht(r.value)}` : ''}${r.talking ? ` · กำลังคุย ${r.talking}` : ''}${r.owed ? ` · ค้างจ่าย ${baht(r.owed)}` : ''}`)].join('\n')
}

export function loanerText(cars, loans, today) {
  const all = alive(cars), out = alive(loans).filter(l => l.status === 'active').sort((a, b) => String(a.returnDate || '9').localeCompare(String(b.returnDate || '9')))
  if (!all.length) return '🚙 ยังไม่ได้เพิ่มรถสำรองในระบบ'
  const busy = new Set(out.map(l => l.carId)), free = all.filter(c => !busy.has(c.id) && !['maintenance', 'loaned', 'inactive'].includes(c.status))
  return [`🚙 รถสำรอง ${all.length} คัน · ว่าง ${free.length}`, ...free.slice(0, 6).map(c => `• ✅ ${[c.model, c.plate].filter(Boolean).join(' ')}`), ...(out.length ? [`ให้ยืมอยู่ ${out.length} คัน`, ...out.slice(0, 8).map(l => `• ${l.carPlate || l.carModel || 'รถสำรอง'} — ${l.custName || 'ไม่ระบุชื่อ'}${l.returnDate ? ` · คืน ${dmy(l.returnDate)}${l.returnDate < today ? ' ⚠️ เลยกำหนด' : ''}` : ''}`)] : [])].join('\n')
}

export function leaseText(rows, today) {
  const l = alive(rows).filter(r => r.status !== 'ended' && r.status !== 'cancelled'), live = l.filter(r => !r.endDate || r.endDate >= today)
  if (!live.length) return '🚘 ตอนนี้ไม่มีสัญญาเช่ารถที่ยังเดินอยู่'
  return [`🚘 สัญญาเช่ารถที่เดินอยู่ ${live.length} ฉบับ · ${live.reduce((a, r) => a + (num(r.qty) || 1), 0)} คัน`, ...live.slice(0, 10).map(r => `• ${r.company || r.customer || 'ไม่ระบุชื่อ'} — ${r.model || 'รถ'} ${num(r.qty) || 1} คัน${r.monthlyRate ? ` · เดือนละ ${baht(r.monthlyRate * (num(r.qty) || 1))}` : ''}${r.endDate ? ` · ถึง ${dmy(r.endDate)}` : ''}`)].join('\n')
}

/** rows = [{ label, text, target, score }] */
export function kpiAskText(rows, label) {
  const set = rows.filter(r => r.score != null).sort((a, b) => a.score - b.score)
  if (!set.length) return `🎯 ยังไม่ได้ตั้งเป้าตัวชี้วัด${label}\n${rows.filter(r => r.text !== '—').slice(0, 6).map(r => `• ${r.label} ${r.text}`).join('\n')}\n💡 กด ⚙ ตั้งเป้า ที่หน้าตัวชี้วัด แล้วจะบอกได้ว่าข้อไหนต่ำกว่าเป้า`
  const low = set.filter(r => r.score < 90)
  return [`🎯 ตัวชี้วัด${label} ถึงเป้า ${set.length - low.length} จาก ${set.length} ข้อ`, ...low.slice(0, 6).map(r => `• ⚠️ ${r.label} ${r.text} (${r.score}% ของเป้าถึงวันนี้)`), ...set.filter(r => r.score >= 90).slice(-4).reverse().map(r => `• ✅ ${r.label} ${r.text}`)].join('\n')
}

export function voiceText(v) {
  if (!v.n) return '💬 ยังไม่มีคะแนนหรือความเห็นจากลูกค้า\n💡 ส่งลิงก์แบบสอบถามได้จากหน้าความพึงพอใจลูกค้า'
  return [v.avg == null ? `💬 มีความเห็น ${v.n} รายการ แต่ยังไม่มีคะแนน` : `⭐ ความพอใจเฉลี่ย ${v.avg.toFixed(1)} จาก 5 (${v.scored} คน)`, v.split, v.nps == null ? '' : `📣 คะแนนแนะนำต่อ (NPS) ${v.nps} จาก ${v.npsN} คน`, v.bad ? `⚠️ ให้ 1–2 ดาว ${v.bad} คน` : '', v.toReply ? `✍️ ยังไม่ได้ตอบ ${v.toReply} รายการ` : ''].filter(Boolean).join('\n')
}
export function praiseText(rows) {
  const l = rows.filter(r => r.score >= 4 && String(r.comment || '').trim()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  return l.length ? [`💚 คำชมล่าสุดจากลูกค้า`, ...l.slice(0, 5).map(r => `• “${String(r.comment).trim().slice(0, 120)}” — ${r.customerName || 'ลูกค้า'}${r.date ? ` ${dmy(String(r.date).slice(0, 10))}` : ''}`)].join('\n') : '💚 ยังไม่มีคำชมที่ลูกค้าเขียนไว้'
}

/** list = [{ c, v }] จาก challengeView */
export function contestText(list) {
  const on = list.filter(x => x.v.phase === 'on')
  if (!on.length) return '🏁 ตอนนี้ไม่มีการแข่งขันที่เปิดอยู่'
  return on.slice(0, 4).map(({ c, v }) => { const top = v.people[0]?.progress > 0 ? v.people.filter(p => p.progress === v.people[0].progress) : []
    return [`🏁 ${c.name}${c.endDate ? ` (ถึง ${dmy(c.endDate)})` : ''}`, top.length ? `🥇 ${top.map(p => p.name).join(' และ ')} นำอยู่ ${top[0].progress}${c.target ? ` จากเป้า ${c.target}` : ''}` : 'ยังไม่มีใครได้คะแนน', ...v.people.slice(top.length, top.length + 3).filter(() => top.length).map(p => `• ${p.name} ${p.progress || 0}`)].join('\n') }).join('\n\n')
}

export function bonusText(records, prefix, label) {
  const l = alive(records).filter(r => String(r.month || '').startsWith(prefix) && num(r.bonus) > 0), paid = l.filter(r => r.status === 'paid'), wait = l.filter(r => r.status !== 'paid'), sum = x => x.reduce((a, r) => a + num(r.bonus), 0)
  if (!l.length) return `🎉 ${label} ยังไม่มีโบนัสในรายการเงินเดือน`
  const by = {}; for (const r of paid) { const k = r.staffName || r.name || 'ไม่ระบุชื่อ'; by[k] = (by[k] || 0) + num(r.bonus) }
  return [`🎉 โบนัส${label} จ่ายแล้ว ${baht(sum(paid))}`, ...Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `• ${k} ${baht(v)}`), ...(wait.length ? [`⏳ รอจ่าย ${baht(sum(wait))} (${wait.length} รายการ)`] : [])].join('\n')
}
