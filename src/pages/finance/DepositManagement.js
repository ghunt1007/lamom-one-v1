/**
 * เงินจองและมัดจำ
 * Route: /finance/deposit
 * (v1.0.3294) แสดงเงินจองจากใบจองทุกใบให้เอง + มัดจำอื่นที่ไม่มีใบจอง (แก้และลบได้ เก็บเหตุผลที่คืนเงิน)
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { mineRows } from '../../utils/sellerView.js'
import { bookingDeposits, sumState } from '../../utils/depositRows.js'
import { escHtml } from '../../utils/escape.js'

const ST = { held: ['ถืออยู่', 'primary'], refund: ['รอคืนเงิน', 'danger'], applied: ['ตัดเข้าค่ารถแล้ว', 'success'], refunded: ['คืนแล้ว', 'secondary'] }
const LABEL = Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]]))
const go = path => import('../../core/router.js').then(m => m.navigate(path))

const refund = (d, reload) => openRecord({
  icon: '↩️', editText: `คืนมัดจำ ${formatCurrency(d.amount)}`, col: 'deposits', step: true,
  fields: [{ key: 'refundDate', label: 'วันที่คืนเงิน', type: 'date', required: true }, { key: 'refundReason', label: 'เหตุผล', type: 'textarea', required: true }],
  formValue: () => ({ refundDate: todayBangkok() }), toSave: row => ({ ...row, status: 'refunded' }),
}, d, { reload })

async function load() {
  const [bk, own] = await Promise.all([mineRows(listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000), 'salesName').catch(() => []), listLive('deposits', companyScopeFilters(), 'date', 'desc', 1000).catch(() => [])])
  return [...bookingDeposits(bk), ...own.map(d => ({ ...d, state: d.status || 'held', booking: d.booking === '-' ? '' : d.booking }))].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
}

export default function DepositManagementPage(container) {
  return recordBook(container, {
    title: 'เงินจองและมัดจำ', sub: 'เงินจองมาจากใบจองให้เอง เพิ่มเฉพาะมัดจำที่ไม่มีใบจอง', icon: '💵', addText: 'รับมัดจำอื่น', col: 'deposits', scoped: true, load, empty: 'ยังไม่มีเงินจองหรือมัดจำ',
    fields: [
      { key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'model', label: 'มัดจำค่าอะไร', required: true, suggest: [] }, { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true },
      { key: 'method', label: 'ช่องทาง', type: 'select', options: { โอน: 'โอน', เงินสด: 'เงินสด', บัตรเครดิต: 'บัตรเครดิต' }, required: true }, { key: 'date', label: 'วันที่รับ', type: 'date', required: true },
    ],
    defaults: () => ({ date: todayBangkok(), method: 'โอน' }), extra: { status: 'held' },
    tap: r => r.bookingId ? (go(r.state === 'refund' ? '/finance/refund' : `/crm/bookings?id=${r.bookingId}`), true) : false,
    groups: { key: 'state', labels: LABEL },
    kpis: rows => {
      const bk = rows.filter(r => r.bookingId), own = rows.filter(r => !r.bookingId && r.state === 'held')
      return [['เงินจองที่ร้านถืออยู่', formatCurrency(sumState(bk, 'held', 'refund')), 'primary'], ['ในนั้นรอคืนลูกค้า', formatCurrency(sumState(bk, 'refund')), sumState(bk, 'refund') ? 'danger' : 'success'], ['มัดจำนอกใบจอง', formatCurrency(sumState(own, 'held')), 'warning'], ['ใบจองที่มีเงินจอง', bk.filter(r => r.state === 'held').length + ' ใบ', 'success']]
    },
    card: d => ({ title: d.customer || '-', badge: ST[d.state] || ['-', 'secondary'], lines: [`<b style="color:var(--text);font-size:1rem">${formatCurrency(d.amount)}</b>`, [d.model, d.booking && `ใบจอง ${d.booking}`].filter(Boolean).map(escHtml).join(' · '), [d.date && `รับ ${formatDate(d.date)}`, d.method, d.sales].filter(Boolean).map(escHtml).join(' · '), d.refundReason && `คืนเพราะ ${escHtml(d.refundReason)}`] }),
    excel: d => ({ ลูกค้า: d.customer, รถหรือรายการ: d.model, ใบจอง: d.booking || '', จำนวนเงิน: d.amount, วันที่รับ: d.date, สถานะ: LABEL[d.state] || '', เซลส์: d.sales || '' }),
    keep: d => d.state === 'held' ? '' : 'ปิดรายการแล้ว ลบไม่ได้',
    actions: (d, reload) => d.state === 'held' ? [setTo('deposits', d, '✅ ตัดเข้าค่าใช้จ่ายแล้ว', { status: 'applied' }, reload), { label: '↩️ คืนเงิน', run: () => refund(d, reload) }] : [setTo('deposits', d, 'กลับเป็นถืออยู่', { status: 'held' }, reload)],
  })
}
