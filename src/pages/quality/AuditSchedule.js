/**
 * ตารางตรวจประเมิน
 * Route: /quality/audit-schedule
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { dueState, dueText } from '../../utils/officeDates.js'
import { todayBangkok, addDaysBangkok, dmy } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'quality_audits', TYPES = { internal: '🏠 ตรวจภายใน', external: '🏛 ตรวจโดยคนนอก', safety: '⛑ ความปลอดภัย', process: '🔄 ขั้นตอนงาน', financial: '💰 การเงิน' }
const ST = { overdue: ['เลยกำหนด', 'danger'], scheduled: ['นัดไว้', 'primary'], in_progress: ['กำลังตรวจ', 'warning'], completed: ['ตรวจแล้ว', 'success'], cancelled: ['ยกเลิก', 'secondary'] }
const live = r => !['completed', 'cancelled'].includes(r.status), show = v => v && v !== '—' && v !== '-' ? escHtml(v) : ''
const RESULT = {
  icon: '✅', editText: 'บันทึกผลตรวจ', col: COL, step: true, nameOf: r => r.name,
  fields: [{ key: 'completedDate', label: 'วันที่ตรวจ', type: 'date', required: true }, { key: 'score', label: 'คะแนน (0-100)', type: 'number' }, { key: 'findings', label: 'จำนวนข้อที่ต้องแก้', type: 'number' }, { key: 'result', label: 'สิ่งที่พบ', type: 'textarea' }],
  formValue: r => ({ ...r, completedDate: r.completedDate || todayBangkok(), score: live(r) ? '' : r.score }), check: row => row.score == null ? 'ใส่คะแนน' : row.score > 100 ? 'คะแนนต้องไม่เกิน 100' : '', toSave: row => ({ ...row, findings: row.findings || 0, status: 'completed' }),
}
export default container => recordBook(container, {
  title: 'ตารางตรวจประเมิน', sub: 'นัดตรวจ บันทึกผล และคะแนน · ถึงกำหนดขึ้นปฏิทินงานให้เอง', icon: '🔍', addText: 'นัดตรวจ', col: COL, sort: ['scheduledDate', 'desc'], empty: 'ยังไม่มีนัดตรวจ',
  fields: [{ key: 'name', label: 'เรื่องที่ตรวจ', required: true, wide: true }, { key: 'type', label: 'ประเภท', type: 'select', options: TYPES, required: true }, { key: 'scheduledDate', label: 'วันที่นัด', type: 'date', required: true }, { key: 'auditor', label: 'ผู้ตรวจ' }, { key: 'area', label: 'แผนกหรือพื้นที่' }],
  defaults: () => ({ type: 'internal', scheduledDate: addDaysBangkok(7) }), toSave: (row, r) => r ? { ...row, ...(r.status === 'overdue' ? { status: 'scheduled' } : {}) } : { ...row, status: 'scheduled', completedDate: null, findings: 0, score: null },
  prepare(rows) { rows.forEach(r => { r._st = live(r) && dueState(r.scheduledDate) === 'overdue' ? 'overdue' : r.status === 'overdue' ? 'scheduled' : r.status }) },
  groups: { key: '_st', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => live(r) ? [{ label: '✅ บันทึกผลตรวจ', run: () => openRecord(RESULT, r, { reload }) }, ...(r.status === 'in_progress' ? [] : [setTo(COL, r, '▶️ เริ่มตรวจ', { status: 'in_progress' }, reload)]), setTo(COL, r, '✖️ ยกเลิกนัด', { status: 'cancelled' }, reload)] : r.status === 'completed' ? [{ label: '✏️ แก้ผลตรวจ', run: () => openRecord(RESULT, r, { reload }) }] : [setTo(COL, r, '↩️ นัดใหม่', { status: 'scheduled' }, reload)],
  kpis: rows => { const n = k => rows.filter(r => r._st === k).length, sc = rows.filter(r => r.status === 'completed' && r.score != null && r.score !== ''); return [['เลยกำหนด', n('overdue') + ' เรื่อง', n('overdue') ? 'danger' : 'success'], ['นัดไว้', n('scheduled') + n('in_progress') + ' เรื่อง', 'primary'], ['ตรวจแล้ว', n('completed') + ' เรื่อง', 'success'], ['คะแนนเฉลี่ย', sc.length ? Math.round(sc.reduce((a, r) => a + Number(r.score), 0) / sc.length) : '-', 'primary']] },
  card: r => ({ title: r.name || '-', badge: ST[r._st] || ['-', 'secondary'], lines: [[TYPES[r.type], show(r.area), show(r.auditor)].filter(Boolean).join(' · '), live(r) ? `นัด ${dmy(r.scheduledDate)} · ${dueText(r.scheduledDate)}` : r.completedDate && `ตรวจ ${dmy(r.completedDate)}`, r.status === 'completed' ? `คะแนน <b>${r.score ?? '-'}</b> · ต้องแก้ ${r.findings || 0} ข้อ` : '', show(r.result)] }),
})
