import { loadPurchases } from '../../utils/billLoad.js'
/**
 * กระทบยอดธนาคาร
 * Route: /finance/bank-recon
 * (v1.0.3330) เสนอคู่พร้อมเหตุผล บันทึกเมื่อกดยืนยันเท่านั้น · นำเข้าไฟล์เดิมซ้ำไม่เพิ่มรายการ · บอกเงินโอนที่รับแล้วแต่ไม่เห็นในธนาคาร
 */
import { isOpenInvoice, invoiceLeft } from '../../utils/cashierFlow.js'
import { formatCurrency, formatDate, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { acctOf, bankChain, chainsByAcct } from '../../utils/bankChain.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { parseCSV, excelTables } from '../../utils/importExport.js'
import { decodeText } from '../../utils/textDecode.js'
import { bankRows } from '../../utils/bankCsv.js'
import { newBankRows, suggestMatches } from '../../utils/bankMatch.js'
import { bankBooks, finArrived } from '../../utils/bankBooks.js'
import { OTHERS, othersFor, otherPlan, otherCash, typedAlready } from '../../utils/bankOther.js'
import { markPaid, undoPay } from '../../utils/payForm.js'
import { hasBill } from '../../utils/payables.js'
import { creditPlan, creditRows, paidNet } from '../../utils/vendorCredit.js'
import { myName } from '../../utils/myName.js'
import { loadMoney } from '../../utils/moneyLoad.js'
import { kpi } from '../../utils/kpiCard.js'
import { bankSlipMatch, bankSlipLines } from '../../utils/bankSlipMatch.js'
import { confirmBankSlips } from '../../utils/bankSlipConfirm.js'

const OTHER = 'MISC'
const gapText = g => `${g.from === g.to ? `วันที่ ${formatDate(g.from)}` : `ระหว่าง ${formatDate(g.from)} ถึง ${formatDate(g.to)}`} ขาดไปสุทธิ ${g.diff > 0 ? '+' : '-'}${formatCurrency(Math.abs(g.diff))}`
const KIND = { pay: '💵 รับเงินแล้ว', invoice: '📄 ใบแจ้งหนี้', claim: '🧾 ใบเบิก', cnback: '↩ ผู้ขายโอนคืน', po: '📦 ใบสั่งซื้อ', drop: '🏦 นำเงินสดฝาก', fin: '🚗 ค่ารถจากไฟแนนซ์', finwait: '🚗 ค่ารถที่รอไฟแนนซ์โอน', refund: '↩️ คืนเงินลูกค้า', wage: '👥 เงินเดือน', tax: '🏛 นำส่งภาษี', loan: '💸 พนักงานเบิก', comm: '🤝 ค่าคอมที่รับ', brand: '🏭 เงินจากค่าย', dep: '💵 มัดจำ', depout: '↩️ คืนมัดจำ', manual: '✍️ กรอกเอง', bill: '📦 บิลที่ค้างจ่าย', claimwait: '🧾 ใบเบิกที่รอจ่าย', other: '🏦' }
// (v1.0.3389) ยืนยันคู่แล้วลงให้ที่ใบนั้นด้วย ไม่ต้องไปกดซ้ำอีกหน้า
const WRITES = { finwait: 'ค่ารถที่รอไฟแนนซ์โอน', bill: 'บิลผู้ขายที่ค้างจ่าย', claimwait: 'ใบเบิกที่รอจ่าย', other: 'ค่าธรรมเนียมและดอกเบี้ย' }, DONE = { finwait: 'fin', bill: 'po', claimwait: 'claim' }

// สิ่งที่ควรเห็นในบัญชีธนาคาร: เงินโอนที่จุดรับเงิน ใบแจ้งหนี้ค้าง ใบเบิกที่จ่ายแล้ว ใบสั่งซื้อที่รับของแล้ว
async function loadBooks() {
  const f = companyScopeFilters(), missing = []
  const get = (name, ...a) => listLive(...a).catch(() => { missing.push(name); return [] })
  const [pays, invoices, claims, pos, drops, bookings, more] = await Promise.all([
    get('จุดรับเงิน', 'cashier_payments', f, 'time', 'desc', 2000), get('ใบแจ้งหนี้', 'invoices', f, 'date', 'desc', 1000),
    get('ใบเบิก', 'expense_claims', f, 'date', 'desc', 1000), loadPurchases().catch(() => { missing.push('ใบสั่งซื้อ'); return [] }), get('นำเงินสดฝาก', 'cash_deposits', f, 'savedAt', 'desc', 1000),
    get('ใบจอง', 'bookings', f, 'createdAt', 'desc', 5000), loadMoney(['policies', 'programs', 'warranty', 'payroll', 'deposits', 'loans', 'refunds', 'taxes', 'manual']),
  ])
  missing.push(...more.missing)
  const cut = creditPlan(pos).of // (v1.0.3392) ยอดที่โอนจริงหลังหักใบลดหนี้
  return { missing, manual: more.manual, pos, books: [
    ...bankBooks({ ...more, bookings }, todayBangkok()),
    ...pays.filter(p => p.method === 'transfer' || (p.method === 'cheque' && p.cheque)).map(p => ({ id: p.id, kind: 'pay', cheque: p.cheque && !p.cheque.clearedAt ? p.cheque : null, chequeWas: p.cheque || null, amount: Number(p.amount) || 0, date: p.cheque ? p.cheque.clearedAt || p.cheque.date : ymdBangkok(p.time), name: p.customer, no: p.ref === 'MISC' ? '' : p.ref, desc: [p.customer, p.desc !== '—' && p.desc].filter(Boolean).join(' · ') || 'รับโอน' })),
    ...drops.map(d => ({ id: d.id, kind: 'drop', amount: Number(d.amount) || 0, date: d.date, name: '', desc: `นำเงินสดฝาก โดย ${d.by || '-'}` })),
    ...invoices.filter(isOpenInvoice).map(i => ({ id: i.id, kind: 'invoice', amount: invoiceLeft(i), date: String(i.date || '').slice(0, 10), name: i.custName, no: i.no, desc: [i.no, i.custName].filter(Boolean).join(' · ') || 'ใบแจ้งหนี้' })),
    ...claims.filter(c => c.status === 'paid').map(c => ({ id: c.id, kind: 'claim', amount: -(Number(c.amount) || 0), date: String(c.paidDate || c.date || '').slice(0, 10), name: c.staffName, desc: [c.staffName, c.desc].filter(Boolean).join(' · ') || 'ใบเบิก' })),
    ...claims.filter(c => c.status === 'approved' && !c.payrollMonth).map(c => ({ id: c.id, kind: 'claimwait', amount: -(Number(c.amount) || 0), date: String(c.date || '').slice(0, 10), name: c.staffName, desc: [c.staffName, c.desc].filter(Boolean).join(' · ') || 'ใบเบิก' })),
    ...pos.filter(p => (p.status === 'received' || p.paidDate) && Number(p.billAmount || p.amount) > 0).map(p => ({ id: p.id, kind: hasBill(p) && !p.paidDate ? 'bill' : 'po', amount: !hasBill(p) ? -Number(p.amount) : p.paidDate ? -paidNet(p) : -Math.round((Number(p.billAmount) - (cut.get(p.id)?.sum || 0)) * 100) / 100, date: p.paidDate || (hasBill(p) && p.billDate) || p.dueDate || ymdBangkok(p.requestDate), name: p.supplier, no: p.billNo || '', desc: [p.supplier, p.billNo, p.title].filter(Boolean).join(' · ') || 'ใบสั่งซื้อ' })).filter(b => b.amount),
    ...creditRows(pos).filter(c => c.backDate).map(c => ({ id: 'cn:' + c.id, kind: 'cnback', amount: c.amt, date: c.backDate, name: c.po.supplier, no: c.no, desc: [c.po.supplier, c.no].filter(Boolean).join(' · ') })),
  ] }
}

export default async function BankReconciliationPage(container) {
  const myGen = container.__routerGen
  let txns = [], books = [], missing = [], manual = [], pos = [], show = 'open', failed = false
  let plan = { sure: [], unsure: [] }
  let slips = null // (v1.0.2907) เงินเข้าที่ตรงกับสลิปในใบจองที่รอตรวจ
  const gone = () => container.__routerGen !== myGen

  async function loadData() {
    failed = false
    const [t, b, bk] = await Promise.all([
      listLive('bank_transactions', companyScopeFilters(), 'date', 'desc', 5000).catch(() => { failed = true; return [] }),
      loadBooks(),
      listLive('bookings', [...companyScopeFilters(), ['paymentVerifyStatus', '==', 'รอการเงินยืนยัน']], 'createdAt', 'desc', 500).catch(() => null),
    ])
    if (gone()) return
    txns = t; books = b.books; missing = b.missing; manual = b.manual || []; pos = b.pos
    slips = bk ? bankSlipMatch(txns, bk) : null
    // เงินก้อนที่เป็นของสลิปใบจองอยู่แล้ว ไม่เสนอคู่อื่นซ้ำ
    const held = new Set((slips?.ok || []).flatMap(x => x.txns))
    const rest = txns.filter(x => !held.has(x)); plan = suggestMatches(rest, books)
    plan.sure.push(...otherPlan(rest, plan))
    renderPage()
  }

  const amt = v => `<b style="white-space:nowrap;color:var(--${v >= 0 ? 'success' : 'danger'})">${v >= 0 ? '+' : ''}${formatCurrency(v)}</b>`
  const row = (left, right, tone, foot = '') => `<div class="card" style="padding:11px 13px;--tone:var(--${tone})"><div style="display:flex;gap:10px;justify-content:space-between;align-items:flex-start"><div style="flex:1;min-width:0;overflow-wrap:anywhere">${left}</div>${right}</div>${foot}</div>`
  const small = t => `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${t}</div>`
  const head = (t, sub = '') => `<div style="font-weight:700;margin:4px 0 8px">${t}${sub ? `<div style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">${sub}</div>` : ''}</div>`
  const labelOf = t => t.matched === OTHER ? 'รายการอื่น' : t.matchedLabel || (b => b ? `${KIND[b.kind]} ${b.desc}` : t.matched)(books.find(b => b.id === t.matched))
  // ลงที่ใบต้นทางก่อน ถ้าลงไม่ได้จะไม่จับคู่ จะได้กดใหม่ได้ · ยอดไม่เท่ากันจับคู่อย่างเดียว ไม่ลงว่าจ่ายแล้ว
  const save = async (t, b) => {
    if (b?.kind === 'finwait') await updateDocData('bookings', b.bookingId, { ...finArrived(t), __fromSheet: true })
    const date = String(t.date).slice(0, 10), same = b && Math.abs(t.amount - b.amount) < 0.01, chq = b?.kind === 'pay' && same && b.cheque, by = { matchedBy: myName(), matchedAt: new Date().toISOString() }
    if (chq) await updateDocData('cashier_payments', b.id, { cheque: { ...chq, clearedAt: date } }) // (v1.0.3401) เช็คเข้าบัญชีแล้ว
    if (b?.kind === 'other') {
      const cash = otherCash(t, b.other), old = cash?.type === 'expense' && typedAlready(manual, t.amount, date), id = cash ? old ? old.id : await createDoc('cash_flow', { ...cash, companyId: myEffectiveCompanyId() }) : ''
      return updateDocData('bank_transactions', t.id, { matched: id ? 'cf:' + id : OTHER, matchedLabel: OTHERS[b.other].label, matchedCash: old ? '' : id, ...by })
    }
    if (b?.kind === 'bill' && same) { const po = pos.find(p => p.id === b.id); if (po) await markPaid(po, { date, orders: pos, cash: po.cat !== 'vehicle' && !typedAlready(manual, t.amount, date) }) }
    if (b?.kind === 'claimwait' && same) await updateDocData('expense_claims', b.id, { status: 'paid', paidDate: date })
    await updateDocData('bank_transactions', t.id, { matched: b ? b.id : OTHER, matchedLabel: b ? `${KIND[same || b.kind === 'finwait' ? DONE[b.kind] || b.kind : b.kind]} ${b.desc}` : 'รายการอื่น', ...(chq ? { matchedWrote: 'cheque' } : DONE[b?.kind] && same ? { matchedWrote: b.kind } : {}), ...by })
  }

  function planHtml() {
    const { sure, unsure } = plan
    if (!sure.length && !unsure.length) return ''
    const writes = [...new Set(sure.map(s => WRITES[s.b.kind]).filter(Boolean))]
    return `<section class="card" style="padding:14px;margin-bottom:16px">
      ${head(`🤖 เจอคู่ที่น่าจะใช่ ${sure.length + unsure.length} รายการ`, writes.length ? `กดยืนยันแล้วลงให้เลยว่ารับหรือจ่ายแล้ว ได้แก่ ${writes.join(' ')}` : 'ยังไม่บันทึกจนกว่าจะกดยืนยัน')}
      <div style="display:grid;gap:8px">
      ${sure.map((s, i) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border-radius:10px;background:var(--surface-2);cursor:pointer">
        <input type="checkbox" data-sure="${i}" checked style="margin-top:3px;flex:none;width:18px;height:18px">
        <span style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:0.85rem">${escHtml(s.t.desc || 'ไม่มีรายละเอียด')} <span style="color:var(--text-muted)">${formatDate(s.t.date)}</span><br>${KIND[s.b.kind]} ${escHtml(s.b.desc)}<br><span style="font-size:0.75rem;color:var(--success)">✓ ${s.why.join(' · ')}</span></span>${amt(s.t.amount)}</label>`).join('')}
      ${unsure.slice(0, 20).map((u, i) => `<div style="padding:10px;border-radius:10px;background:var(--surface-2);font-size:0.85rem"><div style="display:flex;gap:10px;justify-content:space-between"><span style="min-width:0;overflow-wrap:anywhere">${escHtml(u.t.desc || 'ไม่มีรายละเอียด')} <span style="color:var(--text-muted)">${formatDate(u.t.date)}</span></span>${amt(u.t.amount)}</div>
        <select class="input" data-unsure="${i}" aria-label="เลือกคู่" style="margin-top:8px;width:100%"><option value="">🤔 ไม่แน่ใจ เลือกเองถ้ารู้</option>${u.options.map((o, k) => `<option value="${k}">${KIND[o.b.kind]} ${escHtml(o.b.desc)} (${formatDate(o.b.date)})</option>`).join('')}</select></div>`).join('')}
      </div>
      <button class="btn btn-primary" id="plan-ok" style="margin-top:12px"></button></section>`
  }

  function renderPage() {
    if (failed) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">📡</div><div class="empty-title">โหลดรายการธนาคารไม่สำเร็จ</div><button class="btn btn-primary" id="bk-retry">ลองใหม่</button></div></div>`
      container.querySelector('#bk-retry').addEventListener('click', loadData)
      return
    }
    const open = txns.filter(t => !t.matched), used = new Set(txns.map(t => t.matched)), days = txns.map(t => String(t.date).slice(0, 10)).sort()
    // บอกว่าเงินหายได้เฉพาะช่วงวันที่มี Statement แล้วเท่านั้น
    const maybe = new Set([...plan.sure.map(s => s.b), ...plan.unsure.flatMap(u => u.options.map(o => o.b))])
    const lost = books.filter(b => ['pay', 'fin', 'dep'].includes(b.kind) && !b.cheque && !used.has(b.id) && days.length && b.date >= days[0] && b.date < days.at(-1) && !maybe.has(b))
    const invoices = books.filter(b => b.kind === 'invoice' && !used.has(b.id))
    const list = show === 'open' ? open : show === 'done' ? txns.filter(t => t.matched) : txns
    const chip = (k, t) => `<button class="btn btn-sm ${show === k ? 'btn-primary' : 'btn-secondary'}" data-show="${k}" aria-pressed="${show === k}">${t}</button>`

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🏦 กระทบยอดธนาคาร</div>
            <div class="page-subtitle">${days.length ? `มีรายการธนาคาร ${formatDate(days[0])} ถึง ${formatDate(days.at(-1))}` : 'นำเข้ารายการเดินบัญชี แล้วระบบหาคู่ให้'}</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="import-btn">📥 นำเข้ารายการเดินบัญชี</button></div>
        </div></section>
        ${missing.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning)">⚠️ เปิดข้อมูลไม่ได้: ${missing.join(', ')} จึงยังไม่ได้หาคู่จากส่วนนี้</div>` : ''}
        ${txns.length ? `<div class="kpi-grid" style="margin-bottom:16px">
          ${kpi('จับคู่แล้ว', `${txns.length - open.length}/${txns.length}`, open.length ? 'primary' : 'success')}
          ${kpi('เงินเข้าที่ยังไม่รู้ว่าของใคร', formatCurrency(open.filter(t => t.amount > 0).reduce((a, t) => a + t.amount, 0)), open.some(t => t.amount > 0) ? 'warning' : 'success')}
          ${kpi('เงินออกที่ยังไม่รู้ว่าค่าอะไร', formatCurrency(open.filter(t => t.amount < 0).reduce((a, t) => a - t.amount, 0)), open.some(t => t.amount < 0) ? 'warning' : 'success')}
          ${kpi('รับโอนแล้วแต่ไม่เห็นในธนาคาร', `${lost.length} รายการ`, lost.length ? 'danger' : 'success')}
        </div>` : ''}
        ${chainsByAcct(txns.length < 5000 ? txns : txns.filter(t => String(t.date).slice(0, 10) > days[0])).map(c => `<div class="card" style="padding:11px 14px;margin-bottom:12px;--tone:var(--${c.gaps.length ? 'warning' : 'success'})"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>บัญชีลงท้าย ${escHtml(c.acct)}</b><b>${formatCurrency(c.close)}</b></div>${small(`ยอดคงเหลือในธนาคาร ณ ${formatDate(c.to)} · ${c.gaps.length ? '⚠️ รายการไม่ครบ' : `✅ รายการครบตั้งแต่ ${formatDate(c.from)}`}`)}${c.gaps.slice(0, 5).map(g => `<div style="font-size:0.8rem;margin-top:4px">${gapText(g)}</div>`).join('')}</div>`).join('')}
        ${bankSlipLines(slips).length ? `<div class="card" id="slip-match" style="padding:12px 14px;margin-bottom:14px;background:var(--success-dim, var(--surface-2))">
          <div style="font-size:0.84rem;line-height:1.7;overflow-wrap:anywhere">${bankSlipLines(slips).map(escHtml).join('<br>')}</div>
          ${slips.ok.length ? `<button class="btn btn-primary btn-sm" id="slip-ok-btn" style="margin-top:8px">✅ ยืนยันรับเงิน ${slips.ok.length} ใบ + แจ้งเซลส์</button>` : ''}
        </div>` : ''}
        ${planHtml()}
        ${!txns.length ? `<div class="empty-state"><div class="empty-icon">🏦</div><div class="empty-title">ยังไม่มีรายการธนาคาร</div><div class="empty-desc">โหลดไฟล์ CSV หรือ Excel จากแอปธนาคารมานำเข้า หรือโยนรูปให้ AI อ่านที่ <a href="/ai/doc-reader">อ่านเอกสาร</a></div></div>` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px;align-items:start">
          <div>${head('🏦 รายการธนาคาร')}
            <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:10px">${chip('open', `ยังไม่รู้ (${open.length})`)}${chip('done', `จับคู่แล้ว (${txns.length - open.length})`)}${chip('all', 'ทั้งหมด')}</div>
            <div style="display:grid;gap:8px">${list.slice(0, 200).map(t => {
              const b = t.matched && books.find(x => x.id === t.matched)
              return row(`<div style="font-weight:600;font-size:0.88rem">${escHtml(t.desc || 'ไม่มีรายละเอียด')}</div>${small(formatDate(t.date) + (t.matched ? ` · ✅ ${escHtml(labelOf(t))}${t.matchedBy ? ` · ${escHtml(t.matchedBy)}` : ''}` : ''))}`, amt(t.amount), t.matched ? 'success' : 'warning',
                `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${!t.matched ? `<button class="btn btn-sm btn-secondary" data-match="${escHtml(t.id)}">🔗 เลือกคู่</button>` : `${b?.kind === 'invoice' ? `<a class="btn btn-sm btn-primary" href="/finance/cashier?pay=invoice:${encodeURIComponent(b.id)}">💵 บันทึกรับเงินใบนี้</a>` : ''}${String(t.matched).startsWith('ใบจอง') ? '' : `<button class="btn btn-sm btn-ghost" data-unmatch="${escHtml(t.id)}">ยกเลิกคู่</button>`}`}</div>`)
            }).join('') || `<div class="empty-state" style="padding:24px"><div class="empty-icon">✅</div><div class="empty-title">${show === 'open' ? 'รู้ที่มาครบทุกรายการแล้ว' : 'ไม่มีรายการ'}</div></div>`}${list.length > 200 ? small(`แสดง 200 จาก ${list.length} รายการ`) : ''}</div></div>
          ${lost.length || invoices.length ? `<div>
            ${lost.length ? head('🚨 รับโอนแล้วแต่ไม่เห็นในธนาคาร', 'บันทึกว่าได้รับเงินแล้ว แต่ไม่มีเงินเข้ายอดนี้ในช่วงใกล้กัน ตรวจสลิปหรือใบโอนอีกครั้ง') + `<div style="display:grid;gap:8px;margin-bottom:16px">${lost.slice(0, 50).map(b => row(`<div style="font-weight:600;font-size:0.88rem">${escHtml(b.desc)}</div>${small(formatDate(b.date))}`, amt(b.amount), 'danger')).join('')}</div>` : ''}
            ${invoices.length ? `<details ${lost.length ? '' : 'open'}><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">📄 ใบแจ้งหนี้ที่ยังรอเงิน (${invoices.length})</summary><div style="display:grid;gap:8px">${invoices.slice(0, 50).map(b => row(`<div style="font-weight:600;font-size:0.88rem">${escHtml(b.desc)}</div>${small(formatDate(b.date))}`, amt(b.amount), 'primary')).join('')}</div></details>` : ''}
          </div>` : ''}
        </div>`}
      </div>`

    const $ = s => container.querySelector(s), all = (s, f) => container.querySelectorAll(s).forEach(f)
    all('[data-show]', b => b.addEventListener('click', () => { show = b.dataset.show; renderPage() }))
    const chosen = () => [...[...container.querySelectorAll('[data-sure]:checked')].map(c => plan.sure[+c.dataset.sure]),
      ...[...container.querySelectorAll('[data-unsure]')].filter(s => s.value !== '').map(s => ({ t: plan.unsure[+s.dataset.unsure].t, b: plan.unsure[+s.dataset.unsure].options[+s.value].b }))]
    const okBtn = $('#plan-ok'), count = () => { if (okBtn) { const n = chosen().length; okBtn.textContent = `✅ ยืนยัน ${n} คู่`; okBtn.disabled = !n } }
    count(); all('[data-sure],[data-unsure]', e => e.addEventListener('change', count))
    okBtn?.addEventListener('click', async () => {
      const list = chosen()
      if (new Set(list.map(x => x.b.id)).size < list.length) return showToast('❗ เลือกรายการเดียวกันให้เงินสองก้อน แก้ก่อนนะ', 'error')
      okBtn.disabled = true; okBtn.textContent = '⏳ กำลังบันทึก'
      let bad = 0
      for (const x of list) await save(x.t, x.b).catch(() => { bad++ })
      showToast(bad ? `จับคู่แล้ว ${list.length - bad} คู่ อีก ${bad} คู่บันทึกไม่สำเร็จ` : `✅ จับคู่แล้ว ${list.length} คู่`, bad ? 'warning' : 'success')
      await loadData()
    })
    $('#slip-ok-btn')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      const r = await confirmBankSlips(slips.ok, todayBangkok())
      for (const d of r.done) for (const t of d.txns) if (t.id) await updateDocData('bank_transactions', t.id, { matched: `ใบจอง ${d.b.bookingNo || d.b.custName || ''}`.trim() }).catch(() => {})
      showToast(`✅ ยืนยันรับเงิน ${r.done.length} ใบ${r.failed ? ` · ${r.failed} ใบไม่สำเร็จหรือมีสลิปใหม่ ตรวจเอง` : ' — แจ้งเซลส์แล้ว'}`, r.failed ? 'warning' : 'success')
      await loadData()
    })
    all('[data-unmatch]', b => b.addEventListener('click', async () => {
      const tx = txns.find(t => t.id === b.dataset.unmatch), m = String(tx?.matched || ''), po = tx?.matchedWrote === 'bill' && pos.find(p => p.id === m && p.paidDate)
      if (po) await undoPay(po)
      const undoClaim = tx?.matchedWrote === 'claimwait' && await confirmDialog({ title: 'ใบเบิกนี้ยังไม่ได้จ่ายใช่ไหม', message: 'ถ้าใช่ ใบเบิกจะกลับเป็นรอจ่าย', confirmText: 'ใช่ ยังไม่ได้จ่าย', cancelText: 'จ่ายแล้ว แค่จับคู่ผิด' })
      const undoFin = m.startsWith('fin:') && await confirmDialog({ title: 'ค่ารถคันนี้ยังไม่ได้รับเงินใช่ไหม', message: 'ถ้าใช่ ระบบจะลงในใบจองว่ายังรอไฟแนนซ์โอนเหมือนเดิม', confirmText: 'ใช่ ยังไม่ได้รับ', cancelText: 'ได้รับแล้ว แค่จับคู่ผิด' })
      const chq = tx?.matchedWrote === 'cheque' && books.find(x => x.id === m)?.chequeWas
      b.disabled = true
      try { if (chq) await updateDocData('cashier_payments', m, { cheque: { ...chq, clearedAt: '' } }); if (undoFin) await updateDocData('bookings', m.slice(4), { finPaidAmount: 0, finPaidDate: '', finPaidRef: '', __fromSheet: true }); if (undoClaim) await updateDocData('expense_claims', m, { status: 'approved', paidDate: '' }); if (tx?.matchedCash) await softDelete('cash_flow', tx.matchedCash); await updateDocData('bank_transactions', b.dataset.unmatch, { matched: null, matchedLabel: null, matchedCash: null, matchedWrote: null }); showToast('ยกเลิกคู่แล้ว', 'success'); await loadData() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    all('[data-match]', b => b.addEventListener('click', () => pick(txns.find(t => t.id === b.dataset.match))))
    $('#import-btn').addEventListener('click', importFile)
  }

  // เลือกคู่เอง: ยอดใกล้ที่สุดขึ้นก่อน
  function pick(t) {
    if (!t) return
    const used = new Set(txns.map(x => x.matched)), opts = books.filter(b => !used.has(b.id) && b.amount * t.amount > 0).sort((a, z) => Math.abs(a.amount - t.amount) - Math.abs(z.amount - t.amount)).slice(0, 60)
    openModal({
      title: '🔗 เงินก้อนนี้คือรายการไหน', size: 'sm',
      body: `<div style="margin-bottom:12px;overflow-wrap:anywhere">${escHtml(t.desc)}<br>${formatDate(t.date)} ${amt(t.amount)}</div>
        <div class="input-group"><label class="input-label" for="mt-book">เลือกรายการ</label><select class="input" id="mt-book">${othersFor(t.amount).map(([k, o]) => `<option value="other:${k}"${k === 'none' ? ' selected' : ''}>${o.label}</option>`).join('')}${opts.map(b => `<option value="${escHtml(b.id)}">${b.amount === t.amount ? '✓ ' : ''}${formatCurrency(b.amount)} ${KIND[b.kind]} ${escHtml(b.desc)}</option>`).join('')}</select></div>
        <div id="mt-note" aria-live="polite" style="font-size:0.8rem;color:var(--warning)"></div>`,
      async onConfirm() {
        const v = document.getElementById('mt-book').value, k = v.startsWith('other:') && v.slice(6), b = k ? { id: '', kind: 'other', other: k, desc: OTHERS[k].label } : books.find(x => x.id === v)
        try { await save(t, b) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(k ? `บันทึกเป็น${OTHERS[k].label}แล้ว` : Math.abs(t.amount - b.amount) < 0.01 ? '🔗 จับคู่แล้ว' : '🔗 จับคู่แล้ว แต่ยอดไม่เท่ากัน จึงยังไม่ลงว่าจ่ายแล้ว', 'success'); await loadData()
      },
    })
    document.getElementById('mt-book').addEventListener('change', e => { const b = books.find(x => x.id === e.target.value), d = b ? Math.round((t.amount - b.amount) * 100) / 100 : 0; document.getElementById('mt-note').textContent = d ? `ยอดต่างกัน ${formatCurrency(Math.abs(d))}` : '' })
  }

  function importFile() {
    openModal({
      title: '📥 นำเข้ารายการเดินบัญชี', size: 'sm', confirmText: '📥 นำเข้า',
      body: `<div class="input-group"><label class="input-label" for="stmt-file">ไฟล์ CSV หรือ Excel จากธนาคาร</label><input type="file" id="stmt-file" class="input" accept=".csv,.txt,.xls,.xlsx" style="padding:6px"></div>
        <div style="font-size:0.78rem;color:var(--text-muted)">ระบบหาช่องวันที่ รายการ เงินเข้า เงินออกให้เอง ไฟล์ที่เคยนำเข้าแล้วใส่ซ้ำได้ ระบบเพิ่มเฉพาะรายการใหม่</div>`,
      async onConfirm() {
        const file = document.getElementById('stmt-file')?.files[0]
        if (!file) { showToast('❗ เลือกไฟล์ก่อน', 'error'); return false }
        let rows
        try { const buf = await file.arrayBuffer(); rows = (/\.xlsx?$/i.test(file.name) ? await excelTables(buf) : [parseCSV(decodeText(buf).replace(/\r\n?/g, '\n'))]).map(t => { const acct = acctOf(t); return bankRows(t).map(r => acct ? { ...r, acct } : r) }).sort((a, z) => z.length - a.length)[0].map(r => ({ ...r, desc: r.desc || 'ไม่มีรายละเอียด' })) } catch { showToast('อ่านไฟล์ไม่สำเร็จ', 'error'); return false }
        if (!rows.length) { showToast('❗ ไม่พบรายการในไฟล์ ต้องมีช่องวันที่ รายการ และจำนวนเงิน', 'error'); return false }
        const from = rows.map(r => r.date).sort()[0]
        let had
        // อ่านของเดิมไม่ได้ = ไม่รู้ว่าซ้ำไหม จึงไม่นำเข้า
        try { had = await listLive('bank_transactions', [...companyScopeFilters(), ['date', '>=', from]], 'date', 'desc', 5000) } catch { showToast('ตรวจรายการซ้ำไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return false }
        const { fresh, dup } = newBankRows(rows, had)
        if (!fresh.length) { showToast(`ไฟล์นี้นำเข้าแล้วทั้งหมด ${dup} รายการ ไม่ได้เพิ่มซ้ำ`, 'success'); return }
        // (v1.0.3366) ยอดคงเหลือในไฟล์ต่อกันไม่ติด = ไฟล์ขาดบางรายการ
        const bad = bankChain(rows)?.gaps || []
        if (bad.length && !await confirmDialog({ title: '⚠️ ไฟล์นี้มีรายการขาด', message: `ยอดคงเหลือต่อกันไม่ติด ${bad.length} จุด${bad.slice(0, 5).map(g => `<br>• ${gapText(g)}`).join('')}<br><br>ลองโหลดไฟล์จากธนาคารใหม่ให้ครบช่วง`, confirmText: 'นำเข้าเท่าที่มี', cancelText: 'ยกเลิก' })) return false
        let ok = 0
        try { for (const r of fresh) { await createDoc('bank_transactions', { ...r, matched: null, type: r.amount >= 0 ? 'in' : 'out', companyId: myEffectiveCompanyId() }); ok++ } } catch { showToast(`เพิ่มได้ ${ok} จาก ${fresh.length} รายการ นำเข้าไฟล์เดิมอีกครั้งได้ ระบบเพิ่มเฉพาะที่ขาด`, 'warning', 8000); await loadData(); return }
        showToast(`📥 เพิ่ม ${ok} รายการ${dup ? ` ข้ามที่มีอยู่แล้ว ${dup}` : ''}`, 'success')
        await loadData()
      },
    })
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await loadData()
}
