/**
 * สินทรัพย์ของร้านและค่าเสื่อม
 * Route: /finance/assets
 */
import { recordBook } from '../../utils/recordBook.js'
import { bookValue, depreciationOf, disposeGain, isGone, taxNote } from '../../utils/bookValue.js'
import { openRecord } from '../../utils/recordForm.js'
import { createDoc, updateDocData } from '../../core/db.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { okToSpend } from '../../utils/moneyGuard.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { addDaysBangkok, formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const CATS = { car: 'รถยนต์นั่งไม่เกิน 10 ที่นั่ง', vehicle: 'ยานพาหนะอื่น', equipment: 'เครื่องมือ', it: 'คอมพิวเตอร์และไอที', furniture: 'เฟอร์นิเจอร์', building: 'อาคารและสถานที่', charger: 'ที่ชาร์จรถ' }
const COND = { good: 'ดี', fair: 'พอใช้', poor: 'ต้องซ่อม' }
const TONE = { good: 'success', fair: 'warning', poor: 'danger' }
const HOW = { sold: 'ขาย', scrap: 'ทิ้งหรือทำลาย', lost: 'สูญหาย' }
const cost = r => Number(r.cost) || 0
const gainText = r => { const g = disposeGain(r); return g === 0 ? 'เท่าทุนคงเหลือ' : `${g > 0 ? 'กำไร' : 'ขาดทุน'} ${formatCurrency(Math.abs(g))}` }

// (v1.0.3350) ขาย ทิ้ง หรือหาย: หยุดคิดค่าเสื่อมวันนั้น แล้วบอกกำไรขาดทุน · แถวยังอยู่ในทะเบียน
const OUT = {
  icon: '📤', editText: 'ขายหรือเลิกใช้สินทรัพย์', col: 'assets', step: true, nameOf: r => r.name,
  fields: [
    { key: 'disposeHow', label: 'ทำอะไรกับชิ้นนี้', type: 'select', options: HOW, required: true }, { key: 'disposeDate', label: 'วันที่', type: 'date', required: true },
    { key: 'disposePrice', label: 'ขายได้กี่บาท (ก่อนภาษี)', type: 'number' }, { key: 'disposeNote', label: 'หมายเหตุ เช่น ผู้ซื้อ เลขใบกำกับ', type: 'textarea' },
  ],
  formValue: r => ({ disposeHow: r.disposeHow || 'sold', disposeDate: r.disposeDate || todayBangkok(), disposePrice: r.disposePrice, disposeNote: r.disposeNote }),
  check: (row, r) => row.disposeDate > todayBangkok() ? 'วันที่ต้องไม่เกินวันนี้' : r.purchaseDate && row.disposeDate < r.purchaseDate ? 'วันที่ต้องไม่ก่อนวันที่ซื้อ' : row.disposeHow === 'sold' && !(row.disposePrice > 0) ? 'ใส่ราคาที่ขายได้' : '',
  ask: (row, r) => confirmDialog({ title: 'ตรวจก่อนบันทึก', message: `${escHtml(r.name)}<br>มูลค่าคงเหลือวันนั้น ${formatCurrency(bookValue(r, row.disposeDate))}<br><b>${gainText({ ...r, ...row, disposePrice: row.disposeHow === 'sold' ? row.disposePrice : 0 })}</b>`, confirmText: 'บันทึก' }),
  toSave: row => ({ ...row, disposePrice: row.disposeHow === 'sold' ? row.disposePrice : 0, status: 'disposed' }),
  // (v1.0.3396) ขายได้เงินแล้ว ลงเงินเข้าให้ต่อเลย · กำไรนับแค่ส่วนที่เกินมูลค่าคงเหลือ
  after: async (r, d) => {
    if (d.disposeHow !== 'sold' || !(d.disposePrice > 0) || r?.disposeDate) return
    if (!await confirmDialog({ title: '💰 ได้รับเงินแล้วใช่ไหม', message: `${escHtml(r?.name || '')} <b>${formatCurrency(d.disposePrice)}</b><br>ถ้าลงรับเงินที่จุดรับเงินไว้แล้ว ให้กดไม่ต้อง`, confirmText: 'ลงเงินเข้า', cancelText: 'ไม่ต้อง' })) return
    try { await createDoc('cash_flow', { type: 'income', cat: 'asset_sale', date: d.disposeDate, desc: `ขาย ${r?.name || 'สินทรัพย์'}`, amount: d.disposePrice, companyId: r?.companyId || myEffectiveCompanyId() }) } catch { showToast('⚠️ บันทึกการขายแล้ว แต่ลงเงินเข้าไม่สำเร็จ', 'warning') }
  },
}

export default container => {
  const today = todayBangkok(), bv = r => isGone(r) ? 0 : bookValue(r, today)
  return recordBook(container, {
    title: 'สินทรัพย์ของร้าน', sub: 'ราคาทุน ค่าเสื่อม ใครถืออยู่ และขายไปได้เท่าไร', icon: '🏢', addText: 'เพิ่มสินทรัพย์', col: 'assets', sort: ['purchaseDate', 'desc'], scoped: true, empty: 'ยังไม่มีสินทรัพย์',
    fields: [
      { key: 'name', label: 'ชื่อสินทรัพย์', required: true, wide: true }, { key: 'cat', label: 'ประเภท', type: 'select', options: CATS, required: true },
      { key: 'cost', label: 'ราคาทุน (บาท)', type: 'number', required: true }, { key: 'purchaseDate', label: 'วันที่ซื้อ', type: 'date', required: true },
      { key: 'usefulLife', label: 'อายุใช้งาน (ปี)', type: 'number', required: true }, { key: 'depMethod', label: 'วิธีคิดค่าเสื่อม', type: 'select', options: { sl: 'เท่ากันทุกปี', db: 'ปีแรก ๆ มากกว่า' }, required: true },
      { key: 'expensed', label: 'เคยลงเป็นค่าใช้จ่ายเต็มจำนวนแล้วไหม', type: 'select', options: { no: 'ยัง ให้คิดค่าเสื่อมเข้ากำไร', yes: 'ลงแล้ว ไม่ต้องคิดซ้ำ' } }, { key: 'holder', label: 'คนที่ถืออยู่ (ชื่อพนักงาน)' }, { key: 'location', label: 'อยู่ที่ไหน' }, { key: 'serial', label: 'เลขเครื่องหรือทะเบียน' },
      { key: 'warrantyUntil', label: 'รับประกันถึง', type: 'date' }, { key: 'condition', label: 'สภาพ', type: 'select', options: COND, required: true }, { key: 'lastMaint', label: 'ซ่อมบำรุงล่าสุด', type: 'date' },
    ],
    // (v1.0.3394) ซื้อของชิ้นใหญ่: เงินออกทันที แต่กำไรลดทีละเดือนตามค่าเสื่อม จึงลงคนละหมวดกับรายจ่ายทั่วไป
    after: async (r, d) => {
      if (r || !(d.cost > 0) || d.purchaseDate > today || d.purchaseDate < addDaysBangkok(-60)) return
      if (!await confirmDialog({ title: '💸 ลงเงินที่จ่ายซื้อด้วยไหม', message: `${escHtml(d.name)} <b>${formatCurrency(d.cost)}</b><br>ถ้าเคยลงบิลหรือใบเบิกของชิ้นนี้ไว้แล้ว ให้กดไม่ต้อง จะได้ไม่นับซ้ำ`, confirmText: 'ลงให้เลย', cancelText: 'ไม่ต้อง' })) return
      if (!await okToSpend({ id: '', col: 'cash_flow', date: d.purchaseDate, who: '', text: d.name, amt: d.cost, cat: '' })) return
      try { await createDoc('cash_flow', { type: 'expense', cat: 'asset', date: d.purchaseDate, desc: `ซื้อ ${d.name}`, amount: d.cost, companyId: myEffectiveCompanyId() }) } catch { showToast('⚠️ เพิ่มสินทรัพย์แล้ว แต่ลงเงินออกไม่สำเร็จ', 'warning') }
    },
    defaults: () => ({ cat: 'equipment', depMethod: 'sl', condition: 'good', purchaseDate: today, usefulLife: 5 }), extra: { status: 'active' }, groups: { key: 'cat', labels: CATS },
    detail: r => { const t = taxNote(r); return (isGone(r) ? `<div style="font-size:0.85rem;margin-bottom:12px">${HOW[r.disposeHow] || 'เลิกใช้'}เมื่อ ${formatDate(r.disposeDate)}${r.disposePrice ? ` ได้ ${formatCurrency(r.disposePrice)}` : ''} <b>${gainText(r)}</b>${r.disposeNote ? `<br>${escHtml(r.disposeNote)}` : ''}</div>` : '') + (t ? `<div style="font-size:0.8rem;color:var(--warning);margin-bottom:12px">⚠️ ${t}</div>` : '') },
    actions: (r, reload) => isGone(r) ? [{ label: '↩️ ยกเลิกการขายหรือเลิกใช้', run: async () => { try { await updateDocData('assets', r.id, { disposeDate: '', disposeHow: '', disposePrice: null, status: 'active' }); showToast('กลับมาอยู่ในทะเบียนแล้ว', 'success'); await reload() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } } }] : [{ label: '📤 ขายหรือเลิกใช้', run: () => openRecord(OUT, r, { reload }) }],
    kpis: all => { const rows = all.filter(r => !isGone(r)), c = rows.reduce((a, r) => a + cost(r), 0), v = rows.reduce((a, r) => a + bv(r), 0); return [['ใช้อยู่', rows.length + ' รายการ', 'primary'], ['ราคาทุนรวม', formatCurrency(c), 'primary'], ['มูลค่าตอนนี้', formatCurrency(v), 'success'], ['ค่าเสื่อมสะสม', formatCurrency(c - v), 'warning'], ['ค่าเสื่อมเดือนนี้', formatCurrency(depreciationOf(all, today.slice(0, 7)).reduce((a, x) => a + x.amt, 0)), 'warning']] },
    card: r => ({ title: r.name || '-', badge: isGone(r) ? [HOW[r.disposeHow] || 'เลิกใช้', 'secondary'] : [COND[r.condition] || r.condition || '-', TONE[r.condition] || 'secondary'], lines: [
      [CATS[r.cat] || r.cat, r.location, r.serial, r.purchaseDate && `ซื้อ ${formatDate(r.purchaseDate)}`].filter(Boolean).map(escHtml).join(' · '),
      isGone(r) ? `${formatDate(r.disposeDate)} ${gainText(r)}` : `ทุน ${formatCurrency(cost(r))} ตอนนี้ <b style="color:var(--text)">${formatCurrency(bv(r))}</b>`,
      !isGone(r) && r.holder && `👤 ${escHtml(r.holder)}`, !isGone(r) && r.warrantyUntil && `🛡 รับประกันถึง ${formatDate(r.warrantyUntil)}${r.warrantyUntil < today ? ' หมดแล้ว' : ''}`,
    ] }),
    excel: r => ({ ชื่อ: r.name, ประเภท: CATS[r.cat] || r.cat, เลขเครื่อง: r.serial || '', คนที่ถือ: r.holder || '', สถานที่: r.location, วันที่ซื้อ: formatDate(r.purchaseDate), ราคาทุน: cost(r), มูลค่าตอนนี้: bv(r), ค่าเสื่อมสะสม: isGone(r) ? '' : cost(r) - bv(r), ขายหรือเลิกใช้: isGone(r) ? formatDate(r.disposeDate) : '', ขายได้: r.disposePrice || '', กำไรขาดทุน: isGone(r) ? disposeGain(r) : '' }),
  })
}
