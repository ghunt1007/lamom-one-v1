import { billField, bindBillField, takeBill, billTag, bindBills } from '../../utils/billPhoto.js'
import { deciderLine, okToDecide, canDecideFor } from '../../utils/ownRequest.js'
import { deletedToast } from '../../utils/undoDelete.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { ownOrTeam } from '../../utils/sellerView.js'
import { navigate } from '../../core/router.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState, setState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, listLive, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { oldReceipts } from '../../utils/oldReceipts.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { loadSpend, okToSpend, doubleBadge } from '../../utils/moneyGuard.js'


const CLAIM_CATS = {
  fuel:       { label: '⛽ น้ำมัน', color: 'warning' },
  meals:      { label: '🍽 ค่าอาหาร', color: 'success' },
  transport:  { label: '🚌 ค่าเดินทาง', color: 'primary' },
  phone:      { label: '📱 ค่าโทรศัพท์', color: 'accent' },
  accom:      { label: '🏨 ที่พัก', color: 'accent' },
  marketing:  { label: '📣 ค่าการตลาด', color: 'danger' },
  office:     { label: '🖊 เครื่องเขียน', color: 'primary' },
  other:      { label: '📋 อื่นๆ', color: 'primary' },
}

// (v1.0.1849) อนุมัติ/ปฏิเสธได้เฉพาะ HR/ผู้จัดการ/เจ้าของ/แอดมิน (ตามกฎฐานข้อมูล) และไม่ใช่ใบของตัวเอง
const APPROVER_ROLES = ['hr', 'manager', 'owner', 'admin']
const canApprove = staffName => canDecideFor(APPROVER_ROLES, staffName)
const CLAIM_STATUS = {
  pending:  { label: 'รออนุมัติ', color: 'warning' },
  approved: { label: 'อนุมัติแล้ว', color: 'success' },
  paid:     { label: 'จ่ายแล้ว', color: 'primary' },
  rejected: { label: 'ไม่อนุมัติ', color: 'danger' },
  cancelled: { label: 'ยกเลิกแล้ว', color: 'secondary' },
}

