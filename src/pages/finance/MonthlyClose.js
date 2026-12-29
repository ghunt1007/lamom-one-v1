import { loadPurchases } from '../../utils/billLoad.js'
/**
 * ปิดงบรายเดือน — ตัวเลขมาจากระบบ เติมเฉพาะรายการที่ระบบไม่มี
 * Route: /finance/monthly-close
 * (v1.0.3300) เดิมต้องพิมพ์ยอดขายและค่าใช้จ่ายเองทุกบรรทัด หน้าจึงขึ้น 0 ตลอดทั้งที่ระบบมีข้อมูลครบ
 */
import { formatCurrency, formatDate, monthBangkok, todayBangkok, toDateStr } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listAllDocs, listLive, listDocs, createDoc, softDelete, readDoc, setDocData, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { monFull } from '../../utils/monthShort.js'
import { dealJackets, pickFiles } from '../../utils/dealJacket.js'
import { monthCloseChecks } from '../../utils/monthCloseChecks.js'
import { profitOf } from '../../utils/moneyBook.js'
import { loadMoney } from '../../utils/moneyLoad.js'
import { openRecord } from '../../utils/recordForm.js'
import { spendItems, doublesIn, missingRegular, monthDrivers, closeLines, closeDiff } from '../../utils/moneyReview.js'
import { REMOVED_SETS, removedMoney } from '../../utils/removedMoney.js'
import { monthInterest, splitFloorPlanDocs } from '../../utils/floorPlan.js'
import { yearEndChecks } from '../../utils/yearEnd.js'
import { loadDebts } from '../../utils/debtLoad.js'
import { controlPoints } from '../../utils/controlPoints.js'
import { CASH_FORM, CASH_LABEL } from '../../utils/cashForm.js'

