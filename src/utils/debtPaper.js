// (v1.0.3365) ใบแจ้งยอดค้างของลูกค้าหนึ่งราย และเกณฑ์ตัดหนี้สูญ · ไฟล์ล้วน ใช้ใน worker ได้
import { formatDate, dmy } from './format.js'
import { phoneKey } from './phoneKey.js'

const num = v => Number(v) || 0
const nameKey = s => String(s || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
export const paidOf = d => (d.payments || []).reduce((a, p) => a + num(p.amount), 0)

/** ทุกยอดที่ลูกค้าคนเดียวกันยังค้าง · เบอร์ตรงกัน หรือชื่อตรงกันโดยเบอร์ไม่ขัดกัน */
export function sameDebtor(rows, d) {
  const p = phoneKey(d.phone), k = nameKey(d.customer)
  return rows.filter(r => r.status !== 'paid' && r.status !== 'written' && (r === d || (p && phoneKey(r.phone) === p) || (k && nameKey(r.customer) === k && !(p && phoneKey(r.phone)))))
    .sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
}
/** ตัวเลขบนใบแจ้งยอด: รายการ อายุหนี้ และเงินที่รับไปแล้ว */
export function statementOf(rows, d) {
  const list = sameDebtor(rows, d), add = f => list.filter(f).reduce((a, r) => a + r.amount, 0)
  return { who: d.customer || 'ลูกค้า', phone: d.phone || list.find(r => r.phone)?.phone || '', list, total: add(() => true), late: add(r => r.late),
    buckets: [['ยังไม่ถึงกำหนด', add(r => !r.late)], ['ค้าง 1-30 วัน', add(r => r.status === 'overdue30')], ['ค้าง 31-60 วัน', add(r => r.status === 'overdue60')], ['ค้างเกิน 60 วัน', add(r => r.status === 'overdue90')]],
    pays: list.flatMap(r => (r.payments || []).map(p => ({ date: p.date, amount: num(p.amount), type: r.type }))).sort((a, b) => String(a.date).localeCompare(String(b.date))) }
}
const baht = v => num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** เนื้อเอกสาร A4 (หัวและท้ายใส่ที่หน้า) · esc = ตัวกันโค้ดในข้อความ */
export function statementHtml(s, esc) {
  const cell = 'padding:6px 8px;border:1px solid #bbb', r = cell + ';text-align:right;white-space:nowrap', th = t => `<th style="${cell};background:#f1f3f8">${t}</th>`
  return `<p style="margin:12px 0"><b>เรียน</b> ${esc(s.who)}${s.phone ? ` โทร ${esc(s.phone)}` : ''}</p><p style="margin:0 0 10px">ขอแจ้งยอดค้างชำระตามรายการดังนี้</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>${['ที่', 'รายการ', 'ครบกำหนด', 'ยอดเดิม', 'ชำระแล้ว', 'คงค้าง'].map(th).join('')}</tr></thead><tbody>
    ${s.list.map((d, i) => `<tr><td style="${cell};text-align:center">${i + 1}</td><td style="${cell}">${esc(d.type || 'ยอดค้างชำระ')}</td><td style="${cell};white-space:nowrap">${d.dueDate ? formatDate(d.dueDate) : ''}${d.days ? `<br><small>เลยกำหนด ${d.days} วัน</small>` : ''}</td><td style="${r}">${baht(d.amount + paidOf(d))}</td><td style="${r}">${baht(paidOf(d))}</td><td style="${r}">${baht(d.amount)}</td></tr>`).join('')}
    <tr><td colspan="5" style="${r}"><b>รวมยอดค้างทั้งสิ้น</b></td><td style="${r}"><b>${baht(s.total)}</b></td></tr></tbody></table>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><tr>${s.buckets.map(b => th(b[0])).join('')}</tr><tr>${s.buckets.map(b => `<td style="${cell};text-align:center">${baht(b[1])}</td>`).join('')}</tr></table>
    ${s.pays.length ? `<p style="margin:12px 0 4px"><b>เงินที่ได้รับแล้ว</b></p>${s.pays.map(p => `<div style="font-size:12px">${formatDate(p.date)} ${p.type ? esc(p.type) + ' ' : ''}${baht(p.amount)} บาท</div>`).join('')}` : ''}
    <p style="margin-top:14px;font-size:12px">หากชำระแล้วหรือยอดไม่ตรงกับบันทึกของท่าน กรุณาแจ้งร้านพร้อมหลักฐาน</p>`
}

/** เกณฑ์ภาษีก่อนตัดหนี้สูญ คิดจากยอดรวมของลูกหนี้รายนั้น (กฎกระทรวง ฉบับที่ 186 ที่แก้ไขแล้ว rd.go.th/2483.html) → { rule, warn: [ข้อความ] } */
export function writeOffCheck(rows, d) {
  const total = sameDebtor(rows, d).reduce((a, r) => a + r.amount, 0), times = num(d.contacts)
  const rule = total <= 200000 ? 'รวมไม่เกิน 200,000 บาท ต้องมีหลักฐานว่าทวงถามตามสมควรแล้วไม่ได้รับชำระ และถ้าฟ้องจะไม่คุ้มค่าใช้จ่าย'
    : total <= 2000000 ? 'รวมเกิน 200,000 บาท ตามปกติต้องฟ้องและศาลรับคำฟ้องแล้ว หรือมีหลักฐานว่าลูกหนี้เสียชีวิต สาบสูญ หรือไม่มีทรัพย์สิน'
      : 'รวมเกิน 2,000,000 บาท ตามปกติต้องฟ้องจนบังคับคดีหรือล้มละลายแล้ว หรือมีหลักฐานว่าลูกหนี้เสียชีวิต สาบสูญ หรือไม่มีทรัพย์สิน'
  return { total, rule, warn: [!times && 'ยังไม่มีบันทึกการทวงถามในระบบ', d.promise && `ลูกค้านัดจ่ายไว้ ${formatDate(d.promise)}`, !d.late && 'ยังไม่เลยกำหนดจ่าย'].filter(Boolean) }
}
export const writeOffPatch = (d, { today, reason, by }) => ({ status: 'written', writtenDate: today, writtenAmount: d.amount, writtenReason: reason, writtenBy: by, promiseDate: '' })
export const undoWriteOff = () => ({ status: 'current', writtenDate: '', writtenAmount: 0, writtenReason: '', writtenBy: '' })
/** แผ่นในแฟ้มส่งนักบัญชี */
export const writtenSheet = (rows, ym) => rows.filter(d => d.status === 'written' && String(d.writtenDate || '').startsWith(ym)).map(d => ({ 'วันที่ตัด': dmy(d.writtenDate), 'ลูกหนี้': d.customer || '', 'ค่าอะไร': d.type || '', 'จำนวนเงิน': num(d.writtenAmount) || d.amount, 'ทวงถามแล้ว (ครั้ง)': num(d.contacts), 'เหตุผล': d.writtenReason || '', 'ผู้ตัด': d.writtenBy || '' }))
