/**
 * Payroll Detail — รายละเอียดเงินเดือน
 * Route: /finance/payroll-detail
 */
import { formatCurrency, formatDate } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { printPayslip } from '../../utils/payrollDocs.js'
import { listLive, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { normPayroll, netOf } from '../../utils/payrollRecord.js'
import { todayBangkok } from '../../utils/format.js'

// พบว่าหน้านี้ไม่มีการเช็คสิทธิ์เลยแม้แต่จุดเดียว (เหมือน Payroll.js/hr Staff.js ก่อนแก้) — พนักงานทุกคนที่
// เปิดถึงหน้านี้ได้เห็นเงินเดือนพื้นฐาน/คอมมิชชั่น/โบนัส/OT/ภาษี/ประกันสังคม/เงินสุทธิของเพื่อนร่วมงาน "ทุกคน"
// พร้อมกันทันที และกดอนุมัติ/จ่ายเงินเดือนคนอื่นได้ด้วย จำกัดให้ผู้บริหาร/ผู้จัดการ/HR/การเงินเท่านั้นเห็นและ
// จัดการของทุกคนได้ ส่วนพนักงานทั่วไปยังต้องเปิดหน้านี้เพื่อดูสลิปเงินเดือน "ของตัวเอง" ได้อยู่ (self-view)
// แต่ห้ามเห็น/อนุมัติ/จ่ายของคนอื่นเด็ดขาด — payroll_records ไม่มี uid ผูกกับพนักงานจริง (เอกสารเก่าไม่ได้ออกแบบ
// มาแบบนั้น) จึงจับคู่ "ตัวเอง" ด้วยชื่อที่ตรงกับ displayName/email ของผู้ใช้ที่ล็อกอินอยู่ (ดีที่สุดเท่าที่ทำได้
// ระดับ UI โดยไม่แตะโครงสร้างข้อมูลเดิม — การป้องกันจริงต้องทำที่ Firestore Rules ด้วยเช่นกัน)
const PAYROLL_VIEW_ROLES = ['owner', 'admin', 'manager', 'hr', 'finance']

const PAYROLL_STATUS = {
  draft:    { label: 'ร่าง', color: 'secondary' },
  pending:  { label: 'ค้างจ่าย', color: 'warning' },
  approved: { label: 'อนุมัติแล้ว', color: 'primary' },
  paid:     { label: 'จ่ายแล้ว', color: 'success' },
}

const MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม']
const monthLabel = ym => /^\d{4}-\d{2}$/.test(ym) ? `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}` : ''
const netPay = netOf

export default async function PayrollDetailPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  const me = getState('user') || {}
  const myRole = getState('role') || me.role || 'staff'
  const canViewAll = PAYROLL_VIEW_ROLES.includes(myRole)
  const myName = (me.displayName || me.email || '').trim().toLowerCase()
  let staff = [], allRecs = []
  // (v1.0.2437) เลือกเดือนจริง (เดิมมีปุ่มแค่ ม.ค.–มิ.ย. ที่กดแล้วไม่กรองอะไร และรวมทุกเดือนปนกัน)
  let month = todayBangkok().slice(0, 7)
  let deptFilter = 'all'
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try {
      const all = (await listLive('payroll_records', [], 'createdAt', 'desc', 1000)).map(normPayroll)
      allRecs = canViewAll ? all : all.filter(s => s.name.trim().toLowerCase() === myName)
      // เดือนนี้ยังไม่มีรายการ → เปิดเดือนล่าสุดที่มี
      if (!allRecs.some(s => s.month === month)) { const last = allRecs.map(s => s.month).filter(Boolean).sort().pop(); if (last) month = last }
    } catch (e) { allRecs = [] }
    staff = allRecs.filter(s => !s.month || s.month === month)
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const depts = [...new Set(staff.map(s => s.dept))]
    const list = staff.filter(s =>
      (deptFilter === 'all' || s.dept === deptFilter) &&
      (statusFilter === 'all' || s.status === statusFilter)
    )
    const totalNet = staff.reduce((a, s) => a + netPay(s), 0)
    const paidCount = staff.filter(s => s.status === 'paid').length
    const pendingCount = staff.filter(s => s.status !== 'paid').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💳 Payroll Detail</div>
            <div class="page-subtitle">${canViewAll ? 'รายละเอียดเงินเดือน — ประมวลผลและอนุมัติ' : 'สลิปเงินเดือนของฉัน'}</div>
          </div>
          <div class="page-actions">
            ${canViewAll ? `<button class="btn btn-primary" id="pay-all-btn">💳 จ่ายที่อนุมัติแล้ว</button>` : ''}
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('👥 พนักงาน', staff.length + ' คน', 'primary')}
          ${kpi('💰 จ่ายสุทธิรวม', formatCurrency(totalNet), 'success')}
          ${kpi('✅ จ่ายแล้ว', paidCount + ' คน', 'success')}
          ${kpi('⏳ ค้างจ่าย', pendingCount + ' คน', pendingCount > 0 ? 'warning' : 'secondary')}
        </div>

        <!-- Period & Filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
          <div style="display:flex;gap:4px">
            <input type="month" class="input" id="pd-month" value="${escHtml(month)}" aria-label="เดือน" style="width:auto;height:28px;font-size:0.78rem">
          </div>
          <select class="input" id="dept-filter" style="width:auto;height:28px;font-size:0.78rem">
            <option value="all">ทุกแผนก</option>
            ${depts.map(d => `<option value="${escHtml(d)}" ${deptFilter===d?'selected':''}>${escHtml(d)}</option>`).join('')}
          </select>
          <div style="display:flex;gap:4px">
            ${Object.entries(PAYROLL_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} st-btn" data-s="${k}">${v.label}</button>`).join('')}
            <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} st-btn" data-s="all">ทั้งหมด</button>
          </div>
        </div>

        <div class="card tbl-cards-wrap" style="overflow:hidden">
          <div style="overflow-x:auto">
            <table class="tbl-cards" style="width:100%;border-collapse:collapse;min-width:800px">
              <thead>
                <tr style="border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--text-muted)">
                  <th style="padding:10px 14px;text-align:left">พนักงาน</th>
                  <th style="padding:10px 10px;text-align:right">เงินเดือน</th>
                  <th style="padding:10px 10px;text-align:right">คอมมิชชั่น</th>
                  <th style="padding:10px 10px;text-align:right">โบนัส</th>
                  <th style="padding:10px 10px;text-align:right">OT</th>
                  <th style="padding:10px 10px;text-align:right">หัก</th>
                  <th style="padding:10px 10px;text-align:right;font-weight:700">สุทธิ</th>
                  <th style="padding:10px 14px;text-align:center">สถานะ</th>
                  <th style="padding:10px 14px;text-align:center">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                ${list.map(s => {
                  const st = PAYROLL_STATUS[s.status]
                  const net = netPay(s)
                  const totalDeduct = s.tax + s.sso + s.deductions + (s.loan || 0)
                  return `<tr style="border-bottom:1px solid var(--border)">
                    <td style="padding:10px 14px">
                      <div style="font-weight:600;font-size:0.85rem">${escHtml(s.name)}</div>
                      <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(s.dept)}</div>
                    </td>
                    <td style="padding:10px 10px;text-align:right;font-size:0.82rem" data-l="เงินเดือน">${formatCurrency(s.base)}</td>
                    <td style="padding:10px 10px;text-align:right;font-size:0.82rem;color:var(--success)" data-l="คอม">${s.commission > 0 ? '+'+formatCurrency(s.commission) : '<span class="tbl-empty">-</span>'}</td>
                    <td style="padding:10px 10px;text-align:right;font-size:0.82rem;color:var(--warning)" data-l="โบนัส">${s.bonus > 0 ? '+'+formatCurrency(s.bonus) : '<span class="tbl-empty">-</span>'}</td>
                    <td style="padding:10px 10px;text-align:right;font-size:0.82rem" data-l="OT">${s.ot > 0 ? '+'+formatCurrency(s.ot) : '<span class="tbl-empty">-</span>'}</td>
                    <td style="padding:10px 10px;text-align:right;font-size:0.82rem;color:var(--danger)" data-l="หัก">-${formatCurrency(totalDeduct)}</td>
                    <td style="padding:10px 10px;text-align:right;font-weight:900;color:var(--success)" data-l="สุทธิ">${formatCurrency(net)}</td>
                    <td style="padding:10px 14px;text-align:center"><span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span></td>
                    <td style="padding:10px 14px;text-align:center">
                      <div style="display:flex;gap:4px;justify-content:center">
                        <button class="btn btn-xs btn-secondary slip-btn" data-id="${s.id}">slip</button>
                        ${canViewAll && s.status === 'draft' ? `<button class="btn btn-xs btn-primary approve-btn" data-id="${s.id}">อนุมัติ</button>` : ''}
                        ${canViewAll && (s.status === 'approved' || s.status === 'pending') ? `<button class="btn btn-xs btn-success pay-btn" data-id="${s.id}">จ่าย</button>` : ''}
                      </div>
                    </td>
                  </tr>`
                }).join('')}
                ${!list.length ? `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-muted)">ไม่มีรายการ</td></tr>` : ''}
              </tbody>
              <tfoot>
                <tr style="border-top:2px solid var(--border);font-weight:700">
                  <td style="padding:10px 14px;font-size:0.83rem">รวม (${list.length} คน)</td>
                  <td data-l="เงินเดือน" style="padding:10px 10px;text-align:right;font-size:0.82rem">${formatCurrency(list.reduce((a,s)=>a+s.base,0))}</td>
                  <td data-l="คอม" style="padding:10px 10px;text-align:right;font-size:0.82rem">${formatCurrency(list.reduce((a,s)=>a+s.commission,0))}</td>
                  <td data-l="โบนัส" style="padding:10px 10px;text-align:right;font-size:0.82rem">${formatCurrency(list.reduce((a,s)=>a+s.bonus,0))}</td>
                  <td data-l="OT" style="padding:10px 10px;text-align:right;font-size:0.82rem">${formatCurrency(list.reduce((a,s)=>a+s.ot,0))}</td>
                  <td data-l="หัก" style="padding:10px 10px;text-align:right;font-size:0.82rem">${formatCurrency(list.reduce((a,s)=>a+s.tax+s.sso+s.deductions+(s.loan||0),0))}</td>
                  <td data-l="สุทธิ" style="padding:10px 10px;text-align:right;color:var(--success)">${formatCurrency(list.reduce((a,s)=>a+netPay(s),0))}</td>
                  <td colspan="2"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    `

    document.getElementById('pd-month')?.addEventListener('change', e => { if (!e.target.value) return; month = e.target.value; staff = allRecs.filter(s => !s.month || s.month === month); renderPage() })
    container.querySelectorAll('.st-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('dept-filter')?.addEventListener('change', e => { deptFilter = e.target.value; renderPage() })
    document.getElementById('pay-all-btn')?.addEventListener('click', async () => {
      const toPay = staff.filter(s => s.status === 'approved')
      if (!toPay.length) { showToast('ไม่มีรายการที่อนุมัติ', 'warning'); return }
      try {
        for (const s of toPay) { await updateDocData('payroll_records', s.id, { status: 'paid', paidAt: new Date().toISOString() }) }
        showToast(`✅ จ่ายเงินเดือน ${toPay.length} คนแล้ว!`, 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ — บางรายการอาจจ่ายไปแล้ว', 'error'); await loadData() }
    })
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('payroll_records', b.dataset.id, { status: 'approved' })
        showToast('✅ อนุมัติแล้ว', 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.pay-btn').forEach(b => b.addEventListener('click', async () => {
      const s = staff.find(x => x.id === b.dataset.id)
      try {
        await updateDocData('payroll_records', b.dataset.id, { status: 'paid', paidAt: new Date().toISOString() })
        showToast(`✅ จ่ายเงินเดือน ${s?.name} แล้ว`, 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.slip-btn').forEach(b => b.addEventListener('click', () => {
      const s = staff.find(x => x.id === b.dataset.id); if (s) openSlip(s)
    }))
  }

  function openSlip(s) {
    const net = netPay(s)
    openModal({
      title: '💳 Pay Slip — ' + escHtml(s.name),
      size: 'sm',
      body: `
        <div style="text-align:center;padding:10px 0;margin-bottom:14px">
          <div style="font-size:0.75rem;color:var(--text-muted)">${monthLabel(s.month || month)}</div>
          <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(s.dept)} · ${escHtml(s.id)}</div>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:10px">
          <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">+ รายได้</div>
          ${row('เงินเดือน', formatCurrency(s.base))}
          ${s.commission > 0 ? row('Commission', formatCurrency(s.commission)) : ''}
          ${s.bonus > 0 ? row('โบนัส', formatCurrency(s.bonus)) : ''}
          ${s.ot > 0 ? row('OT', formatCurrency(s.ot)) : ''}
        </div>
        <div style="border-top:1px solid var(--border);padding-top:10px;margin-top:6px">
          <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">- หัก</div>
          ${row('ภาษี', formatCurrency(s.tax))}
          ${row('ประกันสังคม', formatCurrency(s.sso))}
          ${s.deductions > 0 ? row(s.leaveNote ? 'หักวันไม่ได้ค่าจ้าง (' + escHtml(s.leaveNote) + ')' : 'หักวันลา/อื่นๆ', formatCurrency(s.deductions)) : ''}
          ${s.loan > 0 ? row(s.loanNote ? 'หักเงินกู้ (' + escHtml(s.loanNote) + ')' : 'หักเงินกู้/เบิกล่วงหน้า', formatCurrency(s.loan)) : ''}
        </div>
        ${s.reimburse > 0 ? `<div style="border-top:1px solid var(--border);padding-top:10px;margin-top:6px">${row('+ คืนเงินเบิกค่าใช้จ่าย (ไม่ใช่รายได้)', formatCurrency(s.reimburse))}</div>` : ''}
        <div style="border-top:2px solid var(--border);padding-top:10px;margin-top:6px;display:flex;justify-content:space-between;font-size:1rem;font-weight:900">
          <span>สุทธิ</span><span style="color:var(--success)">${formatCurrency(net)}</span>
        </div>
      `,
      footer: '<button class="btn btn-secondary" onclick="this.closest(\'.modal-overlay\').remove()">ปิด</button>' +
              '<button class="btn btn-primary" id="payslip-print">🖨 พิมพ์สลิป</button>'
    })
    document.getElementById('payslip-print')?.addEventListener('click', () => printPayslip(s, monthLabel(s.month || month)))
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
