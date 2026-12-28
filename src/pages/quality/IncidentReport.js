/**
 * รายงานเหตุการณ์ผิดปกติ
 * Route: /quality/incidents
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { dueState, dueText } from '../../utils/officeDates.js'
import { todayBangkok, isMonthBangkok, dmy } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { getState } from '../../core/store.js'

const COL = 'quality_incidents'
const SEV = { critical: '🔴 วิกฤต', major: '🟠 รุนแรง', minor: '🟡 เล็กน้อย', near_miss: '⚪ เกือบเกิดเหตุ' }
const CATS = { safety: '⛑ ความปลอดภัย', vehicle: '🚗 รถเสียหาย', customer: '👥 เรื่องกับลูกค้า', data: '🔒 ข้อมูลรั่วไหล', facility: '🏢 อาคารและอุปกรณ์' }
const ST = { open: ['รอตรวจสอบ', 'danger'], investigating: ['กำลังตรวจสอบ', 'warning'], action: ['กำลังแก้ไข', 'primary'], closed: ['ปิดแล้ว', 'success'] }
const live = r => r.status !== 'closed', show = v => v && v !== '—' && v !== '-' ? escHtml(v) : ''
// มีคนรับผิดชอบกับกำหนดเสร็จ = ขึ้นปฏิทินงานของคนนั้น (เดิมเขียนแผนแก้ไว้เฉยๆ ไม่มีใครตาม)
const PLAN = {
  icon: '📋', editText: 'สาเหตุและแผนแก้ไข', col: COL, step: true, nameOf: r => r.title,
  fields: [{ key: 'rootCause', label: 'สาเหตุ', type: 'textarea', required: true }, { key: 'action', label: 'จะแก้และป้องกันอย่างไร', type: 'textarea', required: true }, { key: 'owner', label: 'ผู้รับผิดชอบ', required: true }, { key: 'dueDate', label: 'แก้เสร็จภายใน', type: 'date', required: true }],
  toSave: (row, r) => ({ ...row, ...(live(r) ? { status: 'action' } : {}) }),
}
export default container => recordBook(container, {
  title: 'รายงานเหตุการณ์', sub: 'แจ้งเหตุ หาสาเหตุ แก้ไข และตามจนจบ', icon: '🚨', addText: 'แจ้งเหตุ', col: COL, sort: ['date', 'desc'], empty: 'ยังไม่มีเหตุการณ์',
  fields: [{ key: 'title', label: 'เกิดอะไรขึ้น', required: true, wide: true }, { key: 'cat', label: 'เรื่อง', type: 'select', options: CATS, required: true }, { key: 'severity', label: 'ความรุนแรง', type: 'select', options: SEV, required: true }, { key: 'date', label: 'วันที่เกิด', type: 'date', required: true }, { key: 'reporter', label: 'ผู้แจ้ง' }, { key: 'detail', label: 'รายละเอียด', type: 'textarea' }],
  defaults: () => ({ cat: 'safety', severity: 'minor', date: todayBangkok(), reporter: getState('user')?.displayName || '' }), formValue: r => ({ ...r, date: String(r.date || '').slice(0, 10) }),
  toSave: (row, r) => r ? (String(r.date || '').slice(0, 10) === row.date ? { ...row, date: r.date } : row) : { ...row, status: 'open', rootCause: '', action: '' },
  groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  detail: r => r.rootCause ? `<div style="font-size:0.85rem;margin-bottom:14px"><b>สาเหตุ</b> ${escHtml(r.rootCause)}<br><b>การแก้ไข</b> ${escHtml(r.action || '-')}</div>` : '',
  actions: (r, reload) => [...(r.status === 'open' ? [setTo(COL, r, '🔍 เริ่มตรวจสอบ', { status: 'investigating' }, reload)] : []), { label: r.rootCause ? '📋 แก้แผน' : '📋 ใส่สาเหตุและแผนแก้', run: () => openRecord(PLAN, r, { reload }) }, ...(live(r) && r.rootCause ? [setTo(COL, r, '✅ แก้เสร็จ ปิดเรื่อง', () => ({ status: 'closed', closedAt: todayBangkok() }), reload)] : []), ...(live(r) ? [] : [setTo(COL, r, '↩️ เปิดเรื่องอีกครั้ง', { status: r.rootCause ? 'action' : 'open' }, reload)])],
  kpis: rows => { const o = rows.filter(live), c = o.filter(r => r.severity === 'critical').length, late = o.filter(r => dueState(r.dueDate) === 'overdue').length; return [['ยังไม่จบ', o.length + ' เรื่อง', o.length ? 'warning' : 'success'], ['วิกฤตที่ยังไม่จบ', c + ' เรื่อง', c ? 'danger' : 'success'], ['แก้เกินกำหนด', late + ' เรื่อง', late ? 'danger' : 'success'], ['ปิดเดือนนี้', rows.filter(r => !live(r) && isMonthBangkok(r.closedAt || r.updatedAt || r.date)).length + ' เรื่อง', 'success']] },
  card: r => ({ title: r.title || '-', badge: ST[r.status] || ['-', 'secondary'], lines: [[SEV[r.severity], CATS[r.cat]].filter(Boolean).join(' · '), [dmy(r.date), show(r.reporter) && `แจ้งโดย ${show(r.reporter)}`].filter(Boolean).join(' · '), show(r.detail), r.rootCause && `สาเหตุ: ${escHtml(r.rootCause)}`, live(r) && r.dueDate && `${show(r.owner)} แก้ภายใน ${dmy(r.dueDate)} · <b style="color:var(--${{ overdue: 'danger', soon: 'warning' }[dueState(r.dueDate)] || 'text-muted'})">${dueText(r.dueDate)}</b>`] }),
})
