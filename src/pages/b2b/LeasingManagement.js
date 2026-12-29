/**
 * สัญญาเช่ารถ
 * Route: /b2b/leasing
 */
import { isFinanceRole } from '../../utils/managerRole.js'
import { recordBook } from '../../utils/recordBook.js'
import { openRecord } from '../../utils/recordForm.js'
import { leaseLeft, leaseEnded, monthlyRent, rentDue } from '../../utils/lease.js'
import { addMonthsYmd } from '../../utils/nextService.js'
import { listLive } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { todayBangkok, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'leasing_contracts', ST = { late: ['ค้างค่าเช่า', 'danger'], active: ['กำลังเช่า', 'success'], ending: ['ใกล้หมดสัญญา', 'warning'], ended: ['หมดสัญญา', 'secondary'] }
const show = v => v && v !== '-' ? escHtml(v) : ''
const RENEW = {
  icon: '🔄', editText: 'ต่อสัญญา', col: COL, step: true, nameOf: r => r.company,
  fields: [{ key: 'more', label: 'ต่ออีกกี่เดือน', type: 'number', required: true }, { key: 'monthlyRate', label: 'ค่าเช่าต่อคันต่อเดือน (บาท)', type: 'number', required: true }],
  formValue: r => ({ more: r.term, monthlyRate: r.monthlyRate }), toSave: (row, r) => ({ monthlyRate: row.monthlyRate, term: (Number(r.term) || 0) + row.more, endDate: addMonthsYmd(r.endDate, row.more), status: 'active' }),
}
export default container => recordBook(container, {
  title: 'สัญญาเช่ารถ', sub: 'เช่าระยะยาวของบริษัท · ค่าเช่าถึงกำหนดขึ้นที่จุดรับเงินให้เอง', icon: '🚙', addText: 'สัญญาใหม่', col: COL, sort: ['startDate', 'desc'], empty: 'ยังไม่มีสัญญาเช่า',
  fields: [
    { key: 'company', label: 'บริษัทหรือผู้เช่า', required: true, wide: true }, { key: 'contact', label: 'ผู้ติดต่อ' }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'model', label: 'รุ่นรถ', required: true }, { key: 'qty', label: 'จำนวน (คัน)', type: 'number', required: true },
    { key: 'monthlyRate', label: 'ค่าเช่าต่อคันต่อเดือน (บาท)', type: 'number', required: true }, { key: 'term', label: 'ระยะเช่า (เดือน)', type: 'number', required: true }, { key: 'startDate', label: 'วันเริ่มเช่า', type: 'date', required: true }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ qty: 1, startDate: todayBangkok() }), nameOf: r => `สัญญาของ ${r.company}`,
  toSave: (row, r) => ({ ...row, // สัญญาที่เคยต่ออายุแบบเดิม วันสิ้นสุดยาวกว่าระยะเช่าที่บันทึก จึงคิดใหม่เฉพาะตอนแก้วันเริ่มหรือระยะเช่า
    ...(r && r.endDate && r.startDate === row.startDate && Number(r.term) === row.term ? {} : { endDate: addMonthsYmd(row.startDate, row.term) }), status: 'active', ...(r ? {} : { trackRent: true }) }),
  async prepare(rows) {
    const rents = await listLive('lease_rents', [], 'month', 'desc', 3000).catch(() => []), today = todayBangkok()
    rows.forEach(r => { r._due = rentDue(r, rents, today); r._left = leaseLeft(r, today); r._st = r._due.some(d => d.late) ? 'late' : leaseEnded(r, today) ? 'ended' : r._left <= 6 ? 'ending' : 'active' })
  },
  groups: { key: '_st', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => [...(r._due.length && isFinanceRole() ? [{ label: `💵 รับค่าเช่า ${formatCurrency(r._due[0].amount)}`, run: () => navigate(`/finance/cashier?pay=rent:${r.id}_${r._due[0].month}`) }] : []), ...(r.endDate ? [{ label: '🔄 ต่อสัญญา', run: () => openRecord(RENEW, r, { reload }) }] : [])],
  kpis: rows => { const on = rows.filter(r => r._st !== 'ended'), late = rows.flatMap(r => r._due.filter(d => d.late)).reduce((a, d) => a + d.amount, 0); return [['สัญญาที่ยังเช่าอยู่', on.length + ' สัญญา', 'primary'], ['รถที่ให้เช่า', on.reduce((a, r) => a + (Number(r.qty) || 0), 0) + ' คัน', 'primary'], ['ค่าเช่าต่อเดือน', formatCurrency(on.reduce((a, r) => a + monthlyRent(r), 0)), 'success'], ['ค่าเช่าที่ค้าง', formatCurrency(late), late ? 'danger' : 'success']] },
  card: r => ({ title: r.company || '-', badge: ST[r._st], lines: [`${escHtml(r.model || '')} ${r.qty} คัน · <b>${formatCurrency(monthlyRent(r))}</b> ต่อเดือน`, `${dmy(r.startDate)} ถึง ${dmy(r.endDate)}${r._st === 'ended' ? '' : ` · เหลือ ${r._left} เดือน`}`, r._due.length ? `รอเก็บค่าเช่า ${r._due.length} เดือน <b style="color:var(--${r._due.some(d => d.late) ? 'danger' : 'warning'})">${formatCurrency(r._due.reduce((a, d) => a + d.amount, 0))}</b>` : '', [show(r.contact), show(r.phone)].filter(Boolean).join(' · '), show(r.note)] }),
})
