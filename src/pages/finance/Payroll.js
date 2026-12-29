import { navigate } from '../../core/router.js'
import { payId } from '../../utils/commissionPay.js'
import { monthlyWithholding, withholdingWithBonus } from '../../utils/withholdingTax.js'
import { payrollVariance, varianceWhy, bankFlags, bankTail, runNotes } from '../../utils/payrollVariance.js'
import { ssoEmployee, ssoMax } from '../../utils/socialSecurity.js'
import { ewfOn, ewfEmployee, ewfRate, ewfPct, EWF_MIN_STAFF } from '../../utils/welfareFund.js'
import { listDocs, listLive, createDoc, updateDocData, setDocData, seedDemoData, getCommissionData, incrementField, readDoc } from '../../core/db.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { payDateOf } from '../../utils/payDue.js'
import { formatCurrency, formatDate } from '../../utils/format.js'
import { showToast, getState, on } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { openModal, confirmDialog } from '../../utils/modal.js'

import { exportToExcel, exportMultiSheet } from '../../utils/importExport.js'
import { buildMonthlyFiling } from '../../utils/payrollFiling.js'
import { payrollYearSummary, payrollYearDefault, yearSalaryCert, buildPnd1Kor, buildKt20 } from '../../utils/payrollYear.js'
import { printWithholdingTaxCert, printWithholdingTaxCerts } from '../../utils/taxDocs.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { todayBangkok } from '../../utils/format.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { autoPayrollRow } from '../../utils/payrollAuto.js'
import { printPayslips } from '../../utils/payrollDocs.js'
import { normPayroll } from '../../utils/payrollRecord.js'
import { loadLeavePolicy } from '../../utils/leaveForm.js'

const DEMO_STAFF_PAY = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

const MONTHS_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']

// เดิมหน้านี้ไม่มีการเช็คสิทธิ์เลย — ถ้าเปิดถึงหน้านี้ได้ (ค่าเริ่มต้นเปิดให้ทุกคนถ้าแอดมินไม่ได้ไปจำกัด
// โมดูล finance ไว้เป็นพิเศษใน Settings > Roles) จะเห็นเงินเดือนพื้นฐาน (ดึงตรงจาก staff.salary ซึ่ง
// isStaff() อ่านได้กว้างอยู่แล้ว) ของพนักงานทุกคนทันที แม้แต่ตอนที่ payroll_records เดือนนั้นยังไม่มีข้อมูล
// จริง (Firestore rules ของ payroll_records เองจำกัดแค่ isFinance()||isManager() อยู่แล้ว แต่หน้านี้ falls
// back ไปอ่าน staff.salary ตรงๆถ้า payroll_records ยังว่าง ทำให้หลบเลี่ยงการป้องกันนั้นไปโดยไม่ตั้งใจ)
const PAYROLL_VIEW_ROLES = ['owner', 'admin', 'manager', 'finance']

function netPay(s) {
  return s.base + s.ot + s.allowance - s.deduction - (Number(s.deductions) || 0) - (Number(s.loan) || 0) - s.ssf - (Number(s.ewf) || 0) + (Number(s.reimburse) || 0)
}

