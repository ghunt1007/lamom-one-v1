/**
 * จุดรับเงิน
 * Route: /finance/cashier
 * (v1.0.3285) รับเงินที่เดียว: บิล ใบแจ้งหนี้ ลูกหนี้ งานซ่อมที่เพิ่งเสร็จ · จ่ายบางส่วนได้ ยอดที่เหลือยังตามเก็บ · QR พร้อมเพย์จริง
 * รวมหน้า "รับชำระออนไลน์" และ "ออกใบเสร็จอัตโนมัติ" เดิมไว้ที่นี่ (รายการเก่ายังเห็นและทำต่อได้)
 */
import { CASH_NOTE, cashReportEvent, mustReport } from '../../utils/bigCash.js'
import { toMoney } from '../../utils/money.js'
import { chequesWaiting, chequeBad, bounceBill } from '../../utils/chequeIn.js'
import { formatCurrency, formatDate, formatDateTime, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, setDocData, softDelete, incrementField } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { printCashierReceipt, receiptNo } from '../../utils/cashierReceipt.js'
import { loadDebts } from '../../utils/debtLoad.js'
import { waitingRows, payWrites, dayMoney } from '../../utils/cashierFlow.js'
import { depositPayments } from '../../utils/depositRows.js'
import { cashOnHand, liveDrops, dropState } from '../../utils/cashDrop.js'
import { isCarMoney } from '../../utils/moneyBook.js'
import { billField, saveBill } from '../../utils/billPhoto.js'
import { promptpayPayload } from '../../utils/promptpay.js'
import { qrSvg } from '../../utils/qr.js'
import { companyOf } from '../../utils/dealerForms.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'

