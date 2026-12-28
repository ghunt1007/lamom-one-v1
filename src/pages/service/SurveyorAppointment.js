/**
 * นัดช่างประกันตรวจรถ
 * Route: /service/surveyor
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { claimOf, claimPatch } from '../../utils/surveyClaim.js'
import { dueState, dueText } from '../../utils/officeDates.js'
import { listLive, updateDocData } from '../../core/db.js'
import { showToast } from '../../core/store.js'
import { todayBangkok, isMonthBangkok, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'surveyor_appointments', INSURERS = ['กรุงเทพประกันภัย', 'เมืองไทยประกันภัย', 'วิริยะประกันภัย', 'อาคเนย์ประกันภัย', 'คุ้มภัยโตเกียวมารีน']
const ST = { pending: ['รอยืนยัน', 'warning'], confirmed: ['นัดแล้ว', 'primary'], done: ['ตรวจแล้ว', 'success'], cancelled: ['ยกเลิก', 'secondary'] }
const live = r => ['pending', 'confirmed'].includes(r.status)
// ส่งผลไปหน้าเคลมให้เองเมื่อรถคันนั้นมีเคลมค้างอยู่เรื่องเดียว
async function syncClaim(r, data) {
  const a = { ...r, ...data }, claim = claimOf(a, await listLive('insurance_claims', [], 'reported', 'desc', 1000).catch(() => [])), patch = claimPatch(claim, a)
  if (patch) await updateDocData('insurance_claims', claim.id, patch).then(() => showToast(`อัปเดตเคลมของ ${claim.customer} แล้ว`, 'success')).catch(() => showToast('บันทึกนัดแล้ว แต่อัปเดตหน้าเคลมไม่สำเร็จ', 'warning'))
}
const step = (editText, icon, fields, status, formValue) => ({ icon, editText, col: COL, step: true, nameOf: r => r.customer, fields, formValue, toSave: row => ({ ...row, status }), after: syncClaim })
const CONFIRM = step('ยืนยันนัด', '✅', [{ key: 'surveyor', label: 'ช่างประกัน', required: true }, { key: 'surveyorPhone', label: 'เบอร์ช่าง', type: 'tel' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' }], 'confirmed')
const RESULT = step('ผลการตรวจ', '📋', [{ key: 'estimateApproved', label: 'วงเงินที่อนุมัติ (บาท) เว้นว่างถ้ายังรอผล', type: 'number' }, { key: 'remark', label: 'หมายเหตุจากช่าง', type: 'textarea' }], 'done')

export default container => recordBook(container, {
  title: 'นัดช่างประกันตรวจรถ', sub: 'นัดขึ้นปฏิทินงาน และผลตรวจไปอัปเดตหน้าเคลมให้เอง', icon: '🔍', addText: 'นัดช่างประกัน', col: COL, sort: ['date', 'desc'], empty: 'ยังไม่มีนัด',
  fields: [
    { key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'model', label: 'รุ่นรถ' }, { key: 'plate', label: 'ทะเบียน' }, { key: 'insurer', label: 'บริษัทประกัน', suggest: INSURERS }, { key: 'claimNo', label: 'เลขเคลม' },
    { key: 'date', label: 'วันนัด', type: 'date', required: true }, { key: 'time', label: 'เวลา', type: 'time' }, { key: 'damage', label: 'ความเสียหาย', type: 'textarea' },
  ],
  defaults: () => ({ date: todayBangkok(), time: '09:00' }), toSave: (row, r) => r ? row : { ...row, apptNo: 'SA-' + Date.now().toString().slice(-6), surveyor: '', status: 'pending' }, nameOf: r => `${r.customer} ${r.plate || ''}`,
  groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => [...(live(r) ? [{ label: r.status === 'pending' ? '✅ ยืนยันนัด' : '✏️ เปลี่ยนช่าง', run: () => openRecord(CONFIRM, r, { reload }) }] : []), ...(r.status !== 'cancelled' ? [{ label: r.status === 'done' ? '✏️ แก้ผลตรวจ' : '📋 บันทึกผลตรวจ', run: () => openRecord(RESULT, r, { reload }) }] : []), live(r) ? setTo(COL, r, '✖️ ยกเลิกนัด', { status: 'cancelled' }, reload) : r.status === 'cancelled' ? setTo(COL, r, '↩️ นัดใหม่', { status: 'pending' }, reload) : null].filter(Boolean),
  kpis: rows => { const t = todayBangkok(), wait = rows.filter(r => r.status === 'pending').length; return [['นัดวันนี้', rows.filter(r => live(r) && r.date === t).length + ' คัน', 'primary'], ['รอยืนยัน', wait + ' คัน', wait ? 'warning' : 'success'], ['ตรวจแล้วเดือนนี้', rows.filter(r => r.status === 'done' && isMonthBangkok(r.date)).length + ' คัน', 'success'], ['วงเงินอนุมัติรวม', formatCurrency(rows.reduce((a, r) => a + (Number(r.estimateApproved) || 0), 0)), 'success']] },
  card: r => ({ title: r.customer || '-', badge: live(r) && dueState(r.date) === 'overdue' ? ['เลยนัด', 'danger'] : ST[r.status] || ['-', 'secondary'], lines: [[r.model, r.plate, r.insurer].filter(Boolean).map(escHtml).join(' · '), `${dmy(r.date)}${r.time ? ` ${escHtml(r.time)} น.` : ''}${live(r) ? ` · ${dueText(r.date)}` : ''}`, escHtml(r.damage || ''), [r.claimNo && `เคลม ${escHtml(r.claimNo)}`, r.surveyor && `ช่าง ${escHtml(r.surveyor)}`].filter(Boolean).join(' · '), r.estimateApproved ? `อนุมัติ <b style="color:var(--success)">${formatCurrency(r.estimateApproved)}</b>` : ''] }),
})
