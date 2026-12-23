// (v1.0.2906) 🏦 ผลไฟแนนซ์หลายรายในเอกสารเดียว (สรุปผลประจำวันจากธนาคาร / แคปกลุ่ม LINE / ไฟล์ Excel)
// → จับคู่ลูกค้าทีละคน แล้วลงผลในใบยื่น + ใบจอง + นัดโทรให้เซลส์ เหมือนโยนหนังสือแจ้งผลทีละใบ
import { pickCustomerForDoc, finResultPlan, finPlanFromBooking, finResultDone } from './docReader.js'
import { customerFullName } from './customerPick.js'

const ICON = { approved: '✅ อนุมัติ', rejected: '❌ ไม่ผ่าน', conditional: '⚠️ มีเงื่อนไข', pending: '⏳ รอผล' }
const NUMS = ['loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment']
const baht = v => Number(v || 0).toLocaleString('en-US')

// customers/apps/bookings = ข้อมูลในแอป → { rows: [{ row, c, plan, from, state }] }
// state: ok = มีที่ลงผล · wait = ยังไม่ออกผล · same = ลงผลนี้ไปแล้ว · noapp = มีลูกค้าแต่ยังไม่มีใบยื่น/ใบจอง · nocust = หาไม่เจอหรือชื่อซ้ำ
export function finListPlan(list = [], { customers = [], apps = [], bookings = [], today = '' } = {}) {
  const rows = (list || []).map(row => {
    if (row.result === 'pending') return { row, c: null, plan: null, state: 'wait' }
    const m = pickCustomerForDoc(customers, { name: row.custName, phone: row.phone })
    const c = m.sure ? m.best : null
    if (!c) return { row, c: null, plan: null, state: 'nocust', many: m.candidates.length }
    const fin = { ...row, conditions: row.conditions || '', reason: row.reason || '' }
    let plan = finResultPlan(fin, c, apps, { today }), from = 'app'
    if (plan?.app && plan.app.status === plan.data.status && NUMS.every(k => !(k in plan.data) || Number(plan.app[k]) === Number(plan.data[k]))) return { row, c, plan: null, state: 'same' }
    if (!plan?.app) { plan = finPlanFromBooking(fin, c, bookings, { today }); from = 'booking' }
    if (from === 'booking' && plan?.app && (bookings.find(b => b.id === plan.app.bookingId) || {}).finStatus === (row.result === 'approved' ? 'ผ่าน' : 'ไม่ผ่าน')) return { row, c, plan: null, state: 'same' }
    return plan?.app ? { row, c, plan, from, state: 'ok' } : { row, c, plan: null, state: 'noapp' }
  })
  const n = st => rows.filter(x => x.state === st).length
  return { rows, ok: n('ok'), wait: n('wait'), same: n('same'), noapp: n('noapp'), nocust: n('nocust') }
}

export function finListLines(fl, { max = 15 } = {}) {
  if (!fl?.rows?.length) return []
  const why = { wait: 'ยังไม่ออกผล', same: 'ลงผลในแอปแล้ว', noapp: 'ยังไม่มีใบยื่น/ใบจองในแอป (จดไว้ในแฟ้ม)' }
  const head = `🏦 ผลไฟแนนซ์ ${fl.rows.length} ราย: ${['approved', 'conditional', 'rejected', 'pending'].map(k => { const n = fl.rows.filter(x => x.row.result === k).length; return n ? `${ICON[k]} ${n}` : '' }).filter(Boolean).join(' · ')}`
  const lines = fl.rows.slice(0, max).map(({ row: r, state, many, c }) => `• ${c ? customerFullName(c) || r.custName : r.custName}${r.bank ? ` · ${r.bank}` : ''} ${ICON[r.result]}${r.loanAmount > 0 ? ` · ยอดจัด ${baht(r.loanAmount)}` : ''}${r.monthly > 0 ? ` · งวดละ ${baht(r.monthly)}` : ''}${r.reason || r.conditions ? ` · ${r.reason || r.conditions}` : ''}${state === 'nocust' ? ` — ${many ? 'ชื่อตรงหลายคน' : 'หาลูกค้าไม่เจอ'}` : why[state] ? ` — ${why[state]}` : ''}`)
  if (fl.rows.length > max) lines.push(`…อีก ${fl.rows.length - max} ราย`)
  if (fl.nocust) lines.push('💡 รายที่หาไม่เจอ: เปิดแฟ้มลูกค้าเช็กชื่อ/เบอร์ แล้วโยนเอกสารนี้อีกครั้ง (รายที่ลงแล้วไม่ลงซ้ำ)')
  return [head, ...lines]
}
// ข้อความส่งลูกค้าทีละคน (คัดลอกได้)
export const finListCopies = done => done.map(x => ({ name: customerFullName(x.c), text: finResultDone(x.plan, x.c).copy })).filter(x => x.text)
// มีลูกค้าแต่ยังไม่มีใบยื่น/ใบจอง → จดผลไว้ในแฟ้ม (ไม่ให้ผลหาย) · คืนข้อมูล customer_notes
export function finListNotes(fl, { staff = '', now = '' } = {}) {
  return (fl?.rows || []).filter(x => x.state === 'noapp').map(({ c, row: r }) => ({ customerId: c.id, customer: customerFullName(c), type: 'internal', staff, time: now, pinned: false, companyId: c.companyId ?? null,
    text: `🏦 ผลไฟแนนซ์${r.bank ? ` ${r.bank}` : ''}: ${ICON[r.result]}${r.loanAmount > 0 ? ` · ยอดจัด ${baht(r.loanAmount)}` : ''}${r.monthly > 0 ? ` · งวดละ ${baht(r.monthly)}` : ''}${r.months > 0 ? ` · ${r.months} งวด` : ''}${r.reason || r.conditions ? ` · ${r.reason || r.conditions}` : ''} (จากสรุปผลหลายราย)` }))
}
// แจ้งเซลส์: { เซลส์: ["ชื่อ ✅ อนุมัติ"] }
export function finListBySeller(done = []) {
  const by = {}
  for (const x of done) { const s = String(x.c.assignedTo || x.plan.app.salesperson || '').trim(); if (s) (by[s] = by[s] || []).push(`${customerFullName(x.c)} ${ICON[x.row.result]}${x.row.bank ? ` (${x.row.bank})` : ''}`) }
  return by
}