const METHOD = { cash: ['💵', 'เงินสด'], transfer: ['📲', 'โอน/พร้อมเพย์'], card: ['💳', 'บัตรเครดิต'], cheque: ['🏦', 'เช็ค'] }
const SRC = { rent: '🚙 ค่าเช่ารถ', inst: '📆 งวดผ่อน', custom: '🎨 แต่งรถ', run: '📬 วางบิล', bill: '🧾 บิล', acc: '🛍 ของแต่ง', invoice: '📄 ใบแจ้งหนี้', debt: '💳 ลูกหนี้', txn: '📱 รอโอน', job: '🔧 งานซ่อมเพิ่งเสร็จ' }
const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`
const methodBadge = m => `${METHOD[m]?.[0] || ''} ${METHOD[m]?.[1] || 'อื่นๆ'}`

export default async function CashierDeskPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  const raw = { payments: [], txns: [], bills: [], invoices: [], debts: [], jobs: [], receipts: [], closes: [], runs: [], custom: [], plans: [], leases: [], rents: [], sales: [], drops: [], bank: null }
  let day = today, q = '', companies = [], wantKey = new URLSearchParams(location.search).get('pay') || ''

  async function load() {
    const f = companyScopeFilters(), g = (c, by, n) => listLive(c, f, by, 'desc', n).catch(() => [])
    ;[raw.payments, raw.txns, raw.bills, raw.invoices, raw.debts, raw.jobs, raw.receipts, raw.closes, raw.runs, raw.custom, raw.plans, raw.leases, raw.rents, raw.sales, raw.drops, raw.bank, raw.deps] = await Promise.all([
      g('cashier_payments', 'time', 2000), g('payment_transactions', 'date', 500), g('cashier_pending_bills', 'createdAt', 500), g('invoices', 'date', 1000),
      loadDebts().catch(() => []), g('job_cards', 'createdAt', 500), g('auto_receipts', 'date', 500), g('cashier_shift_closes', 'closedAt', 200), g('billing_runs', 'createdAt', 500), g('custom_orders', 'createdAt', 500), g('installment_plans', 'nextDate', 500), listLive('leasing_contracts', [], 'startDate', 'desc', 300).catch(() => []), listLive('lease_rents', [], 'month', 'desc', 3000).catch(() => []), g('accessory_sales', 'createdAt', 500),
      g('cash_deposits', 'savedAt', 500), listLive('bank_transactions', f, 'date', 'desc', 2000).catch(() => null), g('deposits', 'date', 500)])
    raw.payments = raw.payments.concat(depositPayments(raw.deps))
    if (container.__routerGen === myGen) render()
  }
  // หลายบริษัทและไม่รู้ว่าของบริษัทไหน = ไม่ขึ้นบัญชี/QR ดีกว่าให้ลูกค้าโอนผิดบริษัท
  const companyFor = id => companies.find(c => c.id === (id || myEffectiveCompanyId())) || (companies.length === 1 ? companies[0] : null)
  const waiting = () => waitingRows({ ...raw, want: wantKey, today })

  function render() {
    const all = waiting(), due = all.filter(r => r.count), m = dayMoney({ ...raw, day }), s = q.trim().toLowerCase()
    const list = all.filter(r => !s || [r.customer, r.desc, r.phone].join(' ').toLowerCase().includes(s))
    const slips = raw.receipts.filter(r => ymdBangkok(r.date) === day), closed = raw.closes.filter(c => (c.day || ymdBangkok(c.closedAt)) === day)[0]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">💵 จุดรับเงิน</div>
            <div class="page-subtitle">${due.length ? `รอเก็บ ${due.length} รายการ รวม ${formatCurrency(due.reduce((a, r) => a + r.amount, 0))}` : 'ไม่มีรายการรอเก็บ'}${hand().late ? `<br><span style="color:var(--warning)">🏦 เงินสด ${formatCurrency(hand().total)} ยังไม่ได้นำฝาก</span>` : ''}</div></div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="cd-bill">+ บิลรอเก็บ</button>
            <button class="btn btn-primary" id="cd-new">💵 รับเงิน</button>
          </div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi(day === today ? 'รับวันนี้' : `รับวันที่ ${formatDate(day)}`, formatCurrency(m.total), 'success')}
          ${kpi('เงินสด', formatCurrency(m.cash), 'warning')}
          ${kpi('โอน บัตร เช็ค', formatCurrency(m.total - m.cash), 'primary')}
          ${kpi('เกินกำหนด', all.filter(r => r.late).length + ' ราย', all.some(r => r.late) ? 'danger' : 'success')}
        </div>
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
          <h2 style="font-size:0.95rem;font-weight:700;margin:0;flex:1 1 auto">รอเก็บเงิน</h2>
          ${all.length > 5 || q ? `<input class="input" id="cd-q" type="search" placeholder="🔍 ชื่อ เบอร์ ทะเบียน เลขที่" value="${escHtml(q)}" style="flex:1 1 200px;max-width:320px">` : ''}
        </div>
        <div id="cd-wait" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px;margin-bottom:20px">${waitHtml(list)}</div>
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
          <h2 style="font-size:0.95rem;font-weight:700;margin:0;flex:1 1 auto">เงินที่รับแล้ว</h2>
          <input class="input" type="date" id="cd-day" aria-label="วันที่" value="${day}" max="${today}" style="width:auto;flex:0 1 170px">
        </div>
        <div class="card" style="padding:4px 14px">
          ${m.rows.map(p => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1 1 180px;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${escHtml(p.customer || 'ไม่ระบุชื่อ')}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);overflow-wrap:anywhere">${[p.old ? formatDate(p.time) : formatDateTime(p.time), methodBadge(p.method), p.desc !== '—' && escHtml(p.desc || ''), p.old && (p.page || 'จากหน้ารับชำระเดิม')].filter(Boolean).join(' · ')}</div></div>
            <b style="color:var(--success);white-space:nowrap">${formatCurrency(p.amount)}</b>
            <button class="btn btn-sm btn-ghost" data-rc="${escHtml(p.id)}">🧾 ใบเสร็จ</button>
          </div>`).join('') || '<div style="padding:18px 0;text-align:center;color:var(--text-muted);font-size:0.85rem">ยังไม่มีเงินเข้าในวันนี้</div>'}
          ${slips.length ? `<div style="padding:10px 0;font-size:0.78rem;color:var(--text-muted)">ใบเสร็จที่เคยออกแยกในวันนี้ (ไม่รวมในยอด): ${slips.map(r => `${escHtml(r.number || '')} ${escHtml(r.customer || '')} ${formatCurrency(r.amount)}`).join(' · ')}</div>` : ''}
          <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 0">
            <span style="font-size:0.82rem;color:var(--text-muted)">${closed ? `ปิดกะแล้ว ${formatDateTime(closed.closedAt)} โดย ${escHtml(closed.closedBy || '-')} · ${closed.variance ? `เงินสด${closed.variance > 0 ? 'เกิน' : 'ขาด'} ${formatCurrency(Math.abs(closed.variance))}` : 'เงินสดตรง'}` : 'ยังไม่ได้ปิดกะของวันนี้'}</span>
            <button class="btn btn-sm btn-secondary" id="cd-close">🔒 นับเงินปิดกะ</button>
          </div>
        </div>
        ${chequeHtml()}${dropHtml()}
      </div>`
    const $ = s => container.querySelector(s)
    $('#cd-new').addEventListener('click', () => collect())
    $('#cd-bill').addEventListener('click', addBill)
    $('#cd-close').addEventListener('click', () => closeShift(m.cash))
    $('#cd-undrop')?.addEventListener('click', async () => {
      const d = liveDrops(raw.drops)[0]
      if (!await confirmDialog({ title: 'ลบรายการนำฝาก', message: `ลบรายการฝาก ${formatCurrency(d.amount)} วันที่ ${formatDate(d.date)}? เงินก้อนนี้จะกลับไปอยู่ในยอดที่ยังไม่ได้นำฝาก`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete('cash_deposits', d.id) } catch { return showToast('ลบไม่สำเร็จ', 'error') }
      showToast('ลบแล้ว', 'success'); await load()
    })
    $('#cd-drop')?.addEventListener('click', dropCash)
    container.querySelectorAll('[data-chq]').forEach(b => b.addEventListener('click', () => chequeDone(raw.payments.find(p => p.id === b.dataset.chq), b.dataset.ok === '1')))
    $('#cd-day').addEventListener('change', e => { if (e.target.value) { day = e.target.value; render() } })
    $('#cd-q')?.addEventListener('input', e => { q = e.target.value; const s2 = q.trim().toLowerCase(); $('#cd-wait').innerHTML = waitHtml(all.filter(r => !s2 || [r.customer, r.desc, r.phone].join(' ').toLowerCase().includes(s2))) })
    $('#cd-wait').addEventListener('click', e => {
      const b = e.target.closest('[data-pay],[data-del]'), r = b && all.find(x => x.key === (b.dataset.pay || b.dataset.del))
      if (r) b.dataset.pay ? collect(r) : drop(r)
    })
    container.querySelectorAll('[data-rc]').forEach(b => b.addEventListener('click', () => receipt(m.rows.find(p => p.id === b.dataset.rc))))
    if (wantKey) { const r = all.find(x => x.key === wantKey || (x.src === 'run' && x.doc.open.some(i => 'invoice:' + i.id === wantKey)) || (x.src === 'bill' && 'invoice:' + x.doc.invoiceId === wantKey)); wantKey = ''; if (r) collect(r) }
  }

  const waitHtml = rows => rows.map(r => `<div class="card" style="padding:14px;--tone:var(--${r.late ? 'danger' : !r.count ? 'primary' : 'warning'})">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <div style="flex:1;min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(r.customer || 'ไม่ระบุชื่อ')}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;overflow-wrap:anywhere">${SRC[r.src]}${r.desc ? ` · ${escHtml(r.desc)}` : ''}</div>
          ${r.due ? `<div style="font-size:0.75rem;margin-top:2px;color:var(--${r.late ? 'danger' : 'text-muted'})">${r.late ? 'เลยกำหนด' : 'ครบกำหนด'} ${formatDate(r.due)}</div>` : ''}</div>
        <b style="white-space:nowrap">${formatCurrency(r.amount)}</b>
      </div>
      <div style="display:flex;gap:6px;margin-top:10px"><button class="btn btn-sm btn-primary" data-pay="${escHtml(r.key)}">💵 รับเงิน</button>${(['bill', 'txn'].includes(r.src) || (r.src === 'acc' && !(Number(r.doc.paidSoFar) > 0))) ? `<button class="btn btn-sm btn-ghost" data-del="${escHtml(r.key)}">ยกเลิกบิล</button>` : ''}</div>
    </div>`).join('') || `<div class="empty-state" style="grid-column:1/-1;padding:24px"><div class="empty-icon">✅</div><div class="empty-title">${q ? 'ไม่พบรายการที่ค้นหา' : 'เก็บเงินครบแล้ว'}</div></div>`

  async function drop(r) {
    if (!await confirmDialog({ title: 'ยกเลิกบิล', message: `ยกเลิกบิลของ ${escHtml(r.customer || '')} ${formatCurrency(r.amount)}?${r.doc.invoiceId ? ' ใบแจ้งหนี้ยังอยู่และยังรอเก็บเงิน' : ''}`, confirmText: 'ยกเลิกบิล', cancelText: 'ไม่ยกเลิก', danger: true })) return
    if (r.src === 'acc') {
      try {
        await updateDocData('accessory_sales', r.id, { cancelled: true, cancelledBy: myName(), cancelledAt: new Date().toISOString() })
        for (const i of r.doc.items || []) if (i.cut) await incrementField('accessories', i.id, 'stock', i.qty) // คืนของเข้าสต็อก
      } catch { return showToast('ยกเลิกไม่สำเร็จ', 'error') }
      showToast('ยกเลิกและคืนของเข้าสต็อกแล้ว', 'success'); return load()
    }
    try { r.src === 'txn' ? await updateDocData('payment_transactions', r.id, { status: 'failed', cancelledBy: myName(), cancelledAt: new Date().toISOString() }) : await softDelete('cashier_pending_bills', r.id) } catch { return showToast('ยกเลิกไม่สำเร็จ', 'error') }
    showToast('ยกเลิกบิลแล้ว', 'success'); await load()
  }

  function collect(r = null) {
    const own = companyFor(r?.doc.companyId), co = own || !companies.length ? companyOf(own || {}) : {}, ppId = own?.promptpayId || ''
    openModal({
      title: '💵 รับเงิน', size: 'sm', confirmText: '✅ รับเงินแล้ว',
      body: `<div style="display:grid;gap:12px">
        ${r ? `<div style="font-size:0.85rem;overflow-wrap:anywhere"><b>${escHtml(r.customer || 'ไม่ระบุชื่อ')}</b><br><span style="color:var(--text-muted)">${escHtml(r.desc)}</span></div>` : field('ลูกค้า *', '<input class="input" id="py-customer">') + field('ค่าอะไร *', '<input class="input" id="py-desc" placeholder="เช่น ค่าฟิล์ม">') + field('เบอร์โทร (ถ้าจะส่งใบเสร็จ)', '<input class="input" type="tel" id="py-phone">')}
        ${field('ยอดที่รับ (บาท) *', `<input class="input" type="number" inputmode="decimal" step="any" min="0" id="py-amount" value="${r ? r.amount : ''}">`)}
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px" role="radiogroup" aria-label="ช่องทาง">${Object.entries(METHOD).map(([k, v]) => `<button type="button" class="btn btn-sm btn-secondary" role="radio" data-m="${k}">${v[0]} ${v[1]}</button>`).join('')}</div>
        <div id="py-cash">${field('ลูกค้าให้มา (คิดเงินทอนให้)', '<input class="input" type="number" inputmode="decimal" step="any" min="0" id="py-got">')}</div>
        <div id="py-chq" style="display:none"><div style="display:grid;gap:10px">${field('เลขที่เช็ค *', '<input class="input" id="py-cno" inputmode="numeric">')}${field('ธนาคาร', '<input class="input" id="py-cbank">')}${field('วันที่บนเช็ค *', `<input class="input" type="date" id="py-cdate" value="${today}">`)}<div style="font-size:0.78rem;color:var(--text-muted)">เงินจะนับเมื่อกดว่าเช็คเข้าบัญชีแล้ว</div></div></div>
        <div id="py-qr" style="text-align:center;display:none"></div>
        <div id="py-note" aria-live="polite" style="font-weight:700"></div></div>`,
      async onConfirm() {
        const v = id => document.getElementById(id)?.value.trim() || '', amount = toMoney(v('py-amount'))
        const customer = r ? r.customer || 'ลูกค้า' : v('py-customer'), desc = r ? r.desc : v('py-desc')
        const bad = !customer ? 'ใส่ชื่อลูกค้า' : !desc && !r ? 'ใส่ว่ารับค่าอะไร' : amount <= 0 ? 'ใส่ยอดที่รับ' : r && amount > r.amount ? `ยอดนี้ค้างอยู่ ${formatCurrency(r.amount)}` : method === 'cash' && v('py-got') && toMoney(v('py-got')) < amount ? 'เงินที่ลูกค้าให้มายังไม่พอ' : method === 'cheque' ? chequeBad({ no: v('py-cno'), date: v('py-cdate') }) : ''
        if (bad) { showToast('❗ ' + bad, 'error'); return false }
        const pay = { customer, phone: r ? r.phone : v('py-phone'), ref: r?.doc.no || r?.doc.jobNo || r?.doc.ref || 'MISC', desc: desc || '—', amount, method, ...(method === 'cheque' ? { cheque: { no: v('py-cno'), bank: v('py-cbank'), date: v('py-cdate') } } : {}), time: new Date().toISOString(), cashier: myName(), src: r?.key || '', invoiceId: r?.src === 'invoice' ? r.id : r?.doc.invoiceId || null, companyId: r?.doc.companyId || myEffectiveCompanyId() }
        let id
        try { id = await createDoc('cashier_payments', pay) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        // เงินบันทึกแล้ว — ถ้าอัปเดตต้นทางไม่ได้ต้องบอกตรง ๆ ไม่ให้เก็บซ้ำ
        let stuck = false
        if (r) for (const w of payWrites(r, amount, today, myName())) await (w.remove ? softDelete(w.col, w.id) : w.set ? setDocData(w.col, w.id, w.patch) : updateDocData(w.col, w.id, w.patch)).catch(() => { stuck = true })
        showToast(`✅ รับ ${formatCurrency(amount)} แล้ว${r && amount < r.amount ? ` เหลืออีก ${formatCurrency(r.amount - amount)}` : ''}`, 'success')
        // (v1.0.3393) เงินสดก้อนใหญ่ลงปฏิทินให้เลย บัญชีจะได้ไม่ลืมรายงาน
        if (mustReport(method, amount)) await createDoc('compliance_events', cashReportEvent(pay, today)).then(() => showToast('📅 ลงกำหนดรายงาน ปปง. ในปฏิทินให้แล้ว', 'info', 8000), () => showToast('⚠️ เงินสดเกิน 2 ล้านบาท แจ้งบัญชีให้รายงาน ปปง.', 'warning', 10000))
        if (stuck) showToast('⚠️ เงินบันทึกแล้ว แต่ปิดยอดค้างไม่ได้ อย่าเก็บซ้ำ แจ้งผู้จัดการ', 'warning', 8000)
        day = today; await load(); setTimeout(() => receipt({ ...pay, id: typeof id === 'string' ? id : id?.id || '' }), 80)
      },
    })
    let method = 'cash'
    const el = id => document.getElementById(id), btns = [...document.querySelectorAll('[data-m]')]
    const paint = () => {
      const amt = toMoney(el('py-amount').value), got = toMoney(el('py-got').value)
      btns.forEach(b => { const on = b.dataset.m === method; b.classList.toggle('btn-primary', on); b.classList.toggle('btn-secondary', !on); b.setAttribute('aria-checked', on) })
      el('py-cash').style.display = method === 'cash' ? '' : 'none'
      el('py-chq').style.display = method === 'cheque' ? '' : 'none'
      const code = method === 'transfer' && amt > 0 ? promptpayPayload(ppId, amt) : ''
      el('py-qr').style.display = method === 'transfer' ? '' : 'none'
      el('py-qr').innerHTML = method !== 'transfer' ? '' : (code ? `<div style="background:#fff;padding:10px;border-radius:12px;display:inline-block;line-height:0">${qrSvg(code, { size: 200 })}</div><div style="font-size:0.8rem;margin-top:6px">พร้อมเพย์ ${escHtml(ppId)} · ${formatCurrency(amt)}</div>` : '')
        + (co.bankAccount ? `<div style="font-size:0.8rem;margin-top:6px">${escHtml(co.bankName)} <b>${escHtml(co.bankAccount)}</b><br>${escHtml(co.bankAccountName)}</div>` : '')
        + (!ppId ? '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">อยากให้ขึ้น QR ใส่ยอดให้เลย เจ้าของใส่พร้อมเพย์ที่ <a href="/settings/org-companies">บริษัทในเครือ</a></div>' : '')
      el('py-note').textContent = mustReport(method, amt) ? CASH_NOTE + (got >= amt && got > amt ? ` · เงินทอน ${formatCurrency(got - amt)}` : '') : method === 'cash' && got >= amt && got > 0 && amt > 0 ? `เงินทอน ${formatCurrency(got - amt)}` : r && amt > 0 && amt < r.amount ? `จะเหลือค้างอีก ${formatCurrency(r.amount - amt)}` : ''
    }
    btns.forEach(b => b.addEventListener('click', () => { method = b.dataset.m; paint() }))
    ;['py-amount', 'py-got'].forEach(i => el(i).addEventListener('input', paint)); paint()
  }

  async function receipt(p) {
    if (!p) return
    const prefs = p.phone ? await loadContactPrefs().catch(() => null) : null, line = p.phone && lineUidFor(p.phone, prefs)
    openModal({
      title: `🧾 ใบเสร็จ ${escHtml(receiptNo(p))}`, size: 'sm', confirmText: '🖨 พิมพ์', cancelText: 'ปิด',
      body: `<div style="text-align:center"><div style="font-size:1.7rem;font-weight:800;color:var(--success)">${formatCurrency(p.amount)}</div><div style="font-weight:600;overflow-wrap:anywhere">${escHtml(p.customer || '')}</div><div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${methodBadge(p.method)}${p.desc && p.desc !== '—' ? ` · ${escHtml(p.desc)}` : ''}</div>
        ${p.phone ? `<button type="button" class="btn btn-secondary" id="rc-send" style="margin-top:14px">${line ? '💚 ส่งทาง LINE' : '📱 ส่งทาง SMS'} ให้ลูกค้า</button>` : ''}</div>`,
      onConfirm() { printCashierReceipt(p); return false },
    })
    document.getElementById('rc-send')?.addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true
      const own = companyFor(p.companyId), text = `${own || !companies.length ? companyOf(own || {}).name : 'ร้านของเรา'}\nได้รับเงิน ${formatCurrency(p.amount)} จากคุณ${p.customer}${p.desc && p.desc !== '—' ? `\nค่า: ${p.desc}` : ''}\nใบเสร็จเลขที่ ${receiptNo(p)} วันที่ ${formatDate(ymdBangkok(p.time))}${p.cheque ? `\nจ่ายด้วยเช็คเลขที่ ${p.cheque.no} สมบูรณ์เมื่อเช็คเข้าบัญชีแล้ว` : ''}\nขอบคุณมาก`
      try { const via = await sendToCustomer(p.phone, text, prefs); b.textContent = `✅ ส่งทาง ${via} แล้ว` } catch (err) { b.disabled = false; showToast('ส่งไม่สำเร็จ ' + (err?.message || ''), 'error', 6000) }
    })
  }

  function addBill() {
    openModal({
      title: '+ บิลรอเก็บเงิน', size: 'sm', confirmText: '💾 บันทึก',
      body: `<div style="display:grid;gap:12px">${field('ลูกค้า *', '<input class="input" id="ab-customer">')}${field('ค่าอะไร *', '<input class="input" id="ab-desc" placeholder="เช่น ค่าฟิล์ม">')}${field('ยอด (บาท) *', '<input class="input" type="number" inputmode="decimal" step="any" min="0" id="ab-amount">')}${field('เบอร์โทร', '<input class="input" type="tel" id="ab-phone">')}</div>`,
      async onConfirm() {
        const v = id => document.getElementById(id).value.trim(), amount = toMoney(v('ab-amount'))
        const bad = !v('ab-customer') ? 'ใส่ชื่อลูกค้า' : !v('ab-desc') ? 'ใส่ว่าเป็นค่าอะไร' : amount <= 0 ? 'ใส่ยอดเงิน' : ''
        if (bad) { showToast('❗ ' + bad, 'error'); return false }
        try { await createDoc('cashier_pending_bills', { customer: v('ab-customer'), desc: v('ab-desc'), phone: v('ab-phone'), amount, createdAt: new Date().toISOString(), createdBy: myName(), companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ เพิ่มบิลแล้ว', 'success'); await load()
      },
    })
  }

  // (v1.0.3401) เช็คที่รับมาแล้วรอเงินเข้า
  function chequeHtml() {
    const l = chequesWaiting(raw.payments, today)
    return !l.length ? '' : `<h2 style="font-size:0.95rem;font-weight:700;margin:20px 0 10px">เช็ครอเข้าบัญชี ${l.length} ใบ ${formatCurrency(l.reduce((a, x) => a + (Number(x.p.amount) || 0), 0))}</h2>
      <div class="card" style="padding:4px 14px">${l.map(({ p, date, ready, late }) => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.85rem">
        <div style="flex:1 1 170px;min-width:0;overflow-wrap:anywhere"><b>${escHtml(p.customer || '')}</b> ${formatCurrency(p.amount)}<br><small style="color:var(--${late ? 'danger' : 'text-muted'})">เช็ค ${escHtml(p.cheque.no)}${p.cheque.bank ? ` ${escHtml(p.cheque.bank)}` : ''} · ${ready ? `นำเข้าได้ตั้งแต่ ${formatDate(date)}${late ? ' ยังไม่เข้า ให้ถามธนาคาร' : ''}` : `ลงวันที่ ${formatDate(date)} ยังนำเข้าไม่ได้`}</small></div>
        ${ready ? `<button class="btn btn-sm btn-primary" data-chq="${escHtml(p.id)}" data-ok="1">เงินเข้าแล้ว</button>` : ''}<button class="btn btn-sm btn-ghost" data-chq="${escHtml(p.id)}" data-ok="0">เช็คคืน</button></div>`).join('')}</div>`
  }
  async function chequeDone(p, ok) {
    if (ok) { try { await updateDocData('cashier_payments', p.id, { cheque: { ...p.cheque, clearedAt: today } }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') } showToast(`✅ เช็คเข้าบัญชี ${formatCurrency(p.amount)} แล้ว`, 'success'); return load() }
    if (!await confirmDialog({ title: 'ธนาคารคืนเช็คใบนี้', message: `${escHtml(p.customer || '')} ${formatCurrency(p.amount)}<br>ยอดที่รับจะถูกยกเลิก แล้วขึ้นเป็นรายการรอเก็บให้ใหม่`, confirmText: 'เช็คคืน', danger: true })) return
    // ตั้งบิลรอเก็บก่อน พลาดตรงกลางยังไม่เสียหนี้
    try { await createDoc('cashier_pending_bills', bounceBill(p, myName(), new Date().toISOString())); await updateDocData('cashier_payments', p.id, { cheque: { ...p.cheque, bounced: today } }); await softDelete('cashier_payments', p.id) } catch { showToast('ทำไม่ครบ ตรวจรายการรอเก็บและเงินที่รับอีกครั้ง', 'error', 8000); return load() }
    showToast('↩️ ขึ้นเป็นรายการรอเก็บแล้ว โทรแจ้งลูกค้าได้เลย', 'warning'); await load()
  }

  // (v1.0.3381) เงินสดต้องไปถึงธนาคาร: ค้างอยู่เท่าไร กี่วัน ใครฝาก และเข้าบัญชีแล้วหรือยัง
  const hand = () => cashOnHand({ payments: raw.payments, closes: raw.closes, drops: raw.drops, isCar: isCarMoney }, today)
  function dropHtml() {
    const h = hand(), done = liveDrops(raw.drops).slice(0, 5)
    if (!h.days.length && !done.length) return ''
    const span = h.days.length ? (h.days.length === 1 ? `รับวันที่ ${formatDate(h.days[0].day)}` : `รับตั้งแต่ ${formatDate(h.days[0].day)} ถึง ${formatDate(h.days[h.days.length - 1].day)}`) : ''
    return `<h2 style="font-size:0.95rem;font-weight:700;margin:20px 0 10px">นำเงินสดฝากธนาคาร</h2>
      <div class="card" style="padding:14px;--tone:var(--${h.late ? 'warning' : 'primary'})">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 180px;min-width:0">
          <div style="font-size:1.2rem;font-weight:800">${h.total ? formatCurrency(h.total) : 'ฝากครบแล้ว'}</div>
          ${h.total ? `<div style="font-size:0.78rem;color:var(--${h.late ? 'warning' : 'text-muted'})">ยังไม่ได้นำฝาก ${span}${h.late ? ` ค้างมา ${h.age} วัน` : ''}</div>` : ''}
          ${!h.last && h.total ? '<div style="font-size:0.75rem;color:var(--text-muted)">ยังไม่เคยบันทึกนำฝาก จึงนับให้เฉพาะ 7 วันล่าสุด</div>' : ''}</div>
          ${h.total ? '<button class="btn btn-sm btn-primary" id="cd-drop">🏦 บันทึกนำฝาก</button>' : ''}</div>
        ${done.map(d => { const st = dropState(d, raw.bank); return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding-top:10px;margin-top:10px;border-top:1px solid var(--border);font-size:0.82rem">
          <span style="flex:1 1 150px;min-width:0;overflow-wrap:anywhere">${formatDate(d.date)} · ${escHtml(d.by || '-')}${d.note ? `<br><span style="font-size:0.75rem;color:var(--text-muted)">${escHtml(d.note)}</span>` : ''}</span><b>${formatCurrency(d.amount)}</b>
          ${st === 'in' ? '<span class="badge badge-success">เข้าบัญชีแล้ว</span>' : st ? '<span class="badge badge-secondary" title="ตรวจเองเมื่อนำเข้ารายการธนาคารแล้วจับคู่">รอเทียบธนาคาร</span>' : ''}
          ${/^https:/.test(d.billUrl || '') ? `<a class="btn btn-xs btn-secondary" href="${escHtml(d.billUrl)}" target="_blank" rel="noopener">🧾 ใบนำฝาก</a>` : ''}${d === done[0] && st !== 'in' ? '<button class="btn btn-xs btn-ghost" id="cd-undrop">ลบ</button>' : ''}</div>` }).join('')}
      </div>`
  }
  function dropCash() {
    const h = hand(), countedBy = [...new Set(h.days.map(d => d.by).filter(Boolean))], me = myName()
    openModal({
      title: '🏦 นำเงินสดฝาก', size: 'sm', confirmText: '✅ ฝากแล้ว',
      body: `<div style="display:grid;gap:12px">
        <div style="font-size:0.85rem">${h.days.map(d => `<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0"><span>${formatDate(d.day)}${d.by ? ` · นับโดย ${escHtml(d.by)}` : ' · ยังไม่ได้นับปิดกะ'}</span><b>${formatCurrency(d.amount)}</b></div>`).join('')}</div>
        ${field('ยอดที่ฝาก (บาท) *', `<input class="input" type="number" inputmode="decimal" step="any" min="0" id="dp-amount" value="${h.total}">`)}
        ${field('วันที่ฝาก', `<input class="input" type="date" id="dp-date" value="${today}" max="${today}">`)}
        <div id="dp-why" style="display:none">${field('ไม่เท่ากับที่รับ เพราะอะไร *', '<input class="input" id="dp-note" placeholder="เช่น เก็บไว้เป็นเงินทอน 2,000">')}</div>
        ${billField('dp-bill', '📷 ถ่ายรูปใบนำฝาก')}
        ${countedBy.includes(me) ? '<div style="font-size:0.78rem;color:var(--warning)">⚠️ คุณเป็นคนนับเงินกองนี้ด้วย ถ้าทำได้ให้อีกคนเป็นคนนำฝาก</div>' : ''}</div>`,
      async onConfirm() {
        const v = id => document.getElementById(id)?.value.trim() || '', amount = toMoney(v('dp-amount')), off = Math.abs(amount - h.total) >= 0.005
        const bad = amount <= 0 ? 'ใส่ยอดที่ฝาก' : off && !v('dp-note') ? 'บอกเหตุผลที่ยอดไม่เท่ากัน' : !v('dp-date') ? 'เลือกวันที่ฝาก' : ''
        if (bad) { showToast('❗ ' + bad, 'error'); return false }
        const f = document.getElementById('dp-bill')?.files?.[0]
        let slip = {}
        if (f) try { const { billUrl, billKey } = await saveBill(f, ''); slip = { billUrl, billKey } } catch { showToast('แนบรูปไม่สำเร็จ ลองอีกครั้ง หรือบันทึกโดยไม่แนบ', 'error'); return false }
        try { await createDoc('cash_deposits', { date: v('dp-date'), amount, expected: h.total, car: Math.min(h.car, amount), days: h.days, countedBy, by: me, note: off ? v('dp-note') : '', ...slip, savedAt: new Date().toISOString(), companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(`🏦 บันทึกนำฝาก ${formatCurrency(amount)} แล้ว`, 'success'); await load()
      },
    })
    document.getElementById('dp-amount').addEventListener('input', e => { document.getElementById('dp-why').style.display = Math.abs(toMoney(e.target.value) - h.total) >= 0.005 ? '' : 'none' })
  }

  function closeShift(cash) {
    openModal({
      title: `🔒 นับเงินปิดกะ ${formatDate(day)}`, size: 'sm', confirmText: '🔒 ปิดกะ',
      body: `<div style="display:grid;gap:12px">${field('นับเงินสดได้จริง ไม่รวมเงินทอนตั้งต้น (บาท) *', '<input class="input" type="number" inputmode="decimal" step="any" min="0" id="cs-counted">')}<div id="cs-diff" aria-live="polite" style="font-size:0.88rem;color:var(--text-muted)">นับก่อน แล้วระบบเทียบกับยอดที่รับไว้ให้</div></div>`,
      async onConfirm() {
        const el = document.getElementById('cs-counted')
        if (el.value.trim() === '') { showToast('❗ ใส่ยอดที่นับได้', 'error'); return false }
        const counted = toMoney(el.value), variance = Math.round((counted - cash) * 100) / 100
        try { await createDoc('cashier_shift_closes', { day, systemAmount: cash, countedAmount: counted, variance, closedBy: myName(), closedAt: new Date().toISOString(), companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกปิดกะไม่สำเร็จ', 'error'); return false }
        showToast(variance ? `⚠️ ปิดกะแล้ว เงินสด${variance > 0 ? 'เกิน' : 'ขาด'} ${formatCurrency(Math.abs(variance))}` : '✅ ปิดกะแล้ว เงินสดตรง', variance ? 'warning' : 'success'); await load()
      },
    })
    const el = document.getElementById('cs-counted'), out = document.getElementById('cs-diff')
    el.addEventListener('input', () => { const d = toMoney(el.value) - cash; out.textContent = el.value === '' ? 'นับก่อน แล้วระบบเทียบกับยอดที่รับไว้ให้' : `ระบบรับเงินสดไว้ ${formatCurrency(cash)} · ${Math.abs(d) < 0.005 ? 'ตรงพอดี' : `${d > 0 ? 'เกิน' : 'ขาด'} ${formatCurrency(Math.abs(d))}`}` })
  }

  listLive('org_companies', [], 'name', 'asc', 50).then(c => { companies = c.filter(x => x.active !== false) }).catch(() => {})
  await load()
}
