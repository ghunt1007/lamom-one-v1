/**
 * Staff Loan — เงินกู้/เบิกล่วงหน้าพนักงาน
 * Route: /hr/loans
 */
import { myName } from '../../utils/myName.js'
import { deciderLine, okToDecide } from '../../utils/ownRequest.js'
import { deletedToast } from '../../utils/undoDelete.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData, incrementField, readDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { openRecord } from '../../utils/recordForm.js'
import { loanInstallment, loanWaits } from '../../utils/payrollAuto.js'

// (v1.0.537) เดิม dropdown "พนักงาน" ตอนยื่นขอกู้/เบิกล่วงหน้า hardcode รายชื่อ+เงินเดือนปลอม 4 คนเสมอ
// (ไม่ตรงกับพนักงานจริงคนไหนเลย) ทำให้วงเงินกู้สูงสุดที่คำนวณ (% ของเงินเดือน) อิงจากเงินเดือนปลอมเสมอ — เป็น
// ความเสี่ยงทางการเงินจริง (คำนวณวงเงินกู้จากตัวเลขที่ไม่ใช่ของจริง) เหมือนเหตุผลที่ TechKpi.js ปิดปุ่มอนุมัติ
// Bonus ไว้ก่อน — ตรงนี้แก้เป็นดึงพนักงาน+เงินเดือนจริงแทน (staff_salaries อ่านได้เฉพาะ HR/การเงิน/ผู้จัดการ
// เหมือนที่ Staff.js ใช้อยู่แล้ว หน้านี้เป็นหน้า HR ที่เกี่ยวกับเงินเดือนโดยตรงอยู่แล้วจึงใช้เงื่อนไขเดียวกัน)
const SALARY_VIEW_ROLES = ['owner', 'admin', 'manager', 'hr']

const LOAN_TYPES = {
  advance:   { label: 'เบิกเงินเดือนล่วงหน้า', icon: '💵', maxPct: 50, desc: 'สูงสุด 50% ของเงินเดือน หักคืนเดือนถัดไป' },
  emergency: { label: 'กู้ฉุกเฉิน', icon: '🆘', maxPct: 200, desc: 'สูงสุด 2 เท่าเงินเดือน ผ่อน 6 งวด ไม่มีดอกเบี้ย' },
  education: { label: 'กู้เพื่อการศึกษาบุตร', icon: '🎓', maxPct: 300, desc: 'สูงสุด 3 เท่าเงินเดือน ผ่อน 12 งวด' },
}

const LOAN_STATUS = {
  pending:  { label: 'รออนุมัติ', color: 'warning', icon: '⏳' },
  approved: { label: 'อนุมัติ — กำลังผ่อน', color: 'primary', icon: '💸' },
  paid:     { label: 'ผ่อนครบแล้ว', color: 'success', icon: '✅' },
  rejected: { label: 'ไม่อนุมัติ', color: 'danger', icon: '❌' },
}