export default async function PayrollPage(container) {
  const myGen = container.__routerGen
  const myRole = getState('role') || getState('user')?.role || 'staff'
  if (!PAYROLL_VIEW_ROLES.includes(myRole)) {
    container.innerHTML = `
      <div class="page-content animate-slide">
        <div class="empty-state" style="padding:60px 20px">
          <div class="empty-icon">🔒</div>
          <div class="empty-title">ไม่มีสิทธิ์เข้าถึงหน้านี้</div>
          <div class="empty-desc">ข้อมูลเงินเดือนเปิดให้เฉพาะฝ่ายการเงิน ผู้จัดการขึ้นไป — ติดต่อผู้ดูแลระบบหากต้องการสิทธิ์เข้าถึง</div>
        </div>
      </div>`
    return
  }
  seedDemoData()

  const now = new Date()
  let selectedMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  let staffList = DEMO_STAFF_PAY.map(s => ({ ...s }))
  let filterDept = 'all'
  // (v1.0.3025) วันจ่ายเงินเดือน (settings/payroll.payDay) — ใช้เตือนในหน้า HR และ LINE 09:00
  let payDay = 'last'
  let ewfSet = '' // (v1.0.3338) กองทุนสงเคราะห์ลูกจ้าง: 'on' | 'off' | ว่าง = ดูจากจำนวนพนักงาน
  try { const c = await readDoc('settings', 'payroll'); payDay = c?.payDay || 'last'; ewfSet = c?.ewf || '' } catch {}
  // staffId → Firestore doc id ของ payroll_records เดือนที่กำลังดูอยู่ (มีก็ต่อเมื่อเคยจ่าย/แก้ไขเดือนนี้มาก่อน)
  let payrollDocIds = {}
  let piiMap = {} // (v1.0.3334) เลขบัญชีปัจจุบัน ไว้เทียบกับรอบที่จ่ายก่อน
  let prevRecords = [] // (v1.0.3046) payroll_records เดือนก่อน — ตรวจยอดต่างก่อนจ่าย
  // เดิมตอน staff collection ว่าง (ยังไม่มีพนักงานจริง) หน้านี้ fallback ไป DEMO_STAFF_PAY (ST001-ST005 ปลอม)
  // โดยไม่มีสัญญาณอะไรบอกผู้ใช้เลย และปุ่ม "จ่าย"/"จ่ายทั้งหมด" ยังกดได้ปกติ — จะเขียน payroll_records จริงให้
  // คนปลอมเหล่านี้ทันที ตั้ง flag นี้ไว้บอกสถานะ + ใช้ปิดปุ่มจ่ายเงินตอนกำลังโชว์ข้อมูลตัวอย่าง
  let usingDemoStaff = true

  if (container.__routerGen !== myGen) return

  // สร้างรายชื่อพนักงาน+เงินเดือนพื้นฐานของเดือนนั้น (จาก staff จริง+คอมมิชชั่น หรือ demo ถ้ายังไม่มี staff จริง)
  // แล้ว "ทับ" ด้วยค่าที่เคยบันทึกจริงไว้ใน payroll_records ของเดือนนั้น (ถ้ามี) — ฐานะจ่ายแล้ว/แก้ไขเงินเดือน
  // ต้องคงอยู่จริงข้ามการรีเฟรชและข้ามเครื่อง ไม่ใช่แค่ mutate ตัวแปรในหน่วยความจำเหมือนเดิม
  let autoCtx = null
  let unread = []
  // (v1.0.3322) บัญชีการเงินอ่าน OT/เงินกู้/คนลาออกไม่ได้ตามกฎ (HR/ผู้จัดการเท่านั้น) — เดิมยอดขาดไปโดยไม่มีอะไรบอก
  const okIncomplete = async rows => !unread.length || rows.every(s => payrollDocIds[s.id]) || confirmDialog({ title: '⚠️ ยอดนี้ยังไม่ครบ', message: `บัญชีของคุณอ่าน ${unread.join(' · ')} ไม่ได้ ยอดที่เห็นจึงยังไม่รวมรายการเหล่านี้ ให้ผู้จัดการเปิดหน้านี้แล้วจ่าย หรือกรอกเองที่ปุ่ม ✏️ ก่อน`, confirmText: 'กรอกครบแล้ว จ่ายต่อ' })
  async function loadPayrollForMonth(month) {
    autoCtx = null
    unread = []
    const miss = what => () => { unread.push(what); return [] } // (v1.0.3322) อ่านไม่ได้ต้องบอก ไม่ใช่คิดเป็นศูนย์เงียบๆ
    let baseList = DEMO_STAFF_PAY.map(s => ({ ...s, status: 'pending' }))
    try {
      const [staffDocs, comms, salaryDocs, otDocs, leaveDocs, holidayDocs, leavePolicy, loanDocs, exitDocs, claimDocs, bonusDocs] = await Promise.all([
        listDocs('staff', companyScopeFilters(), 'startDate', 'asc', 500).catch(() => []),
        getCommissionData().catch(() => []),
        // เงินเดือนย้ายไปเก็บที่ staff_salaries แยกต่างหากแล้ว (v1.0.303) — หน้านี้ล็อกไว้เฉพาะการเงิน/
        // ผู้จัดการขึ้นไปแล้วตั้งแต่ v1.0.302 จึงเรียกอ่านตรงได้เลย เอกสารเก่าที่ยังไม่ได้ย้ายข้อมูลออกจะ
        // fallback ไปใช้ค่าเดิมที่ฝังใน staff doc ต่อไป
        listDocs('staff_salaries', [], 'updatedAt', 'desc', 500).catch(() => []),
        // (v1.0.3002) OT ที่อนุมัติ + ใบลา → ค่าเริ่มต้นของ OT และยอดหักลาไม่รับค่าจ้าง (อ่านไม่ได้ตามสิทธิ์ = ไม่ดึง)
        listDocs('overtime_records', companyScopeFilters(), 'date', 'desc', 1000).catch(miss('OT')),
        listDocs('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(miss('วันลา')),
        listDocs('holidays', [], 'date', 'asc', 500).catch(() => []),
        loadLeavePolicy().catch(() => ({})),
        listDocs('staff_loans', companyScopeFilters(), 'date', 'desc', 500).catch(miss('งวดเงินกู้พนักงาน')),
        // (v1.0.3012) วันสุดท้ายของคนที่ออก (อ่านได้ HR/ผู้จัดการ)
        listDocs('offboarding_staff', companyScopeFilters(), 'lastDay', 'desc', 2000).catch(miss('วันทำงานวันสุดท้ายของคนลาออก')),
        // (v1.0.3019) ใบเบิกค่าใช้จ่ายที่อนุมัติแล้ว → คืนพร้อมเงินเดือน
        listDocs('expense_claims', companyScopeFilters(), 'date', 'desc', 1000).catch(miss('ใบเบิกค่าใช้จ่าย')),
        // (v1.0.3030) โบนัสที่กด "จ่ายพร้อมเงินเดือน" ในหน้า Bonus Pool
        listDocs('bonus_pool_staff', companyScopeFilters(), 'name', 'asc', 300).catch(miss('โบนัส')),
      ])
      if (container.__routerGen !== myGen) return
      usingDemoStaff = !staffDocs.length
      const salaryMap = Object.fromEntries(salaryDocs.map(d => [d.id, d.salary]))
      const ewfOut = new Set(salaryDocs.filter(d => d.ewfExempt).map(d => d.id)) // (v1.0.3338) มีกองทุนสำรองเลี้ยงชีพแล้ว
      const taxAllowMap = Object.fromEntries(salaryDocs.filter(d => Number(d.taxAllowance) > 0).map(d => [d.id, Number(d.taxAllowance)])) // (v1.0.3016) ลดหย่อนเพิ่มทั้งปี
      autoCtx = { otRecords: otDocs, leaves: leaveDocs, holidays: holidayDocs, policy: leavePolicy, loans: loanDocs, exits: exitDocs, claims: claimDocs, bonuses: bonusDocs }
      if (staffDocs.length) {
        // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — ไม่ต้องกรองซ้ำที่นี่อีก
        // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — พนักงานที่ "ลบ" ไปแล้วต้องไม่เข้ารอบจ่ายเงินเดือนต่อ
        const scopedStaffDocs = staffDocs.filter(s => !s.deleted)
        // เดิม bug 2 ชั้น: (1) รวม c.incomeTotal ซึ่งคือกำไรสุทธิของบริษัทต่อดีล (margin-budgetUsed+com70+
        // comFinance) ไม่ใช่คอมมิชชั่นที่พนักงานควรได้จริง (แค่ com70+comFinance) ทำให้จ่ายเกินจริงทุกดีล
        // (2) ไม่กรองตามเดือนที่กำลังดูอยู่เลย (getCommissionData คืนมาแยกตาม เดือน|ชื่อ อยู่แล้ว) ทำให้ยอด
        // สะสมทุกเดือนที่ผ่านมาถูกรวมเข้าไปซ้ำทุกครั้ง ยิ่งนานยิ่งพองตัว กด "จ่ายทั้งหมด" จะบันทึกยอดผิดนี้
        // เป็นเงินเดือนจริงลง payroll_records ทันทีโดยไม่มีการตรวจซ้ำ (มีปุ่มแก้ไข ✏️ ให้แก้เองได้ แต่ไม่บังคับ)
        const commBySales = {}
        // (v1.0.3005) ใบจองมักลงชื่อเล่น/ชื่อต้นของเซลส์ ไม่ใช่ชื่อเต็มในทะเบียนพนักงาน — เดิมคอมฯ คนนั้นเป็น 0 ในเงินเดือน
        const nkey = x => String(x || '').replace(/\s+/g, '').toLowerCase()
        // (v1.0.3347) ค่าคอมที่บันทึกจ่ายในหน้าค่าคอมแล้ว ไม่ใส่ในเงินเดือนซ้ำ
        const paidComm = new Set((await listDocs('commissions', [], 'month', 'desc', 3000).catch(miss('ค่าคอมที่จ่ายแล้ว'))).filter(d => d.status === 'paid' && !d.deleted).map(d => d.id))
        comms.filter(c => c.month === month && !paidComm.has(payId(c))).forEach(c => { const k = nkey(c.salesName); if (k) commBySales[k] = (commBySales[k] || 0) + (c.com70Total || 0) + (c.comFinanceTotal || 0) })
        const firstCount = {}
        staffDocs.filter(s => !s.deleted).forEach(s => { const f = nkey(s.firstName); if (f) firstCount[f] = (firstCount[f] || 0) + 1 })
        const commOf = s => {
          const full = nkey(`${s.firstName || ''}${s.lastName || ''}`)
          if (commBySales[full]) return commBySales[full]
          if (s.nickname && commBySales[nkey(s.nickname)]) return commBySales[nkey(s.nickname)]
          const f = nkey(s.firstName)
          return f && firstCount[f] === 1 ? (commBySales[f] || 0) : 0
        }
        const deptMap = { owner: 'ผู้บริหาร', sales: 'ขาย', service: 'บริการ', finance: 'การเงิน', hr: 'บุคคล' }
        baseList = scopedStaffDocs.map(s => {
          const name = ((s.firstName || '') + ' ' + (s.lastName || '')).trim()
          const base = salaryMap[s.id] != null ? salaryMap[s.id] : (s.salary || 0)
          const ssf = ssoEmployee(base, month.slice(0, 4)) // (v1.0.2447) เพดานตามปี — 2569+ สูงสุด 875 (เดิมตายตัว 750)
          const commission = commOf(s)
          return { id: s.id, name, position: s.role || '-', dept: deptMap[s.role] || s.dept || '-', base, ot: 0, allowance: commission, deduction: 0, deductions: 0, ssf, status: 'pending', commission, taxAllowance: taxAllowMap[s.id] || 0, ewfExempt: ewfOut.has(s.id), _staff: s }
        })
      }
    } catch {}

    payrollDocIds = {}
    try { piiMap = Object.fromEntries((await listDocs('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500)).map(d => [d.id, d])) } catch { piiMap = {} }
    if (container.__routerGen !== myGen) return
    try {
      const [py, pm] = month.split('-').map(Number)
      const prevMonth = pm === 1 ? `${py - 1}-12` : `${py}-${String(pm - 1).padStart(2, '0')}`
      const [records, prevRecs] = await Promise.all([
        listDocs('payroll_records', [['month', '==', month]], 'createdAt', 'asc', 500),
        listDocs('payroll_records', [['month', '==', prevMonth]], 'createdAt', 'asc', 500).catch(() => []),
      ])
      if (container.__routerGen !== myGen) return
      prevRecords = (prevRecs || []).filter(r => r && r.month === prevMonth)
      const byStaffId = {}
      records.forEach(r => { byStaffId[r.staffId] = r })
      baseList = baseList.map(s => {
        const rec = byStaffId[s.id]
        if (!rec) return s
        payrollDocIds[s.id] = rec.id
        return { ...s, base: rec.base ?? s.base, ot: rec.ot ?? s.ot, allowance: rec.allowance ?? s.allowance, deduction: rec.deduction ?? s.deduction, deductions: rec.deductions ?? 0, otHours: rec.otHours ?? null, leaveDays: rec.leaveDays ?? 0, leaveNote: rec.leaveNote || '', loan: rec.loan ?? 0, loanNote: rec.loanNote || '', loanItems: rec.loanItems || [], reimburse: rec.reimburse ?? 0, reimburseItems: rec.reimburseItems || [], bonus: rec.bonus ?? 0, bonusItems: rec.bonusItems || [], ssf: rec.ssf ?? s.ssf, ewf: rec.ewf ?? (rec.status === 'paid' ? 0 : undefined), status: rec.status || s.status, paidAt: rec.paidAt || null }
      })
    } catch {}

    // (v1.0.3002) OT/วันลาคิดจากเงินเดือนฐานสุดท้าย (รวมที่แก้ไว้ใน payroll_records) · แถวที่ยังไม่บันทึกใส่ให้เลย
    baseList = baseList.map(s => {
      if (!s._staff || !autoCtx) return s
      const auto = autoPayrollRow({ staff: s._staff, base: s.base, month, ...autoCtx })
      if (payrollDocIds[s.id]) return { ...s, auto }
      return { ...s, auto, bonus: auto.bonus, bonusItems: auto.bonusItems, allowance: (Number(s.allowance) || 0) + auto.bonus, reimburse: auto.reimburse, reimburseItems: auto.reimburseItems, loan: auto.loan, loanItems: auto.loanItems, loanNote: loanNoteOf(auto.loanItems), ot: auto.ot, otHours: auto.otHours, deductions: auto.deductions, leaveDays: auto.leaveDays, leaveNote: auto.leaveNote, ssf: auto.deductions ? ssoEmployee(Math.max(0, s.base - auto.deductions), month.slice(0, 4)) : s.ssf }
    })
    // (v1.0.3012) ยังไม่เริ่มงาน / ออกไปแล้วก่อนเดือนนี้ / สถานะพ้นสภาพ → ไม่อยู่ในรายการ (ยกเว้นเดือนที่มีบันทึกจ่ายไว้แล้ว)
    baseList = baseList.filter(s => payrollDocIds[s.id] || !s._staff || (s.auto?.active !== false && s._staff.status !== 'inactive'))
    // (v1.0.3338) กองทุนสงเคราะห์ลูกจ้าง: แถวที่ยังไม่มียอดบันทึกไว้ คิดให้เลย
    headcount = baseList.filter(s => s._staff && s._staff.status !== 'inactive').length
    staffList = baseList.map(s => (s.ewf == null ? { ...s, ewf: ewfFor(s) } : s))
  }
  let headcount = 0
  const ewfFor = s => (s._staff && !s.ewfExempt && ewfOn(ewfSet, headcount, selectedMonth) ? ewfEmployee((Number(s.base) || 0) - (Number(s.deductions) || 0), selectedMonth) : 0)
  const ewfAny = () => ewfOn(ewfSet, headcount, selectedMonth) || staffList.some(s => Number(s.ewf) > 0)

  // บันทึกค่าเงินเดือน/สถานะจ่ายของพนักงาน 1 คนสำหรับเดือนที่กำลังดูอยู่ลง Firestore จริง
  // คืน true/false ให้ผู้เรียกรู้ผลจริง — ไม่ swallow error แล้วแสร้งว่าสำเร็จเหมือนเดิม
  async function savePayrollRecord(s) {
    const data = { staffId: s.id, staffName: s.name, month: selectedMonth, base: s.base, ot: s.ot, allowance: s.allowance, deduction: s.deduction, deductions: Number(s.deductions) || 0, otHours: s.otHours ?? null, leaveDays: Number(s.leaveDays) || 0, leaveNote: s.leaveNote || '', loan: Number(s.loan) || 0, loanNote: s.loanNote || '', loanItems: (s.loanItems || []).map(x => ({ id: x.id, amount: x.amount, no: x.no, of: x.of, already: !!x.already })), reimburse: Number(s.reimburse) || 0, reimburseItems: (s.reimburseItems || []).map(x => ({ id: x.id, amount: x.amount, already: !!x.already })), bonus: Number(s.bonus) || 0, bonusItems: (s.bonusItems || []).map(x => ({ id: x.id, amount: x.amount, already: !!x.already })), ssf: s.ssf, ewf: Number(s.ewf) || 0, ...(s.status === 'paid' && bankTail(piiMap[s.id]?.bankAccount) ? { bankTail: bankTail(piiMap[s.id].bankAccount) } : {}), status: s.status, paidAt: s.status === 'paid' ? (s.paidAt || new Date().toISOString()) : null }
    try {
      if (payrollDocIds[s.id]) await updateDocData('payroll_records', payrollDocIds[s.id], data)
      else payrollDocIds[s.id] = await createDoc('payroll_records', data)
      return true
    } catch { return false }
  }

  // (v1.0.3013) ยังไม่จ่าย + ยังไม่ได้ใส่ภาษีหัก ณ ที่จ่าย ทั้งที่เงินได้เดือนนี้ (คิดเป็นทั้งปี) ถึงเกณฑ์ต้องเสียภาษี
  const taxIncome = s => (Number(s.base) || 0) + (Number(s.ot) || 0) + (Number(s.allowance) || 0) - (Number(s.deductions) || 0)
  // (v1.0.3030) โบนัสคิดภาษีแบบเงินได้ไม่ประจำ (ส่วนต่างภาษีทั้งปี) ไม่ใช่ × 12
  const taxOf = s => withholdingWithBonus({ income: taxIncome(s) - (Number(s.bonus) || 0), bonus: Number(s.bonus) || 0, ssf: s.ssf, personal: 60000 + (Number(s.taxAllowance) || 0) })
  function taxMissing() {
    return staffList.filter(s => s.status !== 'paid' && !(Number(s.deduction) > 0) && taxOf(s) > 0)
  }

  // (v1.0.2447) รายการที่ยังไม่จ่าย และประกันสังคมยังเป็นค่าตามเพดานเก่า (≤750) ทั้งที่อัตราปีนี้ต่างไป
  function ssoStale() {
    const y = selectedMonth.slice(0, 4)
    return staffList.filter(s => s.status !== 'paid' && Number(s.ssf) === Math.min(Math.round((Number(s.base) || 0) * 0.05), 750) && Number(s.ssf) !== ssoEmployee(s.base, y) && (Number(s.base) || 0) > 15000)
  }

  // (v1.0.3002) แถวที่บันทึกไว้แล้วแต่ยังไม่จ่าย และ OT/วันลาเปลี่ยนไปหลังบันทึก (อนุมัติ OT/ใบลาเพิ่มทีหลัง)
  const bankBad = () => bankFlags(staffList, prevRecords, piiMap)
  const notes = () => usingDemoStaff ? [] : runNotes(staffList, prevRecords, piiMap)
  function variance() { return payrollVariance(staffList, prevRecords, netPay) }
  function autoStale() {
    if (unread.length) return [] // (v1.0.3322) อ่าน OT/เงินกู้ไม่ได้ → ห้ามชวนดึงยอดใหม่ ไม่งั้น OT ที่ผู้จัดการบันทึกไว้จะถูกล้างเป็น 0
    return staffList.filter(s => s.status !== 'paid' && payrollDocIds[s.id] && s.auto && (s.auto.ot !== (Number(s.ot) || 0) || s.auto.deductions !== (Number(s.deductions) || 0) || s.auto.loan !== (Number(s.loan) || 0) || s.auto.reimburse !== (Number(s.reimburse) || 0) || (s.auto.bonus || 0) !== (Number(s.bonus) || 0)))
  }

  // (v1.0.3003) จ่ายเงินเดือนแล้ว → นับงวดเงินกู้ที่หักในรอบนี้ (ข้ามที่หักเดือนนี้ไปแล้วจากหน้าเงินกู้) · คืนจำนวนที่บันทึกไม่สำเร็จ
  async function applyLoans(s) {
    let fail = 0
    for (const x of (s.loanItems || []).filter(x => !x.already && x.id)) {
      try {
        await incrementField('staff_loans', x.id, 'paidInstallments', 1)
        await updateDocData('staff_loans', x.id, { lastDeductMonth: selectedMonth, lastDeductAmount: x.amount, ...(x.no >= x.of ? { status: 'paid' } : {}) })
        x.already = true
      } catch { fail++ }
    }
    // (v1.0.3019) ใบเบิกที่คืนพร้อมเงินเดือน → จ่ายแล้ว (payrollMonth = เดือนนี้) ไม่โผล่ซ้ำเดือนหน้า
    for (const x of (s.reimburseItems || []).filter(x => !x.already && x.id)) {
      try { await updateDocData('expense_claims', x.id, { status: 'paid', paidDate: todayBangkok(), payrollMonth: selectedMonth }); x.already = true } catch { fail++ }
    }
    // (v1.0.3030) โบนัสที่จ่ายพร้อมรอบนี้ → จ่ายแล้วในหน้า Bonus Pool
    for (const x of (s.bonusItems || []).filter(x => !x.already && x.id)) {
      try { await updateDocData('bonus_pool_staff', x.id, { paid: true, paidMonth: selectedMonth }); x.already = true } catch { fail++ }
    }
    if (s.loanItems?.length || s.reimburseItems?.length || s.bonusItems?.length) savePayrollRecord(s).catch(() => {})
    return fail
  }

  function getFiltered() {
    if (filterDept === 'all') return staffList
    return staffList.filter(s => s.dept === filterDept)
  }

  function getDepts() {
    return [...new Set(staffList.map(s => s.dept))]
  }

  function getTotals(list) {
    return list.reduce((a, s) => ({
      base: a.base + s.base,
      ot: a.ot + s.ot,
      allowance: a.allowance + s.allowance,
      deduction: a.deduction + s.deduction,
      deductions: a.deductions + (Number(s.deductions) || 0),
      loan: a.loan + (Number(s.loan) || 0),
      reimburse: a.reimburse + (Number(s.reimburse) || 0),
      ssf: a.ssf + s.ssf,
      ewf: a.ewf + (Number(s.ewf) || 0),
      net: a.net + netPay(s),
    }), { base: 0, ot: 0, allowance: 0, deduction: 0, deductions: 0, loan: 0, reimburse: 0, ssf: 0, ewf: 0, net: 0 })
  }

  function renderPage() {
    const filtered = getFiltered()
    const totals = getTotals(filtered)
    const allTotals = getTotals(staffList)
    const paidCount = filtered.filter(s => s.status === 'paid').length
    const pendingCount = filtered.filter(s => s.status === 'pending').length
    const [y, m] = selectedMonth.split('-')
    const monthLabel = `${MONTHS_TH[parseInt(m) - 1]} ${Number(y) + 543}`

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💳 เงินเดือน</div>
            <div class="page-subtitle">รอบเงินเดือน ${monthLabel} · <span title="ใช้เตือนเมื่อใกล้วันจ่ายแต่ยังไม่กดจ่าย">วันจ่าย ${(d => `${d.slice(8, 10)}/${d.slice(5, 7)}`)(payDateOf(selectedMonth, payDay))}</span>${isProgramOwner() ? ' <button class="btn btn-ghost btn-xs" id="pay-day" title="ตั้งวันจ่ายเงินเดือน">✏️</button>' : ''}${usingDemoStaff ? ' <span style="color:var(--warning);font-size:0.72rem;margin-left:8px">⚠️ ข้อมูลตัวอย่าง — ยังไม่มีพนักงานจริงในระบบ (ปิดปุ่มจ่ายเงินไว้)</span>' : ''}</div>
          </div>
          <div class="page-actions">
            <input type="month" class="input" id="pay-month" value="${__escA(selectedMonth)}" style="width:160px">
            <button class="btn btn-secondary" id="pay-export">📥 ส่งออก</button>
            <button class="btn btn-secondary" id="pay-year">📅 สรุปทั้งปี</button>
            <button class="btn btn-secondary" id="pay-filing">🧾 ยื่นภาษี/ประกันสังคม</button>
            <button class="btn btn-secondary" id="pay-slips">🖨 สลิปทุกคน</button>
            <button class="btn btn-primary" id="pay-all-btn" ${usingDemoStaff ? 'disabled title="ปิดใช้งาน — กำลังแสดงข้อมูลตัวอย่าง ยังไม่มีพนักงานจริง"' : ''}>✅ จ่ายทั้งหมด</button>
          </div>
        </div>
        </section>

        ${ssoStale().length ? `<div class="card" id="pay-sso-banner" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--warning) 45%,transparent)">
          <span style="flex:1;min-width:200px;font-size:0.85rem">⚠️ ประกันสังคม ${ssoStale().length} คนยังคิดเพดานเก่า (สูงสุด 750) · ปี ${+y + 543} เพดานใหม่สูงสุด ${ssoMax(y).toLocaleString('en-US')} บาท/เดือน</span>
          <button class="btn btn-sm btn-primary" id="pay-sso-fix">ปรับเป็นอัตราใหม่</button></div>` : ''}
        ${!usingDemoStaff && ewfRate(selectedMonth) ? `<div class="card" id="pay-ewf" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <span style="flex:1;min-width:200px;font-size:0.85rem">🤝 <b>กองทุนสงเคราะห์ลูกจ้าง</b> ${ewfOn(ewfSet, headcount, selectedMonth) ? `หัก ${ewfPct(selectedMonth)} ร้านสมทบเท่ากัน เดือนนี้นำส่ง ${formatCurrency(Math.round(allTotals.ewf * 200) / 100)}` : `ไม่ได้หัก ${ewfSet === 'off' ? '(ตั้งไว้ว่าไม่ต้องหัก)' : `เพราะมีพนักงานในระบบ ${headcount} คน กฎหมายบังคับที่ ${EWF_MIN_STAFF} คนขึ้นไป`}`}</span>
          <button class="btn btn-sm btn-secondary" id="pay-ewf-set">ตั้งค่า</button></div>` : ''}
        ${!usingDemoStaff && taxMissing().length ? `<div class="card" id="pay-tax-banner" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--warning) 45%,transparent)">
          <span style="flex:1;min-width:200px;font-size:0.85rem">🧾 ${taxMissing().length} คนเงินได้ถึงเกณฑ์ภาษี แต่ยังไม่ได้หักภาษี ณ ที่จ่าย (${taxMissing().map(s => escHtml(s.name)).slice(0, 3).join(', ')}${taxMissing().length > 3 ? ' …' : ''}) <span style="color:var(--text-muted);font-size:0.75rem">· ประมาณจากลดหย่อนส่วนตัว + ลดหย่อนเพิ่มที่กรอกไว้ (✏️ รายคน)</span></span>
          <button class="btn btn-sm btn-warning" id="pay-tax-fix">🧮 ใส่ภาษีประมาณ</button></div>` : ''}
        ${autoStale().length ? `<div class="card" id="pay-auto-banner" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--primary) 45%,transparent)">
          <span style="flex:1;min-width:200px;font-size:0.85rem">🔄 OT วันลา งวดเงินกู้ ใบเบิก หรือโบนัสของ ${autoStale().length} คนเปลี่ยนหลังบันทึกเงินเดือนไว้ (${autoStale().map(s => escHtml(s.name)).slice(0, 3).join(', ')}${autoStale().length > 3 ? ' …' : ''})</span>
          <button class="btn btn-sm btn-primary" id="pay-auto-fix">ดึงยอดล่าสุด</button></div>` : ''}
        ${(z => !usingDemoStaff && z.length ? `<div class="card" id="pay-nosal-banner" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--warning) 45%,transparent)">
          <span style="flex:1;min-width:200px;font-size:0.85rem">💼 ${z.length} คนยังไม่มีเงินเดือนในระบบ (${z.slice(0, 3).map(x => escHtml(x.name)).join(', ')}${z.length > 3 ? ' …' : ''}) — กด ✏️ ใส่รายคน หรือกรอกทีเดียวทุกคนที่หน้าพนักงาน › 📥 กรอกจาก Excel</span>
          <button class="btn btn-sm btn-secondary" id="pay-nosal-go">ไปหน้าพนักงาน</button></div>` : '')(staffList.filter(x => x.status !== 'paid' && !(Number(x.base) > 0)))}
        ${(b => !usingDemoStaff && b.length ? `<div class="card" id="pay-bank-banner" style="padding:10px 14px;margin-bottom:12px;font-size:0.85rem;border:1px solid color-mix(in srgb,var(--danger) 45%,transparent)">🏦 <b>ถามเจ้าตัวก่อนโอน ${b.length} คน</b>${b.slice(0, 5).map(x => `<div style="margin-top:4px;overflow-wrap:anywhere">${escHtml(x.name)} ${escHtml(x.why)}</div>`).join('')}${b.length > 5 ? `<div style="margin-top:4px">อีก ${b.length - 5} คน</div>` : ''}</div>` : '')(bankBad())}
        ${(b => b.length ? `<div class="card" id="pay-notes" style="padding:10px 14px;margin-bottom:12px;font-size:0.85rem">📝 <b>ดูอีกนิดก่อนจ่าย ${b.length} คน</b>${b.slice(0, 6).map(x => `<div style="margin-top:4px;overflow-wrap:anywhere">${escHtml(x.name)} <span style="color:var(--text-muted)">${escHtml(x.why)}</span></div>`).join('')}${b.length > 6 ? `<div style="margin-top:4px">อีก ${b.length - 6} คน</div>` : ''}</div>` : '')(notes())}
        ${!usingDemoStaff && variance().length ? `<div class="card" id="pay-var-banner" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--info, var(--primary)) 45%,transparent)">
          <span style="flex:1;min-width:200px;font-size:0.85rem">🔍 ตรวจก่อนจ่าย: ${variance().length} คนยอดสุทธิต่างจากเดือนก่อนเกิน 20% (${variance().map(v => escHtml(v.name)).slice(0, 3).join(', ')}${variance().length > 3 ? ' …' : ''})</span>
          <button class="btn btn-sm btn-secondary" id="pay-var-open">ดูว่าต่างเพราะอะไร</button></div>` : ''}
        ${!usingDemoStaff && unread.length && staffList.some(s => s.status !== 'paid' && !payrollDocIds[s.id]) ? `<div class="card" id="pay-unread" style="padding:10px 14px;margin-bottom:12px;--tone:var(--danger);font-size:0.85rem">⚠️ <b>แถวที่ยังไม่ได้บันทึกยังไม่รวม ${unread.join(' · ')}</b> เพราะบัญชีของคุณอ่านข้อมูลนี้ไม่ได้ ให้ผู้จัดการเปิดหน้านี้แล้วกดจ่าย หรือกรอกเองที่ ✏️</div>` : ''}
        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('👥 พนักงาน', `${filtered.length} คน`, 'primary')}
          ${kpi('💰 เงินเดือนสุทธิ', formatCurrency(totals.net), 'success')}
          ${kpi('✅ จ่ายแล้ว', `${paidCount} คน`, 'success', formatCurrency(filtered.filter(s=>s.status==='paid').reduce((a,s)=>a+netPay(s),0)))}
          ${kpi('⏳ ค้างจ่าย', `${pendingCount} คน`, 'warning', formatCurrency(filtered.filter(s=>s.status==='pending').reduce((a,s)=>a+netPay(s),0)))}
        </div>

        <!-- Summary Breakdown -->
        <div class="card" style="padding:20px;margin-bottom:16px">
          <div class="dash-h" style="font-weight:700;margin-bottom:14px"><span class="fx-chip fx-chip-sm">📊</span> สรุปค่าใช้จ่ายพนักงาน</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;text-align:center">
            ${summaryBox('เงินเดือนฐาน', totals.base, 'primary')}
            ${summaryBox('OT', totals.ot, 'accent')}
            ${summaryBox('เบี้ยเลี้ยง', totals.allowance, 'accent')}
            ${summaryBox('หักภาษี', totals.deduction, 'danger')}
            ${summaryBox('หักวันลา/วันไม่ได้ทำงาน', totals.deductions, 'danger')}
            ${totals.loan ? summaryBox('หักเงินกู้/เบิก', totals.loan, 'danger') : ''}
            ${totals.reimburse ? summaryBox('คืนเงินเบิกค่าใช้จ่าย', totals.reimburse, 'success') : ''}
            ${summaryBox('ประกันสังคม', totals.ssf, 'warning')}
            ${totals.ewf ? summaryBox('กองทุนสงเคราะห์', totals.ewf, 'warning') : ''}
          </div>
          <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:600">ยอดจ่ายรวมสุทธิ</span>
            <span style="font-size:1.4rem;font-weight:700;color:var(--success)">${formatCurrency(totals.net)}</span>
          </div>
        </div>

        <!-- Dept filter -->
        <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-sm dept-btn ${filterDept==='all'?'btn-primary':'btn-secondary'}" data-dept="all">ทั้งหมด</button>
          ${getDepts().map(d => `<button class="btn btn-sm dept-btn ${filterDept===d?'btn-primary':'btn-secondary'}" data-dept="${escHtml(d)}">${escHtml(d === '-' ? 'ไม่ระบุฝ่าย' : d)}</button>`).join('')}
        </div>

        <!-- Table -->
        <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table tbl-cards">
            <thead>
              <tr>
                <th>พนักงาน</th>
                <th>ตำแหน่ง</th>
                <th class="text-right">เงินเดือน</th>
                <th class="text-right">OT</th>
                <th class="text-right">เบี้ยเลี้ยง</th>
                <th class="text-right">หัก</th>
                <th class="text-right">ประกันสังคม</th>
                <th class="text-right">สุทธิ</th>
                <th>สถานะ</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(s => staffRow(s)).join('')}
            </tbody>
            <tfoot>
              <tr style="background:var(--surface-2);font-weight:700">
                <td colspan="2">รวม (${filtered.length} คน)</td>
                <td data-l="เงินเดือน" class="text-right">${formatCurrency(totals.base)}</td>
                <td data-l="OT" class="text-right">${formatCurrency(totals.ot)}</td>
                <td data-l="เบี้ยเลี้ยง" class="text-right">${formatCurrency(totals.allowance)}</td>
                <td data-l="หัก" class="text-right" style="color:var(--danger)">-${formatCurrency(totals.deduction + totals.deductions + totals.loan)}</td>
                <td data-l="ปกส." class="text-right" style="color:var(--danger)">-${formatCurrency(totals.ssf)}${totals.ewf ? `<div style="font-size:0.7rem;font-weight:400">กองทุน -${formatCurrency(totals.ewf)}</div>` : ''}</td>
                <td data-l="สุทธิ" class="text-right" style="color:var(--success)">${formatCurrency(totals.net)}</td>
                <td colspan="2"></td>
              </tr>
            </tfoot>
          </table></div>
        </div>
      </div>
    `

    // Events
    document.getElementById('pay-month')?.addEventListener('change', async e => {
      selectedMonth = e.target.value
      await loadPayrollForMonth(selectedMonth)
      if (container.__routerGen !== myGen) return
      renderPage()
    })

    document.querySelectorAll('.dept-btn').forEach(btn => {
      btn.addEventListener('click', () => { filterDept = btn.dataset.dept; renderPage() })
    })

    document.getElementById('pay-all-btn')?.addEventListener('click', async (e) => {
      // (v1.0.541) เก็บปุ่มไว้ก่อน await — หลัง await แล้ว e.currentTarget เป็น null เสมอ ทำให้กดยืนยัน 'จ่ายทั้งหมด' แล้วพังเงียบๆ ไม่มีใครได้รับการบันทึกจ่าย
      const btn = e.currentTarget
      if (usingDemoStaff) { showToast('⚠️ ไม่สามารถจ่ายเงินได้ — กำลังแสดงข้อมูลตัวอย่าง', 'error'); return }
      // (v1.0.3009) คนที่ยอดหักมากกว่าเงินได้ (สุทธิติดลบ เช่น ยังไม่ใส่เงินเดือนแต่มีงวดเงินกู้) ไม่จ่ายรวด — ให้แก้ยอดก่อน
      const neg = staffList.filter(s => s.status === 'pending' && netPay(s) < 0)
      const pending = staffList.filter(s => s.status === 'pending' && netPay(s) >= 0)
      if (neg.length) showToast(`⚠️ ข้าม ${neg.length} คนที่ยอดสุทธิติดลบ (${neg.map(s => s.name).join(', ')}) — กด ✏️ แก้ยอดก่อน`, 'warning')
      if (!pending.length) { if (!neg.length) showToast('จ่ายครบแล้ว', 'success'); return }
      if (!await okIncomplete(pending)) return
      if (!await confirmDialog({ title: 'จ่ายเงินเดือน', message: `ยืนยันจ่ายเงินเดือน ${pending.length} คน รวม ${formatCurrency(pending.reduce((a,s)=>a+netPay(s),0))}?${(v => v.length ? `<br><br>🔍 ${v.length} คนยอดต่างจากเดือนก่อนเกิน 20%: ${v.slice(0, 3).map(x => `${escHtml(x.name)} (${x.diff > 0 ? '+' : '−'}${formatCurrency(Math.abs(x.diff))})`).join(', ')}${v.length > 3 ? ' …' : ''} — ตรวจแล้วใช่ไหม` : '')(variance())}${(b => b.length ? `<br><br>🏦 ถามเจ้าตัวก่อนโอน: ${b.slice(0, 3).map(x => `${escHtml(x.name)} (${escHtml(x.why)})`).join(', ')}${b.length > 3 ? ' …' : ''}` : '')(bankBad())}${taxMissing().length ? `<br>🧾 ${taxMissing().length} คนถึงเกณฑ์ภาษีแต่ยังไม่หัก ณ ที่จ่าย` : ''}`, confirmText: 'ยืนยัน' })) return
      // เดิมไม่ disable ปุ่มระหว่างรอบันทึก กดซ้ำเร็วๆหลังยืนยันจะยิง Promise.all 2 ชุดซ้อนกัน สร้างรายการ
      // จ่ายเงินเดือนซ้ำให้พนักงานคนเดียวกันได้
      btn.disabled = true
      const paidAt = new Date().toISOString()
      const results = await Promise.all(pending.map(s => savePayrollRecord({ ...s, status: 'paid', paidAt })))
      const okCount = results.filter(Boolean).length
      pending.forEach((s, i) => { if (results[i]) { s.status = 'paid'; s.paidAt = paidAt } })
      const loanFail = (await Promise.all(pending.filter((s, i) => results[i]).map(s => applyLoans(s)))).reduce((a, n) => a + n, 0)
      if (loanFail) showToast(`⚠️ บันทึกงวดเงินกู้/ใบเบิกไม่สำเร็จ ${loanFail} รายการ — ให้ HR อัปเดตที่หน้าเงินกู้/หน้าเบิกค่าใช้จ่าย`, 'warning')
      showToast(okCount === pending.length ? `✅ จ่ายเงินเดือน ${okCount} คน เรียบร้อย` : `จ่ายสำเร็จ ${okCount}/${pending.length} คน — ที่เหลือบันทึกไม่สำเร็จ ลองใหม่`, okCount === pending.length ? 'success' : 'warning')
      renderPage()
    })

    document.querySelectorAll('.pay-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        if (usingDemoStaff) { showToast('⚠️ ไม่สามารถจ่ายเงินได้ — กำลังแสดงข้อมูลตัวอย่าง', 'error'); return }
        const s = staffList.find(x => x.id === btn.dataset.id)
        if (!s || s.status === 'paid') return
        if (netPay(s) < 0) { showToast(`⚠️ ยอดสุทธิของ ${s.name} ติดลบ (หักมากกว่าเงินได้) — กด ✏️ ใส่เงินเดือนหรือลดยอดหักก่อนจ่าย`, 'warning'); return }
        const odd = bankBad().find(x => x.id === s.id)
        if (odd && !await confirmDialog({ title: '🏦 ถามเจ้าตัวก่อนโอน', message: `${escHtml(odd.name)} ${escHtml(odd.why)}<br>โทรถามเจ้าตัวให้แน่ใจก่อนจ่าย`, confirmText: 'ถามแล้ว จ่ายต่อ', cancelText: 'ยังไม่จ่าย' })) return
        if (!await okIncomplete([s])) return
        // เดิมไม่ disable ปุ่มระหว่างรอบันทึก กดซ้ำเร็วๆก่อนสถานะอัปเดตจะสร้างรายการจ่ายซ้ำ
        btn.disabled = true
        const paidAt = new Date().toISOString()
        const ok = await savePayrollRecord({ ...s, status: 'paid', paidAt })
        if (!ok) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error'); return }
        s.status = 'paid'; s.paidAt = paidAt
        const loanFail = await applyLoans(s)
        showToast(loanFail ? `✅ จ่าย ${s.name} แล้ว · ⚠️ บันทึกงวดเงินกู้/ใบเบิกไม่สำเร็จ ให้ HR อัปเดตที่หน้าเงินกู้/หน้าเบิก` : `✅ จ่าย ${s.name} แล้ว`, loanFail ? 'warning' : 'success')
        renderPage()
      })
    })

    document.querySelectorAll('.edit-pay-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const s = staffList.find(x => x.id === btn.dataset.id)
        if (!s) return
        // (v1.0.3067) แถวที่จ่ายแล้ว — ยอดไปอยู่ในสลิป/ไฟล์ยื่นภาษี/รายการโอนแล้ว ถามก่อนแก้
        if (s.status === 'paid' && !await confirmDialog({ title: 'แก้รายการที่จ่ายแล้ว?', message: `เงินเดือนของ ${escHtml(s.name)} กดจ่ายไปแล้ว ถ้าแก้ ยอดในสลิป ไฟล์ยื่นภาษี/ประกันสังคม และสรุปทั้งปีจะเปลี่ยนตาม<br>ถ้ายื่นหรือโอนไปแล้ว ให้แจ้งนักบัญชีด้วย`, confirmText: 'แก้ต่อ' })) return
        openEditForm(s)
      })
    })

    document.getElementById('pay-year')?.addEventListener('click', () => openYearSummary())
    document.getElementById('pay-day')?.addEventListener('click', () => {
      const { el, close } = openModal({ title: '📅 วันจ่ายเงินเดือน', size: 'sm',
        body: `<div class="input-group"><label class="input-label">จ่ายทุกเดือนวันที่</label><select class="input" id="pd-day"><option value="last" ${payDay === 'last' ? 'selected' : ''}>วันสุดท้ายของเดือน</option>${Array.from({ length: 31 }, (_, i) => i + 1).map(d => `<option value="${d}" ${String(payDay) === String(d) ? 'selected' : ''}>${d}</option>`).join('')}</select></div><div style="font-size:0.76rem;color:var(--text-muted);margin-top:6px">เดือนที่ไม่มีวันนั้นจะใช้วันสุดท้ายของเดือน · ระบบเตือนในหน้า HR และ LINE 09:00 ตั้งแต่ 3 วันก่อนวันจ่าย ถ้ายังกดจ่ายไม่ครบ</div>`,
        footer: '<button class="btn btn-secondary" id="pd-no">ยกเลิก</button><button class="btn btn-primary" id="pd-ok">บันทึก</button>' })
      el.querySelector('#pd-no').addEventListener('click', close)
      el.querySelector('#pd-ok').addEventListener('click', async () => {
        const v = el.querySelector('#pd-day').value
        try { await setDocData('settings', 'payroll', { payDay: v === 'last' ? 'last' : Number(v) }); payDay = v === 'last' ? 'last' : Number(v); showToast('✅ บันทึกวันจ่ายแล้ว', 'success'); close(); renderPage() }
        catch { showToast('บันทึกไม่สำเร็จ (เฉพาะเจ้าของโปรแกรม)', 'error') }
      })
    })
    document.getElementById('pay-ewf-set')?.addEventListener('click', () => {
      const { el, close } = openModal({ title: '🤝 กองทุนสงเคราะห์ลูกจ้าง', size: 'sm',
        body: `<div class="input-group"><label class="input-label">ร้านนี้ต้องหักไหม</label><select class="input" id="ew-v"><option value="">ดูจากจำนวนพนักงานให้ (ครบ ${EWF_MIN_STAFF} คนจึงหัก)</option><option value="on">หักทุกคน</option><option value="off">ไม่ต้องหัก (มีกองทุนสำรองเลี้ยงชีพครบทุกคน)</option></select></div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px;line-height:1.6">เริ่ม 1 ม.ค. 2570 หักพนักงาน 0.25% ของค่าจ้างและร้านสมทบเท่ากัน ไม่มีเพดาน (ตั้งแต่ปี 2575 เป็น 0.5%) · นับพนักงานทดลองงานและรายวันด้วย · ต้องขึ้นทะเบียนนายจ้างกับกรมสวัสดิการและคุ้มครองแรงงาน และนำส่งภายในวันที่ 15 ของเดือนถัดไป ช้าเสียเงินเพิ่ม 5% ต่อเดือน<br>ระบบคิดจากเงินเดือนฐานหลังหักวันลา ถ้าร้านจ่ายค่าคอมแบบนับเป็นค่าจ้าง ให้นักบัญชีปรับยอดรายคนที่ ✏️</div>`,
        footer: '<button class="btn btn-secondary" id="ew-no">ยกเลิก</button><button class="btn btn-primary" id="ew-ok">บันทึก</button>' })
      el.querySelector('#ew-v').value = ewfSet
      el.querySelector('#ew-no').addEventListener('click', close)
      el.querySelector('#ew-ok').addEventListener('click', async e => {
        const v = el.querySelector('#ew-v').value
        e.currentTarget.disabled = true
        try { await setDocData('settings', 'payroll', { ewf: v }) } catch { showToast('บันทึกไม่สำเร็จ (เฉพาะเจ้าของโปรแกรม)', 'error'); el.querySelector('#ew-ok').disabled = false; return }
        ewfSet = v
        let fail = 0
        for (const s of staffList.filter(x => x.status !== 'paid')) { // คนที่จ่ายแล้วไม่แก้ย้อนหลัง
          const w = ewfFor(s)
          if (w === Number(s.ewf)) continue
          s.ewf = w
          if (payrollDocIds[s.id] && !await savePayrollRecord(s)) fail++
        }
        showToast(fail ? `ตั้งค่าแล้ว แต่ปรับยอดไม่สำเร็จ ${fail} คน ลองใหม่อีกครั้ง` : '✅ ตั้งค่ากองทุนสงเคราะห์แล้ว', fail ? 'warning' : 'success')
        close(); renderPage()
      })
    })
    document.getElementById('pay-filing')?.addEventListener('click', () => openFiling())
    // (v1.0.3038) พิมพ์สลิปเงินเดือนทุกคนในรายการ (ตามฝ่ายที่กรองอยู่) คนละหน้า
    document.getElementById('pay-slips')?.addEventListener('click', () => {
      const list = getFiltered()
      if (!list.length) { showToast('ไม่มีรายการ', 'warning'); return }
      const unpaid = list.filter(s => s.status !== 'paid').length
      if (unpaid) showToast(`ℹ️ มี ${unpaid} คนยังไม่กดจ่าย — สลิปเป็นตัวเลขล่าสุดในหน้านี้`, 'info')
      const [y, m] = selectedMonth.split('-')
      printPayslips(list.map(s => ({ ...normPayroll({ ...s, staffName: s.name }), id: s.id })), `${m}/${Number(y) + 543}`)
    })
    document.getElementById('pay-tax-fix')?.addEventListener('click', async e => {
      const rows = taxMissing(); e.currentTarget.disabled = true
      let ok = 0
      for (const s of rows) {
        s.deduction = taxOf(s)
        if (await savePayrollRecord(s)) ok++
      }
      showToast(ok === rows.length ? `✅ ใส่ภาษีประมาณ ${ok} คนแล้ว — ใครมีลดหย่อนเพิ่ม (ประกันชีวิต บุตร ฯลฯ) แก้ที่ ✏️` : `บันทึกได้ ${ok}/${rows.length} คน ลองใหม่อีกครั้ง`, ok === rows.length ? 'success' : 'error')
      renderPage()
    })
    document.getElementById('pay-nosal-go')?.addEventListener('click', () => navigate('/hr/staff'))
    document.getElementById('pay-var-open')?.addEventListener('click', () => {
      const list = variance(), m = selectedMonth.split('-')
      openModal({ title: `🔍 ยอดต่างจากเดือนก่อน · ${MONTHS_TH[+m[1] - 1]} ${+m[0] + 543}`, size: 'md',
        body: `<div class="table-wrap"><table class="table tbl-cards"><thead><tr><th>พนักงาน</th><th class="text-right">เดือนก่อน</th><th class="text-right">เดือนนี้</th><th>ต่างเพราะ</th></tr></thead><tbody>
          ${list.map(v => `<tr><td data-l="พนักงาน"><b>${escHtml(v.name)}</b></td><td data-l="เดือนก่อน" class="text-right">${formatCurrency(v.before)}</td><td data-l="เดือนนี้" class="text-right" style="color:var(--${v.diff > 0 ? 'success' : 'danger'})">${formatCurrency(v.now)} (${v.diff > 0 ? '+' : '−'}${formatCurrency(Math.abs(v.diff))})</td><td data-l="ต่างเพราะ" style="font-size:0.8rem">${escHtml(varianceWhy(v))}</td></tr>`).join('')}
        </tbody></table></div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">เทียบกับเดือนก่อนที่กดจ่ายแล้ว · ถ้าถูกต้องอยู่แล้วจ่ายต่อได้เลย ถ้าผิดกด ✏️ แก้รายคน</div>` })
    })
    document.getElementById('pay-auto-fix')?.addEventListener('click', async e => {
      const rows = autoStale(); e.currentTarget.disabled = true
      let ok = 0
      for (const s of rows) {
        Object.assign(s, { allowance: (Number(s.allowance) || 0) - (Number(s.bonus) || 0) + (s.auto.bonus || 0), bonus: s.auto.bonus || 0, bonusItems: s.auto.bonusItems || [], reimburse: s.auto.reimburse, reimburseItems: s.auto.reimburseItems, loan: s.auto.loan, loanItems: s.auto.loanItems, loanNote: loanNoteOf(s.auto.loanItems), ot: s.auto.ot, otHours: s.auto.otHours, deductions: s.auto.deductions, leaveDays: s.auto.leaveDays, leaveNote: s.auto.leaveNote, ssf: ssoEmployee(Math.max(0, s.base - s.auto.deductions), selectedMonth.slice(0, 4)) })
        s.ewf = ewfFor(s)
        if (await savePayrollRecord(s)) ok++
      }
      showToast(ok === rows.length ? `✅ อัปเดต OT/วันลา/โบนัส ${ok} คนแล้ว` : `อัปเดตได้ ${ok}/${rows.length} คน ลองใหม่อีกครั้ง`, ok === rows.length ? 'success' : 'error')
      renderPage()
    })
    document.getElementById('pay-sso-fix')?.addEventListener('click', async e => {
      const rows = ssoStale(); e.currentTarget.disabled = true
      let ok = 0
      for (const s of rows) { s.ssf = ssoEmployee(s.base, selectedMonth.slice(0, 4)); if (await savePayrollRecord(s)) ok++ }
      showToast(ok === rows.length ? `✅ ปรับประกันสังคม ${ok} คนแล้ว` : `ปรับได้ ${ok}/${rows.length} คน ลองใหม่อีกครั้ง`, ok === rows.length ? 'success' : 'error')
      renderPage()
    })

    document.getElementById('pay-export')?.addEventListener('click', () => {
      exportToExcel(filtered.map(s => ({
        'รหัส': s.id, 'ชื่อ': s.name, 'ตำแหน่ง': s.position, 'แผนก': s.dept,
        'เงินเดือนฐาน': s.base, 'OT': s.ot, 'เบี้ยเลี้ยง': s.allowance,
        'OT (ชม.)': s.otHours ?? '', 'หักภาษี': s.deduction, 'หักวันลา/วันไม่ได้ทำงาน': Number(s.deductions) || 0, 'วันลาที่หัก': Number(s.leaveDays) || 0, 'หักเงินกู้/เบิก': Number(s.loan) || 0, 'คืนเงินเบิกค่าใช้จ่าย': Number(s.reimburse) || 0, 'ประกันสังคม': s.ssf, 'กองทุนสงเคราะห์ลูกจ้าง': Number(s.ewf) || 0, 'สุทธิ': netPay(s), 'สถานะ': s.status
      })), `Payroll_${selectedMonth}`)
    })
  }

  // (v1.0.3005) เอกสารยื่นรายเดือน: ภ.ง.ด.1 + สปส.1-10 + รายการโอนเงินเดือน จากรายการที่กดจ่ายแล้ว (Excel 3 แผ่น)
  async function openFiling() {
    const [y, m] = selectedMonth.split('-')
    const { el, close } = openModal({ title: `🧾 ยื่นภาษี/ประกันสังคม · ${MONTHS_TH[+m - 1]} ${+y + 543}`, size: 'md', body: '<div id="pf-body">⏳ กำลังโหลด...</div>' })
    let pii = {}, piiOk = true
    try { (await listDocs('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500)).forEach(d => { pii[d.id] = d }) } catch { piiOk = false }
    const f = buildMonthlyFiling({ rows: staffList, pii, month: selectedMonth })
    const box = el.querySelector('#pf-body')
    if (!box) return
    if (!f.count) { box.innerHTML = `<div class="empty-state" style="padding:24px 10px"><div class="empty-icon">📭</div><div class="empty-title">เดือนนี้ยังไม่มีรายการที่กด "💳 จ่าย"</div><div class="empty-desc">กดจ่ายเงินเดือนก่อน แล้วค่อยเปิดหน้านี้</div></div>`; return }
    const money = v => formatCurrency(v)
    const warn = (list, what) => list.length ? `<div style="font-size:0.8rem;color:var(--warning);margin-top:6px">⚠️ ยังไม่มี${what} ${list.length} คน: ${list.slice(0, 6).map(escHtml).join(', ')}${list.length > 6 ? ' …' : ''} (หน้าพนักงาน › 📥 กรอกจาก Excel กรอกทีเดียวทุกคน)</div>` : ''
    box.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:10px">
        <div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">ภ.ง.ด.1 · ยื่นภายใน ${f.due.pnd1} (ออนไลน์ ${f.due.pnd1Online})</div><div style="font-weight:700">ภาษี ${money(f.totals.tax)}</div><div style="font-size:0.75rem;color:var(--text-muted)">เงินได้ ${money(f.totals.income)} · ${f.count} คน</div></div>
        <div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">สปส.1-10 · นำส่งภายใน ${f.due.sso}</div><div style="font-weight:700">รวมนำส่ง ${money(f.totals.ssoTotal)}</div><div style="font-size:0.75rem;color:var(--text-muted)">ลูกจ้าง ${money(f.totals.ssoEmployee)} + นายจ้าง ${money(f.totals.ssoEmployer)}</div></div>
        ${f.ewf.length ? `<div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">กองทุนสงเคราะห์ลูกจ้าง · นำส่งภายใน ${f.due.ewf}</div><div style="font-weight:700">รวมนำส่ง ${money(f.totals.ewfTotal)}</div><div style="font-size:0.75rem;color:var(--text-muted)">ลูกจ้าง ${money(f.totals.ewf)} + นายจ้าง ${money(f.totals.ewf)}</div></div>` : ''}
        <div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">โอนเงินเดือน</div><div style="font-weight:700">${money(f.totals.net)}</div><div style="font-size:0.75rem;color:var(--text-muted)">${f.bank.length} บัญชี</div></div>
      </div>
      ${f.pending ? `<div style="font-size:0.8rem;color:var(--text-muted)">ยังไม่กดจ่าย ${f.pending} คน (ไม่อยู่ในไฟล์)</div>` : ''}
      ${piiOk ? warn(f.missingId, 'เลขบัตรประชาชน') + warn(f.missingBank, 'เลขบัญชี') : '<div style="font-size:0.8rem;color:var(--warning);margin-top:6px">⚠️ ไม่มีสิทธิ์อ่านเลขบัตร/บัญชีพนักงาน — ไฟล์จะมีแค่ชื่อและตัวเลข</div>'}
      <div style="font-size:0.74rem;color:var(--text-muted);margin-top:8px">ในไฟล์มีแผ่น “บันทึกบัญชี” (เดบิต/เครดิตสรุปเงินเดือน) ด้วย · ไฟล์ช่วยกรอกเท่านั้น ให้นักบัญชีตรวจก่อนยื่นทุกครั้ง · ยื่นได้ที่ efiling.rd.go.th และ e-service ประกันสังคม${f.ewf.length ? ' · กองทุนสงเคราะห์ลูกจ้างส่งที่กรมสวัสดิการและคุ้มครองแรงงาน' : ''}</div>`
    const foot = document.createElement('div')
    foot.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:12px'
    foot.innerHTML = '<button class="btn btn-secondary" id="pf-close">ปิด</button><button class="btn btn-primary" id="pf-dl">📥 ดาวน์โหลด Excel</button>'
    box.appendChild(foot)
    foot.querySelector('#pf-close').addEventListener('click', close)
    foot.querySelector('#pf-dl').addEventListener('click', () => exportMultiSheet([
      { name: 'ภ.ง.ด.1', data: f.pnd1 },
      ...(f.sso.length ? [{ name: 'สปส.1-10', data: f.sso }] : []),
      ...(f.ewf.length ? [{ name: 'กองทุนสงเคราะห์', data: f.ewf }] : []),
      { name: 'โอนเงินเดือน', data: f.bank },
      { name: 'บันทึกบัญชี', data: f.journal }, // (v1.0.3043) สมุดรายวันสรุปเงินเดือน
    ], `ยื่นรายเดือน_${selectedMonth}.xlsx`))
  }

  // (v1.0.3010) ใบ 50 ทวิ ประจำปีของพนักงาน — ออกเลขที่ครั้งแรกแล้วเก็บใน withholding_tax_certs (เปิดดู/พิมพ์ซ้ำได้ที่หน้าหัก ณ ที่จ่าย)
  // คนที่เคยออกใบของปีนั้นแล้ว ใช้ใบเดิม (อัปเดตยอดให้ตรงล่าสุด) ไม่ออกเลขซ้ำ
  async function issueYearCerts(rows, year) {
    const me = getState('user') || {}
    const issuer = await new Promise(res => {
      const { el, close } = openModal({ title: `🖨 ใบ 50 ทวิ ปี ${year + 543} · ${rows.length === 1 ? escHtml(rows[0].name) : rows.length + ' คน'}`, size: 'sm',
        body: `<div class="input-group"><label class="input-label">ผู้ออกหนังสือ (ชื่อจริง) *</label><input class="input" id="yc-issuer" value="${__escA(me.displayName || '')}"></div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">ยอดจากเงินเดือนที่กด "💳 จ่าย" แล้วทั้งปี · เลขบัตร/ที่อยู่จากข้อมูลพนักงาน · ให้นักบัญชีตรวจก่อนแจก (ต้องแจกภายใน 15 ก.พ. คนที่ลาออกภายใน 1 เดือน)</div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn btn-secondary" id="yc-no">ยกเลิก</button><button class="btn btn-primary" id="yc-ok">🖨 ออกใบและพิมพ์</button></div>`,
        onClose: () => res(null) })
      el.querySelector('#yc-no').addEventListener('click', () => { res(null); close() })
      el.querySelector('#yc-ok').addEventListener('click', () => {
        const v = el.querySelector('#yc-issuer').value.trim()
        if (!v) { showToast('❗ กรอกชื่อผู้ออกหนังสือ (เอกสารทางกฎหมาย)', 'error'); return }
        res(v); close()
      })
    })
    if (!issuer) return
    const pii = {}
    try { (await listDocs('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500)).forEach(d => { pii[d.id] = d }) } catch {}
    let certs = []
    try { certs = await listLive('withholding_tax_certs', companyScopeFilters(), 'paymentDate', 'desc', 500) } catch {}
    const nos = certs.map(c => c.certNo)
    const out = []
    let fail = 0
    for (const r of rows) {
      const key = `${r.staffId || r.name}-${year}`
      const old = certs.find(c => c.yearKey === key && !c.deleted)
      const c = { ...yearSalaryCert(r, year, pii[r.staffId], old), issuedBy: issuer, issuedOn: todayBangkok() }
      try {
        if (old) {
          const { id, ...data } = c
          await updateDocData('withholding_tax_certs', old.id, data)
        } else {
          c.certNo = nextDocNo('WHT', nos, { year, pad: 4 }); nos.push(c.certNo)
          await createDoc('withholding_tax_certs', { ...c, companyId: myEffectiveCompanyId() })
        }
      } catch { fail++; if (!c.certNo) c.certNo = '' }
      out.push(c)
    }
    const noId = out.filter(c => !c.payeeTaxId).length
    if (fail) showToast(`⚠️ บันทึกใบ 50 ทวิ ไม่สำเร็จ ${fail} ใบ (ต้องเป็นฝ่ายการเงิน) — พิมพ์ได้แต่ยังไม่เก็บในระบบ`, 'warning')
    else if (noId) showToast(`⚠️ ${noId} คนยังไม่มีเลขบัตรประชาชน — กรอกที่หน้าพนักงานแล้วพิมพ์ใหม่`, 'warning')
    if (out.length === 1) printWithholdingTaxCert(out[0])
    else printWithholdingTaxCerts(out, `ใบ 50 ทวิ ปี ${year + 543}`)
  }

  // (v1.0.2427) สรุปเงินเดือนทั้งปีรายคน (ส่งนักบัญชีทำ ภ.ง.ด.1ก / 50 ทวิ) — ม.ค.–ก.พ. เปิดปีก่อนให้เลย
  async function openYearSummary() {
    const today = todayBangkok()
    const thisY = Number(today.slice(0, 4))
    let year = payrollYearDefault(today)
    const { el } = openModal({ title: '📅 สรุปเงินเดือนทั้งปี', size: 'lg', body: '<div id="py-body" style="min-height:120px">⏳ กำลังโหลด...</div>' })
    const cache = {}
    async function load(y) {
      if (cache[y]) return cache[y]
      const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`)
      const recs = await listDocs('payroll_records', [['month', 'in', months]], 'createdAt', 'asc', 1000).catch(() => null)
      cache[y] = recs ? payrollYearSummary(recs, y) : null
      return cache[y]
    }
    async function paint() {
      const box = el.querySelector('#py-body'); if (!box) return
      const sum = await load(year)
      const chips = [thisY - 1, thisY].map(y => `<button class="btn btn-xs ${y === year ? 'btn-primary' : 'btn-secondary'} py-y" data-y="${y}">ปี ${y + 543}</button>`).join('')
      const head = `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px">${chips}</div>`
      if (!sum) { box.innerHTML = head + '<div class="empty-state"><div class="empty-desc">โหลดข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง</div></div>'; bind(); return }
      if (!sum.rows.length) {
        box.innerHTML = head + `<div class="empty-state" style="padding:24px 10px"><div class="empty-icon">📭</div><div class="empty-title">ปี ${year + 543} ยังไม่มีเงินเดือนที่กดจ่ายแล้ว</div><div class="empty-desc">สรุปนี้รวมจากรอบที่กด "💳 จ่าย" ในหน้านี้${sum.unpaid ? ` · มีรายการยังไม่กดจ่าย ${sum.unpaid} รายการ` : ''}</div></div>`
        bind(); return
      }
      const t = sum.total
      box.innerHTML = head + `
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:10px">
          ${kpi('💰 เงินได้ทั้งปี', formatCurrency(t.income), 'primary')}
          ${kpi('🧾 ภาษีหัก ณ ที่จ่าย', formatCurrency(t.tax), 'danger')}
          ${kpi('🛡 ประกันสังคม', formatCurrency(t.ssf), 'warning')}
          ${kpi('✅ จ่ายสุทธิ', formatCurrency(t.net), 'success')}
        </div>
        <div class="table-wrapper tbl-cards-wrap" style="overflow-x:auto"><table class="table tbl-cards"><thead><tr><th>พนักงาน</th><th class="text-right">เดือน</th><th class="text-right">เงินได้</th><th class="text-right">ภาษีหัก</th><th class="text-right">ปกส.</th><th class="text-right">สุทธิ</th><th></th></tr></thead><tbody>
          ${sum.rows.map((r, i) => `<tr><td>${escHtml(r.name)}</td><td class="text-right" data-l="เดือน">${r.months.length}</td><td class="text-right" data-l="เงินได้">${formatCurrency(r.income)}</td><td class="text-right"${r.tax ? ' data-l="ภาษี"' : ''}>${r.tax ? formatCurrency(r.tax) : '<span class="tbl-empty">-</span>'}</td><td class="text-right"${r.ssf ? ' data-l="ปกส."' : ''}>${r.ssf ? formatCurrency(r.ssf) : '<span class="tbl-empty">-</span>'}</td><td class="text-right" style="font-weight:700" data-l="สุทธิ">${formatCurrency(r.net)}</td><td><button class="btn btn-ghost btn-xs py-cert" data-i="${i}" title="พิมพ์ใบ 50 ทวิ ประจำปีของ ${escHtml(r.name)}">🖨 50 ทวิ</button></td></tr>`).join('')}
        </tbody></table></div>
        <div style="font-size:0.74rem;color:var(--text-muted);margin:8px 0">รวมจากรอบที่กด "💳 จ่าย" แล้วเท่านั้น${sum.unpaid ? ` · ยังไม่กดจ่าย ${sum.unpaid} รายการ (ไม่นับ)` : ''} · ไฟล์ Excel มีใบแนบ ภ.ง.ด.1ก และยอดค่าจ้าง กท.20ก ให้แล้ว (ยื่นภายใน ${buildPnd1Kor([], {}, year).due}) ให้นักบัญชีตรวจก่อนยื่น · แจกใบ 50 ทวิ ประจำปีให้พนักงานภายใน 15 ก.พ. (คนที่ลาออกภายใน 1 เดือน)</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="py-export">📥 ส่งออก Excel ปี ${year + 543}</button><button class="btn btn-secondary" id="py-certs">🖨 ใบ 50 ทวิ ทุกคน (${sum.rows.length})</button></div>`
      bind()
      el.querySelector('#py-certs')?.addEventListener('click', () => issueYearCerts(sum.rows, year))
      el.querySelectorAll('.py-cert').forEach(b => b.addEventListener('click', () => issueYearCerts([sum.rows[+b.dataset.i]], year)))
      el.querySelector('#py-export')?.addEventListener('click', async () => {
        // (v1.0.3024) แผ่นที่ 2 = ใบแนบ ภ.ง.ด.1ก (ต้องมีเลขบัตรจาก staff_pii)
        const pii = {}
        try { (await listDocs('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500)).forEach(d => { pii[d.id] = d }) } catch {}
        const k = buildPnd1Kor(sum.rows, pii, year)
        if (k.missingId.length) showToast(`⚠️ ภ.ง.ด.1ก: ${k.missingId.length} คนยังไม่มีเลขบัตรประชาชน (${k.missingId.slice(0, 3).join(', ')}${k.missingId.length > 3 ? ' …' : ''}) — กรอกที่หน้าพนักงาน`, 'warning')
        const yearSheet = [
          ...sum.rows.map(r => ({ 'ชื่อ': r.name, 'จำนวนเดือน': r.months.length, 'เงินเดือนฐาน': r.base, 'OT': r.ot, 'เบี้ยเลี้ยง/คอม': r.allowance, 'เงินได้รวม': r.income, 'ภาษีหัก ณ ที่จ่าย': r.tax, 'ประกันสังคม': r.ssf, 'กองทุนสงเคราะห์ลูกจ้าง': r.ewf, 'สุทธิ': r.net })),
          { 'ชื่อ': 'รวม', 'จำนวนเดือน': '', 'เงินเดือนฐาน': sum.rows.reduce((a, r) => a + r.base, 0), 'OT': sum.rows.reduce((a, r) => a + r.ot, 0), 'เบี้ยเลี้ยง/คอม': sum.rows.reduce((a, r) => a + r.allowance, 0), 'เงินได้รวม': t.income, 'ภาษีหัก ณ ที่จ่าย': t.tax, 'ประกันสังคม': t.ssf, 'กองทุนสงเคราะห์ลูกจ้าง': t.ewf, 'สุทธิ': t.net },
        ]
        const kt = buildKt20(sum.rows) // (v1.0.3029) กท.20ก
        exportMultiSheet([{ name: 'สรุปทั้งปี', data: yearSheet }, { name: 'ภ.ง.ด.1ก', data: [...k.list, { 'ลำดับ': '', 'เลขประจำตัวผู้เสียภาษี': '', 'ชื่อ-สกุล': 'รวม', 'ที่อยู่': '', 'เงินได้ทั้งปี': k.totals.income, 'ภาษีที่หักทั้งปี': k.totals.tax, 'เงื่อนไข': '' }] },
          { name: 'กท.20ก', data: [...kt.list, { 'ลำดับ': '', 'ชื่อ-สกุล': 'รวม (เพดานค่าจ้างและอัตราเงินสมทบตามประกาศ สปส. — นักบัญชีตรวจก่อนยื่น)', 'จำนวนเดือน': '', 'ค่าจ้างที่จ่ายจริงทั้งปี': kt.totals.wage }] }], `Payroll_Year_${year}_ภงด1ก.xlsx`)
      })
    }
    function bind() { el.querySelectorAll('.py-y').forEach(b => b.addEventListener('click', () => { year = Number(b.dataset.y); paint() })) }
    paint()
  }

  function staffRow(s) {
    const net = netPay(s)
    return `<tr>
      <td>
        <div style="display:flex;align-items:center;gap:8px">
          <div style="width:30px;height:30px;border-radius:50%;background:var(--primary-dim);display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;color:var(--primary)">
            ${escHtml(s.name.slice(0,1))}
          </div>
          <div>
            <div style="font-weight:600;font-size:0.88rem">${escHtml(s.name)}</div>
            <div style="font-size:0.73rem;color:var(--text-muted)">${escHtml(s.dept)}</div>
          </div>
        </div>
      </td>
      <td style="font-size:0.83rem;color:var(--text-muted)">${s.position && s.position !== '-' ? escHtml(s.position) : '<span class="tbl-empty">-</span>'}</td>
      <td class="text-right" data-l="เงินเดือน">${formatCurrency(s.base)}</td>
      <td class="text-right" style="color:var(--accent)"${s.ot > 0 ? ' data-l="OT"' : ''}>${s.ot > 0 ? '+'+formatCurrency(s.ot) : '<span class="tbl-empty">-</span>'}${s.otHours ? `<div style="font-size:0.7rem;color:var(--text-muted)">${s.otHours} ชม.</div>` : ''}</td>
      <td class="text-right" style="color:var(--accent)"${s.allowance > 0 ? ' data-l="เบี้ยเลี้ยง"' : ''}>${s.allowance > 0 ? '+'+formatCurrency(s.allowance) : '<span class="tbl-empty">-</span>'}${Number(s.bonus) > 0 ? `<div style="font-size:0.7rem;color:var(--text-muted)">รวมโบนัส ${formatCurrency(s.bonus)}</div>` : ''}</td>
      <td class="text-right" style="color:var(--danger)"${dedAll(s) > 0 ? ' data-l="หัก"' : ''}>${dedAll(s) > 0 ? '-'+formatCurrency(dedAll(s)) : '<span class="tbl-empty">-</span>'}${s.leaveNote ? `<div style="font-size:0.7rem;color:var(--text-muted)" title="หักวันลา ${formatCurrency(s.deductions || 0)}">${escHtml(s.leaveNote)}</div>` : ''}${s.loanNote ? `<div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(s.loanNote)}</div>` : ''}</td>
      <td class="text-right" style="color:var(--danger)"${s.ssf > 0 ? ' data-l="ปกส."' : ''}>${s.ssf > 0 ? '-'+formatCurrency(s.ssf) : '<span class="tbl-empty">-</span>'}${Number(s.ewf) > 0 ? `<div style="font-size:0.7rem;color:var(--text-muted)">กองทุน -${formatCurrency(s.ewf)}</div>` : ''}</td>
      <td class="text-right" style="font-weight:700;color:var(--${net < 0 ? 'danger' : 'success'})" data-l="สุทธิ">${formatCurrency(net)}${Number(s.reimburse) > 0 ? `<div style="font-size:0.7rem;font-weight:400;color:var(--text-muted)">รวมคืนเงินเบิก ${formatCurrency(s.reimburse)}</div>` : ''}${net < 0 ? '<div style="font-size:0.7rem;font-weight:400">⚠️ หักเกินเงินได้</div>' : ''}</td>
      <td>
        <span class="badge badge-${s.status==='paid'?'success':'warning'}">${s.status==='paid'?'✅ จ่ายแล้ว':'⏳ ค้างจ่าย'}</span>
      </td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm edit-pay-btn" data-id="${s.id}">✏️</button>
          ${s.status !== 'paid' ? `<button class="btn btn-primary btn-sm pay-btn" data-id="${s.id}" ${usingDemoStaff ? 'disabled title="ปิดใช้งาน — ข้อมูลตัวอย่าง"' : ''}>💳 จ่าย</button>` : ''}
        </div>
      </td>
    </tr>`
  }

  function openEditForm(s) {
    const { el, close } = openModal({
      title: '✏️ แก้ไขข้อมูลเงินเดือน — ' + escHtml(s.name), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เงินเดือนฐาน</label><input class="input" id="pf-base" type="number" value="${__escA(s.base)}"></div>
            <div class="input-group"><label class="input-label">OT</label><input class="input" id="pf-ot" type="number" value="${__escA(s.ot)}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เบี้ยเลี้ยง</label><input class="input" id="pf-allow" type="number" value="${__escA(s.allowance)}"></div>
            <div class="input-group"><label class="input-label">หักภาษี <button type="button" class="btn btn-xs btn-secondary" id="pf-tax-calc" title="ประมาณการตามวิธีสรรพากร: เงินได้เดือนนี้ × 12 หักค่าใช้จ่าย 50% (≤100,000) ลดหย่อนส่วนตัว 60,000 + ลดหย่อนเพิ่ม + ประกันสังคม">🧮 คำนวณให้</button></label><input class="input" id="pf-ded" type="number" value="${__escA(s.deduction)}"></div>
          </div>
          <div class="input-group"><label class="input-label">หักวันลา/วันไม่ได้ทำงาน${s.leaveNote ? ` <span style="font-weight:400;color:var(--text-muted)">(${escHtml(s.leaveNote)})</span>` : ''}</label><input class="input" id="pf-lv" type="number" min="0" value="${__escA(Number(s.deductions) || 0)}"></div>
          <div class="input-group"><label class="input-label">หักเงินกู้/เบิกล่วงหน้า${s.loanNote ? ` <span style="font-weight:400;color:var(--text-muted)">(${escHtml(s.loanNote)})</span>` : ''}</label><input class="input" id="pf-loan" type="number" min="0" value="${__escA(Number(s.loan) || 0)}"></div>
          <div class="input-group"><label class="input-label">ลดหย่อนเพิ่มทั้งปี <span style="font-weight:400;color:var(--text-muted)">(ตามแบบ ล.ย.01: คู่สมรส บุตร ประกันชีวิต ฯลฯ ไม่รวมส่วนตัว 60,000)</span></label><input class="input" id="pf-taxallow" type="number" min="0" value="${__escA(Number(s.taxAllowance) || 0)}"></div>
          <div class="input-group"><label class="input-label">ประกันสังคม (5% · สูงสุด ${ssoMax((s.month || selectedMonth || '').slice(0, 4)).toLocaleString('en-US')})</label><input class="input" id="pf-ssf" type="number" value="${__escA(s.ssf)}"></div>
          ${ewfAny() ? `<div class="input-group"><label class="input-label">กองทุนสงเคราะห์ลูกจ้าง (${ewfPct(selectedMonth)} ร้านสมทบเท่ากัน)</label><input class="input" id="pf-ewf" type="number" min="0" step="0.01" value="${__escA(Number(s.ewf) || 0)}"><label style="display:flex;gap:8px;align-items:center;font-size:0.8rem;margin-top:6px"><input type="checkbox" id="pf-ewfx" ${s.ewfExempt ? 'checked' : ''}> คนนี้มีกองทุนสำรองเลี้ยงชีพแล้ว ไม่ต้องหัก</label></div>` : ''}
          <div style="background:var(--surface-2);padding:12px;border-radius:var(--radius-md)">
            <div style="display:flex;justify-content:space-between">
              <span>สุทธิ (ประมาณ)</span>
              <span id="pf-net-preview" style="font-weight:700;color:var(--success)">${formatCurrency(netPay(s))}</span>
            </div>
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="pfc">ยกเลิก</button><button class="btn btn-primary" id="pfs">💾 บันทึก</button>`
    })

    // Live preview
    let ssfTouched = false, ewfTouched = false
    // (v1.0.2451) 🧮 ประมาณภาษีหัก ณ ที่จ่ายจากเงินได้เดือนนี้ (ลดหย่อนพื้นฐาน) — บัญชีปรับตัวเลขต่อได้
    el.querySelector('#pf-tax-calc')?.addEventListener('click', () => {
      const v = id => +el.querySelector('#' + id).value || 0
      const bon = Math.min(Number(s.bonus) || 0, v('pf-allow'))
      const tax = withholdingWithBonus({ income: v('pf-base') + v('pf-ot') + v('pf-allow') - v('pf-lv') - bon, bonus: bon, ssf: v('pf-ssf'), personal: 60000 + Math.max(0, v('pf-taxallow')) })
      el.querySelector('#pf-ded').value = tax
      el.querySelector('#pf-ded').dispatchEvent(new Event('input'))
      showToast(tax ? `🧮 ภาษีประมาณ ${tax.toLocaleString('en-US')} บาท/เดือน (ลดหย่อนพื้นฐาน — มีลดหย่อนอื่นแก้ได้)` : '🧮 เงินได้ระดับนี้ทั้งปียังไม่ถึงเกณฑ์เสียภาษี', 'primary')
    })
    const inputs = ['pf-base','pf-ot','pf-allow','pf-ded','pf-lv','pf-loan','pf-ssf','pf-ewf']
    inputs.forEach(id => {
      el.querySelector('#'+id)?.addEventListener('input', () => {
        const b = +el.querySelector('#pf-base').value || 0
        const o = +el.querySelector('#pf-ot').value || 0
        const a = +el.querySelector('#pf-allow').value || 0
        const d = +el.querySelector('#pf-ded').value || 0
        // (v1.0.2447) แก้เงินเดือนฐาน → คำนวณประกันสังคมใหม่ให้ (ถ้ายังไม่ได้พิมพ์ช่องประกันสังคมเอง)
        if (id === 'pf-base' && !ssfTouched) el.querySelector('#pf-ssf').value = ssoEmployee(b, (s.month || selectedMonth || '').slice(0, 4))
        if (id === 'pf-ssf') ssfTouched = true
        if (id === 'pf-ewf') ewfTouched = true
        const lvNow = +el.querySelector('#pf-lv').value || 0, ew = el.querySelector('#pf-ewf')
        if (ew && !ewfTouched && (id === 'pf-base' || id === 'pf-lv')) ew.value = ewfFor({ ...s, base: b, deductions: lvNow, ewfExempt: el.querySelector('#pf-ewfx').checked })
        const f = +el.querySelector('#pf-ssf').value || 0
        const n = el.querySelector('#pf-net-preview')
        const lv = +el.querySelector('#pf-lv').value || 0
        const ln = +el.querySelector('#pf-loan').value || 0
        if (n) n.textContent = formatCurrency(b + o + a - d - lv - ln - f - (ew ? +ew.value || 0 : Number(s.ewf) || 0) + (Number(s.reimburse) || 0))
      })
    })

    el.querySelector('#pf-ewfx')?.addEventListener('change', e => {
      const ew = el.querySelector('#pf-ewf')
      ew.value = ewfFor({ ...s, base: +el.querySelector('#pf-base').value || 0, deductions: +el.querySelector('#pf-lv').value || 0, ewfExempt: e.target.checked })
      ew.dispatchEvent(new Event('input'))
    })
    el.querySelector('#pfc').addEventListener('click', close)
    el.querySelector('#pfs').addEventListener('click', async () => {
      const updated = {
        ...s,
        base: +el.querySelector('#pf-base').value || s.base,
        ot: +el.querySelector('#pf-ot').value || 0,
        allowance: +el.querySelector('#pf-allow').value || 0,
        deduction: +el.querySelector('#pf-ded').value || 0,
        deductions: Math.max(0, +el.querySelector('#pf-lv').value || 0),
        loan: Math.max(0, +el.querySelector('#pf-loan').value || 0),
        ssf: +el.querySelector('#pf-ssf').value || 0,
        ewf: el.querySelector('#pf-ewf') ? Math.max(0, +el.querySelector('#pf-ewf').value || 0) : Number(s.ewf) || 0,
      }
      const ex = el.querySelector('#pf-ewfx')
      if (ex && ex.checked !== !!s.ewfExempt && s._staff) {
        try { await setDocData('staff_salaries', s.id, { ewfExempt: ex.checked }); updated.ewfExempt = ex.checked } catch { showToast('บันทึกเรื่องกองทุนสำรองไม่สำเร็จ (ต้องเป็น HR/การเงิน)', 'warning') }
      }
      const ta = Math.max(0, +el.querySelector('#pf-taxallow').value || 0)
      if (ta !== (Number(s.taxAllowance) || 0) && s._staff) {
        try { await setDocData('staff_salaries', s.id, { taxAllowance: ta }); updated.taxAllowance = ta } catch { showToast('บันทึกลดหย่อนไม่สำเร็จ (ต้องเป็น HR/การเงิน)', 'warning') }
      }
      const ok = await savePayrollRecord(updated)
      if (!ok) { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      Object.assign(s, updated)
      showToast(`แก้ไขข้อมูล ${s.name} แล้ว`, 'success')
      close(); renderPage()
    })
  }

  await loadPayrollForMonth(selectedMonth)
  if (container.__routerGen !== myGen) return
  renderPage()

  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — หน้านี้ไม่มี live
  // subscription (แค่โหลดครั้งเดียวต่อเดือน) ต้อง reload ใหม่เองทุกครั้งที่ activeCompanyFilter (ตัวกรอง
  // Topbar) เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงานจนกว่าจะรีเฟรชหน้าเอง
  const offCompanyFilter = on('activeCompanyFilter', async () => {
    if (container.__routerGen !== myGen) return
    await loadPayrollForMonth(selectedMonth)
    if (container.__routerGen === myGen) renderPage()
  })
  return function cleanupPayroll() { offCompanyFilter() }
}

const dedAll = s => (Number(s.deduction) || 0) + (Number(s.deductions) || 0) + (Number(s.loan) || 0)
const loanNoteOf = items => (items || []).map(x => `เงินกู้งวด ${x.no}/${x.of}`).join(' · ')

function kpi(title, value, color, sub = '') {
  return `<div class="kpi-card">
    <div class="kpi-title">${title}</div>
    <div class="kpi-value" style="color:var(--${color})">${value}</div>
    ${sub ? `<div class="kpi-sub">${sub}</div>` : ''}
  </div>`
}

function summaryBox(label, value, color) {
  return `<div style="background:var(--surface-2);padding:12px;border-radius:var(--radius-md)">
    <div style="font-size:0.73rem;color:var(--text-muted);margin-bottom:4px">${label}</div>
    <div style="font-weight:700;color:var(--${color})">${formatCurrency(value)}</div>
  </div>`
}
