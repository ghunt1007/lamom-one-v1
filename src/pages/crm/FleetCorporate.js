/**
 * ดีลลูกค้าองค์กร
 * Route: /crm/fleet
 */
import { recordBook } from '../../utils/recordBook.js'
import { navigate } from '../../core/router.js'
import { CORP_PREFILL_KEY, corpPrefill } from '../../utils/corpQuote.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { getSalesStaff } from '../../data/masterData.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { fleetValue } from '../../utils/fleetDeal.js'

const ST = { prospect: ['เริ่มคุย', 'secondary'], proposal: ['ส่งใบเสนอราคาแล้ว', 'primary'], negotiation: ['กำลังต่อรอง', 'warning'], won: ['ปิดได้', 'success'], lost: ['ไม่ได้งาน', 'danger'] }
const label = Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]]))
const open = d => !['won', 'lost'].includes(d.status), sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0), units = d => Number(d.units) || 0

export default container => recordBook(container, {
  title: 'ดีลลูกค้าองค์กร', sub: 'บริษัทและหน่วยงานที่ซื้อหลายคัน', icon: '🏢', addText: 'เพิ่มดีล', col: 'fleet_deals', sort: ['delivery', 'asc'], empty: 'ยังไม่มีดีลองค์กร',
  fields: [
    { key: 'company', label: 'บริษัทหรือหน่วยงาน', required: true, wide: true, suggest: [] }, { key: 'contact', label: 'ผู้ติดต่อ' }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' },
    { key: 'model', label: 'รุ่นรถ', required: true, suggest: [] }, { key: 'units', label: 'จำนวน (คัน)', type: 'number', required: true }, { key: 'unitPrice', label: 'ราคาต่อคัน (บาท)', type: 'number' }, { key: 'discount', label: 'ส่วนลด (%)', type: 'number' },
    { key: 'status', label: 'ถึงขั้นไหน', type: 'select', options: label, required: true }, { key: 'delivery', label: 'กำหนดส่งมอบ', type: 'date' }, { key: 'sales', label: 'เซลส์ผู้ดูแล', suggest: getSalesStaff() }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ status: 'prospect', sales: myName() }),
  check: r => r.discount > 100 ? 'ส่วนลดเกิน 100%' : '',
  toSave: r => ({ ...r, unitPrice: r.unitPrice || 0, discount: r.discount || 0 }),
  groups: { key: 'status', labels: label },
  actions: d => [{ label: '🧾 ทำใบเสนอราคา', run: () => { try { sessionStorage.setItem(CORP_PREFILL_KEY, JSON.stringify(corpPrefill(d))) } catch { /* เปิดฟอร์มเปล่า */ } navigate('/b2b/quotes?new=1') } }],
  kpis: rows => [['กำลังคุย', rows.filter(open).length + ' ดีล', 'primary'], ['มูลค่าที่กำลังคุย', formatCurrency(sum(rows.filter(open), fleetValue)), 'warning'], ['ปิดได้', sum(rows.filter(d => d.status === 'won'), units) + ' คัน', 'success'], ['มูลค่าที่ปิดได้', formatCurrency(sum(rows.filter(d => d.status === 'won'), fleetValue)), 'success']],
  card: d => ({ title: d.company || '-', badge: ST[d.status] || ['-', 'secondary'], lines: [`${escHtml(d.model || '-')} <b style="color:var(--text)">${units(d)} คัน</b>${fleetValue(d) ? ` · ${formatCurrency(fleetValue(d))}` : ''}${Number(d.discount) ? ` (ลด ${d.discount}%)` : ''}`, [d.contact, d.phone].filter(Boolean).map(escHtml).join(' · '),
    [d.sales && `เซลส์ ${escHtml(d.sales)}`, d.delivery && `<span style="color:var(--${open(d) && d.delivery < todayBangkok() ? 'danger' : 'text-muted'})">ส่งมอบ ${formatDate(d.delivery)}</span>`].filter(Boolean).join(' · '), escHtml(d.notes || '')] }),
})
