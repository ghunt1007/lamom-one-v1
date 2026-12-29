/**
 * แผนงานขาย — งานที่ต้องทำเพื่อปิดเป้า · ถึงกำหนดแล้วขึ้นปฏิทินงานของเจ้าของงาน
 * Route: /crm/action-plan
 */
import { recordBook } from '../../utils/recordBook.js'
import { setTo } from '../../utils/recordForm.js'
import { sellerView } from '../../utils/sellerView.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getSalesStaff } from '../../data/masterData.js'
import { dueText } from '../../utils/officeDates.js'
import { sortPlans } from '../../utils/planBook.js'
import { todayBangkok, dmy } from '../../utils/format.js'
import { myName } from '../../utils/myName.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'action_plans', TYPES = ['โทรติดตาม', 'นัดหมาย', 'ทดลองขับ', 'เสนอราคา', 'ติดตามไฟแนนซ์', 'ปิดการขาย', 'ดูแลหลังขาย', 'อื่นๆ']
const STATUS = { todo: 'รอทำ', doing: 'กำลังทำ', done: 'เสร็จ' }, PRI = { high: 'สำคัญมาก', medium: 'ปกติ', low: 'ไว้ทีหลังได้' }
const ST = { overdue: ['เลยกำหนด', 'danger'], today: ['วันนี้', 'warning'], doing: ['กำลังทำ', 'primary'], todo: ['รอทำ', 'secondary'], done: ['เสร็จ', 'success'] }

export default container => recordBook(container, {
  title: 'แผนงานขาย', sub: 'งานที่ต้องทำเพื่อปิดเป้า ถึงกำหนดแล้วขึ้นปฏิทินงาน', icon: '🗂️', addText: 'เพิ่มงาน', col: COL, scoped: true, empty: 'ยังไม่มีแผนงาน เช่น โทรตามลูกค้า จัดบูธ นัดทดลองขับ',
  fields: [
    { key: 'title', label: 'ต้องทำอะไร', required: true, wide: true }, { key: 'custName', label: 'ลูกค้า' }, { key: 'type', label: 'ประเภท', suggest: TYPES },
    { key: 'salesName', label: 'ใครทำ', suggest: getSalesStaff() }, { key: 'dueDate', label: 'กำหนดเสร็จ', type: 'date', required: true },
    { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRI, required: true }, { key: 'status', label: 'สถานะ', type: 'select', options: STATUS, required: true }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ salesName: myName(), dueDate: todayBangkok(), priority: 'medium', status: 'todo' }),
  formValue: r => ({ ...r, priority: r.priority || 'medium', status: r.status || 'todo' }),
  toSave: (row, r) => ({ ...row, doneAt: row.status !== 'done' ? '' : r?.status === 'done' ? r.doneAt || '' : todayBangkok() }),
  async load() { const [rows, see] = await Promise.all([listLive(COL, companyScopeFilters(), 'createdAt', 'desc', 1000), sellerView()]); return sortPlans(rows.filter(r => see(r.salesName, r)), todayBangkok()) },
  groups: { key: '_st', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => [
    r.status !== 'done' && setTo(COL, r, '✅ เสร็จแล้ว', () => ({ status: 'done', doneAt: todayBangkok() }), reload, '✅ งานเสร็จแล้ว'),
    r.status !== 'done' && r.status !== 'doing' && setTo(COL, r, '▶️ เริ่มทำ', { status: 'doing' }, reload),
    r.status === 'done' && setTo(COL, r, '↩️ ยังไม่เสร็จ', { status: 'todo', doneAt: '' }, reload),
  ].filter(Boolean),
  kpis: rows => { const n = (...k) => rows.filter(r => k.includes(r._st)).length; return [['⚠️ เลยกำหนด', n('overdue'), n('overdue') ? 'danger' : 'success'], ['📅 วันนี้', n('today'), 'warning'], ['📋 ยังไม่เสร็จ', rows.length - n('done'), 'primary'], ['✅ เสร็จแล้ว', n('done'), 'success']] },
  card: r => ({
    title: r.title || '-', badge: ST[r._st],
    lines: [[r.custName, r.type, r.priority === 'high' && '🔥 สำคัญมาก'].filter(Boolean).map(escHtml).join(' · '), [r.salesName && escHtml(r.salesName), r.dueDate && r._st !== 'done' && `กำหนด ${dmy(r.dueDate)} (${dueText(r.dueDate)})`, r._st === 'done' && r.doneAt && `เสร็จ ${dmy(r.doneAt)}`].filter(Boolean).join(' · '), r.note && escHtml(r.note)],
  }),
})
