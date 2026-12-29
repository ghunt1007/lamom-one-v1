/**
 * Refund & Payment Verification — ศูนย์กลางการเงิน เชื่อมกับฝ่ายขายแบบเรียลไทม์
 * - คืนเงินจองจากการถอนจอง (อ่าน/เขียนใบจองจริง ฝ่ายขายเห็นสถานะทันที)
 * - ยืนยันยอดโอนเข้า (เงินจอง/ดาวน์) ที่เซลส์แจ้งเข้ามา
 * - คำขอคืนเงินทั่วไป (workflow ขออนุมัติ → อนุมัติ → โอน)
 * Route: /finance/refund
 */
import { okToDecide, isOwnRequest } from '../../utils/ownRequest.js'
import { BANKS, PAY_FIELDS, payBad, payLine, hasPay, payWarnings } from '../../utils/refundPay.js'
import { openRecord, editBtn, bindEdit } from '../../utils/recordForm.js'
import { copyText } from '../../utils/copyText.js'
import { mineRows } from '../../utils/sellerView.js'
import { toMoney } from '../../utils/money.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog, promptDialog } from '../../utils/modal.js'
import { showToast, getState, setState } from '../../core/store.js'
import { moveMoney } from '../../utils/moveMoney.js'
import { openBookingsOf } from '../../utils/bookingMatch.js'
import { readFresh } from '../../utils/freshEdit.js'
import { listLive, readDoc, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { refundStatusOf, refundDocsSent, refundDue } from '../../utils/financeQueue.js'
import { balanceFits } from '../../utils/saleDoc.js'
import { waitingSlips, slipFits, confirmedSlips, slipSum, confirmSlipsPatch, rejectSlipsPatch, rejectText, slipPayeeWarn } from '../../utils/paySlips.js'

// (v1.0.2840) ยอดที่ต้องตรวจ = สลิปที่รอทั้งหมด (ไม่มีสลิป = เงินจอง)
const waitAmt = b => slipSum(waitingSlips(b)) || depositAmt(b)
const paidAmt = b => slipSum(confirmedSlips(b)) || depositAmt(b)
import { uploadFile, STORAGE_ENABLED } from '../../utils/storage.js'
import { withdrawCategoryLabel } from '../../utils/bookingWithdraw.js'


// (v1.0.518) เงินจอง (bookingDeposit) แยกจากเงินดาวน์ (down) — ใบจองเก่ามีแค่ down ตัวเดียว ยอดที่เซลส์เก็บ
// ไว้ตอนจอง/รอคืนตอนถอนจองคือเงินจองเสมอ ใช้ helper นี้แทน b.down ตรงๆ ทุกจุดในหน้านี้
function depositAmt(b) { return Number(b?.bookingDeposit) || Number(b?.down) || 0 }

const STATUS_CFG = {
  pending:     { label:'รออนุมัติ',   bg:'var(--warning)', icon:'⏳' },
  approved:    { label:'อนุมัติแล้ว', bg:'var(--primary)', icon:'✅' },
  transferred: { label:'โอนแล้ว',     bg:'var(--success)', icon:'💸' },
  rejected:    { label:'ปฏิเสธ',      bg:'var(--danger)',  icon:'❌' },
}

const TYPES = ['คืนมัดจำ', 'คืนมัดจำป้ายแดง', 'คืนส่วนเกิน', 'คืนค่าบริการ']
// คนอื่นดูสถานะได้อย่างเดียว ตรงกับสิทธิ์แก้ในฐานข้อมูล
const canAct = () => ['owner', 'admin', 'manager', 'finance'].includes(getState('role') || getState('user')?.role || '')
const PAY_FORM = col => ({ icon: '🏦', editText: 'บัญชีรับเงินคืน', col, step: true, nameOf: r => r.custName || r.customer, fields: PAY_FIELDS, formValue: r => ({ ...r, refundAccName: r.refundAccName || r.custName || r.customer || '' }), check: payBad })
const REQ_FORM = {
  icon: '💸', editText: 'แก้คำขอคืนเงิน', col: 'refund_requests', nameOf: r => r.customer, keep: r => r.status === 'pending' ? '' : 'อนุมัติแล้ว ลบไม่ได้',
  fields: [{ key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'type', label: 'ประเภทการคืน', type: 'select', required: true, options: Object.fromEntries(TYPES.map(t => [t, t])) }, { key: 'amount', label: 'ยอดเงิน (บาท)', type: 'number', required: true }, ...PAY_FIELDS.map(f => ({ ...f, required: false })), { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true }],
  check: payBad,
}

export default async function RefundPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let bookings = []
  let refunds = []
  let loading = true
  let showAll = false

  async function loadData() {
    loading = true
    try {
      bookings = await mineRows(listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000), 'salesName')
      refunds = await listLive('refund_requests', companyScopeFilters(), 'date', 'desc', 2000)
    } catch (e) { /* keep whatever loaded */ }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  // (v1.0.1006) ถึงเซลส์เจ้าของใบจองจริง (ตามชื่อเซลส์ในใบจอง — ใบจองจาก Sheet ผู้สร้างคือเจ้าของ จึงไม่ใช้ createdByUid)
  const newBookingOf = b => openBookingsOf(b, bookings, b.id).find(x => !x.rightsOnly && String(x.bookingDate || '') >= String(b.bookingDate || '')) || null
  async function notifySales(title, body, b) {
    try {
      await notifyTeam({ type: 'finance', title, body, link: '/crm/bookings', names: [b?.salesName || b?.salesperson] })
    } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบข้อมูลหลัก */ }
  }


  const allBack = () => [...bookings.filter(b => b.status === 'ถอนจอง'), ...refunds.filter(r => r.status !== 'rejected')]
  // บัญชีรับเงินคืนบนการ์ด: กดคัดลอกเลขไปวางในแอปธนาคารได้เลย
  const payHtml = (r, wait) => hasPay(r) ? `<div style="font-size:0.76rem;margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span style="overflow-wrap:anywhere">🏦 ${escHtml(payLine(r))}</span><button class="btn btn-xs btn-secondary pay-copy" data-acc="${escHtml(String(r.refundAccNo).replace(/\D/g, ''))}">📋 คัดลอกเลข</button>${wait ? `<button class="btn btn-xs btn-ghost pay-edit" data-id="${escHtml(r.id)}">แก้</button>` : ''}</div>${wait ? payWarnings(r, allBack()).map(w => `<div style="font-size:0.72rem;color:var(--warning);margin-top:2px">⚠️ ${escHtml(w)}</div>`).join('') : ''}`
    : wait ? `<button class="btn btn-xs btn-secondary pay-edit" data-id="${escHtml(r.id)}" style="margin-top:6px">🏦 ใส่บัญชีรับเงินคืน</button>` : ''
  // ก่อนกดว่าโอนแล้ว: บอกว่าโอนเข้าบัญชีไหน และมีอะไรน่าสงสัย
  const payAsk = (r, by, uid) => `${hasPay(r) ? `<br><br>เข้าบัญชี <b>${escHtml(payLine(r))}</b>` : ''}${[...payWarnings(r, allBack()), ...(isOwnRequest(by, uid) ? ['คุณเป็นคนยื่นเรื่องนี้เอง ควรให้อีกคนเป็นคนโอน'] : [])].map(w => `<br>⚠️ ${escHtml(w)}`).join('')}`

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    // ── ข้อมูลลิงค์จากใบจองจริง ──
    const withdrawals = bookings.filter(b => b.status === 'ถอนจอง')
    const waitRefund = withdrawals.filter(b => refundStatusOf(b) === 'รอคืนเงิน')
    // รอคืนขึ้นก่อนเสมอ ที่จบแล้วโชว์ 5 รายล่าสุด
    const doneBack = withdrawals.filter(b => !waitRefund.includes(b)).sort((a, b) => String(b.refundedAt || b.cancelDate || '').localeCompare(String(a.refundedAt || a.cancelDate || '')))
    const backList = [...waitRefund.sort((a, b) => String(a.cancelDate || '').localeCompare(String(b.cancelDate || ''))), ...(showAll ? doneBack : doneBack.slice(0, 5))]
    const verifyQueue = bookings.filter(b => b.paymentVerifyStatus === 'รอการเงินยืนยัน')
    const recentVerified = bookings.filter(b => b.paymentVerifyStatus === 'ยืนยันแล้ว').slice(0, 5)
    const pendingReq = refunds.filter(r => r.status === 'pending')
    const waitAmount = waitRefund.reduce((s, b) => s + (refundDue(b)), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💸 คืนเงิน & ยืนยันยอดโอน</div>
            <div class="page-subtitle">เชื่อมกับฝ่ายขายเรียลไทม์ — ถอนจอง/คืนเงินจอง · ตรวจสอบยอดโอนเข้า · คำขอคืนเงินทั่วไป</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary btn-sm" id="rf-refresh">🔄 รีเฟรช</button>
            <button class="btn btn-primary" id="new-refund-btn">+ ขอคืนเงินใหม่</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px">
          ${sc('💸 รอคืนเงินจอง (ถอนจอง)', waitRefund.length + ' ราย', waitRefund.length ? 'var(--warning)' : 'var(--success)')}
          ${sc('💰 ยอดรอคืนรวม', formatCurrency(waitAmount), waitAmount ? 'var(--danger)' : 'var(--success)')}
          ${sc('🔍 รอยืนยันยอดโอนเข้า', verifyQueue.length + ' ราย', verifyQueue.length ? 'var(--warning)' : 'var(--success)')}
          ${sc('⏳ คำขอคืนเงินรออนุมัติ', pendingReq.length + ' รายการ', pendingReq.length ? 'var(--warning)' : 'var(--success)')}
        </div>

        <!-- Section 1: ยืนยันยอดโอนเข้าจากเซลส์ -->
        <div style="font-size:0.82rem;font-weight:700;color:var(--primary);margin-bottom:8px">🔍 ยืนยันยอดโอนเข้า (เงินจอง/ดาวน์) — เซลส์แจ้งเข้ามา</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px">
          ${verifyQueue.map(b => `<div class="card" style="padding:12px 14px;--tone:var(--warning)">
            <div style="display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap">
              <div style="font-size:1.3rem">🔍</div>
              <div style="flex:1;min-width:190px">
                <div style="font-weight:700;font-size:0.85rem">${escHtml(b.custName || '—')} <span style="font-size:0.7rem;color:var(--primary)">${escHtml(b.bookingNo || '')}</span></div>
                <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml((b.brand || '') + ' ' + (b.model || ''))} · เซลส์ ${escHtml(b.salesName || '—')} · แจ้งเมื่อ ${formatDate(b.paymentVerifyRequestedAt) || '—'}</div>
                ${waitingSlips(b).filter(p => p.amount).map(p => `<div style="font-size:0.7rem;color:var(--text-secondary);margin-top:2px">🧾 สลิป ${Number(p.amount).toLocaleString('en-US')} บาท${p.paidAt ? ' · ' + formatDate(p.paidAt.slice(0, 10)) + (p.paidAt.length > 10 ? ' ' + escHtml(p.paidAt.slice(11, 16)) : '') : ''}${p.bank ? ' · ' + escHtml(p.bank) : ''}${p.ref ? ' · อ้างอิง …' + escHtml(p.ref) : ''}${slipFits(b, p) || balanceFits(b, p.amount) ? '' : ' <b style="color:var(--warning)">(ยอดไม่ตรงเงินจอง/ดาวน์)</b>'}${slipPayeeWarn(p, b.custName) ? `<div style="color:var(--danger);font-weight:700;overflow-wrap:anywhere">${escHtml(slipPayeeWarn(p, b.custName))}</div>` : ''}</div>`).join('')}
                ${confirmedSlips(b).length ? `<div style="font-size:0.7rem;color:var(--success);margin-top:2px">✅ ก่อนหน้านี้ยืนยันแล้ว ${slipSum(confirmedSlips(b)).toLocaleString('en-US')} บาท</div>` : ''}
              </div>
              <div style="text-align:right;flex-shrink:0;margin-left:auto">
                <div style="font-size:0.95rem;font-weight:900;color:var(--success)">+${formatCurrency(waitAmt(b))}</div>
                <button class="btn btn-xs btn-primary verify-ok-btn" data-id="${b.id}" style="margin-top:4px;background:var(--success);border-color:var(--success)">✅ ยืนยันเงินเข้าจริง</button>
                <button class="btn btn-xs btn-secondary verify-no-btn" data-id="${b.id}" style="margin-top:4px">❌ ไม่พบยอด</button>
              </div>
            </div>
          </div>`).join('')}
          ${!verifyQueue.length ? '<div style="font-size:0.76rem;color:var(--text-muted);padding:8px 4px">ไม่มีรายการรอตรวจสอบ</div>' : ''}
          ${recentVerified.length ? `<div style="font-size:0.7rem;color:var(--text-muted);padding:2px 4px">✅ ยืนยันล่าสุด: ${recentVerified.map(b => escHtml(b.custName || b.bookingNo) + ' (' + formatCurrency(paidAmt(b)) + ')').join(' · ')}</div>` : ''}
        </div>

        <!-- Section 2: คืนเงินจองจากการถอนจอง -->
        <div style="font-size:0.82rem;font-weight:700;color:var(--primary);margin:14px 0 8px">❌ ถอนจอง — คืนเงินจองลูกค้า (ลิงค์จากใบจองจริง)</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px">
          ${backList.map(b => {
            const rs = refundStatusOf(b)
            const amt = refundDue(b)
            const rc = rs === 'คืนเงินแล้ว' ? 'var(--success)' : rs === 'รอคืนเงิน' ? 'var(--warning)' : 'var(--text-muted)'
            return `<div class="card" style="padding:12px 14px;--tone:${rc}">
              <div style="display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap">
                <div style="font-size:1.3rem">❌</div>
                <div style="flex:1;min-width:190px">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span style="font-weight:700;font-size:0.85rem">${escHtml(b.custName || '—')}</span>
                    <span style="font-size:0.7rem;color:var(--primary)">${escHtml(b.bookingNo || '')}</span>
                    <span style="font-size:0.64rem;font-weight:700;padding:1px 8px;border-radius:8px;background:${rc}22;color:${rc};border:1px solid ${rc}55">💸 ${escHtml(rs)}</span>
                  </div>
                  <div style="font-size:0.7rem;color:var(--text-muted)">ถอนเมื่อ ${formatDate(b.cancelDate) || '—'} · เหตุผล: ${b.cancelCategory ? escHtml(withdrawCategoryLabel(b.cancelCategory)) + ' — ' : ''}${escHtml(b.cancelReason || b.refundReason || '—')} · เซลส์ ${escHtml(b.salesName || '—')}${b.refundDeduct ? ' · หักค่าดำเนินการ ' + formatCurrency(b.refundDeduct) : ''}${b.refundedAt ? ' · โอนคืนแล้ว ' + formatDate(b.refundedAt) + (b.refundedBy ? ' โดย ' + escHtml(b.refundedBy) : '') : ''}${/^https:\/\//.test(b.refundSlipUrl || '') ? ` · <a href="${escHtml(b.refundSlipUrl)}" target="_blank" rel="noopener">📎 สลิป</a>` : ''}${amt > 0 ? (refundDocsSent(b) ? ' · 📄 ส่งเอกสารคืนจองแล้ว' + (b.refundDocsDate ? ' ' + formatDate(b.refundDocsDate) : '') : ' · 📄 ยังไม่ส่งเอกสารคืนจอง') : ''}</div>
                  ${payHtml(b, rs === 'รอคืนเงิน')}
                </div>
                <div style="margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <div style="font-size:0.95rem;font-weight:900;color:${amt > 0 ? 'var(--danger)' : 'var(--text-muted)'}">${amt > 0 ? '-' + formatCurrency(amt) : 'ไม่มียอดคืน'}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                  ${rs === 'รอคืนเงิน' && !refundDocsSent(b) ? `<button class="btn btn-xs btn-secondary refund-docs-btn" data-id="${b.id}">📄 ส่งเอกสารคืนจองแล้ว</button>` : ''}
                  ${rs === 'คืนเงินแล้ว' && STORAGE_ENABLED && !b.refundSlipUrl ? `<label class="btn btn-xs btn-secondary" style="cursor:pointer">📎 แนบสลิปโอนคืน<input type="file" accept="image/*,application/pdf" class="refund-slip-in" data-id="${b.id}" style="display:none"></label>` : ''}
                  ${rs === 'รอคืนเงิน' && newBookingOf(b) ? `<button class="btn btn-xs btn-secondary refund-move-btn" data-id="${b.id}">💰 ย้ายเงินไปใบ ${escHtml(newBookingOf(b).bookingNo || 'ใหม่')}</button>` : ''}
                  ${rs === 'รอคืนเงิน' ? `<button class="btn btn-xs btn-primary refund-done-btn" data-id="${b.id}" style="background:var(--success-solid);border-color:var(--success-solid)">💸 โอนคืนลูกค้าแล้ว</button>` : ''}
                  </div>
                </div>
              </div>
            </div>`
          }).join('')}
          ${doneBack.length > 5 && !showAll ? `<button class="btn btn-sm btn-ghost" id="rf-all">ดูที่จบแล้วอีก ${doneBack.length - 5} ราย</button>` : ''}
          ${!withdrawals.length ? '<div style="font-size:0.76rem;color:var(--text-muted);padding:8px 4px">ไม่มีใบจองที่ถอน</div>' : ''}
        </div>

        <!-- Section 3: คำขอคืนเงินทั่วไป -->
        <div style="font-size:0.82rem;font-weight:700;color:var(--primary);margin:14px 0 8px">📋 คำขอคืนเงินอื่นๆ (ขออนุมัติ → อนุมัติ → โอน)</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${refunds.map(r => refundRow(r)).join('')}
          ${!refunds.length ? '<div style="font-size:0.76rem;color:var(--text-muted);padding:8px 4px">ไม่มีคำขอ</div>' : ''}
        </div>
      </div>`

    document.getElementById('rf-refresh')?.addEventListener('click', () => loadData())
    const backOf = id => bookings.find(x => x.id === id) ? ['bookings', bookings.find(x => x.id === id)] : ['refund_requests', refunds.find(x => x.id === id)]
    container.querySelectorAll('.pay-edit').forEach(b => b.addEventListener('click', () => { const [col, r] = backOf(b.dataset.id); if (r) openRecord(PAY_FORM(col), r, { reload: loadData }) }))
    container.querySelectorAll('.pay-copy').forEach(b => b.addEventListener('click', () => copyText(b.dataset.acc, '📋 คัดลอกเลขบัญชีแล้ว')))
    document.getElementById('rf-all')?.addEventListener('click', () => { showAll = true; render() })
    bindEdit(container, REQ_FORM, refunds, loadData)
    document.getElementById('new-refund-btn')?.addEventListener('click', () => openNewRefundModal())

    // (v1.0.2847) ตรวจแล้วเงินไม่เข้า → เดิมมีแต่ปุ่มยืนยัน เซลส์รอไปเรื่อยๆ โดยไม่รู้
    container.querySelectorAll('.verify-no-btn').forEach(btn => btn.addEventListener('click', async () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (!b) return
      const why = await promptDialog({ title: '❌ ไม่พบยอดโอน', label: `แจ้งเซลส์ว่าไม่พบเงิน ${formatCurrency(waitAmt(b))} ของ ${b.custName || b.bookingNo || ''}`, placeholder: 'เหตุผล (ไม่ใส่ก็ได้)', confirmText: '❌ แจ้งเซลส์' })
      if (why === null || why === undefined || why === false) return
      const now = await readFresh(() => readDoc('bookings', b.id)) || b, patch = rejectSlipsPatch(now, todayBangkok(), why)
      try { await updateDocData('bookings', b.id, patch) } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      await notifySales('❌ การเงินไม่พบยอดโอน', `ใบจอง ${b.bookingNo || ''} — ${b.custName || ''} · ${rejectText(patch)} — ตรวจกับลูกค้าแล้วส่งสลิปใหม่`, b)
      showToast('❌ แจ้งเซลส์แล้วว่าไม่พบยอดโอน', 'success')
      await loadData()
    }))

    container.querySelectorAll('.verify-ok-btn').forEach(btn => btn.addEventListener('click', async () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (!b) return
      const ok = await confirmDialog({ title: '✅ ยืนยันยอดโอนเข้า', message: `ยืนยันว่าเงิน ${formatCurrency(waitAmt(b))} ของ "${escHtml(b.custName || b.bookingNo)}" โอนเข้าบัญชีจริงแล้ว? เซลส์จะได้รับแจ้งทันที`, confirmText: 'ยืนยัน' })
      if (!ok) return
      // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
      // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
      const today = todayBangkok()
      try {
        const now = await readFresh(() => readDoc('bookings', b.id))
        if (now && waitingSlips(now).length > waitingSlips(b).length) { showToast('มีสลิปใบใหม่เข้ามาเพิ่ม — ตรวจยอดอีกครั้งก่อนยืนยัน', 'warning'); await loadData(); return }
        await updateDocData('bookings', b.id, confirmSlipsPatch(now || b, today))
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      try { await notifySales('✅ การเงินยืนยันยอดโอนแล้ว', `ใบจอง ${b.bookingNo} — ${b.custName || ''} ยอด ${formatCurrency(waitAmt(b))} มีเงินโอนเข้ามาจริง เซลส์ดำเนินการต่อได้`, b) } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบสถานะที่บันทึกไปแล้ว */ }
      showToast('✅ ยืนยันยอดโอนแล้ว — แจ้งเซลส์เรียบร้อย', 'success')
      await loadData()
    }))

    // (v1.0.1501) ขั้น "ส่งเอกสารคืนจอง" ตามคอลัมน์ใน Sheet (ส่งเอกสารคืนจอง / วันที่ส่งเอกสารคืนจอง)
    container.querySelectorAll('.refund-docs-btn').forEach(btn => btn.addEventListener('click', async () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (!b) return
      const today = todayBangkok()
      try { await updateDocData('bookings', b.id, { refundDocsSent: 'Y', refundDocsDate: today }) } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      showToast('📄 บันทึกว่าส่งเอกสารคืนจองแล้ว (' + formatDate(today) + ')', 'success')
      await loadData()
    }))

    // (v1.0.1502) แนบสลิปโอนคืน (เก็บไฟล์ใน R2 เฉพาะเมื่อเปิดใช้ที่เก็บไฟล์ — ไม่มีก็ไม่โชว์ปุ่ม)
    container.querySelectorAll('.refund-slip-in').forEach(inp => inp.addEventListener('change', async () => {
      const b = bookings.find(x => x.id === inp.dataset.id)
      const f = inp.files?.[0]
      if (!b || !f) return
      try {
        const r = await uploadFile(f, 'refund-slips')
        if (!r?.ok || r.demo || !/^https:\/\//.test(r.url || '')) throw new Error('upload')
        await updateDocData('bookings', b.id, { refundSlipUrl: r.url, refundSlipKey: r.key || '' })
        showToast('📎 แนบสลิปโอนคืนแล้ว', 'success')
        await loadData()
      } catch { showToast('แนบสลิปไม่สำเร็จ', 'error') }
    }))

    // (v1.0.2849) ถอนจองจาก Google Sheet แต่ลูกค้ามีใบจองใหม่เปิดอยู่ → ย้ายเงินไปใบใหม่แทนการโอนคืน
    container.querySelectorAll('.refund-move-btn').forEach(btn => btn.addEventListener('click', async () => {
      const b = bookings.find(x => x.id === btn.dataset.id), nb = b && newBookingOf(b)
      if (!nb) return
      const ok = await confirmDialog({ title: '💰 ย้ายเงินไปใบจองใหม่', message: `ย้ายเงิน ${formatCurrency(refundDue(b))} ของ "${escHtml(b.custName || b.bookingNo)}" จากใบ ${escHtml(b.bookingNo || '')} ไปใบ ${escHtml(nb.bookingNo || '')} และไม่ต้องโอนคืนลูกค้า?` })
      if (!ok) return
      try {
        await moveMoney(b, nb)
        await updateDocData('bookings', b.id, { refundStatus: 'ไม่ต้องคืน', refundAmount: 0 })
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      await notifySales('💰 ย้ายเงินจองไปใบใหม่แล้ว', `${b.custName || ''} จากใบ ${b.bookingNo || ''} ไปใบ ${nb.bookingNo || ''}`, nb)
      showToast(`💰 ย้ายเงินไปใบ ${nb.bookingNo || ''} แล้ว`, 'success')
      await loadData()
    }))

    container.querySelectorAll('.refund-done-btn').forEach(btn => btn.addEventListener('click', async () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (!b) return
      const amt = refundDue(b)
      const ok = await confirmDialog({ title: '💸 ยืนยันโอนเงินคืนลูกค้า', message: `ยืนยันว่าโอนเงินจอง ${formatCurrency(amt)} คืนให้ "${escHtml(b.custName || b.bookingNo)}" แล้ว? ฝ่ายขายจะเห็นสถานะ "คืนเงินแล้ว" ทันที${payAsk(b, b.cancelledBy)}`, confirmText: 'โอนคืนแล้ว' })
      if (!ok) return
      const today = todayBangkok()
      try {
        await updateDocData('bookings', b.id, { refundStatus: 'คืนเงินแล้ว', depositRefunded: 'Y', refundAmount: amt, refundedAt: today, refundedBy: myName() })
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      try { await notifySales('💸 การเงินคืนเงินจองให้ลูกค้าแล้ว', `ใบจอง ${b.bookingNo} — คืนเงิน ${formatCurrency(amt)} ให้ ${b.custName || ''} เรียบร้อย (${formatDate(today)})`, b) } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบสถานะที่บันทึกไปแล้ว */ }
      showToast('💸 บันทึกการคืนเงินแล้ว — ฝ่ายขายเห็นสถานะทันที', 'success')
      await loadData()
    }))

    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const r = refunds.find(x => x.id === b.dataset.id)
      if (!r || !await okToDecide(r.requestedBy, r.byUid)) return
      try {
        await updateDocData('refund_requests', r.id, { status: 'approved', approvedBy: myName() })
        if (r) notifyTeam(requestNotice({ type: 'finance', what: `คืนเงิน ${formatCurrency(r.amount || 0)}`, staff: r.requestedBy || '', status: 'approved', link: '/finance/refund', detail: `ลูกค้า ${r.customer || '-'} · อนุมัติโดย ${myName()}`, byUid: r.byUid })).catch(() => {})
        showToast('✅ อนุมัติคืนเงิน ' + formatCurrency(r?.amount || 0) + ' แล้ว', 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const why = await promptDialog({ title: '❌ ไม่อนุมัติคืนเงิน', label: 'บอกเหตุผลให้คนยื่นรู้ (เว้นว่างได้)', confirmText: 'ไม่อนุมัติ' })
      if (why === null || why === undefined || why === false) return
      try {
        await updateDocData('refund_requests', b.dataset.id, { status: 'rejected', approvedBy: myName(), rejectReason: String(why).trim() })
        const rr = refunds.find(x => x.id === b.dataset.id)
        if (rr) notifyTeam(requestNotice({ type: 'finance', what: `คืนเงิน ${formatCurrency(rr.amount || 0)}`, staff: rr.requestedBy || '', status: 'rejected', link: '/finance/refund', detail: `ลูกค้า ${rr.customer || '-'}${String(why).trim() ? ` · ${String(why).trim()}` : ''}`, byUid: rr.byUid })).catch(() => {})
        showToast('❌ ปฏิเสธคำขอคืนเงิน', 'warning'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.transfer-btn').forEach(b => b.addEventListener('click', async () => {
      const r = refunds.find(x => x.id === b.dataset.id)
      if (!r) return
      // เดิมปุ่มนี้กดแล้วโอนสถานะทันที ไม่มี confirmDialog ทั้งที่เป็นการยืนยันว่า "โอนเงินจริงแล้ว" — ต่างจาก
      // ปุ่ม verify-ok-btn/refund-done-btn ข้างบนในไฟล์นี้เองที่มี confirmDialog ทุกครั้ง เพิ่มให้ตรงกัน
      const ok = await confirmDialog({ title: '💸 ยืนยันโอนเงินคืน', message: `ยืนยันว่าโอนเงินคืน ${formatCurrency(r.amount || 0)} ให้ "${escHtml(r.customer)}" แล้ว?${payAsk(r, r.requestedBy, r.byUid)}`, confirmText: 'โอนเงินแล้ว' })
      if (!ok) return
      const today = todayBangkok()
      try {
        await updateDocData('refund_requests', r.id, { status: 'transferred', txDate: today, transferredBy: myName() })
        showToast('💸 โอนเงินคืน ' + formatCurrency(r.amount || 0) + ' เรียบร้อย', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function refundRow(r) {
    const cfg        = STATUS_CFG[r.status] || UNKNOWN_STATUS
    const txLine     = r.txDate ? ' · โอน ' + formatDate(r.txDate) + (r.transferredBy ? ' โดย ' + escHtml(r.transferredBy) : '') : ''
    const approvLine = r.approvedBy ? (r.status === 'rejected' ? ' · ไม่อนุมัติโดย ' : ' · อนุมัติโดย ') + escHtml(r.approvedBy) + (r.rejectReason ? ' (' + escHtml(r.rejectReason) + ')' : '') : ''
    const actionBtns = r.status === 'pending'
      ? '<button class="btn btn-xs btn-primary approve-btn" data-id="' + r.id + '" style="font-size:0.66rem">✅ อนุมัติ</button><button class="btn btn-xs btn-secondary reject-btn" data-id="' + r.id + '" style="font-size:0.66rem;margin-left:4px">❌ ปฏิเสธ</button>'
      : r.status === 'approved'
        ? '<button class="btn btn-xs btn-secondary transfer-btn" data-id="' + r.id + '" style="font-size:0.66rem;background:var(--success-solid);color:#fff">💸 โอนเงิน</button>'
        : ''
    return `<div class="card" style="padding:14px">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="font-size:1.4rem">💸</div>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-weight:700;font-size:0.86rem">${escHtml(r.customer)}</span>
            <span style="font-size:0.66rem;background:var(--surface-2);padding:1px 7px;border-radius:8px">${escHtml(r.type)}</span>
            <span style="font-size:0.62rem;background:${cfg.bg};color:#fff;padding:1px 8px;border-radius:8px">${cfg.icon} ${cfg.label}</span>
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(r.reason)} · ยื่น ${formatDate(r.date)}${approvLine}${txLine}</div>
          ${payHtml(r, canAct() && ['pending', 'approved'].includes(r.status))}
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-size:1rem;font-weight:900;color:var(--danger)">-${formatCurrency(r.amount)}</div>
          <div style="margin-top:4px">${canAct() ? actionBtns + (r.status === 'pending' ? ' ' + editBtn(r.id) : '') : ''}</div>
        </div>
      </div>
    </div>`
  }

  function openNewRefundModal() {
    openModal({
      title:'💸 ขอคืนเงิน', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ชื่อลูกค้า *</label><input class="input" id="rf-cust" style="width:100%;margin-top:3px" placeholder="ชื่อลูกค้า..."></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ประเภทการคืน</label>
          <select class="input" id="rf-type" style="width:100%;margin-top:3px">
            ${TYPES.map(t => `<option>${t}</option>`).join('')}
          </select></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ยอดเงิน (บาท) *</label><input class="input" id="rf-amount" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
        ${PAY_FIELDS.map(f => `<div><label style="font-size:0.72rem;color:var(--text-muted)">${f.label} (ใส่ทีหลังได้)</label><input class="input" id="rf-${f.key}" ${f.suggest ? 'list="rf-banks" autocomplete="off"' : ''} style="width:100%;margin-top:3px"></div>`).join('')}<datalist id="rf-banks">${BANKS.map(b => `<option value="${escHtml(b)}">`).join('')}</datalist>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เหตุผล *</label><textarea class="input" id="rf-reason" style="width:100%;margin-top:3px;height:60px" placeholder="เหตุผลการคืนเงิน..."></textarea></div>
      </div>`,
      confirmText:'📤 ส่งขออนุมัติ',
      async onConfirm() {
        const cust=document.getElementById('rf-cust')?.value?.trim()
        const amount=toMoney(document.getElementById('rf-amount')?.value)
        const reason=document.getElementById('rf-reason')?.value?.trim()
        if(!cust||!amount||!reason){showToast('กรุณากรอกข้อมูลให้ครบ','warning');return false}
        const pay = Object.fromEntries(PAY_FIELDS.map(f => [f.key, document.getElementById('rf-' + f.key)?.value.trim() || '']))
        if (payBad(pay)) { showToast('❗ ' + payBad(pay), 'warning'); return false }
        const type=document.getElementById('rf-type')?.value||'คืนมัดจำ'
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        try {
          const newId = await createDoc('refund_requests', { ...pay, customer:cust, type, amount, reason, status:'pending', date:todayBangkok(), approvedBy:'', txDate:'', companyId: myEffectiveCompanyId(), requestedBy: myName(), byUid: getState('user')?.uid || '' })
          notifyTeam({ ...requestNotice({ type: 'finance', roles: ['finance', 'manager'], what: `${type} ${formatCurrency(amount)}`, staff: myName(), link: '/finance/refund', detail: `ลูกค้า ${cust} · ${reason}` }), apprRef: newId ? 'refund_requests/' + newId : '' }).catch(() => {})
          showToast('📤 ยื่นขอคืนเงิน ' + formatCurrency(amount) + ' แล้ว','success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  function sc(l,v,c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