export default async function ExpenseClaimsPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let claims = []
  let statusFilter = 'all'
  let deptFilter = 'all'
  let tab = 'claims' // claims | summary
  let loading = true
  let scanned = []
  let spend = [] // (v1.0.3330) รายจ่ายทุกหน้า ไว้เตือนจ่ายซ้ำ
  const item = c => spend.find(x => x.col === 'expense_claims' && x.id === c.id) || { id: c.id, col: 'expense_claims', date: String(c.date || '').slice(0, 10), who: c.staffName, text: c.desc, amt: Number(c.amount) || 0, cat: c.cat }

  async function loadData() {
    loading = true
    try { claims = (await listDocs('expense_claims', companyScopeFilters(), 'date', 'desc', 500)).filter(c => !c.deleted); claims = await ownOrTeam(claims, 'staffName', ['finance']) } catch (e) { claims = [] }
    spend = await loadSpend().catch(() => [])
    // (v1.0.3287) ใบเสร็จจากหน้าสแกนเดิมเก็บแยก ไม่เคยเข้ารายจ่ายของร้าน
    scanned = !APPROVER_ROLES.concat('finance').includes(getState('role') || getState('user')?.role || '') ? [] : oldReceipts(await listLive('expense_receipts', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []))
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = claims
    if (statusFilter !== 'all') list = list.filter(c => c.status === statusFilter)
    if (deptFilter !== 'all') list = list.filter(c => c.dept === deptFilter)
    return list
  }

  function getSummary() {
    return {
      pending: claims.filter(c => c.status === 'pending').reduce((a, c) => a + c.amount, 0),
      approved: claims.filter(c => c.status === 'approved').reduce((a, c) => a + c.amount, 0),
      paid: claims.filter(c => c.status === 'paid').reduce((a, c) => a + c.amount, 0),
      total: claims.reduce((a, c) => a + c.amount, 0),
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getSummary()
    const filtered = getFiltered()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💳 เบิกค่าใช้จ่าย</div>
            <div class="page-subtitle">ยื่นเบิก อนุมัติ จ่ายคืน ระบบเตือนถ้าอาจซ้ำ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="ex-scan">📷 สแกนใบเสร็จ</button>
            <button class="btn btn-secondary" id="ex-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-claim-btn">+ ยื่นเบิก</button>
          </div>
        </div>
        </section>

        ${scanned.length ? `<div class="card" style="padding:12px 16px;margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 220px">🧾 ใบเสร็จที่สแกนไว้เดิม ${scanned.length} ใบ รวม ${formatCurrency(scanned.reduce((a, r) => a + r.claim.amount, 0))} ยังไม่เข้ารายการเบิก</div><button class="btn btn-sm btn-primary" id="ex-bring">ย้ายเข้ารายการเบิก</button></div>` : ''}
        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('⏳ รออนุมัติ', formatCurrency(s.pending), 'warning')}
          ${kpi('✅ อนุมัติแล้ว', formatCurrency(s.approved), 'success')}
          ${kpi('💳 จ่ายแล้ว', formatCurrency(s.paid), 'primary')}
          ${kpi('📊 รวมทั้งหมด', formatCurrency(s.total), 'secondary')}
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          <button class="btn btn-sm ${tab==='claims'?'btn-primary':'btn-secondary'} tab-btn" data-t="claims">📋 รายการเบิก</button>
          <button class="btn btn-sm ${tab==='summary'?'btn-primary':'btn-secondary'} tab-btn" data-t="summary">📊 สรุปหมวดหมู่</button>
        </div>

        ${tab === 'claims' ? renderClaims(filtered) : renderSummary()}
      </div>
    `

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    container.querySelector('#ex-scan')?.addEventListener('click', () => navigate('/ai/doc-reader'))
    container.querySelector('#ex-bring')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      let n = 0
      for (const r of scanned) { try { const id = await createDoc('expense_claims', r.claim); await updateDocData('expense_receipts', r.id, { claimId: id }); n++ } catch { break } }
      showToast(n === scanned.length ? `✅ ย้าย ${n} ใบแล้ว` : `ย้ายได้ ${n} จาก ${scanned.length} ใบ`, n === scanned.length ? 'success' : 'error')
      await loadData()
    })
    bindBills(container, 'expense_claims', () => spend, loadData)
    document.getElementById('new-claim-btn')?.addEventListener('click', () => openClaimForm())
    document.getElementById('ex-export')?.addEventListener('click', () => exportToExcel(filtered.map(c => ({ วันที่:c.date, พนักงาน:c.staffName, หมวด:CLAIM_CATS[c.cat]?.label || c.cat || '', รายละเอียด:c.desc, จำนวน:c.amount, สถานะ:CLAIM_STATUS[c.status]?.label || c.status || '' })), 'ExpenseClaims'))
    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.querySelectorAll('.df-btn').forEach(b => b.addEventListener('click', () => { deptFilter = b.dataset.d; renderPage() }))
    document.querySelectorAll('.approve-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = claims.find(x => x.id === btn.dataset.id)
        if (!c || !await okToDecide(c.staffName, c.createdByUid) || !await okToSpend(item(c), { all: spend, action: 'อนุมัติ' })) return
        try { await updateDocData('expense_claims', c.id, { status: 'approved', approvedBy: myName() }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
        await notify(c, 'อนุมัติคำขอเบิกค่าใช้จ่ายแล้ว')
        showToast('✅ อนุมัติแล้ว', 'success'); await loadData()
      })
    })
    document.querySelectorAll('.reject-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = claims.find(x => x.id === btn.dataset.id)
        if (!c) return
        try { await updateDocData('expense_claims', c.id, { status: 'rejected', rejectReason: 'ไม่อนุมัติ' }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
        await notify(c, 'ไม่อนุมัติคำขอเบิกค่าใช้จ่าย')
        showToast('❌ ไม่อนุมัติ', 'danger'); await loadData()
      })
    })
    document.querySelectorAll('.pay-claim-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = claims.find(x => x.id === btn.dataset.id)
        if (!c) return
        try { await updateDocData('expense_claims', c.id, { status: 'paid', paidDate: todayBangkok() }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
        showToast('💳 จ่ายแล้ว', 'success'); await loadData()
      })
    })
    document.querySelectorAll('.del-claim-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = claims.find(x => x.id === btn.dataset.id)
        if (!c) return
        const ok = await confirmDialog({ title: '🗑️ ลบรายการเบิก', message: `ยืนยันลบรายการเบิกของ "${escHtml(c.staffName)}" — ${escHtml(c.desc)}?`, confirmText: 'ลบ', danger: true })
        if (!ok) return
        try {
          await softDelete('expense_claims', c.id)
          deletedToast('expense_claims', c.id, loadData, '🗑️ ลบแล้ว'); await loadData()
        } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
      })
    })
  }

  async function notify(c, title) {
    try {
      // (v1.0.1006) ผลอนุมัติ/ไม่อนุมัติ ถึงคนที่ขอเบิกจริง
      await notifyTeam({ type: 'finance', title, body: `${c.staffName} — ${c.desc} (${formatCurrency(c.amount)})`, link: '/hr/expense', uids: [c.createdByUid], names: [c.staffName] })
    } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบสถานะที่บันทึกไปแล้ว */ }
  }

  function renderClaims(filtered) {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
        <div style="display:flex;gap:4px">
          <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(CLAIM_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>
        <div style="display:flex;gap:4px;margin-left:auto">
          ${['all','sales','service','admin'].map(d => `<button class="btn btn-sm ${deptFilter===d?'btn-primary':'btn-secondary'} df-btn" data-d="${d}">${{all:'ทั้งแผนก',sales:'Sales',service:'Service',admin:'Admin'}[d]}</button>`).join('')}
        </div>
      </div>
      <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table tbl-cards">
          <thead><tr><th>วันที่</th><th>พนักงาน</th><th>หมวด</th><th>รายละเอียด</th><th class="text-right">จำนวน</th><th>ใบเสร็จ</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            ${filtered.map(c => {
              const cat = CLAIM_CATS[c.cat] || { color: 'secondary', label: escHtml(c.cat || '-') }; const st = CLAIM_STATUS[c.status] || { color: 'secondary', label: escHtml(c.status || '-') }
              return `<tr>
                <td style="font-size:0.8rem;white-space:nowrap;color:var(--text-muted)">${formatDate(c.date)}</td>
                <td style="font-size:0.85rem;font-weight:600">${escHtml(c.staffName)}${c.via === 'line' ? ' <span title="ยื่นทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}</td>
                <td><span class="badge badge-${cat.color}" style="font-size:0.67rem">${cat.label}</span></td>
                <td style="font-size:0.82rem">${escHtml(c.desc)}${c.rejectReason?`<br><span style="color:var(--danger);font-size:0.72rem">${escHtml(c.rejectReason)}</span>`:''}${['pending', 'approved'].includes(c.status) ? doubleBadge(item(c), spend) : ''}</td>
                <td class="text-right" style="font-weight:700" data-l="จำนวน">${formatCurrency(c.amount)}</td>
                <td style="text-align:center" data-l="ใบเสร็จ">${billTag(c, APPROVER_ROLES.includes(getState('role') || getState('user')?.role || '')) || (c.receipt ? '✅' : '—')}${c.receipt && !c.billUrl ? '<div style="font-size:0.7rem;color:var(--text-muted)">บอกว่ามีใบเสร็จ</div>' : ''}</td>
                <td><span class="badge badge-${st.color}">${st.label}</span>${deciderLine(c)}${c.status === 'paid' && c.payrollMonth ? `<div style="font-size:0.66rem;color:var(--text-muted)">คืนพร้อมเงินเดือน ${escHtml(c.payrollMonth.slice(5, 7) + '/' + (+c.payrollMonth.slice(0, 4) + 543))}</div>` : c.status === 'approved' ? '<div style="font-size:0.66rem;color:var(--text-muted)">ยังไม่จ่าย = คืนพร้อมเงินเดือนรอบถัดไป</div>' : ''}</td>
                <td>
                  <div style="display:flex;gap:4px">
                    ${c.status === 'pending' && canApprove(c.staffName) ? `<button class="btn btn-xs btn-success approve-btn" data-id="${c.id}">อนุมัติ</button><button class="btn btn-xs btn-danger reject-btn" data-id="${c.id}">ปฏิเสธ</button>` : ''}
                    ${c.status === 'approved' ? `<button class="btn btn-xs btn-primary pay-claim-btn" data-id="${c.id}">จ่าย</button>` : ''}
                    <button class="btn btn-xs btn-ghost del-claim-btn" data-id="${c.id}" title="ลบ">🗑️</button>
                  </div>
                </td>
              </tr>`
            }).join('')}
            ${!filtered.length ? `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีรายการ</td></tr>` : ''}
          </tbody>
        </table></div>
      </div>
    `
  }

  function renderSummary() {
    const byCat = {}
    Object.keys(CLAIM_CATS).forEach(k => { byCat[k] = 0 })
    claims.filter(c => c.status !== 'rejected' && c.status !== 'cancelled').forEach(c => { byCat[c.cat] = (byCat[c.cat] || 0) + c.amount })
    const total = Object.values(byCat).reduce((a, v) => a + v, 0) || 1
    const sorted = Object.entries(byCat).sort(([,a],[,b]) => b - a).filter(([,v]) => v > 0)
    return `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${sorted.map(([k, v]) => {
          const cat = CLAIM_CATS[k] || { color: 'secondary', label: escHtml(k) }; const pct = Math.round(v / total * 100)
          return `<div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px 16px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <span style="font-weight:600;font-size:0.85rem">${cat.label}</span>
              <span style="font-weight:700;color:var(--primary)">${formatCurrency(v)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <div style="flex:1;height:6px;background:var(--surface-3);border-radius:99px"><div style="height:100%;width:${pct}%;background:var(--${cat.color});border-radius:99px"></div></div>
              <span style="font-size:0.75rem;color:var(--text-muted)">${pct}%</span>
            </div>
          </div>`
        }).join('')}
      </div>
    `
  }

  function openClaimForm() {
    const today = todayBangkok()
    const { el, close } = openModal({
      title: '💳 ยื่นเบิกค่าใช้จ่าย', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อพนักงาน *</label><input class="input" id="ex-name" placeholder="ชื่อ-นามสกุล" value="${__escA(myName() || '')}"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">หมวดหมู่</label>
            <select class="input" id="ex-cat">
              ${Object.entries(CLAIM_CATS).map(([k,v]) => `<option value="${__escA(k)}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">วันที่</label><input class="input" type="date" id="ex-date" value="${__escA(today)}"></div>
        </div>
        <div class="input-group"><label class="input-label">รายละเอียด *</label><input class="input" id="ex-desc" placeholder="ระบุรายละเอียด"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">จำนวนเงิน (฿) *</label><input class="input" type="number" id="ex-amount" placeholder="0"></div>
          <div class="input-group"><label class="input-label">มีใบเสร็จ?</label>
            <select class="input" id="ex-receipt"><option value="1">มีใบเสร็จ ✅</option><option value="0">ไม่มีใบเสร็จ</option></select>
          </div>
        </div>
        ${billField('ex-bill')}
      </div>`,
      footer: `<button class="btn btn-secondary" id="ex-c">ยกเลิก</button><button class="btn btn-primary" id="ex-s">📩 ยื่นเบิก</button>`
    })
    bindBillField(el, 'ex-bill', () => { el.querySelector('#ex-receipt').value = '1' })
    el.querySelector('#ex-c').addEventListener('click', close)
    el.querySelector('#ex-s').addEventListener('click', async (e) => {
      const staffName = el.querySelector('#ex-name').value.trim()
      const desc = el.querySelector('#ex-desc').value.trim()
      const amount = +el.querySelector('#ex-amount').value
      if (!staffName || !desc || !amount) return showToast('❗ กรุณากรอกข้อมูลให้ครบ', 'warning')
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึก กดซ้ำเร็วๆจะยื่นเบิกซ้ำ 2 รายการ เสี่ยงเบิกจ่ายซ้ำซ้อน
      const btn = e.currentTarget
      btn.disabled = true
      const date = el.querySelector('#ex-date').value, cat = el.querySelector('#ex-cat').value
      if (!await okToSpend({ id: '', col: 'expense_claims', date, who: staffName, text: desc, amt: amount, cat }, { all: spend, action: 'ยื่น' })) { btn.disabled = false; return }
      const bill = await takeBill(el, 'ex-bill', spend)
      if (!bill) { btn.disabled = false; return }
      try {
        const newId = await createDoc('expense_claims', {
          staffName, dept: 'other',
          cat: el.querySelector('#ex-cat').value,
          desc, amount, date: el.querySelector('#ex-date').value,
          status: 'pending', approvedBy: null, paidDate: null, createdByUid: getState('user')?.uid || '',
          receipt: el.querySelector('#ex-receipt').value === '1', ...bill,
          companyId: myEffectiveCompanyId(),
        })
        notifyTeam({ ...requestNotice({ type: 'finance', roles: ['finance', 'hr', 'manager'], what: `เบิกค่าใช้จ่าย ${formatCurrency(amount)}`, staff: staffName, link: '/hr/expense', detail: desc }), apprRef: newId ? 'expense_claims/' + newId : '' }).catch(() => {})
        showToast('📩 ยื่นเบิกแล้ว', 'success'); close(); await loadData()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}

