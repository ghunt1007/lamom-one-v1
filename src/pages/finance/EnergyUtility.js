/**
 * ค่าไฟ ค่าน้ำ ค่าเน็ต
 * Route: /finance/energy
 */
import { recordBook } from '../../utils/recordBook.js'
import { billMonth, billTotal, monthName, change } from '../../utils/utilityBill.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { monthBangkok, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

let all = []
const diff = (ym, k) => { const c = change(all, ym, k); return c ? ` <b style="color:var(--${c > 0 ? 'danger' : 'success'})">${c > 0 ? '+' : ''}${c}%</b>` : '' }
export default container => recordBook(container, {
  title: 'ค่าไฟ น้ำ เน็ต', sub: 'กรอกเดือนละครั้ง · นับเป็นค่าใช้จ่ายในหน้ากำไรขาดทุนให้เอง', icon: '⚡', addText: 'บันทึกบิล', col: 'energy_readings', scoped: true, empty: 'ยังไม่มีบิล',
  async load() { all = (await listLive('energy_readings', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => [])).map(r => ({ ...r, month: billMonth(r) || r.month })).sort((a, b) => String(b.month).localeCompare(String(a.month))); return all },
  fields: [{ key: 'month', label: 'เดือน', type: 'month', required: true }, { key: 'elec', label: 'ค่าไฟ (บาท)', type: 'number' }, { key: 'water', label: 'ค่าน้ำ (บาท)', type: 'number' }, { key: 'net', label: 'ค่าเน็ต (บาท)', type: 'number' }, { key: 'units', label: 'หน่วยไฟที่ใช้', type: 'number' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' }],
  defaults: () => ({ month: monthBangkok(-1) }), nameOf: r => `บิลเดือน ${monthName(r.month)}`,
  check: (row, r) => !/^\d{4}-\d{2}$/.test(row.month) ? 'เลือกเดือน' : !(billTotal(row) > 0) ? 'ใส่ยอดอย่างน้อยหนึ่งช่อง' : all.some(x => x.month === row.month && x.id !== r?.id) ? `เดือน ${monthName(row.month)} บันทึกไว้แล้ว แตะรายการเดิมเพื่อแก้` : '',
  toSave: row => ({ ...row, elec: row.elec || 0, water: row.water || 0, net: row.net || 0 }),
  kpis: rows => { const c = rows[0] || {}, y = monthBangkok().slice(0, 4), yr = rows.filter(r => String(r.month).startsWith(y)); return [[`ค่าไฟ ${c.month ? monthName(c.month) : ''}`, formatCurrency(c.elec || 0), 'warning'], [`รวมทุกบิล ${c.month ? monthName(c.month) : ''}`, formatCurrency(billTotal(c)), 'primary'], ['รวมปีนี้', formatCurrency(yr.reduce((a, r) => a + billTotal(r), 0)), 'primary'], ['เฉลี่ยต่อเดือนปีนี้', yr.length ? formatCurrency(Math.round(yr.reduce((a, r) => a + billTotal(r), 0) / yr.length)) : '-', 'success']] },
  card: r => ({ title: monthName(r.month), badge: [formatCurrency(billTotal(r)), 'primary'], lines: [`⚡ ${formatCurrency(r.elec || 0)}${diff(r.month, 'elec')}${r.units ? ` · ${Number(r.units).toLocaleString('en-US')} หน่วย` : ''}`, `💧 ${formatCurrency(r.water || 0)}${diff(r.month, 'water')} · 📡 ${formatCurrency(r.net || 0)}`, escHtml(r.note || '')] }),
  excel: r => ({ เดือน: monthName(r.month), ค่าไฟ: r.elec || 0, ค่าน้ำ: r.water || 0, ค่าเน็ต: r.net || 0, รวม: billTotal(r), หน่วยไฟ: r.units || '' }),
})
