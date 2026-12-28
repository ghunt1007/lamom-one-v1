/**
 * เอกสารราชการ
 * Route: /dms/gov-docs
 */
import { recordBook } from '../../utils/recordBook.js'
import { setTo } from '../../utils/recordForm.js'
import { dueState, dueText } from '../../utils/officeDates.js'
import { todayBangkok, dmy } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const TYPES = ['โอนกรรมสิทธิ์', 'ภาษีป้าย', 'หนังสือมอบอำนาจ', 'ตรวจสภาพ (ตรอ.)', 'ประกันภัย', 'ทะเบียนรถใหม่']
const WAIT = 'รอดำเนินการ', DOING = 'กำลังดำเนินการ', DONE = 'เสร็จสิ้น'
const COLOR = { [WAIT]: 'warning', [DOING]: 'primary', [DONE]: 'success', overdue: 'danger' }
const show = v => v && v !== '-' ? escHtml(v) : ''

export default container => recordBook(container, {
  title: 'เอกสารราชการ', sub: 'โอนกรรมสิทธิ์ ภาษี ทะเบียน · ที่ใกล้กำหนดขึ้นปฏิทินงานให้เอง', icon: '📋', addText: 'เพิ่มเอกสาร', col: 'gov_docs', sort: ['dueDate', 'asc'], scoped: true, empty: 'ยังไม่มีงานเอกสาร',
  fields: [
    { key: 'type', label: 'ประเภทเอกสาร', required: true, suggest: TYPES }, { key: 'customer', label: 'ลูกค้า', required: true }, { key: 'vin', label: 'เลขตัวถัง' }, { key: 'officer', label: 'ผู้รับผิดชอบ' },
    { key: 'dueDate', label: 'กำหนดเสร็จ', type: 'date', required: true }, { key: 'status', label: 'สถานะ', type: 'select', required: true, options: { [WAIT]: WAIT, [DOING]: DOING, [DONE]: DONE } }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ status: WAIT, dueDate: todayBangkok() }), nameOf: r => `${r.type} ${r.customer}`,
  prepare(rows) { rows.forEach(r => { r._st = r.status !== DONE && dueState(r.dueDate) === 'overdue' ? 'overdue' : r.status }) },
  groups: { key: '_st', labels: { overdue: 'เลยกำหนด', [WAIT]: WAIT, [DOING]: DOING, [DONE]: DONE } },
  actions: (r, reload) => r.status === DONE ? [] : [...(r.status === WAIT ? [setTo('gov_docs', r, '▶️ เริ่มทำ', { status: DOING }, reload)] : []), setTo('gov_docs', r, '✅ เสร็จแล้ว', () => ({ status: DONE, doneDate: todayBangkok() }), reload)],
  kpis: rows => { const n = k => rows.filter(r => r._st === k).length; return [['เลยกำหนด', n('overdue') + ' งาน', n('overdue') ? 'danger' : 'success'], [WAIT, n(WAIT) + ' งาน', 'warning'], [DOING, n(DOING) + ' งาน', 'primary'], [DONE, n(DONE) + ' งาน', 'success']] },
  card: r => ({ title: `${r.type || 'เอกสาร'} · ${r.customer || '-'}`, badge: [r._st === 'overdue' ? 'เลยกำหนด' : r.status || '-', COLOR[r._st] || 'secondary'], lines: [show(r.vin) && `ตัวถัง ${show(r.vin)}`, show(r.officer), r.status === DONE ? (r.doneDate ? `เสร็จ ${dmy(r.doneDate)}` : '') : `กำหนด ${dmy(r.dueDate)} · <b style="color:var(--${{ overdue: 'danger', soon: 'warning' }[dueState(r.dueDate)] || 'text-muted'})">${dueText(r.dueDate)}</b>`, show(r.note)] }),
})
