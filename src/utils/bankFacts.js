// (v1.0.3308) ผลจริงของแต่ละไฟแนนซ์ จากใบจองและใบยื่นในแอป (เดิมหน้าพันธมิตรธนาคารพิมพ์อัตราผ่านเอง) · ไฟล์ล้วน
import { matchBankOption } from './finDocList.js'
import { isCancelled } from './bookingStatus.js'
import { finPassed } from './opsQuestions.js'
const day = v => String(v || '').slice(0, 10), ok = d => /^\d{4}-\d{2}-\d{2}$/.test(d)
const med = a => { const x = [...a].sort((p, q) => p - q), m = x.length >> 1; return x.length ? x.length % 2 ? x[m] : Math.round((x[m - 1] + x[m]) / 2) : null }
const ten = v => String(v || '').replace(/\D/g, '').slice(-9)
/** ผลต้องรู้แล้วอย่างน้อยเท่านี้ถึงบอกเป็นเปอร์เซ็นต์ */
export const MIN_DECIDED = 3
export function bankFacts({ bookings = [], apps = [], names = [], today = '', months = 12 }) {
  const from = new Date(Date.parse(today) - months * 30.5 * 864e5).toISOString().slice(0, 10), out = new Map(), seen = new Set()
  const at = raw => { const n = names.find(x => x === raw) || matchBankOption(raw, names) || raw; if (!out.has(n)) out.set(n, { name: n, sent: 0, pass: 0, fail: 0, wait: 0, gaps: [] }); return out.get(n) }
  const put = (raw, res, a, b, who) => {
    const r = at(raw); r.sent++; r[res]++
    if (res === 'pass' && ok(a) && ok(b) && b >= a) r.gaps.push(Math.round((Date.parse(b) - Date.parse(a)) / 864e5))
    if (who) seen.add(`${who}|${r.name}`)
  }
  for (const b of bookings) {
    const co = String(b?.financeCo || '').trim(), d = day(b?.bookingDate)
    if (!co || b.deleted || /^(?:ซื้อ)?(?:เงิน)?สด$/.test(co.replace(/\s/g, '')) || b.finStatus === 'ซื้อสด' || !ok(d) || d < from || d > today) continue
    const res = b.finStatus === 'ไม่ผ่าน' ? 'fail' : finPassed(b) ? 'pass' : 'wait'
    if (res === 'wait' && isCancelled(b)) continue
    put(co, res, day(b.submitDate), day(b.approveDate), b.customerId || ten(b.phone))
  }
  for (const a of apps) {
    const d = day(a?.submittedDate), res = { approved: 'pass', rejected: 'fail', submitted: 'wait', pending: 'wait' }[a?.status]
    if (!res || a.deleted || !a.bank || !ok(d) || d < from) continue
    const n = names.find(x => x === a.bank) || matchBankOption(a.bank, names) || a.bank
    if ([a.customerId, ten(a.phone)].some(w => w && seen.has(`${w}|${n}`))) continue // เคสเดียวกับใบจองที่นับแล้ว
    put(a.bank, res, d, day(a.approvedDate), '')
  }
  return [...out.values()].map(({ gaps, ...r }) => ({ ...r, decided: r.pass + r.fail, rate: r.pass + r.fail >= MIN_DECIDED ? Math.round(r.pass / (r.pass + r.fail) * 100) : null, days: gaps.length >= MIN_DECIDED ? med(gaps) : null }))
}
/** ใช้ผลจริงแทนอัตราผ่านที่พิมพ์ไว้ เมื่อมีผลมากพอ */
export const withRealRate = (infos = [], facts = []) => infos.map(b => { const f = facts.find(x => x.name === b.bankName || matchBankOption(x.name, [b.bankName])); return f?.rate == null ? b : { ...b, approval: f.rate, realRate: true, decided: f.decided } })
