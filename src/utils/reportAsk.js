// (v1.0.3320) ถาม LAMI/ไลน์เป็นภาษาคน "ยอดขายแยกตามรุ่นปีนี้" → รายงานเดียวกับหน้าสร้างรายงานเอง
import { SUBJECTS, makeReport, showNum, spanRange, SPANS } from './reportMaker.js'

const DIMS = [
  [/^(?:เซลส์?|พนักงานขาย|คนขาย)/, ['salesName', 'assignedTo']], [/^รุ่น/, ['car']], [/^(?:ยี่ห้อ|แบรนด์)/, ['brand']], [/^เดือน/, ['month']], [/^(?:ไฟแนนซ์|ธนาคาร)/, ['financeCo']],
  [/^(?:ที่มา|ช่องทาง|แหล่ง)/, ['source']], [/^สี/, ['color']], [/^สถานะ/, ['status']], [/^จังหวัด/, ['province']], [/^เหตุผล/, ['lost']], [/^ช่าง/, ['techName']], [/^ประเภทงาน/, ['type']],
]
const MONEY = new Set(['profit', 'com'])

export function reportAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ|หน่อย)$/, '').trim(), m = /แยก(?:ตาม|เป็น|ราย)?\s*(.+)$|(?<!ผ่อน)(?<!เงิน)ราย((?:เดือน|จังหวัด|สี|สถานะ|ประเภทงาน).*)$/.exec(s)
  // "รุ่นไหนขายดีสุดปีนี้" เดิมได้สรุปทั้งปี อันดับรุ่นไปอยู่ท้ายสุด (เดือนนี้/ไม่บอกช่วง สรุปยอดตอบอยู่แล้ว)
  const top = /^(?:รถ)?(รุ่น|ยี่ห้อ|แบรนด์)(?:ไหน|อะไร).{0,3}ขายดี(?:ที่)?(?:สุด)?.{0,3}(ปีนี้|3 ?เดือน)/.exec(s)
  if (top) return { kind: 'report', subject: 'sold', by: top[1] === 'รุ่น' ? 'car' : 'brand', nums: ['n', 'sale'], span: top[2] === 'ปีนี้' ? 'year' : 'q' }
  if (!m || s.length > 60 || m.index === 0) return null
  const dim = DIMS.find(([re]) => re.test(m[1] || m[2]))?.[1], head = s.slice(0, m.index)
  const subject = /ลูกค้า|ลีด|lead/i.test(head) ? 'lead' : /จอง/.test(head) ? 'booking' : /ซ่อม|ศูนย์|งานบริการ/.test(head) ? 'service' : /ขาย|ส่งมอบ|กำไร|คอม/.test(head) && !/เป้า/.test(head) ? 'sold' : null
  if (!dim || !subject || (m[2] && subject === 'sold')) return null
  const by = dim.find(k => SUBJECTS[subject].by[k])
  if (!by) return null
  const nums = subject === 'sold' ? (/กำไร/.test(head) ? ['profit', 'n'] : /คอม/.test(head) ? ['com', 'n'] : ['n', 'sale']) : subject === 'booking' ? (/ถอน|ยกเลิก/.test(head) ? ['gone', 'n'] : ['n', 'got', 'gone']) : subject === 'service' ? (/รายได้|เงิน/.test(head) ? ['money', 'n'] : ['n', 'money']) : by === 'lost' ? ['n'] : ['n', 'booked']
  const span = /เดือน(?:ก่อน|ที่แล้ว)/.test(s) ? 'last' : /เดือนนี้/.test(s) ? 'month' : /3 ?เดือน|สามเดือน|ไตรมาส/.test(s) ? 'q' : /ทั้งหมด|ทุกปี/.test(s) ? 'all' : /ปีนี้/.test(s) || by === 'month' ? 'year' : /ปีที่แล้ว|ปีก่อน|วันนี้|เมื่อวาน|สัปดาห์|อาทิตย์/.test(s) ? null : 'q'
  return span ? { kind: 'report', subject, by, nums, span } : null
}

export const needsBoss = m => m.nums.some(n => MONEY.has(n))
export const reportPath = m => `/analytics/report-builder?s=${m.subject}&b=${m.by}&n=${m.nums.join(',')}&t=${m.span}`

export function reportText(rows, m, today) {
  const S = SUBJECTS[m.subject], r = makeReport(rows, { ...m, ...spanRange(m.span, today) }), name = S.label.replace(/^\S+ /, ''), icon = S.label.split(' ')[0]
  if (!r.n) return `${icon} ${name} ${SPANS[m.span]} ยังไม่มีข้อมูล`
  if (m.nums[0] === 'profit' && r.total.profit == null) return `${icon} กำไร ${SPANS[m.span]} ยังบอกไม่ได้ เพราะ ${r.n} คันนี้ยังไม่ได้ใส่ต้นทุนรถ\n💡 กด ✏️ ใส่ต้นทุน ที่หน้ากำไรขาดทุน ใส่ทีเดียวหลายคันได้`
  // ถามถอนจอง/กำไร = ไม่ต้องไล่คนที่เป็น 0
  const list = r.groups.filter(g => m.by === 'month' || g.vals[m.nums[0]] !== 0), rest = list.length - 12, empty = list.length ? [] : ['ยังไม่มีใครมียอดในช่วงนี้'], one = v => m.nums.map((n, i) => `${i ? S.num[n][0] + ' ' : ''}${showNum(v[n], S.num[n][1])}`).join(' · ')
  return [`${icon} ${m.nums[0] === 'n' ? name : S.num[m.nums[0]][0]} แยกตาม${S.by[m.by][0]} (${SPANS[m.span]})`, ...empty, ...(m.by === 'month' ? list.slice(-12) : list.slice(0, 12)).map((g, i) => `${m.by === 'month' ? '•' : i + 1 + '.'} ${g.name} — ${one(g.vals)}`), ...(rest > 0 ? [`… อีก ${rest} รายการ`] : []), `รวม ${one(r.total)}`].join('\n')
}