export default async function MonthlyClosePage(container) {
  const myGen = container.__routerGen
  let raw = null, cars = null, floor = [], gone = {}, items = [], closings = [], events = [], refunds = [], pos = [], warranty = null, trades = [], bank = null
  // ต้นเดือน งานที่ทำอยู่คือปิดเดือนก่อน
  let month = monthBangkok(Number(todayBangkok().slice(8)) <= 10 ? -1 : 0)

  // รายการใหม่ลงสมุดเงินเล่มเดียวกับกระแสเงินสด จึงขึ้นในกำไรขาดทุนด้วย
  const addForm = (pre = {}) => ({ ...CASH_FORM, defaults: () => ({ cat: 'rent', ...pre, date: month === monthBangkok() ? todayBangkok() : new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10) }) })
  const oldForm = {
    icon: '📅', editText: 'แก้รายการ', col: 'monthly_close_items', nameOf: r => r.name,
    fields: [{ key: 'name', label: 'รายการ', required: true }, { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true }],
    formValue: r => ({ ...r, amount: Math.abs(Number(r.amount) || 0) }),
    toSave: (row, r) => ({ name: row.name, amount: r.amount < 0 ? -row.amount : row.amount }),
  }

  async function load() {
    const f = companyScopeFilters(), get = (c, by, n) => listLive(c, f, by, 'desc', n).catch(() => [])
    const [cr, d, i, c, e, rf, po, wc, tr] = await Promise.all([listLive('bookings', f, 'createdAt', 'desc', 3000).catch(() => null), loadMoney(['sales', 'deposits', 'loans', 'refunds', 'taxes', 'jobs', 'shop', 'assets', 'claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual', 'consign', 'used', 'policies', 'programs', 'warranty', 'cancelled', 'drops']), get('monthly_close_items', 'createdAt', 1000), get('financial_closings', 'period', 200), listDocs('compliance_events', f, 'dueDate', 'asc', 500).catch(() => []), get('refund_requests', 'date', 1000), listLive('purchase_orders', f, 'requestDate', 'desc', 1000).catch(() => null), listLive('warranty_claims', [], 'submitted', 'desc', 500).catch(() => null), get('trade_ins', 'date', 2000)])
    const off = (c, field, val, by) => listDocs(c, [...f, [field, '==', val]], by, 'desc', 500).catch(() => [])
    const [fl, bt, ...rm] = await Promise.all([get('floor_plan', 'drawDate', 2000), listLive('bank_transactions', f, 'date', 'desc', 5000).catch(() => null), ...REMOVED_SETS.map(([c, , , , st]) => Promise.all([off(c, 'deleted', true, 'deletedAt'), st ? off(c, 'status', st, 'cancelledAt') : c === 'accessory_sales' ? off(c, 'cancelled', true, 'cancelledAt') : []]))])
    floor = fl; bank = bt; gone = Object.fromEntries(REMOVED_SETS.map(([c], k) => [c, [...new Map(rm[k].flat().map(r => [r.id, r])).values()]]))
    if (container.__routerGen !== myGen) return
    raw = d; cars = cr; items = i; closings = c; events = e; refunds = rf; pos = po; warranty = wc; trades = tr
    render()
  }

  const line = (label, v, x = {}) => `<div style="display:flex;justify-content:space-between;overflow-x:visible;gap:12px;padding:9px 0;border-bottom:1px solid var(--border);font-size:${x.big ? '0.95' : '0.85'}rem;${x.big ? 'font-weight:700' : ''}"><span style="flex:1 1 0;min-width:0">${label}${x.sub ? `<br><span style="font-size:0.72rem;font-weight:400;color:var(--text-muted)">${x.sub}</span>` : ''}</span><span style="white-space:nowrap;${x.color ? `color:var(--${x.color});` : ''}">${v}</span></div>`

  // (v1.0.3330) ระบบตรวจให้ก่อนปิดงบ: อาจจ่ายซ้ำ · ค่าใช้จ่ายประจำที่ยังไม่ลง · อะไรทำให้ยอดต่างจากเดิม
  const CASH_CAT = { rent: 'rent', marketing: 'marketing', utility: 'utilities' }
  let regular = []
  function reviewHtml(locked) {
    const today = todayBangkok(), dbl = doublesIn(spendItems(raw), month), why = monthDrivers(raw, month, today)
    regular = missingRegular(raw, month, today)
    const r = (icon, text, btn = '') => `<div style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.85rem"><span>${icon}</span><span style="flex:1;min-width:0;overflow-wrap:anywhere">${text}</span>${btn}</div>`
    const sub = t => `<br><span style="font-size:0.75rem;color:var(--text-muted)">${t}</span>`, one = x => `${escHtml(x.from)}${x.who ? ` ${escHtml(x.who)}` : ''} ${formatDate(x.date)}`
    const risk = controlPoints({ ...raw, bookings: cars || [], refunds, pos: pos || [], warranty, trades, removed: removedMoney(gone, month) }, month, today)
    const { cfg, units } = splitFloorPlanDocs(floor), int = monthInterest(units, cfg, month, today) || 0, intIn = Math.round((raw.manual || []).filter(m => m && !m.deleted && m.type === 'expense' && /ดอกเบี้ย/.test(m.desc || '') && String(m.date || '').startsWith(month)).reduce((a, m) => a + (Number(m.amount) || 0), 0))
    const rows = [
      ...(int > intIn ? [r('🏦', `<a href="/dms/floorplan" style="color:inherit">ดอกเบี้ยรถในสต็อกเดือนนี้ราว <b>${formatCurrency(int)}</b></a>${sub(`${intIn ? `ลงรายจ่ายแล้ว ${formatCurrency(intIn)}` : 'ยังไม่อยู่ในรายจ่าย'} กำไรจริงจึงน้อยกว่าที่เห็นราว ${formatCurrency(int - intIn)}`)}`)] : []),
      ...risk.map(x => r(x.icon, `<a href="${x.link}" style="color:inherit">${escHtml(x.text)}</a>${sub(escHtml(x.sub))}`)),
      ...dbl.slice(0, 8).map(({ a, b }) => r('⚠️', `อาจจ่ายซ้ำ <b>${formatCurrency(a.amt)}</b> ${escHtml(a.text || b.text)}${sub(`${one(a)} กับ ${one(b)}`)}`)),
      ...regular.map((m, i) => r('🔁', `ยังไม่มี<b>${escHtml(m.label.replace(/^\S+\s/, ''))}</b> ทั้งที่ลงทุกเดือน${sub(`ปกติราว ${formatCurrency(m.usual)}`)}`, locked || !CASH_CAT[m.cat] ? '' : `<button class="btn btn-sm btn-secondary" data-regular="${i}" style="flex:none">ลงรายการ</button>`)),
      ...why.map(d => r(d.diff > 0 ? '📈' : '📉', `${escHtml(d.label.replace(/^\S+\s/, ''))} ${d.diff > 0 ? 'สูงกว่า' : 'ต่ำกว่า'}ปกติ <b>${formatCurrency(Math.abs(d.diff))}</b>${sub(`${formatCurrency(d.now)} จากปกติ ${formatCurrency(d.avg)}${d.top ? ` ก้อนใหญ่สุดคือ ${escHtml(d.top)}` : ''}`)}`)),
    ]
    return rows.length ? `<div class="card" style="padding:14px 16px"><b>🔎 ระบบตรวจให้</b>${rows.join('')}${dbl.length > 8 ? `<div style="font-size:0.78rem;color:var(--text-muted);padding-top:8px">อาจจ่ายซ้ำอีก ${dbl.length - 8} คู่</div>` : ''}</div>` : ''
  }

  // (v1.0.3332) 📦 ไฟล์เดียวให้สำนักงานบัญชี บอกก่อนว่าอะไรยังขาด
  async function openPack() {
    const f = companyScopeFilters(), miss = [...raw.missing], get = (c, by, name) => listLive(c, f, by, 'desc', 2000).catch(() => { miss.push(name); return [] })
    const [{ accountantPack }, { exportMultiSheet }, pos, certs, bank, assets, debts] = await Promise.all([import('../../utils/accountantPack.js'), import('../../utils/importExport.js'), loadPurchases().catch(() => { miss.push('ใบสั่งซื้อ'); return [] }), get('withholding_tax_certs', 'paymentDate', 'หัก ณ ที่จ่าย'), get('bank_transactions', 'date', 'รายการธนาคาร'), get('assets', 'purchaseDate', 'สินทรัพย์'), import('../../utils/debtLoad.js').then(m => m.loadDebts()).catch(() => { miss.push('ลูกหนี้'); return [] })])
    // (v1.0.3340) รถคงเหลือ ณ สิ้นเดือนนั้น (เดือนที่ยังไม่จบ = ณ วันนี้) · อ่านไม่ครบ = ไม่ใส่แผ่นนี้
    const cut = [new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10), todayBangkok()].sort()[0]
    const { stock, open } = await Promise.all([listAllDocs('vehicles', f, 'arrivedAt', 'desc'), listAllDocs('bookings', f, 'createdAt', 'desc'), listLive('used_cars', [], 'date', 'desc', 2000), import('../../utils/stockAsOf.js'), import('../../utils/openBalances.js')])
      .then(([vehicles, bookings, used, m, o]) => ({ stock: m.stockAsOf({ vehicles, bookings, used }, cut), open: o.openBalances({ bookings, orders: pos, claims: raw.claims, payroll: raw.payroll, deposits: raw.deposits }, cut) })).catch(() => { miss.push('รถคงเหลือและยอดค้าง'); return {} })
    if (container.__routerGen !== myGen) return
    // (v1.0.3374) รหัสบัญชีของสำนักงานบัญชี ใส่ครั้งเดียวใช้ทุกเดือน
    const { ACCOUNTS } = await import('../../utils/journalBook.js'), saved = (await readDoc('finance_settings', 'journal_codes').catch(() => null))?.codes || {}
    const more = await import('../../utils/vatLoad.js').then(m => m.loadVatMore(raw.sales)).catch(() => { miss.push('ภาษีขายของรายได้อื่น'); return null })
    const make = codes => accountantPack(raw, { ym: month, today: todayBangkok(), pos, certs, bank, items, missing: miss, labels: CASH_LABEL, assets, stock, open, debts, codes, more })
    const { sheets, todo, accounts } = make(saved), coded = accounts.filter(a => saved[a]).length
    if (container.__routerGen !== myGen) return
    openModal({
      title: `📦 ชุดส่งสำนักงานบัญชี ${monFull(month)}`, size: 'sm', confirmText: '📥 ดาวน์โหลด Excel',
      body: `<div style="font-size:0.85rem">ไฟล์เดียว ${sheets.length} แผ่น<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 14px">${sheets.map(s => `<span class="badge badge-secondary">${escHtml(s.name)}</span>`).join('')}</div>${accounts.length ? `<details style="margin-bottom:14px"><summary style="cursor:pointer;padding:8px 0"><b>🔢 รหัสบัญชีสำหรับสมุดรายวัน</b> ใส่แล้ว ${coded}/${accounts.length}</summary><div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px">ถามรหัสจากสำนักงานบัญชี ใส่ครั้งเดียวใช้ได้ทุกเดือน เว้นว่างไว้ก่อนก็ได้</div>${accounts.map(a => `<label style="display:flex;gap:10px;align-items:center;padding:4px 0"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(ACCOUNTS[a])}</span><input class="input" data-acc="${a}" value="${escHtml(saved[a] || '')}" style="width:104px;flex:none" autocomplete="off"></label>`).join('')}</details>` : ''}${open?.rows.length ? `<b>ยอดค้าง ณ ${formatDate(cut)}</b>${Object.entries(open.sums).map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--border)"><span>${k}</span><b>${formatCurrency(v)}</b></div>`).join('')}<div style="height:14px"></div>` : ''}${todo.length ? `<b>⚠️ ยังขาดหรือควรตรวจ</b>${todo.map(t => `<div style="padding:7px 0;border-bottom:1px solid var(--border);overflow-wrap:anywhere">${escHtml(t)}</div>`).join('')}<div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">ดาวน์โหลดได้เลย รายการนี้อยู่ในแผ่นแรกให้ผู้ทำบัญชีเห็นด้วย</div>` : '✅ ไม่พบเรื่องที่ขาด'}</div>`,
      async onConfirm() {
        const codes = { ...saved }
        document.querySelectorAll('[data-acc]').forEach(i => { const v = i.value.trim(); if (v || codes[i.dataset.acc]) codes[i.dataset.acc] = v })
        if (JSON.stringify(codes) !== JSON.stringify(saved)) try { await setDocData('finance_settings', 'journal_codes', { codes }) } catch { showToast('เก็บรหัสบัญชีไม่สำเร็จ แต่ไฟล์นี้ใส่รหัสให้แล้ว', 'warning') }
        try { await exportMultiSheet(make(codes).sheets, `บัญชี_${month}.xlsx`); showToast('📥 ดาวน์โหลดแล้ว', 'success') } catch { showToast('สร้างไฟล์ไม่สำเร็จ', 'error'); return false } },
    })
  }

  // (v1.0.3338) รถที่ส่งมอบเดือนนี้ คันไหนยังขาดข้อมูลหรือเงินอะไร
  // (v1.0.3398) สุ่มเปิดแฟ้มกระดาษเทียบกับในระบบ
  function filesHtml() {
    const l = cars ? pickFiles(cars, month) : [], done = l.filter(b => b.fileCheck?.at).length
    if (!l.length) return ''
    return `<div class="card" style="padding:14px 16px"><b>🎲 สุ่มตรวจแฟ้มจริง ${done}/${l.length} คัน</b>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">เปิดแฟ้มเอกสารเทียบชื่อ ราคา ส่วนลด ยอดจัด และเงินที่รับ กับในใบจอง</div>
      ${l.map(b => { const f = b.fileCheck; return `<div style="padding:10px 0;border-bottom:1px solid var(--border);font-size:0.85rem;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><a href="/crm/bookings?id=${encodeURIComponent(b.id)}" style="flex:1 1 150px;min-width:0;color:inherit;overflow-wrap:anywhere">${escHtml(b.custName || b.bookingNo || '-')} <span style="color:var(--text-muted)">${escHtml(b.model || '')}${b.salesName ? ` · ขายโดย ${escHtml(b.salesName)}` : ''}</span></a>${f?.at
        ? `<span class="badge badge-${f.ok ? 'success' : 'danger'}">${f.ok ? 'ตรงแล้ว' : 'ไม่ตรง'}</span><small style="flex-basis:100%;color:var(--text-muted)">${f.note ? `${escHtml(f.note)} · ` : ''}${escHtml(f.by || '')} ${formatDate(f.at)}</small>`
        : `<button class="btn btn-sm btn-secondary" data-fileok="${escHtml(b.id)}">✓ ตรง</button><button class="btn btn-sm btn-ghost" data-filebad="${escHtml(b.id)}">ไม่ตรง</button>`}</div>` }).join('')}</div>`
  }
  let allCars = false
  function jacketHtml() {
    const j = cars && dealJackets(cars, month, floor)
    if (!j?.cars) return ''
    const shown = allCars ? j.open : j.open.slice(0, 5)
    return `<div class="card" style="padding:14px 16px"><b>🚗 ปิดงานรายคัน ครบ ${j.ok}/${j.cars} คัน</b>
      ${j.open.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px">${j.by.map(([k, v]) => `<span class="badge badge-warning">${k} ${v} คัน</span>`).join('')}</div>` : '<div style="font-size:0.82rem;color:var(--success);margin-top:6px">ข้อมูลและเงินครบทุกคัน</div>'}
      ${shown.map(({ b, day, gaps }) => `<a href="/crm/bookings?id=${encodeURIComponent(b.id)}" style="display:block;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.85rem;color:inherit;text-decoration:none;overflow-wrap:anywhere">${escHtml(b.custName || b.bookingNo || '-')} <span style="color:var(--text-muted)">${escHtml(b.model || '')} · ${formatDate(day)}</span><br><span style="font-size:0.76rem;color:var(--warning)">ยังขาด ${gaps.join(', ')}</span></a>`).join('')}
      ${j.open.length > 5 && !allCars ? `<button class="btn btn-sm btn-ghost" id="mc-cars" style="margin-top:8px">ดูอีก ${j.open.length - 5} คัน</button>` : ''}</div>`
  }

  // (v1.0.3386) เดือน ธ.ค. มีงานปิดปีเพิ่ม โหลดเฉพาะเมื่อเปิดดูเดือนนั้น
  let year = null
  async function loadYear() {
    year = {}
    const f = companyScopeFilters(), get = (...a) => listLive(...a).catch(() => null)
    const [audits, parts, debts, people, pii] = await Promise.all([get('stock_audits', f, 'date', 'desc', 100), get('parts', f, 'name', 'asc', 3000), loadDebts().catch(() => null), get('staff', f, 'startDate', 'asc', 500), get('staff_pii', f, 'updatedAt', 'desc', 500)])
    year = { audits, parts, debts, staff: people && pii ? people.map(s => ({ ...s, nationalId: pii.find(p => p.id === s.id)?.nationalId })) : null }
    if (container.__routerGen === myGen) render()
  }
  function yearHtml() {
    if (!month.endsWith('-12')) return ''
    if (!year) loadYear()
    const l = yearEndChecks({ ...year, year: +month.slice(0, 4), today: todayBangkok(), sales: raw.missing.includes('ใบจอง') ? null : raw.sales, policies: raw.missing.includes('ค่าคอมประกัน') ? null : raw.policies, floor, bank }), ok = l.filter(c => c.ok).length
    return l.length ? `<div class="card" style="padding:14px 16px"><b>🎆 ปิดปี ${+month.slice(0, 4) + 543} ทำแล้ว ${ok}/${l.length}</b>${l.map(checkRow).join('')}</div>` : ''
  }
  const checkRow = c => `<a href="${c.link}" style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.85rem;color:inherit;text-decoration:none"><span>${c.ok ? '✅' : '⬜'}</span><span style="min-width:0">${escHtml(c.label)}<br><span style="font-size:0.72rem;color:var(--text-muted)">${escHtml(c.detail)}</span></span></a>`

  function render() {
    if (!raw) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'; return }
    const p = profitOf(raw, month), mine = items.filter(i => (i.period || monthBangkok()) === month), closed = closings.find(c => c.period === month)
    const plus = mine.filter(i => i.amount > 0).reduce((a, i) => a + i.amount, 0), minus = mine.filter(i => i.amount < 0).reduce((a, i) => a - i.amount, 0)
    const revenue = p.revenue + p.other + p.svc + plus, costs = p.cogs + p.opex + p.wages + minus, net = p.net == null ? null : revenue - costs
    const margin = net == null || !revenue ? null : Math.round(net / revenue * 1000) / 10
    // รายการเก่าที่เคยพิมพ์ยอดขายรถเอง จะซ้ำกับที่ระบบดึงมาตอนนี้
    const twice = p.revenue > 0 ? mine.filter(i => i.amount > 0 && /ขายรถ|ยอดขาย|รถใหม่/.test(`${i.name} ${i.category}`)) : []
    const checks = monthCloseChecks({ month, payroll: raw.payroll, claims: raw.claims, pos, bank, jobs: raw.missing.includes('งานซ่อม') ? null : raw.jobs, done: events.filter(e => !e.deleted && e.status === 'done' && e.key).map(e => e.key) }).items
    const left = checks.filter(c => !c.ok), old = closed && !(closed.lines && 'กำไรงานซ่อม' in closed.lines) ? p.svc : 0, // เดือนที่ปิดก่อนรุ่น 3377 ยังไม่รวมงานซ่อม ไม่ใช่มีคนแก้ย้อนหลัง
      drift = closed && net != null && Math.abs(net - old - (Number(closed.netProfit) || 0)) >= 1 ? net - old - (Number(closed.netProfit) || 0) : 0
    const lines = closeLines(p, plus - minus), moved = closed ? closeDiff(closed.lines, old ? { ...lines, 'กำไรงานซ่อม': 0 } : lines) : [] // ดูทีละบรรทัด เพราะบวกกับลบอาจหักกันจนกำไรเท่าเดิม
    const any = p.cars || p.opex || p.wages || mine.length, now = monthBangkok(), money = v => v == null ? 'รอต้นทุน' : formatCurrency(v)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">📅 ปิดงบรายเดือน</div><div class="page-subtitle">ตัวเลขดึงจากระบบให้ เติมเฉพาะรายการที่ระบบไม่มี เช่น ค่าเช่า</div></div>
          <div class="page-actions">${any ? '<button class="btn btn-secondary" id="mc-pack">📦 ส่งบัญชี</button>' : ''}${closed ? '<span class="badge badge-success" style="padding:8px 14px">🔒 ปิดงบแล้ว</span><button class="btn btn-secondary" id="mc-open">เปิดแก้ไขใหม่</button>' : `<button class="btn btn-secondary" id="mc-add">+ เพิ่มรายการ</button>${any ? '<button class="btn btn-primary" id="mc-close">🔒 ปิดงบเดือนนี้</button>' : ''}`}</div>
        </div></section>
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:14px">
          <button class="btn btn-sm btn-secondary" id="mc-prev" aria-label="เดือนก่อน">◀</button><b style="min-width:140px;text-align:center">${monFull(month)}</b><button class="btn btn-sm btn-secondary" id="mc-next" aria-label="เดือนถัดไป" ${month >= now ? 'disabled' : ''}>▶</button></div>
        ${raw.missing.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning);font-size:0.82rem">⚠️ อ่านไม่ได้: ${escHtml(raw.missing.join(', '))} ตัวเลขจึงยังไม่ครบ</div>` : ''}
        ${closed ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--${drift || moved.length ? 'warning' : 'success'});font-size:0.82rem">ปิดงบ${closed.closedAt ? `เมื่อ ${formatDate(toDateStr(closed.closedAt))}` : ''} โดย ${escHtml(closed.closedBy || '—')} กำไรที่บันทึกไว้ <b>${formatCurrency(closed.netProfit)}</b>${drift ? `<br>⚠️ ตัวเลขเปลี่ยนหลังปิดงบ ตอนนี้${drift > 0 ? 'มากกว่า' : 'น้อยกว่า'}เดิม ${formatCurrency(Math.abs(drift))}${moved.length ? '' : ' มีคนแก้ใบจองหรือค่าใช้จ่ายของเดือนนี้'}` : ''}${moved.length ? `${drift ? '' : '<br>⚠️ กำไรเท่าเดิม แต่มีรายการเปลี่ยนหลังปิดงบ'}${moved.slice(0, 5).map(x => `<br>• ${escHtml(x.label)} จาก ${formatCurrency(Math.abs(x.was))} เป็น ${formatCurrency(Math.abs(x.now))}`).join('')}${moved.length > 5 ? `<br>และอีก ${moved.length - 5} รายการ` : ''}` : ''}</div>` : ''}
        ${twice.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning);font-size:0.82rem">⚠️ "${escHtml(twice[0].name)}" ที่กรอกไว้น่าจะซ้ำกับยอดขายรถที่ระบบดึงมาแล้ว ถ้าซ้ำให้ลบออก</div>` : ''}
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 รายได้', formatCurrency(revenue), 'primary')}
          ${p.blind ? kpi('📉 ค่าใช้จ่าย ไม่รวมต้นทุนรถ', formatCurrency(costs - p.cogs), 'warning') : kpi('📉 ต้นทุนและค่าใช้จ่าย', formatCurrency(costs), 'warning')}
          ${kpi('📊 กำไรสุทธิ', money(net), net == null ? 'text-muted' : net >= 0 ? 'success' : 'danger')}
          ${kpi('📈 อัตรากำไรสุทธิ', margin == null ? '—' : margin + '%', margin == null ? 'text-muted' : margin >= 0 ? 'success' : 'danger')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px;align-items:start">
          <div style="display:grid;gap:14px"><div class="card" style="padding:14px 16px">
            <b>🧾 สรุปงบ</b>
            ${line(`ขายรถ ${p.cars} คัน`, formatCurrency(p.revenue))}
            ${line('ต้นทุนรถ', p.blind ? 'ยังไม่กรอก' : '−' + formatCurrency(p.cogs), { sub: p.gap ? `ยังขาดต้นทุน ${p.gap} จาก ${p.cars} คัน <button type="button" class="btn btn-xs btn-secondary" data-cost-fill>✏️ ใส่ต้นทุน</button>` : '' })}
            ${line('กำไรขั้นต้น', money(p.gross), { big: true })}
            ${p.other ? line('รายได้อื่น', formatCurrency(p.other), { sub: 'ค่าคอม รถมือสอง รถฝากขาย ของแต่ง และที่กรอกในกระแสเงินสด' }) : ''}
            ${p.service ? line('กำไรงานซ่อม', formatCurrency(p.svc), { sub: `รายได้ ${formatCurrency(p.service)} หักต้นทุนอะไหล่แล้ว${p.svcBlind ? ` · อะไหล่ ${formatCurrency(p.svcBlind)} ยังไม่ใส่ต้นทุน จึงไม่นับกำไร` : ''}` }) : ''}
            ${line('ค่าใช้จ่าย', '−' + formatCurrency(p.opex), { sub: p.opexBy.slice(0, 5).map(([k, v]) => `${escHtml(k)} ${formatCurrency(v)}`).join('<br>') || 'ยังไม่มีรายการที่อนุมัติ' })}
            ${line('เงินเดือนที่จ่ายแล้ว', '−' + formatCurrency(p.wages))}
            ${mine.map(i => `<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">${line(escHtml(i.name), (i.amount < 0 ? '−' : '+') + formatCurrency(Math.abs(i.amount)), { sub: `กรอกเอง${i.responsible ? ` · ${escHtml(i.responsible)}` : ''}` })}</div>${closed ? '' : `<button class="btn btn-xs btn-secondary" data-item="${escHtml(i.id)}" aria-label="แก้ไข">✏️</button>`}</div>`).join('')}
            ${line('กำไรสุทธิ', money(net), { big: true, color: net == null ? 'text-muted' : net >= 0 ? 'success' : 'danger' })}
          </div>
          <div class="card" style="padding:14px 16px">
            <b>✅ ก่อนปิดงบ ทำแล้ว ${checks.length - left.length}/${checks.length}</b>
            ${checks.map(checkRow).join('')}
          </div>${yearHtml()}</div>
          <div style="display:grid;gap:14px;align-content:start">${reviewHtml(!!closed)}${jacketHtml()}${filesHtml()}</div>
        </div>
      </div>`

    const go = n => { const [y, m] = month.split('-').map(Number), t = y * 12 + m - 1 + n; month = `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; render() }
    const on = (id, fn) => container.querySelector(id)?.addEventListener('click', fn)
    on('#mc-prev', () => go(-1)); on('#mc-next', () => go(1))
    on('#mc-pack', openPack)
    container.querySelectorAll('[data-fileok]').forEach(b => b.addEventListener('click', async () => {
      const car = cars.find(x => x.id === b.dataset.fileok), fileCheck = { ok: true, by: myName(), at: new Date().toISOString() }
      b.disabled = true
      try { await updateDocData('bookings', car.id, { fileCheck }); car.fileCheck = fileCheck; showToast('✅ บันทึกว่าแฟ้มตรงแล้ว', 'success'); render() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('[data-filebad]').forEach(b => b.addEventListener('click', () => openRecord({
      icon: '🎲', editText: 'แฟ้มไม่ตรงกับในระบบ', col: 'bookings', step: true, nameOf: r => r.custName, fields: [{ key: 'note', label: 'ตรงไหนไม่ตรง', type: 'textarea', required: true }],
      formValue: () => ({}), toSave: r => ({ fileCheck: { ok: false, note: r.note, by: myName(), at: new Date().toISOString() } }),
    }, cars.find(x => x.id === b.dataset.filebad), { reload: load })))
    on('#mc-cars', () => { allCars = true; render() })
    on('#mc-add', () => openRecord(addForm(), null, { reload: load }))
    container.querySelectorAll('[data-item]').forEach(b => b.addEventListener('click', () => openRecord(oldForm, items.find(x => x.id === b.dataset.item), { reload: load })))
    container.querySelectorAll('[data-regular]').forEach(b => b.addEventListener('click', () => { const m = regular[+b.dataset.regular]; openRecord(addForm({ cat: CASH_CAT[m.cat], desc: m.label.replace(/^\S+\s/, ''), amount: m.usual }), null, { reload: load }) }))
    on('#mc-open', async () => {
      if (!await confirmDialog({ title: 'เปิดแก้ไขใหม่', message: `เปิดงบ ${monFull(month)} ให้แก้ได้อีกครั้ง? ตัวเลขที่บันทึกตอนปิดงบจะถูกลบ แล้วกดปิดใหม่ได้`, confirmText: 'เปิดแก้ไข' })) return
      try { await softDelete('financial_closings', closed.id); showToast('เปิดงบให้แก้แล้ว', 'success'); await load() } catch { showToast('ทำไม่สำเร็จ', 'error') }
    })
    on('#mc-close', () => openModal({
      title: `🔒 ปิดงบ ${monFull(month)}`, size: 'sm', confirmText: '🔒 ปิดงบ',
      body: `<div style="font-size:0.88rem">กำไรสุทธิ <b>${money(net)}</b>${p.gap && !p.blind ? `<br><span style="color:var(--warning)">ยังขาดต้นทุนรถ ${p.gap} คัน กำไรจริงอาจสูงกว่านี้</span>` : ''}${left.length ? `<br><span style="color:var(--warning)">ยังไม่เสร็จ: ${escHtml(left.map(c => c.label).join(', '))}</span>` : ''}${month >= now ? '<br><span style="color:var(--warning)">เดือนนี้ยังไม่จบ</span>' : ''}<br><br>ระบบจะเก็บตัวเลขชุดนี้ไว้ และเตือนถ้ามีใครแก้ข้อมูลของเดือนนี้ทีหลัง</div>`,
      async onConfirm() {
        if (net == null) { showToast('❗ ใส่ต้นทุนรถก่อน จึงจะรู้กำไร', 'error'); return false }
        try { await createDoc('financial_closings', { period: month, closedAt: new Date().toISOString(), closedBy: myName(), revenue, costs: -costs, netProfit: net, margin: margin ?? 0, lines, companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(`✅ ปิดงบ ${monFull(month)} แล้ว`, 'success'); await load()
      },
    }))
  }

  render()
  await load()
}