export default async function StaffLoanPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let loans = []
  let staffOptions = []
  let loading = true

  const myRole = getState('role') || getState('user')?.role || 'staff'
  const myGrants = getState('user')?.extraGrants || []
  const canViewSalary = SALARY_VIEW_ROLES.includes(myRole) || myGrants.includes('hr')

  async function loadData() {
    loading = true
    try { loans = (await listDocs('staff_loans', companyScopeFilters(), 'date', 'desc', 2000)).filter(l => !l.deleted) } catch (e) { loans = [] }
    if (canViewSalary) {
      try {
        const [staffDocs, salaryDocs] = await Promise.all([
          listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500),
          listDocs('staff_salaries', [], 'updatedAt', 'desc', 500).catch(() => []),
        ])
        const salaryMap = Object.fromEntries(salaryDocs.map(d => [d.id, d.salary]))
        staffOptions = staffDocs.filter(s => !s.deleted && s.status !== 'inactive').map(s => ({
          name: ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน',
          salary: salaryMap[s.id] ?? s.salary ?? 0,
        }))
      } catch { staffOptions = [] }
    }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const pending = loans.filter(l => l.status === 'pending')
    const waiting = loans.filter(loanWaits), activeLoans = loans.filter(l => l.status === 'approved' && !loanWaits(l))
    const outstanding = activeLoans.reduce((a, l) => a + l.amount * (1 - l.paidInstallments / l.installments), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💸 เงินกู้พนักงาน</div>
            <div class="page-subtitle">เงินกู้/เบิกล่วงหน้าพนักงาน — สวัสดิการไม่มีดอกเบี้ย</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-loan-btn">+ ยื่นขอกู้/เบิก</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="margin-bottom:16px">
          ${kpi('⏳ รออนุมัติ', pending.length, pending.length > 0 ? 'warning' : 'success')}
          ${kpi('💸 รอโอนเงิน', waiting.length ? formatCurrency(waiting.reduce((a, l) => a + (Number(l.amount) || 0), 0)) : '0', waiting.length ? 'warning' : 'success')}
          ${kpi('🧾 ยอดค้างชำระรวม', formatCurrency(Math.round(outstanding)), 'primary')}
          ${kpi('📋 กำลังผ่อน', activeLoans.length, 'secondary')}
        </div>

        <!-- Loan types -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px;margin-bottom:14px">
          ${Object.values(LOAN_TYPES).map(t => `
            <div class="card" style="padding:12px">
              <div style="font-weight:700;font-size:0.82rem;margin-bottom:4px">${t.icon} ${t.label}</div>
              <div style="font-size:0.68rem;color:var(--text-muted)">${t.desc}</div>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${loans.map(l => {
            const lt = LOAN_TYPES[l.type]
            const wait = loanWaits(l), ls = wait ? { label: 'อนุมัติแล้ว รอโอนเงิน', color: 'warning', icon: '💸' } : LOAN_STATUS[l.status]
            const remaining = l.amount * (1 - l.paidInstallments / l.installments)
            const perInstallment = Math.round(l.amount / l.installments)
            return `<div class="card" style="padding:13px 14px;--tone:var(--${ls?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.86rem">${escHtml(l.staff)} <span style="font-size:0.7rem;color:var(--text-muted)">(เงินเดือน ${formatCurrency(l.salary)})</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${lt?.icon ?? ''} ${lt?.label ?? '-'} · ${formatDate(l.date)} · 📌 ${escHtml(l.reason)}</div>${l.paidOutAt ? `<div style="font-size:0.72rem;color:var(--text-muted)">💸 จ่ายเงินแล้ว ${formatDate(l.paidOutAt)}${l.paidOutBy === 'cash' ? ' เงินสด' : ''}</div>` : ''}${deciderLine(l)}
                </div>
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px">
                  <span class="badge badge-${ls?.color ?? 'secondary'}" style="font-size:0.62rem">${ls?.icon ?? ''} ${ls?.label ?? '-'}</span>
                  <div style="font-size:0.88rem;font-weight:700">${formatCurrency(l.amount)}</div>
                </div>
              </div>
              ${wait ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">ยังไม่หักเงินเดือนจนกว่าจะบันทึกว่าโอนแล้ว</div><button class="btn btn-sm btn-primary out-btn" data-id="${l.id}">💸 โอนเงินแล้ว</button>` : ''}
              ${l.status === 'approved' && !wait ? `
                <div style="margin-bottom:8px">
                  <div style="display:flex;justify-content:space-between;font-size:0.7rem;margin-bottom:3px">
                    <span style="color:var(--text-muted)">ผ่อนแล้ว ${l.paidInstallments}/${l.installments} งวด (${formatCurrency(perInstallment)}/งวด หักจากเงินเดือน)</span>
                    <span style="color:var(--warning)">คงเหลือ ${formatCurrency(Math.round(remaining))}</span>
                  </div>
                  <div style="background:var(--surface-2);border-radius:3px;height:8px">
                    <div style="width:${Math.round(l.paidInstallments/l.installments*100)}%;background:var(--success);height:8px;border-radius:3px"></div>
                  </div>
                </div>
                <button class="btn btn-xs btn-success pay-btn" data-id="${l.id}">💵 หักงวดนี้ (พร้อมเงินเดือน)</button>
              ` : ''}
              ${l.status === 'pending' ? `
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-success approve-btn" data-id="${l.id}">✅ อนุมัติ</button>
                  <button class="btn btn-xs btn-danger reject-btn" data-id="${l.id}">❌ ไม่อนุมัติ</button>
                </div>
              ` : ''}
              <button class="btn btn-xs btn-ghost del-loan-btn" data-id="${l.id}" style="margin-top:6px" title="ลบ">🗑️ ลบ</button>
            </div>`
          }).join('')}
          ${!loans.length ? `<div class="empty-state"><div class="empty-icon">💸</div><div class="empty-title">ไม่มีคำขอกู้/เบิก</div></div>` : ''}
        </div>
      </div>
    `

    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const l = loans.find(x => x.id === b.dataset.id)
      if (!l || !await okToDecide(l.staff)) return
      try {
        await updateDocData('staff_loans', l.id, { status: 'approved', approvedBy: myName() })
        notifyTeam(requestNotice({ what: `เบิกเงิน ${formatCurrency(l.amount)}`, staff: l.staff, status: 'approved', link: '', detail: 'รอโอนเงิน', byUid: l.byUid })).catch(() => {})
        showToast(`✅ อนุมัติ ${formatCurrency(l.amount)} แล้ว โอนเงินเสร็จให้กด “โอนเงินแล้ว”`, 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const l = loans.find(x => x.id === b.dataset.id)
      if (!l) return
      try {
        await updateDocData('staff_loans', l.id, { status: 'rejected' })
        notifyTeam(requestNotice({ what: `เบิกเงิน ${formatCurrency(l.amount)}`, staff: l.staff, status: 'rejected', link: '', byUid: l.byUid })).catch(() => {})
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.out-btn').forEach(b => b.addEventListener('click', () => {
      const l = loans.find(x => x.id === b.dataset.id); if (!l) return
      openRecord({ icon: '💸', editText: 'โอนเงินให้พนักงานแล้ว', col: 'staff_loans', step: true, nameOf: r => r.staff, formValue: () => ({ paidOutAt: todayBangkok(), paidOutBy: 'transfer' }),
        detail: () => `<div style="font-size:0.88rem;margin-bottom:12px;overflow-wrap:anywhere"><b>${escHtml(l.staff)}</b> ${formatCurrency(l.amount)}<br><span style="color:var(--text-muted)">เริ่มหักเงินเดือนรอบเดือนถัดจากวันที่โอน งวดละ ${formatCurrency(loanInstallment(l))} ${Number(l.installments) || 1} งวด</span></div>`,
        fields: [{ key: 'paidOutAt', label: 'วันที่จ่าย', type: 'date', required: true }, { key: 'paidOutBy', label: 'จ่ายทาง', type: 'select', required: true, options: { transfer: 'โอน', cash: 'เงินสด' } }],
        check: r => r.paidOutAt > todayBangkok() ? 'วันที่จ่ายยังไม่ถึง' : r.paidOutAt < String(l.date || '').slice(0, 10) ? 'วันที่จ่ายก่อนวันที่ขอ' : '' }, l, { reload: loadData })
    }))
    container.querySelectorAll('.pay-btn').forEach(b => b.addEventListener('click', async () => {
      const l = loans.find(x => x.id === b.dataset.id)
      if (!l) return
      // เดิมอ่าน l.paidInstallments มาบวก 1 เองแล้วเขียนกลับ (stale read) — ถ้า HR/ผู้จัดการ 2 คนกดหักงวด
      // สัญญาเดียวกันใกล้เวลากันมาก (เผื่อเปิดหน้านี้พร้อมกันตอนประมวลผลเงินเดือนประจำเดือน) ทั้งคู่จะอ่านค่า
      // เดิมตัวเดียวกันแล้วคำนวณเป้าเดียวกัน ทำให้งวดที่ควรหักจริง 2 ครั้งเหลือแค่ 1 ครั้งโดยไม่มี error เตือน
      // แก้ให้บวกแบบอะตอมมิกที่ระดับ Firestore ก่อน แล้วอ่านค่าจริงหลังบวกมาเช็คว่าผ่อนครบหรือยัง
      try {
        await incrementField('staff_loans', l.id, 'paidInstallments', 1)
        const fresh = await readDoc('staff_loans', l.id)
        const paidInstallments = fresh?.paidInstallments ?? (l.paidInstallments + 1)
        // (v1.0.3003) จดเดือนที่หัก — หน้าเงินเดือนจะโชว์งวดนี้ในรอบเดือนนี้โดยไม่หักซ้ำ
        const ym = todayBangkok().slice(0, 7)
        await updateDocData('staff_loans', l.id, { lastDeductMonth: ym, lastDeductAmount: loanInstallment({ ...l, paidInstallments: paidInstallments - 1 }), ...(paidInstallments >= l.installments && fresh?.status !== 'paid' ? { status: 'paid' } : {}) })
        showToast(paidInstallments >= l.installments ? '🎉 ผ่อนครบแล้ว — ปิดสัญญา' : `💵 หักงวดที่ ${paidInstallments} แล้ว`, paidInstallments >= l.installments ? 'success' : 'primary')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.del-loan-btn').forEach(b => b.addEventListener('click', async () => {
      const l = loans.find(x => x.id === b.dataset.id)
      if (!l) return
      const ok = await confirmDialog({ title: '🗑️ ลบรายการกู้/เบิก', message: `ยืนยันลบรายการของ "${escHtml(l.staff)}" — ${formatCurrency(l.amount)}?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('staff_loans', l.id)
        deletedToast('staff_loans', l.id, loadData, '🗑️ ลบแล้ว'); await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-loan-btn')?.addEventListener('click', () => {
      if (!canViewSalary) { showToast('🔒 ต้องมีสิทธิ์ HR/การเงิน/ผู้จัดการเพื่อยื่นขอกู้ให้พนักงาน', 'error'); return }
      if (!staffOptions.length) { showToast('❗ ยังไม่มีข้อมูลพนักงานในระบบ', 'error'); return }
      openModal({
        title: '+ ยื่นขอกู้/เบิกล่วงหน้า',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">พนักงาน *</label>
            <select class="input" id="ln-staff">
              ${staffOptions.map(s => `<option data-sal="${s.salary}">${escHtml(s.name)} (${formatCurrency(s.salary)})</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="ln-type">${Object.entries(LOAN_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">จำนวนเงิน (บาท) *</label><input class="input" type="number" id="ln-amount"></div>
          <div class="input-group"><label class="input-label">เหตุผล</label><input class="input" id="ln-reason"></div>
        </div>`,
        async onConfirm() {
          const sel = document.getElementById('ln-staff')
          const staffName = sel?.value?.split(' (')[0] || '—'
          const salary = parseInt(sel?.selectedOptions[0]?.dataset.sal) || 0
          if (!salary) { showToast('❗ พนักงานคนนี้ยังไม่ได้กรอกเงินเดือน จึงคิดวงเงินไม่ได้ — ใส่เงินเดือนในหน้าพนักงานก่อน', 'error'); return false }
          const type = document.getElementById('ln-type')?.value || 'advance'
          const amount = parseInt(document.getElementById('ln-amount')?.value) || 0
          const maxAmount = Math.round(salary * LOAN_TYPES[type].maxPct / 100)
          if (amount <= 0) { showToast('❗ กรอกจำนวนเงิน', 'error'); return false }
          if (amount > maxAmount) { showToast(`❗ เกินวงเงิน — ${LOAN_TYPES[type].label} สูงสุด ${formatCurrency(maxAmount)}`, 'error'); return false }
          const installments = type === 'advance' ? 1 : type === 'emergency' ? 6 : 12
          try {
            const newId = await createDoc('staff_loans', { staff: staffName, salary, type, amount, installments, paidInstallments: 0, status: 'pending', date: addDays(0), reason: document.getElementById('ln-reason')?.value || '—', byUid: getState('user')?.uid || '', companyId: myEffectiveCompanyId() })
            notifyTeam({ ...requestNotice({ what: `เบิกเงิน ${formatCurrency(amount)} (${installments} งวด)`, staff: staffName, link: '/hr/loans', detail: document.getElementById('ln-reason')?.value || '' }), apprRef: newId ? 'staff_loans/' + newId : '' }).catch(() => {})
            showToast('✅ ยื่นคำขอแล้ว — รอผู้จัดการอนุมัติ', 'success'); await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    })
  }

  await loadData()
}

