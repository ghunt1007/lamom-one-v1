// (v1.0.3360) ตัวเลขที่หัวหน้าศูนย์บริการทั่วโลกดูทุกวัน: เฉลี่ยต่อบิล ใช้เวลากี่วัน ใบเสนอซ่อมกลายเป็นงานกี่เปอร์เซ็นต์
// เทียบเดือนก่อน "ช่วงวันเดียวกัน" ไม่เอาครึ่งเดือนไปเทียบเต็มเดือน · ไฟล์ล้วน
import { closedIn, closedDay, serviceRevenue, serviceSplit } from './serviceRev.js'
import { ymdBangkok } from './format.js'
import { addMonth } from './moneyReview.js'

const r1 = v => Math.round(v * 10) / 10
const until = (rows, day, ym, d) => rows.filter(r => { const x = day(r) || ''; return x.startsWith(ym) && +x.slice(8, 10) <= d })

function block(jobs, est, ym, d) {
  const done = until(closedIn(jobs, ym), closedDay, ym, d), split = serviceSplit(done), revenue = serviceRevenue(done), n = done.length
  const spans = done.map(j => { const a = ymdBangkok(j.createdAt), b = closedDay(j); return a && b ? Math.max(0, (Date.parse(b) - Date.parse(a)) / 864e5) : null }).filter(v => v != null)
  const e = est && until(est.filter(x => x && !x.deleted && Number(x.grand) > 0), x => ymdBangkok(x.createdAt), ym, d), won = e?.filter(x => x.jobNo || x.jobId)
  return { n, revenue, labor: split.labor, parts: split.parts, bill: n ? Math.round(revenue / n) : null, days: spans.length ? r1(spans.reduce((a, v) => a + v, 0) / spans.length) : null,
    est: e ? e.length : null, win: e?.length ? Math.round(won.length / e.length * 100) : null, open: e ? e.filter(x => !(x.jobNo || x.jobId)).reduce((a, x) => a + Number(x.grand), 0) : null }
}
/** est = null คืออ่านใบประเมินไม่ได้ */
export function serviceKpi(jobs, est, today) {
  const ym = today.slice(0, 7), d = +today.slice(8)
  return { now: block(jobs, est, ym, d), prev: block(jobs, est, addMonth(ym, -1), d) }
}
/** ▲▼ เทียบเดือนก่อน · up = ค่ามากคือดี */
export function trend(now, prev, up = true) {
  if (now == null || prev == null || !prev || now === prev) return null
  const p = Math.round((now - prev) / prev * 100)
  return p ? { text: `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%`, good: p > 0 === up } : null
}
