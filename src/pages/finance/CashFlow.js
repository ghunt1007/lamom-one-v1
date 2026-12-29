import { loadPurchases } from '../../utils/billLoad.js'
/**
 * กระแสเงินสด — เงินเข้า-ออกจากทั้งโปรแกรมในหน้าเดียว
 * Route: /finance/cashflow
 * (v1.0.3300) เดิมดึงมาแค่ค่ารถ ที่เหลือต้องกรอกเอง ตอนนี้ดึงจากจุดรับเงิน ใบเบิก เงินสดย่อย ค่าน้ำค่าไฟ พาร์ทเนอร์ และเงินเดือนให้เอง (utils/moneyBook.js)
 */
import { navigate } from '../../core/router.js'
import { payoffBills } from '../../utils/tradeClear.js'
import { payables } from '../../utils/payables.js'
import { formatCurrency, formatDate, todayBangkok, monthBangkok } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { readDoc, setDocData, listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { costEstimateNote } from '../../utils/saleCost.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { moneyRows, balanceAt, likelyDoubles, isCarMoney } from '../../utils/moneyBook.js'
import { loadMoney } from '../../utils/moneyLoad.js'
import { openRecord } from '../../utils/recordForm.js'
import { CASH_LABEL as LABEL, CASH_FORM as FORM } from '../../utils/cashForm.js'
import { monthChipValues, monthChipLabel } from '../../utils/monthChips.js'
import { toMoney } from '../../utils/money.js'
import { finPayWaiting } from '../../utils/finPayDoc.js'
import { cashAhead } from '../../utils/cashAhead.js'
import { isOpenInvoice, invoiceLeft } from '../../utils/cashierFlow.js'

const PAGE = 60

export default async function CashFlowPage(container) {
  const myGen = container.__routerGen
  const canManage = ['owner', 'admin', 'manager', 'finance'].includes(getState('role') || getState('user')?.role || 'staff')
  let rows = [], raw = { missing: [] }, start = null, loading = true
  let period = '', type = 'all', limit = PAGE, ahead = 30, payDay = 'last', invoices = [], owe = [], bank = []

  async function load() {
    const [d, s, pr, inv, po, bk, tr] = await Promise.all([loadMoney(['sales', 'payments', 'claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual', 'consign', 'used', 'policies', 'programs', 'warranty', 'cancelled', 'loans', 'deposits', 'refunds', 'taxes']), readDoc('finance_settings', 'cash_flow').catch(() => null), readDoc('settings', 'payroll').catch(() => null), listLive('invoices', companyScopeFilters(), 'date', 'desc', 1000).catch(() => []), loadPurchases().catch(() => []), listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []), listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 2000).catch(() => [])])
    if (container.__routerGen !== myGen) return
    payDay = pr?.payDay || 'last'; invoices = inv.filter(isOpenInvoice).map(i => ({ due: i.dueDate || '', left: invoiceLeft(i) }))
    bank = finPayWaiting(bk, todayBangkok())
    owe = [...payables(po, todayBangkok()).rows, ...payoffBills(tr, todayBangkok())]; raw = d; rows = moneyRows(d); loading = false
    start = typeof s?.startBalance === 'number' ? { amount: s.startBalance, date: s.startDate || '' } : null
    const months = [...new Set(rows.map(r => r.date.slice(0, 7)))], now = monthBangkok()
    if (!period) period = months.includes(now) || !months.length ? now : months.filter(m => m <= now).pop() || months[0]
    render()
  }

  const total = (list, t) => list.reduce((a, r) => a + (r.type === t ? r.amount : 0), 0)
  // ยอดคงเหลือนับต่อจากวันที่ตั้งยอดยกมา รายการก่อนวันนั้นรวมอยู่ในยอดยกมาแล้ว
  const balNow = day => balanceAt(rows, start && { startBalance: start.amount, startDate: start.date }, day)

  function bars(list) {
    const year = period.length === 4, by = {}
    for (const r of list) { const k = year ? r.date.slice(0, 7) : r.date; (by[k] ||= { income: 0, expense: 0 })[r.type] += r.amount }
    const keys = Object.keys(by).sort(), max = Math.max(1, ...keys.flatMap(k => [by[k].income, by[k].expense]))
    if (!keys.length) return ''
    const h = v => v ? Math.max(3, Math.round(v / max * 110)) : 0
    return `<div class="card" style="padding:16px;margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px"><b>📊 ${year ? 'รายเดือน' : 'รายวัน'}</b>
        <span style="font-size:0.75rem;color:var(--text-muted)"><span style="color:var(--success)">■</span> รับ <span style="color:var(--danger);margin-left:8px">■</span> จ่าย</span></div>
      <div style="display:flex;align-items:flex-end;gap:6px;overflow-x:auto">
        ${keys.map(k => `<div style="flex:1 0 26px;max-width:64px;text-align:center" title="${escHtml(year ? monthChipLabel(k) : formatDate(k))} รับ ${formatCurrency(by[k].income)} จ่าย ${formatCurrency(by[k].expense)}">
          <div style="display:flex;align-items:flex-end;justify-content:center;gap:2px;height:112px"><i style="display:block;width:45%;height:${h(by[k].income)}px;background:var(--success);border-radius:3px 3px 0 0"></i><i style="display:block;width:45%;height:${h(by[k].expense)}px;background:var(--danger);border-radius:3px 3px 0 0"></i></div>
          <div style="font-size:0.65rem;color:var(--text-muted);margin-top:4px;white-space:nowrap">${year ? monthChipLabel(k).split(' ')[0] : +k.slice(8)}</div></div>`).join('')}
      </div></div>`
  }

  function split(list, t, title) {
    const sum = total(list, t), by = {}
    for (const r of list) if (r.type === t) by[r.cat] = (by[r.cat] || 0) + r.amount
    return `<div class="card" style="padding:16px"><b style="color:var(--${t === 'income' ? 'success' : 'danger'})">${title}</b>
      ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const pct = Math.round(v / sum * 100); return `<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:0.8rem"><span>${LABEL[k] || escHtml(k)}</span><span>${formatCurrency(v)} (${pct}%)</span></div>
        <div style="background:var(--surface-3);height:5px;border-radius:99px;overflow:hidden;margin-top:4px"><div style="height:100%;width:${pct}%;background:var(--${t === 'income' ? 'success' : 'danger'})"></div></div></div>` }).join('') || '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:10px">ยังไม่มีรายการ</div>'}</div>`
  }

  // (v1.0.3330) มองไปข้างหน้า: ต้องจ่ายอะไรเมื่อไหร่ เงินที่มีพอไหม
  function aheadHtml(today) {
    const a = cashAhead(raw, { today, days: ahead, payDay, balance: balNow(today), invoices, bills: owe })
    if (!a.rows.length && !a.coming && !a.late) return ''
    const known = a.left != null
    return `<div class="card" style="padding:16px;margin-bottom:16px;--tone:var(--${a.low ? 'danger' : 'primary'})">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b>🔭 เงินที่ต้องจ่ายข้างหน้า</b><span style="display:flex;gap:6px">${[30, 60, 90].map(n => `<button class="btn btn-sm ${n === ahead ? 'btn-primary' : 'btn-secondary'}" data-ahead="${n}" aria-pressed="${n === ahead}">${n} วัน</button>`).join('')}</span></div>
      <div style="font-size:0.9rem;margin:10px 0 4px">${a.low ? `🚨 เงินจะไม่พอวันที่ <b>${formatDate(a.low.date)}</b> ขาดอีก <b style="color:var(--danger)">${formatCurrency(-a.low.after)}</b>` : known ? `✅ จ่ายครบแล้วเหลือ <b style="color:var(--success)">${formatCurrency(a.left)}</b>` : `ต้องเตรียมเงิน <b>${formatCurrency(a.out)}</b>`}</div>
      ${a.rows.map(r => `<div style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.85rem"><span style="flex:none;white-space:nowrap;font-size:0.8rem;color:var(--text-muted)">${formatDate(r.date)}</span><span style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(r.label)}<br><span style="font-size:0.75rem;color:var(--text-muted)">${r.guess}</span></span><span style="text-align:right;white-space:nowrap"><b>−${formatCurrency(r.amt)}</b>${known ? `<br><span style="font-size:0.75rem;color:var(--${r.after < 0 ? 'danger' : 'text-muted'})">เหลือ ${formatCurrency(r.after)}</span>` : ''}</span></div>`).join('') || '<div style="font-size:0.85rem;color:var(--text-muted);padding:8px 0">ยังไม่มีรายจ่ายที่รู้ล่วงหน้า</div>'}
      ${a.coming || a.late ? `<div style="font-size:0.82rem;margin-top:10px">💵 ถ้าเก็บใบแจ้งหนี้ได้และเช็คที่รับไว้เข้าบัญชี จะมีเงินเข้าอีก ${a.coming ? `<b>${formatCurrency(a.coming)}</b>` : ''}${a.coming && a.late ? ' และ' : ''}${a.late ? `ที่เลยกำหนดแล้ว <b style="color:var(--warning)">${formatCurrency(a.late)}</b>` : ''} <a href="/finance/cashier">ไปเก็บเงิน</a></div>` : ''}
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">คิดจากเงินเดือน ค่าใช้จ่ายที่ลงทุกเดือน บิลผู้ขาย และคำขอเบิก ยังไม่รวมค่ารถที่ต้องจ่ายบริษัทแม่และภาษี${known ? '' : ' ตั้งยอดยกมาแล้วระบบจะบอกว่าเงินพอถึงวันไหน'}</div></div>`
  }

  function render() {
    if (loading) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'; return }
    const list = rows.filter(r => r.date.startsWith(period)), inn = total(list, 'income'), out = total(list, 'expense'), today = todayBangkok()
    const endDay = period.length === 4 ? `${period}-12-31` : `${period}-31`, bal = balNow(endDay < today ? endDay : today)
    const doubles = new Set(likelyDoubles(rows).map(r => r.id)), nDouble = list.filter(r => doubles.has(r.id)).length
    const shown = list.filter(r => type === 'all' || r.type === type).reverse()
    const carDesk = (raw.payments || []).filter(p => isCarMoney(p)).length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">💸 กระแสเงินสด</div>
            <div class="page-subtitle">รวมค่ารถ จุดรับเงิน ค่าใช้จ่าย และเงินเดือนจากทั้งโปรแกรมให้เอง</div>${costEstimateNote((raw.sales || []).filter(s => s.delivered && String(s.date || '').startsWith(period)))}</div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="cf-export">📥 ส่งออก</button>
            ${canManage ? '<button class="btn btn-secondary" id="cf-start">✏️ ยอดยกมา</button><button class="btn btn-primary" id="cf-new">+ เพิ่มรายการ</button>' : ''}
          </div></div></section>
        ${raw.missing.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning);font-size:0.82rem">⚠️ อ่านไม่ได้: ${escHtml(raw.missing.join(', '))} ยอดด้านล่างจึงยังไม่ครบ</div>` : ''}
        <div style="display:flex;gap:6px;overflow-x:auto;margin-bottom:14px;padding-bottom:2px">${[...new Set([...monthChipValues([...rows.map(r => r.date), monthBangkok()], period), period.slice(0, 4)])].map(m => `<button class="btn btn-sm ${m === period ? 'btn-primary' : 'btn-secondary'}" data-period="${m}" style="flex:none">${monthChipLabel(m)}</button>`).join('')}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 เงินเข้า', formatCurrency(inn), 'success')}
          ${kpi('💸 เงินออก', formatCurrency(out), 'danger')}
          ${kpi('📊 สุทธิ', formatCurrency(inn - out), inn >= out ? 'success' : 'danger')}
          ${kpi('🏦 ยอดคงเหลือ', bal == null ? '—' : formatCurrency(bal), bal == null || bal >= 0 ? 'primary' : 'danger')}
        </div>
        ${bal == null ? `<div style="font-size:0.8rem;color:var(--text-muted);margin:-6px 0 14px">${start?.date ? `เริ่มนับยอดตั้งแต่ ${formatDate(start.date)} ช่วงก่อนหน้านั้นจึงไม่มียอดคงเหลือ` : `ยังไม่ตั้งยอดยกมา จึงยังบอกยอดคงเหลือไม่ได้${canManage ? ' กด ✏️ ยอดยกมา ใส่เงินในบัญชีวันที่เริ่มนับ' : ''}`}</div>` : ''}
        ${bank.length ? `<div class="card card-lift" data-nav="/finance" role="link" tabindex="0" style="padding:10px 14px;margin-bottom:14px;cursor:pointer;--tone:var(--warning);font-size:0.82rem;line-height:1.6">🏦 ไฟแนนซ์ยังไม่โอนค่ารถ ${bank.length} คัน รวม <b>${formatCurrency(bank.reduce((a, x) => a + Number(x.b.financeAmount), 0))}</b> รอนานสุด ${bank[0].days} วัน${bal != null ? '<br>ยอดคงเหลือข้างบนยังไม่นับเงินก้อนนี้ พอกดรับโอนแล้วจะนับให้เอง' : ''} ›</div>` : ''}
        ${nDouble ? `<div class="card" style="padding:10px 14px;margin-bottom:14px;--tone:var(--warning);font-size:0.82rem">⚠️ มี ${nDouble} รายการที่กรอกเองยอดตรงกับที่ระบบดึงมา อาจนับซ้ำ ดูที่ป้าย "อาจซ้ำ" ถ้าซ้ำกดแก้แล้วลบได้</div>` : ''}
        ${aheadHtml(today)}
        ${bars(list)}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px;margin-bottom:16px">${split(list, 'income', '💰 เงินเข้าจากไหน')}${split(list, 'expense', '💸 เงินออกไปไหน')}</div>
        <div style="display:flex;gap:6px;margin-bottom:10px">${Object.entries({ all: 'ทั้งหมด', income: 'เงินเข้า', expense: 'เงินออก' }).map(([k, l]) => `<button class="btn btn-sm ${type === k ? 'btn-primary' : 'btn-secondary'}" data-type="${k}">${l}</button>`).join('')}</div>
        <div class="card" style="padding:4px 14px">
          ${shown.slice(0, limit).map(r => `<div style="display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1;min-width:0"><div style="font-size:0.86rem;overflow-wrap:anywhere">${escHtml(r.desc || LABEL[r.cat] || '')}${r.manual && r.spread > 1 ? ` · คิดกำไรเฉลี่ย ${Number(r.spread)} เดือน` : ''}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px">${formatDate(r.date)} · ${LABEL[r.cat] || escHtml(r.cat || '')} · ${escHtml(r.from)}${doubles.has(r.id) ? ' <span class="badge badge-warning" style="font-size:0.65rem">อาจซ้ำ</span>' : ''}</div></div>
            <b style="white-space:nowrap;color:var(--${r.type === 'income' ? 'success' : 'danger'})">${r.type === 'income' ? '+' : '−'}${formatCurrency(r.amount)}</b>
            ${r.manual && canManage ? `<button class="btn btn-xs btn-secondary" data-edit="${escHtml(r.id)}" aria-label="แก้ไข">✏️</button>` : ''}</div>`).join('') || '<div class="empty-state" style="padding:28px"><div class="empty-icon">💸</div><div class="empty-title">ช่วงนี้ยังไม่มีรายการ</div></div>'}
          ${shown.length > limit ? `<button class="btn btn-secondary" id="cf-more" style="margin:12px auto;display:block">ดูเพิ่มอีก ${shown.length - limit} รายการ</button>` : ''}
        </div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:10px">ค่ารถและต้นทุนรถนับวันส่งมอบ${carDesk ? ` เงินจองและดาวน์ที่รับที่จุดรับเงิน ${carDesk} รายการรวมอยู่ในราคารถแล้ว จึงไม่นับซ้ำ` : ' เงินจองและดาวน์รวมอยู่ในราคารถแล้ว จึงไม่นับซ้ำ'}</div>
      </div>`

    container.querySelectorAll('[data-period]').forEach(b => b.addEventListener('click', () => { period = b.dataset.period; limit = PAGE; render() }))
    container.querySelectorAll('[data-ahead]').forEach(b => b.addEventListener('click', () => { ahead = +b.dataset.ahead; render() }))
    container.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => { type = b.dataset.type; limit = PAGE; render() }))
    container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openRecord(FORM, raw.manual.find(x => x.id === b.dataset.edit), { reload: load })))
    container.querySelector('[data-nav="/finance"]')?.addEventListener('click', () => navigate('/finance'))
    container.querySelector('#cf-more')?.addEventListener('click', () => { limit += PAGE; render() })
    container.querySelector('#cf-new')?.addEventListener('click', () => openRecord(FORM, null, { reload: load }))
    container.querySelector('#cf-start')?.addEventListener('click', askStart)
    container.querySelector('#cf-export')?.addEventListener('click', () => {
      if (!list.length) { showToast('ช่วงนี้ยังไม่มีรายการ', 'warning'); return }
      exportToExcel(list.map(r => ({ 'วันที่': formatDate(r.date), 'หมวด': (LABEL[r.cat] || r.cat || '').replace(/^\S+ /, ''), 'รายการ': r.desc, 'เงินเข้า': r.type === 'income' ? r.amount : '', 'เงินออก': r.type === 'expense' ? r.amount : '', 'ที่มา': r.from })), `กระแสเงินสด_${period}`)
    })
  }

  function askStart() {
    openModal({
      title: '✏️ ยอดยกมา', size: 'sm', confirmText: 'บันทึก',
      body: `<div style="display:grid;gap:12px"><div class="input-group" style="margin:0"><label class="input-label" for="cs-date">เริ่มนับวันที่</label><input class="input" type="date" id="cs-date" value="${escHtml(start?.date || '')}"></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="cs-amt">เงินที่มีตอนเริ่มวันนั้น (บาท)</label><input class="input" type="number" inputmode="decimal" step="any" id="cs-amt" value="${start ? start.amount : ''}"></div>
        <div style="font-size:0.78rem;color:var(--text-muted)">ระบบจะบวกลบต่อจากวันนี้เป็นต้นไป รายการก่อนหน้าถือว่าอยู่ในยอดนี้แล้ว</div></div>`,
      async onConfirm() {
        const date = document.getElementById('cs-date')?.value || '', v = document.getElementById('cs-amt')?.value.trim() || ''
        if (!date) { showToast('❗ เลือกวันที่เริ่มนับ', 'error'); return false }
        if (v === '') { showToast('❗ ใส่จำนวนเงิน', 'error'); return false }
        const amount = Number(v) < 0 ? Number(v) : toMoney(v)
        try { await setDocData('finance_settings', 'cash_flow', { startBalance: amount, startDate: date }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        start = { amount, date }; showToast('บันทึกยอดยกมาแล้ว', 'success'); render()
      },
    })
  }

  render()
  await load()
}
