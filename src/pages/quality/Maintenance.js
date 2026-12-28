/**
 * บำรุงรักษาอุปกรณ์โชว์รูมและศูนย์บริการ
 * Route: /quality/maintenance
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord } from '../../utils/recordForm.js'
import { dueState, dueText } from '../../utils/officeDates.js'
import { todayBangkok, dmy } from '../../utils/format.js'
import { addDaysYmd } from '../../utils/apptConfirmText.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'maintenance_equipment', PLACE = { service: 'ศูนย์บริการ', office: 'สำนักงาน', showroom: 'โชว์รูม' }
const ST = { overdue: ['เลยกำหนด', 'danger'], soon: ['ใกล้ถึงกำหนด', 'warning'], ok: ['ปกติ', 'success'], none: ['ยังไม่กำหนดรอบ', 'secondary'] }
const show = v => v && v !== '-' ? escHtml(v) : ''
const next = (last, cycle) => last && cycle > 0 ? addDaysYmd(last, cycle) : ''

// ทำแล้ว: เลื่อนกำหนดครั้งหน้าให้เอง และเก็บประวัติไว้ทุกครั้ง (เดิมทับของเก่า ย้อนดูไม่ได้)
const DONE = {
  icon: '🔧', editText: 'บันทึกการบำรุงรักษา', col: COL, step: true, nameOf: r => r.name,
  fields: [{ key: 'doneOn', label: 'วันที่ทำ', type: 'date', required: true }, { key: 'by', label: 'ผู้ทำ' }, { key: 'work', label: 'ทำอะไรบ้าง', type: 'textarea' }],
  formValue: r => ({ doneOn: todayBangkok(), by: r.technician === '-' ? '' : r.technician }), check: row => row.doneOn > todayBangkok() ? 'วันที่ทำต้องไม่เกินวันนี้' : '',
  toSave: (row, r) => ({ lastService: row.doneOn, nextService: next(row.doneOn, r.cycle), log: [{ date: row.doneOn, by: row.by, note: row.work }, ...(r.log || (r.note && r.lastService ? [{ date: r.lastService, by: r.technician || '', note: r.note }] : []))].slice(0, 50) }),
}
export default container => recordBook(container, {
  title: 'บำรุงรักษาอุปกรณ์', sub: 'ถึงรอบเมื่อไหร่ขึ้นปฏิทินงานให้เอง', icon: '🔧', addText: 'เพิ่มอุปกรณ์', col: COL, sort: ['name', 'asc'], empty: 'ยังไม่มีอุปกรณ์',
  fields: [
    { key: 'name', label: 'อุปกรณ์', required: true }, { key: 'category', label: 'อยู่ที่', type: 'select', options: PLACE, required: true }, { key: 'cycle', label: 'บำรุงรักษาทุกกี่วัน', type: 'number', required: true },
    { key: 'lastService', label: 'ทำครั้งล่าสุด', type: 'date', required: true }, { key: 'technician', label: 'ผู้รับผิดชอบ' },
  ],
  defaults: () => ({ category: 'service', lastService: todayBangkok() }), toSave: row => ({ ...row, nextService: next(row.lastService, row.cycle) }),
  prepare(rows) { rows.forEach(r => { r._st = dueState(r.nextService) }); rows.sort((a, b) => String(a.nextService || '9').localeCompare(String(b.nextService || '9'))) },
  groups: { key: '_st', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  detail: r => r.log?.length ? `<div style="font-size:0.82rem;margin-bottom:14px"><b>ประวัติ</b>${r.log.slice(0, 5).map(x => `<div style="color:var(--text-muted);margin-top:3px">${[dmy(x.date), x.by, x.note].filter(Boolean).map(escHtml).join(' · ')}</div>`).join('')}</div>` : '',
  actions: (r, reload) => [{ label: '✅ ทำแล้ว', run: () => openRecord(DONE, r, { reload }) }],
  kpis: rows => { const n = k => rows.filter(r => r._st === k).length; return [['เลยกำหนด', n('overdue') + ' ชิ้น', n('overdue') ? 'danger' : 'success'], ['ใกล้ถึงกำหนด', n('soon') + ' ชิ้น', n('soon') ? 'warning' : 'success'], ['ปกติ', n('ok') + ' ชิ้น', 'success'], ['ทั้งหมด', rows.length + ' ชิ้น', 'primary']] },
  card: r => ({ title: r.name || '-', badge: ST[r._st], lines: [[PLACE[r.category] || escHtml(r.category || ''), r.cycle && `ทุก ${r.cycle} วัน`, show(r.technician)].filter(Boolean).join(' · '), r.lastService && `ล่าสุด ${dmy(r.lastService)}`, r.nextService && `ครั้งหน้า ${dmy(r.nextService)} · <b style="color:var(--${ST[r._st][1]})">${dueText(r.nextService)}</b>`] }),
})
