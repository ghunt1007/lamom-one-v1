/**
 * รถฝากขาย
 * Route: /dms/consignment
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { consignMoney } from '../../utils/consign.js'
import { todayBangkok, daysFromToday, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const COL = 'consignments', ST = { selling: ['กำลังขาย', 'primary'], sold: ['ขายแล้ว', 'success'], returned: ['คืนเจ้าของแล้ว', 'secondary'] }
const days = r => r.start ? Math.max(0, -daysFromToday(r.start, todayBangkok())) : 0, baht = v => formatCurrency(v)
const SOLD = {
  icon: '💰', editText: 'ปิดการขาย', col: COL, step: true, nameOf: r => r.model,
  fields: [{ key: 'soldAt', label: 'ราคาขายจริง (บาท)', type: 'number', required: true }, { key: 'soldDate', label: 'วันที่ขาย', type: 'date', required: true }, { key: 'buyer', label: 'ผู้ซื้อ' }],
  formValue: r => ({ soldAt: r.soldAt || r.ask, soldDate: r.soldDate || todayBangkok(), buyer: r.buyer }), check: (row, r) => r.floor && row.soldAt < r.floor ? `ต่ำกว่าราคาที่เจ้าของยอมขาย ${baht(r.floor)}` : '', toSave: row => ({ ...row, status: 'sold' }),
}
export default container => recordBook(container, {
  title: 'รถฝากขาย', sub: 'รับรถมาขายแทนเจ้าของ และตามจ่ายเงินเจ้าของจนครบ', icon: '🤝', addText: 'รับรถฝากขาย', col: COL, sort: ['start', 'desc'], empty: 'ยังไม่มีรถฝากขาย',
  fields: [
    { key: 'owner', label: 'เจ้าของรถ', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'model', label: 'รุ่นรถ', required: true }, { key: 'plate', label: 'ทะเบียน' }, { key: 'ask', label: 'ราคาตั้งขาย (บาท)', type: 'number', required: true },
    { key: 'floor', label: 'ต่ำสุดที่เจ้าของยอมขาย (บาท)', type: 'number' }, { key: 'commPct', label: 'ค่าคอมที่ตกลงกับเจ้าของ (%)', type: 'number' }, { key: 'start', label: 'วันที่รับฝาก', type: 'date', required: true }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ start: todayBangkok() }), check: r => r.commPct == null ? 'ใส่ค่าคอมที่ตกลงกับเจ้าของ' : r.commPct > 100 ? 'ค่าคอมเกิน 100%' : r.floor > r.ask ? 'ราคาต่ำสุดสูงกว่าราคาตั้งขาย' : '',
  toSave: (row, r) => ({ ...row, floor: row.floor || 0, ...(r ? {} : { status: 'selling' }) }), nameOf: r => `${r.model} ของ ${r.owner}`,
  groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => r.status === 'selling' ? [{ label: '💰 ขายแล้ว', run: () => openRecord(SOLD, r, { reload }) }, setTo(COL, r, '↩️ คืนรถให้เจ้าของ', () => ({ status: 'returned', returnedDate: todayBangkok() }), reload)]
    : r.status === 'sold' ? [{ label: '✏️ แก้การขาย', run: () => openRecord(SOLD, r, { reload }) }, r.ownerPaidDate ? setTo(COL, r, '↩️ ยังไม่ได้จ่ายเจ้าของ', { ownerPaidDate: '' }, reload) : setTo(COL, r, `✅ จ่ายเจ้าของแล้ว ${baht(consignMoney(r).toOwner)}`, () => ({ ownerPaidDate: todayBangkok() }), reload)] : [setTo(COL, r, '🚗 เอากลับมาขาย', { status: 'selling' }, reload)],
  kpis: rows => { const sell = rows.filter(r => r.status === 'selling'), sold = rows.filter(r => r.status === 'sold'), owe = sold.filter(r => !r.ownerPaidDate).reduce((a, r) => a + consignMoney(r).toOwner, 0); return [['กำลังขาย', sell.length + ' คัน', 'primary'], ['ราคาตั้งขายรวม', baht(sell.reduce((a, r) => a + (Number(r.ask) || 0), 0)), 'primary'], ['ค่าคอมที่ร้านได้', baht(sold.reduce((a, r) => a + consignMoney(r).comm, 0)), 'success'], ['ยังไม่ได้บันทึกว่าจ่ายเจ้าของ', baht(owe), owe ? 'warning' : 'success']] },
  card: r => { const m = consignMoney(r); return { title: r.model || '-', badge: r.status === 'selling' && days(r) > 60 ? ['ฝากนานเกิน 60 วัน', 'danger'] : ST[r.status] || ['-', 'secondary'], lines: [[r.plate, r.owner, r.phone].filter(Boolean).map(escHtml).join(' · '), r.status === 'sold' ? `ขาย <b>${baht(r.soldAt)}</b> · ร้านได้ <b style="color:var(--success)">${baht(m.comm)}</b> (${r.commPct}%)` : `ตั้งขาย <b>${baht(r.ask)}</b>${r.floor ? ` · ต่ำสุด ${baht(r.floor)}` : ''} · ค่าคอม ${r.commPct}%`,
    r.status === 'sold' ? (r.ownerPaidDate ? `จ่ายเจ้าของแล้ว ${dmy(r.ownerPaidDate)}` : `ต้องจ่ายเจ้าของ <b style="color:var(--warning)">${baht(m.toOwner)}</b>`) : r.status === 'selling' ? `ฝากมา ${days(r)} วัน` : r.returnedDate && `คืน ${dmy(r.returnedDate)}`, [r.soldDate && `ขายวันที่ ${dmy(r.soldDate)}`, r.buyer && `ผู้ซื้อ ${escHtml(r.buyer)}`].filter(Boolean).join(' · '), escHtml(r.note || '')] } },
})
