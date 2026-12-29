/**
 * คืนอะไหล่ให้ผู้ขาย
 * Route: /service/parts-rma
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { matchPart } from '../../utils/partsFlow.js'
import { listLive, updateDocData, incrementField } from '../../core/db.js'
import { showToast } from '../../core/store.js'
import { todayBangkok, daysFromToday, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { partsBill } from '../../utils/payables.js'
import { returnCredit } from '../../utils/vendorCredit.js'
import { myName } from '../../utils/myName.js'

const COL = 'parts_rma', REASONS = ['ชิ้นส่วนชำรุด', 'ผิดรุ่น', 'แตกระหว่างขนส่ง', 'ของไม่ครบ', 'สั่งเกิน']
const ST = { pending: ['รออนุมัติ', 'warning'], approved: ['รอส่งคืน', 'primary'], shipped: ['รอผู้ขายคืนเงินหรือเปลี่ยน', 'warning'], settled: ['จบแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'] }
let stock = []
const partOf = r => matchPart({ partId: r.partId, partNo: r.partNo, name: r.partName }, stock)
const SETTLE = {
  icon: '✅', editText: 'ผู้ขายจัดการให้แล้ว', col: COL, step: true, nameOf: r => r.partName,
  fields: [{ key: 'settledAs', label: 'ได้อะไรกลับมา', type: 'select', required: true, options: { credit: 'คืนเงินหรือหักจากบิลหน้า', replace: 'เปลี่ยนของใหม่ให้' } }, { key: 'settledAmount', label: 'ยอดที่ได้คืน (บาท)', type: 'number' }, { key: 'settledDate', label: 'วันที่', type: 'date', required: true }, { key: 'settledNo', label: 'เลขที่ใบลดหนี้ ถ้ามี' }],
  formValue: r => ({ settledAs: r.settledAs || 'credit', settledAmount: r.settledAmount ?? r.cost, settledDate: r.settledDate || todayBangkok(), settledNo: r.settledNo || '' }), toSave: row => ({ ...row, settledAmount: row.settledAs === 'credit' ? row.settledAmount || 0 : 0, status: 'settled' }),
  // (v1.0.3394) เงินที่ได้คืนกลายเป็นใบลดหนี้ หักให้ตอนจ่ายบิลผู้ขายรายนี้ เดิมต้องจำไปหักเอง
  after: async (r, d) => {
    try {
      const orders = (await listLive('parts_orders', [], 'createdDate', 'desc', 1000)).map(partsBill), { writes, note } = returnCredit({ ...r, ...d }, orders, myName())
      for (const w of writes) await updateDocData('parts_orders', w.po.id, { credits: w.credits })
      if (note) showToast(`ℹ️ ${note}`, 'info', 8000)
      else if (d.settledAs === 'credit' && writes.length) showToast(`➖ จะหัก ${formatCurrency(d.settledAmount)} ตอนจ่ายบิล ${d.supplier || r.supplier}`, 'success', 6000)
    } catch { showToast('⚠️ บันทึกผลแล้ว แต่ลงใบลดหนี้ไม่สำเร็จ ลงเองที่ใบสั่งอะไหล่', 'warning', 8000) }
  },
}
// ส่งคืนแล้วหักออกจากคลังครั้งเดียว (stockCut กันกดซ้ำแล้วหักสองรอบ)
const ship = (r, part, reload) => ({ label: part ? `📦 ส่งคืนแล้ว หักคลัง ${r.qty} ชิ้น` : '📦 ส่งคืนแล้ว', run: async () => {
  try {
    await updateDocData(COL, r.id, { status: 'shipped', shippedDate: todayBangkok(), ...(part ? { stockCut: true, partId: part.id } : {}) })
    if (part && !r.stockCut) await incrementField('parts', part.id, 'qty', -(Number(r.qty) || 0)).catch(() => showToast('บันทึกแล้ว แต่หักคลังไม่สำเร็จ แก้จำนวนที่หน้าคลังอะไหล่', 'warning'))
    showToast('✅ บันทึกแล้ว', 'success'); await reload?.()
  } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
} })
export default container => recordBook(container, {
  title: 'คืนอะไหล่ให้ผู้ขาย', sub: 'ของชำรุดหรือผิดรุ่น ตามจนได้เงินคืนหรือของใหม่', icon: '↩️', addText: 'คืนอะไหล่', col: COL, sort: ['date', 'desc'], empty: 'ยังไม่มีรายการคืน',
  fields: [
    { key: 'partName', label: 'อะไหล่', required: true, suggest: [] }, { key: 'partNo', label: 'รหัสอะไหล่' }, { key: 'qty', label: 'จำนวน', type: 'number', required: true }, { key: 'cost', label: 'มูลค่ารวม (บาท)', type: 'number', required: true },
    { key: 'supplier', label: 'ผู้ขาย', required: true, suggest: [] }, { key: 'reason', label: 'เหตุผล', suggest: REASONS }, { key: 'date', label: 'วันที่', type: 'date', required: true }, { key: 'refNo', label: 'เลขอ้างอิงจากผู้ขาย' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  async prepare(rows) {
    stock = await listLive('parts', [], 'name', 'asc', 3000).catch(() => [])
    this.fields[0].suggest = stock.map(p => p.name).filter(Boolean).slice(0, 500)
    rows.forEach(r => { r._wait = r.status === 'shipped' && r.shippedDate ? -daysFromToday(r.shippedDate) : 0 })
  },
  defaults: () => ({ qty: 1, date: todayBangkok() }), toSave: (row, r) => ({ ...row, partNo: row.partNo || partOf(row)?.sku || '', ...(r ? {} : { unit: 'ชิ้น', status: 'pending' }) }), nameOf: r => r.partName,
  keep: r => r.stockCut ? 'หักออกจากคลังแล้วจึงลบไม่ได้' : '',
  groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  actions: (r, reload) => {
    const part = r.stockCut ? null : partOf(r)
    if (r.status === 'pending') return [setTo(COL, r, '✅ อนุมัติ', { status: 'approved' }, reload), setTo(COL, r, '✖️ ไม่อนุมัติ', { status: 'rejected' }, reload)]
    if (r.status === 'approved') return [ship(r, part, reload), ...(part ? [{ ...ship(r, null, reload), label: '📦 ส่งคืนแล้ว (ของไม่ได้อยู่ในคลัง)' }] : [])]
    if (r.status === 'shipped' || r.status === 'settled') return [{ label: r.status === 'settled' ? '✏️ แก้ผล' : '✅ ผู้ขายจัดการให้แล้ว', run: () => openRecord(SETTLE, r, { reload }) }]
    return [setTo(COL, r, '↩️ ส่งขออนุมัติใหม่', { status: 'pending' }, reload)]
  },
  kpis: rows => { const s = k => rows.filter(r => r.status === k), sum = a => formatCurrency(a.reduce((t, r) => t + (Number(r.cost) || 0), 0)); return [['รออนุมัติ', s('pending').length + ' รายการ', 'warning'], ['รอส่งคืน', s('approved').length + ' รายการ', 'primary'], ['รอผู้ขายคืนเงิน', sum(s('shipped')), s('shipped').length ? 'warning' : 'success'], ['ได้เงินคืนแล้ว', formatCurrency(rows.reduce((a, r) => a + (Number(r.settledAmount) || 0), 0)), 'success']] },
  card: r => ({ title: r.partName || '-', badge: ST[r.status] || ['-', 'secondary'], lines: [`${r.qty} ชิ้น · <b>${formatCurrency(r.cost)}</b>${r.partNo ? ` · ${escHtml(r.partNo)}` : ''}`, [r.supplier, r.reason].filter(Boolean).map(escHtml).join(' · '), r.status === 'shipped' && r.shippedDate ? `ส่งคืน ${dmy(r.shippedDate)} · รอมา ${r._wait} วัน` : dmy(r.date), r.status === 'settled' ? (r.settledAs === 'replace' ? 'ได้ของใหม่แล้ว' : `ได้คืน ${formatCurrency(r.settledAmount)}`) : ''] }),
})
