/**
 * สินทรัพย์ของร้านและค่าเสื่อม
 * Route: /finance/assets
 */
import { recordBook } from '../../utils/recordBook.js'
import { bookValue, depreciationOf } from '../../utils/bookValue.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const CATS = { vehicle: 'ยานพาหนะ', equipment: 'เครื่องมือ', it: 'คอมพิวเตอร์และไอที', furniture: 'เฟอร์นิเจอร์', building: 'อาคารและสถานที่', charger: 'ที่ชาร์จรถ' }
const COND = { good: 'ดี', fair: 'พอใช้', poor: 'ต้องซ่อม' }
const TONE = { good: 'success', fair: 'warning', poor: 'danger' }
const cost = r => Number(r.cost) || 0

export default container => {
  const today = todayBangkok(), bv = r => bookValue(r, today)
  return recordBook(container, {
    title: 'สินทรัพย์ของร้าน', sub: 'ราคาทุน ค่าเสื่อม และมูลค่าตอนนี้', icon: '🏢', addText: 'เพิ่มสินทรัพย์', col: 'assets', sort: ['purchaseDate', 'desc'], scoped: true, empty: 'ยังไม่มีสินทรัพย์',
    fields: [
      { key: 'name', label: 'ชื่อสินทรัพย์', required: true, wide: true }, { key: 'cat', label: 'ประเภท', type: 'select', options: CATS, required: true },
      { key: 'cost', label: 'ราคาทุน (บาท)', type: 'number', required: true }, { key: 'purchaseDate', label: 'วันที่ซื้อ', type: 'date', required: true },
      { key: 'usefulLife', label: 'อายุใช้งาน (ปี)', type: 'number', required: true }, { key: 'depMethod', label: 'วิธีคิดค่าเสื่อม', type: 'select', options: { sl: 'เท่ากันทุกปี', db: 'ปีแรก ๆ มากกว่า' }, required: true },
      { key: 'location', label: 'อยู่ที่ไหน' }, { key: 'condition', label: 'สภาพ', type: 'select', options: COND, required: true }, { key: 'lastMaint', label: 'ซ่อมบำรุงล่าสุด', type: 'date' },
    ],
    defaults: () => ({ cat: 'equipment', depMethod: 'sl', condition: 'good', purchaseDate: today }), extra: { status: 'active' }, groups: { key: 'cat', labels: CATS },
    kpis: rows => { const c = rows.reduce((a, r) => a + cost(r), 0), v = rows.reduce((a, r) => a + bv(r), 0); return [['ทั้งหมด', rows.length + ' รายการ', 'primary'], ['ราคาทุนรวม', formatCurrency(c), 'primary'], ['มูลค่าตอนนี้', formatCurrency(v), 'success'], ['ค่าเสื่อมสะสม', formatCurrency(c - v), 'warning'], ['ค่าเสื่อมเดือนนี้', formatCurrency(depreciationOf(rows, today.slice(0, 7)).reduce((a, x) => a + x.amt, 0)), 'warning']] },
    card: r => ({ title: r.name || '-', badge: [COND[r.condition] || r.condition || '-', TONE[r.condition] || 'secondary'], lines: [[CATS[r.cat] || r.cat, r.location, r.purchaseDate && `ซื้อ ${formatDate(r.purchaseDate)}`].filter(Boolean).map(escHtml).join(' · '), `ทุน ${formatCurrency(cost(r))} ตอนนี้ <b style="color:var(--text)">${formatCurrency(bv(r))}</b>`] }),
    excel: r => ({ ชื่อ: r.name, ประเภท: CATS[r.cat] || r.cat, สถานที่: r.location, วันที่ซื้อ: formatDate(r.purchaseDate), ราคาทุน: cost(r), มูลค่าตอนนี้: bv(r), ค่าเสื่อมสะสม: cost(r) - bv(r) }),
  })
}
