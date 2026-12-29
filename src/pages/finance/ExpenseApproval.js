/**
 * Expense Approval — อนุมัติค่าใช้จ่าย
 * Route: /finance/expenses
 */
import { billField, bindBillField, takeBill, billTag, bindBills } from '../../utils/billPhoto.js'
import { okToDecide, TOP_ROLES } from '../../utils/ownRequest.js'
import { formatCurrency, formatDate, timeAgo, isMonthBangkok, ymdBangkok, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState, on } from '../../core/store.js'
import { watchDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { loadSpend, okToSpend, doubleBadge } from '../../utils/moneyGuard.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


const EXP_CATS = {
  travel:    { label: 'เดินทาง', icon: '✈️', color: 'primary' },
  meal:      { label: 'อาหาร', icon: '🍽', color: 'warning' },
  supplies:  { label: 'อุปกรณ์', icon: '🖊', color: 'secondary' },
  marketing: { label: 'การตลาด', icon: '📣', color: 'success' },
  repair:    { label: 'ซ่อมบำรุง', icon: '🔧', color: 'warning' },
  other:     { label: 'อื่นๆ', icon: '📦', color: 'secondary' },
}

const EXP_STATUS = {
  pending:  { label: 'รออนุมัติ', color: 'warning' },
  approved: { label: 'อนุมัติแล้ว', color: 'success' },
  rejected: { label: 'ปฏิเสธ', color: 'danger' },
  paid:     { label: 'จ่ายแล้ว', color: 'secondary' },
}

// เดิมไม่มีการเช็คสิทธิ์เลย — พนักงานคนไหนก็อนุมัติ/ปฏิเสธค่าใช้จ่ายของใครก็ได้ (รวมของตัวเอง) โดยไม่มี
// confirmDialog เลย ต่างจากหน้าอื่นๆที่มี role gate ชัดเจน (เช่น Payroll.js) แก้ให้จำกัดเฉพาะฝ่ายการเงิน/
// ผู้จัดการขึ้นไป และห้ามอนุมัติรายการที่ตัวเองยื่นเอง
// (v1.0.1851) firestore.rules: expense_approvals แก้สถานะได้เฉพาะผู้จัดการ/เจ้าของ/แอดมิน — เดิมการเงินเห็นปุ่มแต่บันทึกไม่ได้
const EXP_APPROVE_ROLES = ['owner', 'admin', 'manager']

const EXP_FORM = {
  icon: '💸', editText: 'แก้รายการที่ยื่น', col: 'expense_approvals', nameOf: r => r.title,
  fields: [
    { key: 'title', label: 'รายละเอียด', required: true, wide: true },
    { key: 'cat', label: 'ประเภท', type: 'select', required: true, options: Object.fromEntries(Object.entries(EXP_CATS).map(([k, c]) => [k, c.label])) },
    { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true },
    { key: 'receipt', label: 'ใบเสร็จ', type: 'select', required: true, options: { yes: 'มีใบเสร็จ', no: 'ยังไม่มี' } },
    { key: 'notes', label: 'หมายเหตุ', wide: true },
  ],
  formValue: r => ({ ...r, receipt: r.receipt ? 'yes' : 'no' }),
  toSave: row => ({ ...row, receipt: row.receipt === 'yes' }),
}

export default async function ExpenseApprovalPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const myRole = getState('role') || getState('user')?.role || 'staff', isTop = TOP_ROLES.includes(myRole)
  const canApprove = EXP_APPROVE_ROLES.includes(myRole)
  const currentUserName = myName()
  let expenses = []
  let statusFilter = 'all'
  let catFilter = 'all'
  let loading = true
  let spend = [] // (v1.0.3330) รายจ่ายทุกหน้า ไว้เตือนจ่ายซ้ำ
  const item = e => spend.find(x => x.col === 'expense_approvals' && x.id === e.id) || { id: e.id, col: 'expense_approvals', date: ymdBangkok(e.submitDate || e.createdAt), who: e.submittedBy, text: e.title, amt: Number(e.amount) || 0, cat: e.cat }
  const readSpend = () => loadSpend().then(s => { spend = s; if (!loading && container.__routerGen === myGen) renderPage() }).catch(() => {})

  // (v1.0.477) เปลี่ยนจาก listDocs เป็น watchDocs (real-time) — คิวอนุมัติที่ผู้อนุมัติหลายคนดูพร้อมกัน เดิม
  // ถ้าคนหนึ่งอนุมัติไปแล้ว อีกคนอาจกดอนุมัติซ้ำหรือปฏิเสธรายการที่จ่ายไปแล้วเพราะเห็นสถานะเก่าค้างอยู่
  let unsubExpenses = () => {}
  function startWatch() {
    unsubExpenses()
    unsubExpenses = watchDocs('expense_approvals', companyScopeFilters(), 'submitDate', 'desc', 200, docs => {
      if (container.__routerGen !== myGen) { unsubExpenses(); return }
      expenses = docs.filter(d => !d.deleted)
      loading = false
      renderPage()
    })
  }
  async function loadData() {} // เหลือไว้เพราะโค้ดเดิมเรียกหลังบันทึกทุกจุด — listener ด้านบนอัปเดตให้อัตโนมัติแล้ว

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = expenses.filter(e => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false
      if (catFilter !== 'all' && e.cat !== catFilter) return false
      return true
    })
    const pending = expenses.filter(e => e.status === 'pending').length
    const pendingAmount = expenses.filter(e => e.status === 'pending').reduce((a, e) => a + e.amount, 0)
    const approvedAmount = expenses.filter(e => e.status === 'approved' || e.status === 'paid').reduce((a, e) => a + e.amount, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💸 อนุมัติค่าใช้จ่าย</div>
            <div class="page-subtitle">อนุมัติแล้วนับเป็นค่าใช้จ่ายในกำไรขาดทุนให้เอง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-exp-btn">+ ยื่นค่าใช้จ่าย</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📋 รายการทั้งหมด', expenses.length, 'primary')}
          ${kpi('⏳ รออนุมัติ', pending + ' (' + formatCurrency(pendingAmount) + ')', pending > 0 ? 'warning' : 'secondary')}
          ${kpi('✅ อนุมัติแล้ว', formatCurrency(approvedAmount), 'success')}
          ${kpi('💰 เดือนนี้รวม', formatCurrency(expenses.filter(e => e.status !== 'rejected' && isMonthBangkok(e.submitDate || e.createdAt)).reduce((a,e)=>a+(Number(e.amount)||0),0)), 'primary')}
        </div>

        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
            ${Object.entries(EXP_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
          </div>
          <select class="input" id="cf-cat" aria-label="ประเภทค่าใช้จ่าย" style="width:auto;min-width:150px"><option value="all">ทุกประเภท</option>${Object.entries(EXP_CATS).map(([k, v]) => `<option value="${k}" ${catFilter === k ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}</select>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(e => {
            const cat = EXP_CATS[e.cat]
            const st = EXP_STATUS[e.status]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
                <div style="display:flex;gap:12px;align-items:center;flex:1">
                  <div style="font-size:1.4rem">${cat?.icon ?? ''}</div>
                  <div style="flex:1">
                    <div style="font-weight:600;font-size:0.87rem">${escHtml(e.title)}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">
                      ${escHtml(e.submittedBy)} · ${escHtml(e.dept)} · ${timeAgo(e.submitDate)}
                      ${e.receipt ? ' · <span style="color:var(--success)">🧾 มีใบเสร็จ</span>' : ' · <span style="color:var(--warning)">⚠️ ไม่มีใบเสร็จ</span>'}
                    </div>
                    ${e.notes ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px">📌 ${escHtml(e.notes)}</div>` : ''}
                    ${e.status === 'pending' ? doubleBadge(item(e), spend) : ''}<div style="display:flex;margin-top:6px">${billTag(e, canApprove)}</div>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
                  <div style="font-size:1.1rem;font-weight:800;color:var(--${st?.color ?? 'secondary'})">${formatCurrency(e.amount)}</div>
                  <span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span>
                </div>
              </div>
              ${e.status === 'pending' ? (canApprove && (isTop || e.submittedBy !== currentUserName) ? `
                <div style="display:flex;gap:6px;margin-top:10px">
                  <button class="btn btn-xs btn-success approve-btn" data-id="${e.id}" style="flex:1">✓ อนุมัติ</button>
                  <button class="btn btn-xs btn-danger reject-btn" data-id="${e.id}" style="flex:1">✗ ปฏิเสธ</button>
                  <button class="btn btn-xs btn-secondary view-btn" data-id="${e.id}">ดูรายละเอียด</button>
                  ${editBtn(e.id)}
                </div>
              ` : `<button class="btn btn-xs btn-secondary view-btn" data-id="${e.id}" style="margin-top:8px">ดูรายละเอียด</button> ${canApprove ? editBtn(e.id) : ''}
                ${canApprove && e.submittedBy === currentUserName ? '<div style="font-size:0.66rem;color:var(--text-muted);margin-top:4px">⚠️ ไม่สามารถอนุมัติรายการของตัวเองได้</div>' : ''}`
              ) : `<button class="btn btn-xs btn-secondary view-btn" data-id="${e.id}" style="margin-top:8px">ดูรายละเอียด</button>`}
            </div>`
          }).join('')}
          ${!list.length ? '<div class="empty-state"><div class="empty-state-icon">💸</div><div class="empty-title">ไม่พบรายการ</div></div>' : ''}
        </div>
      </div>
    `

    bindEdit(container, EXP_FORM, expenses, loadData)
    bindBills(container, 'expense_approvals', () => loadSpend().catch(() => []), loadData)
    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    container.querySelector('#cf-cat').addEventListener('change', e => { catFilter = e.target.value; renderPage() })
    document.getElementById('add-exp-btn')?.addEventListener('click', openAddForm)
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const e = expenses.find(x => x.id === b.dataset.id); if (e) openDetail(e)
    }))
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const e = expenses.find(x => x.id === b.dataset.id)
      if (!e) return
      if (!canApprove) { showToast('⛔ ไม่มีสิทธิ์อนุมัติรายการนี้', 'error'); return }
      if (!await okToDecide(e.submittedBy, e.byUid) || !await okToSpend(item(e), { all: spend, action: 'อนุมัติ' })) return
      const ok = await confirmDialog({ title: '✓ อนุมัติค่าใช้จ่าย', message: `ยืนยันอนุมัติ "${escHtml(e.title)}" จำนวน ${formatCurrency(e.amount)}?`, confirmText: 'อนุมัติ' })
      if (!ok) return
      try {
        await updateDocData('expense_approvals', e.id, { status: 'approved', approvedBy: myName() })
        notifyTeam(requestNotice({ type: 'finance', what: `ค่าใช้จ่าย ${formatCurrency(e.amount)}`, staff: e.submittedBy, status: 'approved', link: '/finance/expenses', detail: `${e.title} · อนุมัติโดย ${myName()}`, byUid: e.byUid })).catch(() => {})
        showToast(`✅ อนุมัติ "${e.title}" แล้ว`, 'success')
        await loadData()
      } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const e = expenses.find(x => x.id === b.dataset.id)
      if (!e) return
      if (!canApprove || (!isTop && e.submittedBy === currentUserName)) { showToast('⛔ ไม่มีสิทธิ์ดำเนินการนี้', 'error'); return }
      const ok = await confirmDialog({ title: '✗ ปฏิเสธคำขอ', message: `ยืนยันปฏิเสธ "${escHtml(e.title)}"?`, confirmText: 'ปฏิเสธ', danger: true })
      if (!ok) return
      try {
        await updateDocData('expense_approvals', e.id, { status: 'rejected', approvedBy: myName() })
        notifyTeam(requestNotice({ type: 'finance', what: `ค่าใช้จ่าย ${formatCurrency(e.amount)}`, staff: e.submittedBy, status: 'rejected', link: '/finance/expenses', detail: e.title, byUid: e.byUid })).catch(() => {})
        showToast(`❌ ปฏิเสธ "${e.title}"`, 'warning')
        await loadData()
      } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(e) {
    const cat = EXP_CATS[e.cat]
    const st = EXP_STATUS[e.status]
    openModal({
      title: '💸 ' + escHtml(e.id),
      size: 'sm',
      body: `
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
          <span class="badge badge-secondary">${cat?.icon ?? ''} ${cat?.label ?? '-'}</span>
        </div>
        <div style="font-weight:700;margin-bottom:10px">${escHtml(e.title)}</div>
        ${row('จำนวนเงิน', formatCurrency(e.amount))}
        ${row('ยื่นโดย', escHtml(e.submittedBy) + ' (' + escHtml(e.dept) + ')')}
        ${row('วันที่ยื่น', timeAgo(e.submitDate))}
        ${row('ใบเสร็จ', e.receipt ? '✅ มี' : '⚠️ ไม่มี')}
        ${e.approvedBy ? row('โดย', escHtml(e.approvedBy)) : ''}
        ${e.notes ? row('หมายเหตุ', escHtml(e.notes)) : ''}
      `
    })
  }

  function openAddForm() {
    openModal({
      title: '+ ยื่นค่าใช้จ่าย',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">รายละเอียด *</label><input class="input" id="ef-title" placeholder="ค่าใช้จ่าย..."></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="ef-cat">${Object.entries(EXP_CATS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">จำนวนเงิน (บาท) *</label><input type="number" class="input" id="ef-amount" placeholder="0"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><input class="input" id="ef-notes" placeholder="รายละเอียดเพิ่มเติม"></div>
          ${billField('ef-bill')}
        </div>
      `,
      async onConfirm() {
        const title = document.getElementById('ef-title')?.value?.trim()
        const amount = +document.getElementById('ef-amount')?.value || 0
        if (!title) { showToast('❗ กรุณากรอกรายละเอียด', 'error'); return false }
        if (amount <= 0) { showToast('❗ กรุณากรอกจำนวนเงิน', 'error'); return false }
        if (!await okToSpend({ id: '', col: 'expense_approvals', date: todayBangkok(), who: myName(), text: title, amt: amount, cat: document.getElementById('ef-cat')?.value }, { all: spend, action: 'ยื่น' })) return false
        const bill = await takeBill(document, 'ef-bill', spend)
        if (!bill) return false
        try {
          const newId = await createDoc('expense_approvals', {
            title,
            cat: document.getElementById('ef-cat')?.value||'other', amount,
            status: 'pending', submittedBy: myName(), dept: 'ทั่วไป',
            submitDate: new Date().toISOString(), approvedBy: null, receipt: false, ...bill,
            notes: document.getElementById('ef-notes')?.value||'',
            companyId: myEffectiveCompanyId(), byUid: getState('user')?.uid || '',
          })
          notifyTeam({ ...requestNotice({ type: 'finance', roles: ['finance', 'manager'], what: `อนุมัติค่าใช้จ่าย ${formatCurrency(amount)}`, staff: myName(), link: '/finance/expenses', detail: title }), apprRef: newId ? 'expense_approvals/' + newId : '' }).catch(() => {})
          showToast('✅ ยื่นค่าใช้จ่ายแล้ว!', 'success')
          readSpend()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  startWatch(); readSpend()
  const offCompanyFilter = on('activeCompanyFilter', startWatch)
  return function cleanupExpenseApproval() { unsubExpenses(); offCompanyFilter() }
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
