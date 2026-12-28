/**
 * ค่าแนะนำพาร์ทเนอร์และนายหน้า
 * Route: /b2b/partner-commission
 */
import { recordBook } from '../../utils/recordBook.js'
import { setTo } from '../../utils/recordForm.js'
import { partnerPay } from '../../utils/opex.js'
import { todayBangkok, isMonthBangkok, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'partner_commissions'
const TYPES = { broker: ['🤵 นายหน้าอิสระ', 1.5], dealer: ['🏪 ดีลเลอร์พันธมิตร', 1], finance: ['🏦 ไฟแนนซ์แนะนำ', 0.5], corporate: ['🏢 องค์กรแนะนำ', 0.8] }
const ST = { pending: ['รอตรวจสอบ', 'warning'], approved: ['รอจ่าย', 'primary'], paid: ['จ่ายแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'] }
const sum = (rows, k) => rows.filter(r => r.status === k).reduce((a, r) => a + partnerPay(r), 0)

const fromPage = () => new URLSearchParams(location.search)
export default container => recordBook(container, {
  title: 'ค่าแนะนำพาร์ทเนอร์', sub: 'จ่ายแล้วนับเป็นค่าใช้จ่ายในหน้ากำไรขาดทุนให้เอง', icon: '🤝', addText: 'บันทึกค่าแนะนำ', col: COL, sort: ['date', 'desc'], scoped: true, empty: 'ยังไม่มีค่าแนะนำ',
  fields: [
    { key: 'partner', label: 'พาร์ทเนอร์', required: true }, { key: 'type', label: 'ประเภท', type: 'select', required: true, options: Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, `${v[0]} (${v[1]}%)`])) }, { key: 'deal', label: 'ลูกค้าหรือรถที่แนะนำ' },
    { key: 'dealValue', label: 'มูลค่าดีล (บาท)', type: 'number', required: true }, { key: 'rate', label: 'อัตรา (%) เว้นว่าง = ตามประเภท', type: 'number' }, { key: 'date', label: 'วันที่', type: 'date', required: true },
  ],
  openNew: () => !!fromPage().get('partner'),
  defaults: () => { const q = fromPage(); return { type: 'broker', date: todayBangkok(), partner: q.get('partner') || '', rate: q.get('rate') ?? '' } }, check: r => r.rate > 100 ? 'อัตราเกิน 100%' : '', toSave: (row, r) => ({ ...row, rate: row.rate ?? TYPES[row.type]?.[1] ?? 0, ...(r ? {} : { status: 'pending' }) }), nameOf: r => `ค่าแนะนำของ ${r.partner}`,
  groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  keep: r => r.status === 'paid' ? 'จ่ายแล้วจึงลบไม่ได้ ถ้ากดผิดให้กด "ยังไม่ได้จ่าย" ก่อน' : '',
  actions: (r, reload) => r.status === 'pending' ? [setTo(COL, r, '✅ อนุมัติ', { status: 'approved' }, reload), setTo(COL, r, '✖️ ไม่อนุมัติ', { status: 'rejected' }, reload)]
    : r.status === 'approved' ? [setTo(COL, r, `💸 โอนให้แล้ว ${formatCurrency(partnerPay(r))}`, () => ({ status: 'paid', paidAt: todayBangkok() }), reload, '✅ บันทึกว่าจ่ายแล้ว')] : [setTo(COL, r, r.status === 'paid' ? '↩️ ยังไม่ได้จ่าย' : '↩️ ตรวจสอบใหม่', { status: r.status === 'paid' ? 'approved' : 'pending', paidAt: '' }, reload)],
  kpis: rows => [['รอตรวจสอบ', formatCurrency(sum(rows, 'pending')), 'warning'], ['รอจ่าย', formatCurrency(sum(rows, 'approved')), 'primary'], ['จ่ายเดือนนี้', formatCurrency(sum(rows.filter(r => isMonthBangkok(r.paidAt || r.updatedAt || r.date)), 'paid')), 'success'], ['ทั้งหมด', rows.length + ' รายการ', 'primary']],
  card: r => ({ title: r.partner || '-', badge: ST[r.status] || ['-', 'secondary'], lines: [`<b style="color:var(--success)">${formatCurrency(partnerPay(r))}</b> · ${formatCurrency(r.dealValue)} × ${r.rate}%`, [TYPES[r.type]?.[0], r.deal && r.deal !== '—' && escHtml(r.deal)].filter(Boolean).join(' · '), r.status === 'paid' && r.paidAt ? `จ่าย ${dmy(r.paidAt)}` : dmy(r.date)] }),
})
