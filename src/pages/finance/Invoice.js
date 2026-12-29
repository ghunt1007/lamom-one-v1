/**
 * ใบแจ้งหนี้และเอกสารการเงิน
 * Route: /finance/invoice
 * (v1.0.3285) เดิมทุกใบบันทึกเป็น "ฉบับร่าง" และไม่มีทางเปลี่ยน ยอดรอชำระ/เกินกำหนดจึงเป็น 0 ตลอด
 * ตอนนี้ออกแล้ว = รอชำระทันที · หลายรายการต่อใบ · รับเงินที่จุดรับเงินที่เดียว · ยกเลิกและแก้ร่างได้
 */
import { carBuyer } from '../../utils/taxFigures.js'
import { mineRows } from '../../utils/sellerView.js'
import { formatCurrency, formatDate, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, listAllDocs, createDoc, updateDocData } from '../../core/db.js'
import { isDelivered } from '../../utils/bookingStatus.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { toMoney } from '../../utils/money.js'
import { myName } from '../../utils/myName.js'
import { calcDoc, printFinanceDoc } from '../../utils/financeDocs.js'
import { priceItems } from '../../utils/invoiceTotal.js'
import { invoiceStatus, invoiceLeft } from '../../utils/cashierFlow.js'

const DOC_TYPES = {
  quotation:    { label: 'ใบเสนอราคา', short: 'QT', color: 'primary' },
  invoice:      { label: 'ใบแจ้งหนี้', short: 'INV', color: 'warning' },
  receipt:      { label: 'ใบเสร็จ', short: 'REC', color: 'success' },
  tax_invoice:  { label: 'ใบกำกับภาษี', short: 'TAX', color: 'accent' },
  credit_note:  { label: 'ใบลดหนี้', short: 'CN', color: 'danger' },
}
const DOC_STATUS = {
  draft:     { label: 'ฉบับร่าง', color: 'secondary' },
  sent:      { label: 'รอชำระ', color: 'warning' },
  overdue:   { label: 'เกินกำหนด', color: 'danger' },
  paid:      { label: 'ชำระแล้ว', color: 'success' },
  issued:    { label: 'ออกแล้ว', color: 'primary' },
  cancelled: { label: 'ยกเลิก', color: 'secondary' },
}
const VAT = { add: 'บวก VAT 7%', incl: 'ราคารวม VAT แล้ว', none: 'ไม่มี VAT' }
const PAY_ROLES = ['finance', 'manager', 'owner', 'admin']
const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`

export default async function InvoicePage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  // แก้สถานะเงินได้เฉพาะการเงิน/ผู้จัดการ ตรงกับสิทธิ์ในฐานข้อมูล
  const canPay = PAY_ROLES.includes(getState('role') || getState('user')?.role || 'staff')
  let docs = [], carDocs = [], type = '', status = '', q = ''

  async function load() {
    try {
      const [mine, bookings] = await Promise.all([listLive('invoices', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []), mineRows(listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc'), 'salesName').catch(() => [])])
      docs = mine
      // เฉพาะรถที่ขายจบแล้ว และราคารถรวม VAT อยู่แล้ว จึงถอด VAT ออกจากราคา ไม่บวกซ้ำ
      carDocs = bookings.filter(b => b && !b.deleted && isDelivered(b)).map((b, i) => {
        const day = String(b.cutDate || b.actualDeliveryDate || b.bookingDate || '').slice(0, 10), gross = Number(b.salePrice || b.price) || 0
        const to = carBuyer(b)
        return { id: 'bk-' + b.id, type: 'invoice', no: 'INV-' + (b.bookingNo || `${day.slice(0, 4) || today.slice(0, 4)}-${String(b.id || i + 1).slice(-5).toUpperCase()}`), custName: to.name, custTax: to.renter ? '' : b.custTax || '', renter: to.renter, date: day, dueDate: day,
          items: [{ desc: [b.brand, b.model, b.variant].filter(Boolean).join(' ') || 'รถยนต์', qty: 1, unit: 'คัน', price: gross / 1.07, vat: 7 }], status: 'paid', grossTotal: gross, paidDate: String(b.actualDeliveryDate || b.cutDate || '').slice(0, 10), note: [to.renter && `ผู้เช่าซื้อ ${to.renter}`, b.note].filter(Boolean).join(' · '), _live: true }
      })
    } catch { docs = []; carDocs = [] }
    if (container.__routerGen === myGen) render()
  }
  const all = () => [...docs, ...carDocs]
  const find = id => all().find(d => d.id === id)
  const canCollect = d => canPay && !d._live && ['sent', 'overdue'].includes(invoiceStatus(d, today))
  const goPay = d => navigate(`/finance/cashier?pay=invoice:${encodeURIComponent(d.id)}`)

  function render() {
    const inv = docs.filter(d => d.type === 'invoice'), sum = st => inv.filter(d => invoiceStatus(d, today) === st).reduce((a, d) => a + (st === 'paid' ? calcDoc(d).total : invoiceLeft(d)), 0)
    const s = q.trim().toLowerCase()
    const list = all().filter(d => (!type || (type === 'car' ? d._live : d.type === type && !d._live)) && (!status || invoiceStatus(d, today) === status) && (!s || `${d.custName} ${d.note || ""} ${d.no} ${d.custPhone || ''}`.toLowerCase().includes(s))).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    const chip = (on, attr, label) => `<button class="btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}" ${attr} aria-pressed="${on}">${label}</button>`
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🧾 ใบแจ้งหนี้และเอกสาร</div><div class="page-subtitle">รถที่ขายแล้วขึ้นให้เอง ${carDocs.length} คัน · ออกเอง ${docs.length} ใบ</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="inv-export">📥 ส่งออก</button><button class="btn btn-primary" id="inv-new">+ ออกเอกสาร</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('รอชำระ', formatCurrency(sum('sent')), 'warning')}
          ${kpi('เกินกำหนด', formatCurrency(sum('overdue')), sum('overdue') ? 'danger' : 'success')}
          ${kpi('เก็บได้เดือนนี้', formatCurrency(inv.filter(d => d.status === 'paid' && String(ymdBangkok(d.paidDate)).startsWith(today.slice(0, 7))).reduce((a, d) => a + calcDoc(d).total, 0)), 'success')}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;align-items:center">
          <input class="input" id="inv-search" type="search" placeholder="🔍 ชื่อหรือเลขที่" value="${escHtml(q)}" style="flex:1 1 200px;max-width:320px">
          <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto">${chip(!type, 'data-t=""', 'ทั้งหมด')}${chip(type === 'car', 'data-t="car"', '🚗 รถที่ขาย')}${Object.entries(DOC_TYPES).map(([k, v]) => chip(type === k, `data-t="${k}"`, v.label)).join('')}</div>
        </div>
        <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:14px">${chip(!status, 'data-s=""', 'ทุกสถานะ')}${Object.entries(DOC_STATUS).filter(([k]) => k === status || all().some(d => invoiceStatus(d, today) === k)).map(([k, v]) => chip(status === k, `data-s="${k}"`, v.label)).join('')}</div>
        <div class="card" style="padding:0;overflow:hidden"><div class="table-wrap tbl-cards-wrap"><table class="table tbl-cards">
          <thead><tr><th>เลขที่</th><th>ลูกค้า</th><th>วันที่</th><th>ครบกำหนด</th><th class="text-right">ยอด</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>${list.slice(0, 200).map(d => {
            const st = invoiceStatus(d, today), left = invoiceLeft(d), total = calcDoc(d).total
            return `<tr data-id="${escHtml(d.id)}" style="cursor:pointer">
              <td style="font-size:0.8rem">${escHtml(d.no)}<div style="font-size:0.7rem;color:var(--text-muted)">${DOC_TYPES[d.type]?.label || 'เอกสาร'}</div></td>
              <td style="font-size:0.85rem;overflow-wrap:anywhere">${escHtml(d.custName)}${d.renter ? `<div style="font-size:0.75rem;color:var(--text-muted)">ผู้เช่าซื้อ ${escHtml(d.renter)}</div>` : ""}</td>
              <td data-l="วันที่" style="font-size:0.8rem">${formatDate(d.date)}</td>
              <td data-l="ครบกำหนด" style="font-size:0.8rem${st === 'overdue' ? ';color:var(--danger)' : ''}">${d.type === 'invoice' && !d._live && d.dueDate ? formatDate(d.dueDate) : '-'}</td>
              <td class="text-right" style="font-weight:700">${formatCurrency(total)}${d.paidSoFar && left > 0 && st !== 'cancelled' ? `<div style="font-size:0.7rem;font-weight:400;color:var(--text-muted)">เหลือ ${formatCurrency(left)}</div>` : ''}</td>
              <td><span class="badge badge-${DOC_STATUS[st].color}">${DOC_STATUS[st].label}</span></td>
              <td>${canCollect(d) ? `<button class="btn btn-sm btn-primary" data-pay="${escHtml(d.id)}">💵 รับเงิน</button>` : ''}</td></tr>`
          }).join('') || '<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีเอกสาร</td></tr>'}</tbody>
        </table></div></div>
        ${list.length > 200 ? `<div style="font-size:0.8rem;color:var(--text-muted);padding:10px 2px">แสดง 200 ใบล่าสุดจาก ${list.length.toLocaleString()} ใบ พิมพ์ค้นหาเพื่อดูใบเก่ากว่านี้</div>` : ''}
      </div>`)
    const $ = x => container.querySelector(x)
    $('#inv-search').addEventListener('input', e => { q = e.target.value; render() })
    container.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { type = b.dataset.t; render() }))
    container.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { status = b.dataset.s; render() }))
    $('#inv-new').addEventListener('click', () => form())
    $('#inv-export').addEventListener('click', () => exportToExcel(list.map(d => { const c = calcDoc(d); return { เลขที่: d.no, ประเภท: DOC_TYPES[d.type]?.label || '', ลูกค้า: d.custName, วันที่: formatDate(d.date), ครบกำหนด: d.dueDate ? formatDate(d.dueDate) : '', ก่อนVAT: c.subtotal, VAT: c.vat, รวม: c.total, เหลือ: d.type === 'invoice' && invoiceStatus(d, today) !== 'paid' ? invoiceLeft(d) : 0, สถานะ: DOC_STATUS[invoiceStatus(d, today)].label } }), 'เอกสารการเงิน'))
    container.querySelectorAll('tr[data-id]').forEach(r => r.addEventListener('click', e => { const p = e.target.closest('[data-pay]'); p ? goPay(find(p.dataset.pay)) : detail(find(r.dataset.id)) }))
  }

  function form(d = null) {
    let items = (d?.items || [{ desc: '', qty: 1, price: '' }]).map(i => ({ desc: i.desc, qty: i.qty, price: i.typed ?? i.price })), busy = false
    const mode0 = d?.vatMode || (d ? (d.items?.[0]?.vat ? 'add' : 'none') : 'add')
    const { el, close } = openModal({
      title: d ? `✏️ แก้ไข ${escHtml(d.no)}` : '🧾 ออกเอกสาร', size: 'lg',
      body: `<div style="display:grid;gap:14px">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:12px">
          ${field('ประเภท', `<select class="input" id="dc-type" ${d ? 'disabled' : ''}>${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}" ${(d?.type || 'invoice') === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>`)}
          ${field('ลูกค้า *', `<input class="input" id="dc-cust" value="${escHtml(d?.custName || '')}">`)}
          ${field('เบอร์โทร', `<input class="input" type="tel" id="dc-phone" value="${escHtml(d?.custPhone || '')}">`)}
          ${field('เลขผู้เสียภาษี', `<input class="input" inputmode="numeric" id="dc-tax" value="${escHtml(d?.custTax || '')}">`)}
          ${field('วันที่เอกสาร', `<input class="input" type="date" id="dc-date" value="${d?.date || today}">`)}
          <div id="dc-due-w">${field('ครบกำหนดชำระ', `<input class="input" type="date" id="dc-due" value="${d?.dueDate || today}">`)}</div>
        </div>
        <div><div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:8px"><b>รายการ</b><select class="input" id="dc-vat" aria-label="ภาษีมูลค่าเพิ่ม" style="width:auto">${Object.entries(VAT).map(([k, v]) => `<option value="${k}" ${mode0 === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div id="dc-items" style="display:grid;gap:8px"></div>
          <button type="button" class="btn btn-sm btn-secondary" id="dc-more" style="margin-top:8px">+ เพิ่มรายการ</button></div>
        <div id="dc-sum" aria-live="polite" style="text-align:right"></div>
        ${field('หมายเหตุ', `<input class="input" id="dc-note" value="${escHtml(d?.note || '')}">`)}</div>`,
      footer: '<button class="btn btn-secondary" id="dc-draft">เก็บเป็นร่าง</button><button class="btn btn-primary" id="dc-save">✅ ออกเอกสาร</button>',
    })
    const $ = x => el.querySelector(x), box = $('#dc-items')
    const priced = () => priceItems(items.map(i => ({ desc: String(i.desc || '').trim(), qty: Number(i.qty) || 0, price: toMoney(i.price) })).filter(i => i.desc || i.price), $('#dc-vat').value)
    const sum = () => { const c = calcDoc(priced()); $('#dc-sum').innerHTML = `<div style="font-size:0.82rem;color:var(--text-muted)">ก่อน VAT ${formatCurrency(c.subtotal)} · VAT ${formatCurrency(c.vat)}</div><div style="font-size:1.15rem;font-weight:800">รวม ${formatCurrency(c.total)}</div>` }
    const paint = () => {
      box.innerHTML = items.map((i, n) => `<div style="display:flex;gap:6px;flex-wrap:wrap" data-row="${n}"><input class="input" data-k="desc" aria-label="รายการ" placeholder="รายการ" value="${escHtml(i.desc || '')}" style="flex:3 1 180px;min-width:0"><input class="input" data-k="qty" aria-label="จำนวน" type="number" inputmode="decimal" min="0" step="any" value="${escHtml(String(i.qty ?? 1))}" style="flex:0 1 70px;min-width:0"><input class="input" data-k="price" aria-label="ราคาต่อหน่วย" type="number" inputmode="decimal" min="0" step="any" placeholder="ราคาต่อหน่วย" value="${escHtml(String(i.price ?? ''))}" style="flex:1 1 110px;min-width:0">${items.length > 1 ? '<button type="button" class="btn btn-sm btn-ghost" data-rm aria-label="ลบรายการ">✕</button>' : ''}</div>`).join('')
      sum()
    }
    box.addEventListener('input', e => { const r = e.target.closest('[data-row]'); if (r && e.target.dataset.k) { items[+r.dataset.row][e.target.dataset.k] = e.target.value; sum() } })
    box.addEventListener('click', e => { if (e.target.closest('[data-rm]')) { items.splice(+e.target.closest('[data-row]').dataset.row, 1); paint() } })
    $('#dc-more').addEventListener('click', () => { items.push({ desc: '', qty: 1, price: '' }); paint(); box.lastElementChild.querySelector('input').focus() })
    $('#dc-vat').addEventListener('change', sum)
    const due = () => { $('#dc-due-w').style.display = $('#dc-type').value === 'invoice' ? '' : 'none' }
    $('#dc-type').addEventListener('change', due); due(); paint()
    const save = async isDraft => {
      if (busy) return
      const p = priced(), custName = $('#dc-cust').value.trim(), date = $('#dc-date').value || today, t = $('#dc-type').value
      const bad = !custName ? 'ใส่ชื่อลูกค้า' : isDraft ? '' : !p.items.length ? 'ใส่อย่างน้อยหนึ่งรายการ' : p.items.some(i => !i.desc) ? 'ใส่ชื่อรายการให้ครบ' : p.items.some(i => !i.qty || !i.price) ? 'ใส่จำนวนและราคาให้ครบ' : t === 'invoice' && $('#dc-due').value < date ? 'วันครบกำหนดต้องไม่ก่อนวันที่เอกสาร' : ''
      if (bad) return showToast('❗ ' + bad, 'error')
      busy = true
      const row = { type: t, custName, custPhone: $('#dc-phone').value.trim(), custTax: $('#dc-tax').value.trim(), date, dueDate: t === 'invoice' ? $('#dc-due').value || date : '', ...p, grossTotal: p.grossTotal ?? null, note: $('#dc-note').value.trim(), isDraft, status: isDraft ? 'draft' : 'sent' }
      try { d ? await updateDocData('invoices', d.id, row) : await createDoc('invoices', { ...row, no: nextDocNo(DOC_TYPES[t].short, docs.map(x => x.no)), companyId: myEffectiveCompanyId() }) } catch { busy = false; return showToast('บันทึกไม่สำเร็จ', 'error') }
      showToast(isDraft ? 'เก็บเป็นร่างแล้ว' : `✅ ออก${DOC_TYPES[t].label}แล้ว`, 'success'); close(); await load()
    }
    $('#dc-draft').addEventListener('click', () => save(true)); $('#dc-save').addEventListener('click', () => save(false))
  }

  function detail(d) {
    if (!d) return
    const st = invoiceStatus(d, today), c = calcDoc(d), dt = DOC_TYPES[d.type]?.label || 'เอกสาร', left = invoiceLeft(d)
    const line = (a, b, bold) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0${bold ? ';font-weight:800;font-size:1.05rem' : ''}"><span>${a}</span><span style="white-space:nowrap">${b}</span></div>`
    const { el, close } = openModal({
      title: `🧾 ${dt} ${escHtml(d.no)}`, size: 'md',
      body: `<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:10px"><div style="flex:1;min-width:0"><b style="overflow-wrap:anywhere">${escHtml(d.custName)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${[`วันที่ ${formatDate(d.date)}`, d.type === 'invoice' && !d._live && d.dueDate && `ครบกำหนด ${formatDate(d.dueDate)}`, d.paidDate && `ชำระ ${formatDate(d.paidDate)}`, d.custTax && `เลขภาษี ${escHtml(d.custTax)}`].filter(Boolean).join(' · ')}</div></div><span class="badge badge-${DOC_STATUS[st].color}" style="flex:none">${DOC_STATUS[st].label}</span></div>
        <div style="border-top:1px solid var(--border);border-bottom:1px solid var(--border);padding:6px 0;margin-bottom:6px;font-size:0.88rem">${(d.items || []).map(i => line(`${escHtml(i.desc)}${Number(i.qty) !== 1 ? ` × ${i.qty}` : ''}`, formatCurrency(i.qty * i.price))).join('')}</div>
        <div style="font-size:0.85rem">${line('ก่อน VAT', formatCurrency(c.subtotal))}${line('VAT', formatCurrency(c.vat))}${line('รวม', formatCurrency(c.total), true)}${d.paidSoFar && st !== 'paid' ? line('รับแล้ว', formatCurrency(d.paidSoFar)) + line('เหลือ', formatCurrency(left), true) : ''}</div>
        ${d.note ? `<div style="font-size:0.84rem;color:var(--text-muted);margin-top:8px">📝 ${escHtml(d.note)}</div>` : ''}`,
      footer: `${canPay && !d._live && !d.paidSoFar && !['paid', 'cancelled'].includes(st) ? '<button class="btn btn-ghost" id="dt-cancel" style="color:var(--danger)">ยกเลิกเอกสาร</button>' : ''}${st === 'draft' && canPay ? '<button class="btn btn-secondary" id="dt-edit">✏️ แก้ไข</button>' : ''}<button class="btn btn-${canCollect(d) ? 'secondary' : 'primary'}" id="dt-print">🖨 พิมพ์</button>${canCollect(d) ? '<button class="btn btn-primary" id="dt-pay">💵 รับเงิน</button>' : ''}`,
    })
    el.querySelector('#dt-print').addEventListener('click', () => printFinanceDoc(d, dt))
    el.querySelector('#dt-pay')?.addEventListener('click', () => { close(); goPay(d) })
    el.querySelector('#dt-edit')?.addEventListener('click', () => { close(); setTimeout(() => form(d), 60) })
    el.querySelector('#dt-cancel')?.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ยกเลิกเอกสาร', message: `ยกเลิก ${escHtml(d.no)} ของ ${escHtml(d.custName)}? เลขที่จะไม่ถูกใช้ซ้ำ`, confirmText: 'ยกเลิกเอกสาร', cancelText: 'ไม่ยกเลิก', danger: true })) return
      try { await updateDocData('invoices', d.id, { status: 'cancelled', cancelledBy: myName(), cancelledAt: new Date().toISOString() }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
      close(); showToast('ยกเลิกเอกสารแล้ว', 'success'); await load()
    })
  }

  await load()
}
