import { onlyChanged } from '../../utils/freshEdit.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { openHandover, customersHeldBy, renameSellerWork } from '../../utils/handoverModal.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData, setDocData, migrateStaffSalaries, hardDeleteDoc } from '../../core/db.js'
import { showToast, getState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesStaff, isProgramOwner, staffManagerIds } from '../../core/hierarchy.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getPositions } from '../../data/masterData.js'
import { navigate } from '../../core/router.js'
import { validateThaiId } from '../../utils/thaiId.js'
import { linkNewAccountForStaff, updateCompanyMemberships, sendStaffPasswordReset } from '../../core/auth.js'
import { genPassword } from '../../utils/secureRandom.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'

function companyNameOf(companiesList, companyId) {
  if (!companyId) return ''
  return companiesList.find(c => c.id === companyId)?.name || ''
}
// (v1.0.463) พนักงาน 1 คนสังกัดได้หลายบริษัทในเครือ (เช่น ตำแหน่งงานที่ดูแลรวมทุกบริษัท) ตามที่ขอ — ข้อมูลเดิม
// มีแค่ companyId เดี่ยว เก็บ fallback ไว้ให้ยังอ่านข้อมูลเก่าได้ปกติ ไม่ต้อง migrate ย้อนหลัง
function companyIdsOf(s) {
  return s?.companyIds?.length ? s.companyIds : (s?.companyId ? [s.companyId] : [])
}
function companyNamesOf(companiesList, s) {
  return companyIdsOf(s).map(id => companyNameOf(companiesList, id)).filter(Boolean).join(', ')
}
// (v1.0.475) พนักงาน 1 คนมีหัวหน้างานได้มากกว่า 1 คน ตามที่ขอ — staffManagerIds() (จาก hierarchy.js เพราะ
// ใช้ร่วมกับ RBAC scope ด้วย) fallback ไปหา managerId เดี่ยวเดิมได้ถ้ายังไม่ได้ตั้งหลายคน
function managerNamesOf(staffList, s) {
  return staffManagerIds(s).map(id => { const m = staffList.find(x => x.id === id); return m ? `${m.firstName || ''} ${m.lastName || ''}`.trim() : '' }).filter(Boolean).join(', ')
}
// (v1.0.463) เดิมช่องตำแหน่งเป็น <input list=datalist> ตามที่แจ้งว่า "กดเปลี่ยนไม่ได้" — เบราว์เซอร์ส่วนใหญ่
// ไม่เปิด dropdown ให้อัตโนมัติถ้าช่องมีข้อความอยู่แล้ว (ต้องลบข้อความเดิมก่อนถึงเห็นตัวเลือก) ทำให้ดูเหมือนกดไม่ติด
// เปลี่ยนเป็น <select> จริงแทน กดแล้วเห็น dropdown ทันทีเหมือนช่องอื่นๆในฟอร์มนี้ ยังพิมพ์เองได้ผ่านตัวเลือก "อื่นๆ"
function positionSelectHtml(id, currentValue, allowEmpty = false) {
  const positions = getPositions()
  const isOther = currentValue && !positions.includes(currentValue)
  return `
    <select class="input position-select" id="${id}" data-other-id="${id}-other">
      ${allowEmpty ? `<option value="">— ไม่ระบุ —</option>` : ''}
      ${positions.map(p => `<option value="${escHtml(p)}" ${currentValue===p?'selected':''}>${escHtml(p)}</option>`).join('')}
      <option value="__other__" ${isOther?'selected':''}>อื่นๆ (พิมพ์เอง)</option>
    </select>
    <input class="input" id="${id}-other" value="${escHtml(isOther?currentValue:'')}" placeholder="พิมพ์ตำแหน่งเอง" style="margin-top:6px;display:${isOther?'block':'none'}">
  `
}

// (v1.0.473) แผงจัดการสิทธิ์ login ฝังในฟอร์มพนักงาน — ใช้ "ระดับสิทธิ์ในระบบ" (#sf-role) ช่องเดียวกับด้านบน
// เป็นระดับสิทธิ์ login ด้วยเลย (ไม่มีดรอปดาวน์ระดับสิทธิ์ซ้ำซ้อนอันที่สอง) — ตรงกับที่ขอ "ทำที่เดียวจบ" เป๊ะๆ
// ผลคือถ้าคนแก้ไม่มีสิทธิ์มอบระดับที่เลือกไว้ (canCreateAccountRole เช็คตอนบันทึก) จะข้ามการสร้าง/ซิงค์บัญชี
// login แต่ยังบันทึกข้อมูลพนักงานตามปกติ พร้อมข้อความเตือนอธิบายเหตุผล — 3 สถานะ: (1) มีบัญชีเชื่อมอยู่แล้ว →
// โชว์อีเมล/สถานะ/group-wide + ปุ่มรีเซ็ตรหัส/ระงับ/ยกเลิกเชื่อม/ลบบัญชี ได้ทันทีโดยไม่ต้องออกจากฟอร์มนี้
// (2) ยังไม่มีบัญชี → เลือกสร้างใหม่ (กรอกแค่อีเมล/รหัสผ่าน) หรือเชื่อมกับบัญชี login เก่าที่ยังไม่ได้ผูกกับใคร
// (3) ไม่มีสิทธิ์จัดการบัญชี (canLinkAccount false) → ไม่แสดงแผงนี้เลย เหมือนเดิม
function renderAccessPanel(existing, loginAccounts, staffList) {
  const linkedUser = existing?.uid ? loginAccounts.find(u => u.id === existing.uid) : null
  if (existing?.uid) {
    if (!linkedUser) {
      return `<div style="padding-top:10px;border-top:1px solid var(--border)">
        <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;margin-bottom:8px">🔐 สิทธิ์การเข้าใช้งาน (Login)</div>
        <div class="card" style="padding:10px 12px;background:var(--warning-dim,var(--surface-2));font-size:0.78rem;color:var(--warning)">
          ⚠️ เชื่อมกับบัญชี login ไว้ แต่หาบัญชีนั้นไม่พบแล้ว (อาจถูกลบไปแล้ว) — บันทึกฟอร์มนี้เพื่อยกเลิกการเชื่อมอัตโนมัติ
        </div>
      </div>`
    }
    const active = linkedUser.active !== false && linkedUser.role !== 'pending'
    return `<div style="padding-top:10px;border-top:1px solid var(--border)">
      <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;margin-bottom:8px">🔐 สิทธิ์การเข้าใช้งาน (Login)</div>
      <div class="card" style="padding:10px 12px;background:var(--surface-2)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div style="font-size:0.8rem;font-weight:600">📧 ${escHtml(linkedUser.email)}</div>
          <span class="badge ${active?'badge-success':'badge-danger'}" style="font-size:0.68rem">${active?'✅ ใช้งาน':'⛔ ระงับ'}</span>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:0.78rem;margin-top:8px;cursor:pointer">
          <input type="checkbox" id="sf-acc-groupwide" ${linkedUser.groupWide?'checked':''}> เห็นข้อมูลทุกบริษัท (Group-wide)
        </label>
        ${(linkedUser.role !== 'owner' && linkedUser.role !== 'admin') ? `
        <div style="margin-top:8px">
          <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px">🧩 สิทธิ์เพิ่มเติมนอกเหนือจาก Role (ไม่แทนที่ role เดิม แค่เปิดเพิ่ม)</div>
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            ${[['finance','💰 การเงิน'],['hr','👨‍💼 HR'],['sales','💼 เซลส์'],['service','🔧 ช่าง/บริการ']].map(([k,l]) => `
              <label style="display:flex;align-items:center;gap:5px;font-size:0.76rem;cursor:pointer">
                <input type="checkbox" class="sf-acc-grant" value="${__escA(k)}" ${(linkedUser.extraGrants||[]).includes(k)?'checked':''}> ${l}
              </label>
            `).join('')}
          </div>
        </div>` : ''}
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-xs btn-warning" id="sf-acc-resetpw" data-email="${escHtml(linkedUser.email)}">🔑 รีเซ็ตรหัสผ่าน</button>
          <button type="button" class="btn btn-xs ${active?'btn-danger':'btn-success'}" id="sf-acc-toggle" data-uid="${linkedUser.id}" data-active="${active}">${active?'⛔ ระงับ':'✅ เปิดใช้งาน'}</button>
          <button type="button" class="btn btn-xs btn-secondary" id="sf-acc-unlink">🔓 ยกเลิกการเชื่อม</button>
          ${isProgramOwner() ? `<button type="button" class="btn btn-xs btn-danger" id="sf-acc-delete" data-uid="${linkedUser.id}">🗑️ ลบบัญชี login</button>` : ''}
        </div>
        <p style="font-size:0.62rem;color:var(--text-muted);margin-top:6px">💡 ชื่อ/แผนก/ตำแหน่ง/บริษัท/ระดับสิทธิ์ที่กรอกด้านบนจะซิงค์เข้าบัญชี login นี้อัตโนมัติทุกครั้งที่กด "บันทึก"</p>
      </div>
    </div>`
  }
  const unlinkedAccounts = loginAccounts.filter(u => !staffList.some(s => s.uid === u.id && s.id !== existing?.id))
  return `<div style="padding-top:10px;border-top:1px solid var(--border)">
    <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;margin-bottom:8px">🔐 สิทธิ์การเข้าใช้งาน (Login)</div>
    <div class="card" style="padding:10px 12px;background:var(--surface-2)">
      <label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;cursor:pointer">
        <input type="checkbox" id="sf-acc-create-toggle"> ➕ สร้างบัญชี login ให้พนักงานคนนี้
      </label>
      <div id="sf-acc-create-fields" style="display:none;margin-top:10px;flex-direction:column;gap:8px">
        <div class="input-group"><label class="input-label">อีเมล (ใช้ login) *</label><input class="input" type="email" id="sf-acc-email" placeholder="name@lamom.one"></div>
        <div class="input-group"><label class="input-label">รหัสผ่านชั่วคราว *</label>
          <div style="display:flex;gap:6px"><input class="input" id="sf-acc-password" value="${genPassword()}" style="flex:1;font-family:monospace"><button type="button" class="btn btn-secondary" id="sf-acc-genpw">🎲</button></div>
          <span style="font-size:0.62rem;color:var(--warning)">⚠️ ส่งรหัสนี้ให้ผู้ใช้ทางช่องทางปลอดภัย</span>
        </div>
        <p style="font-size:0.62rem;color:var(--text-muted)">ระดับสิทธิ์ login จะใช้ค่าเดียวกับ "ระดับสิทธิ์ในระบบ" ด้านบน — ชื่อ/แผนก/ตำแหน่ง/บริษัทก็ดึงจากข้อมูลพนักงานด้านบนให้อัตโนมัติเช่นกัน ไม่ต้องกรอกซ้ำ</p>
      </div>
      ${existing && unlinkedAccounts.length ? `<div style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px">
        <label class="input-label" style="font-size:0.7rem">หรือเชื่อมกับบัญชี login เก่าที่มีอยู่แล้ว (ย้อนหลัง)</label>
        <select class="input" id="sf-uid">
          <option value="">— ไม่เชื่อม —</option>
          ${unlinkedAccounts.map(u => `<option value="${__escA(u.id)}">${escHtml(u.displayName||u.email)} (${escHtml(u.email)})</option>`).join('')}
        </select>
      </div>` : ''}
    </div>
  </div>`
}

// พบว่าเดิมหน้านี้แสดงเงินเดือนของ "ทุกคน" บนการ์ด/ป๊อปอัพรายละเอียด/ยอดรวมหัวหน้า/ไฟล์ Export ให้เห็นตรงๆ
// โดยไม่มีการเช็คสิทธิ์เลยแม้แต่จุดเดียว — พนักงานขาย/ช่างธรรมดาที่เปิดหน้านี้ (ซึ่งเข้าถึงได้โดยปริยายถ้าแอดมิน
// ไม่ได้ไปจำกัดสิทธิ์โมดูล HR ไว้เป็นพิเศษ) เห็นเงินเดือนของเพื่อนร่วมงานทุกคนได้ทันที — จำกัดการแสดงผลเฉพาะ
// ผู้บริหาร/ผู้จัดการ/HR เท่านั้น (การป้องกันจริงต้องทำที่ Firestore Rules ด้วย เพราะนี่แค่ซ่อนที่ UI —
// staff collection ยังต้องเปิดให้ isStaff() อ่านได้กว้างเพื่อให้หน้าอื่นที่ต้องใช้ชื่อ/แผนกพนักงานทำงานได้ปกติ)
const SALARY_VIEW_ROLES = ['owner', 'admin', 'manager', 'hr']

// (v1.0.303) เงินเดือนย้ายไปเก็บที่ staff_salaries แยกต่างหากแล้ว แต่เอกสารพนักงานเก่าที่มีอยู่จริงในระบบก่อน
// หน้านี้จะยังฝัง salary ค้างอยู่ (โค้ดใหม่แค่หยุดเขียนซ้ำ ไม่ได้ลบข้อมูลเก่าให้อัตโนมัติ) ปุ่มนี้รันการย้าย
// ข้อมูลจริงครั้งเดียว (ปลอดภัยที่จะกดซ้ำได้ — เอกสารที่ย้ายแล้วจะถูกข้าม) จำกัดเฉพาะเจ้าของ/แอดมินเท่านั้น
// เพราะเป็นการแก้ไขโครงสร้างข้อมูลจริงของพนักงานทุกคน ไม่ใช่งาน HR ประจำวัน
const MIGRATION_ROLES = ['owner', 'admin']

// (v1.0.444) ข้อมูลอ่อนไหวสูง (เลขบัตรประชาชน/วันเกิด/ที่อยู่/ผู้ติดต่อฉุกเฉิน/บัญชีธนาคาร) เก็บแยกที่
// staff_pii collection ต่างหาก (ตรงกับ Firestore Rules ที่เพิ่งเพิ่ม — isHR()||isFinance()||isManager()
// เท่านั้น) เหมือน pattern เดียวกับ SALARY_VIEW_ROLES/staff_salaries ด้านล่าง — ต่างจาก canViewSalary ตรงที่
// รวม 'finance' เข้ามาด้วย (บัญชีธนาคารใช้จ่ายเงินเดือนจริงเป็นข้อมูลที่ฝ่ายการเงินต้องใช้)
const PII_VIEW_ROLES = ['owner', 'admin', 'manager', 'hr', 'finance']

import { DEPARTMENTS } from '../../data/departments.js'
import { WEEKDAYS_SHORT, weeklyOffOf, weeklyOffLabel, leaveBalance, LEAVE_TYPES } from '../../utils/leavePolicy.js'
import { tenureDays, tenureLabel } from '../../utils/severance.js'
import { employmentCertBody, employmentCertTitle } from '../../utils/hrDocs.js'
import { printDocument, docHeader, docFooter, bahtText, getOrgInfo } from '../../utils/print.js'
import { staffGaps, staffGapsOf } from '../../utils/staffGaps.js'
import { piiTemplateRows, piiImportPlan } from '../../utils/staffPiiImport.js'
// (v1.0.473) เพิ่ม finance/hr ให้ตรงกับ LOGIN_ROLES ด้านล่าง — เดิมสองระบบ (staff.role กับ users.role) มี
// คำศัพท์ไม่ตรงกัน (ที่นี่ขาด finance/hr) พอรวมเป็นฟอร์มเดียวกันแล้วต้องใช้ค่าเดียวกันได้กับทั้งคู่เสมอ
export const ROLES = { owner:'เจ้าของ', admin:'แอดมิน', manager:'ผู้จัดการ', finance:'การเงิน', hr:'HR', sales:'เซลส์', service:'ช่าง/บริการ', staff:'พนักงาน' }
const STATUS_EMP = { active:'✅ ทำงานอยู่', probation:'⏳ ทดลองงาน', leave:'🏖 ลา', inactive:'❌ ลาออก' }
const GENDERS = { male:'ชาย', female:'หญิง', other:'อื่นๆ/ไม่ระบุ' }
const EDUCATION_LEVELS = ['ต่ำกว่า ม.6', 'ม.6/ปวช.', 'ปวส./อนุปริญญา', 'ปริญญาตรี', 'ปริญญาโท', 'ปริญญาเอก']

// (v1.0.473) "ทำที่เดียวจบ ข้อมูลประสานกัน" — ย้ายการจัดการสิทธิ์ login (บัญชี users) เข้ามารวมกับฟอร์มพนักงาน
// ตรงนี้แทนที่จะต้องสลับไปหน้า User Management แยกต่างหากเหมือนเดิม (ซึ่งทำให้ชื่อ/แผนก/ตำแหน่ง/บริษัทของ
// สองฝั่งเพี้ยนไม่ตรงกันได้ง่ายเพราะแก้คนละที่ ไม่มีอะไรซิงค์กันเลย) — ระดับสิทธิ์ login เป็นคนละแนวคิดกับ
// ROLES ด้านบน (บทบาทในองค์กร) จึงมี level กำกับสำหรับกันไม่ให้สร้าง/แก้บัญชีที่มีสิทธิ์สูงกว่าตัวเอง เหมือนที่
// User Management เดิมทำไว้ (canCreate()) — ย้ายมาไว้ที่นี่แทนเพราะเป็นจุดเดียวที่ยังจัดการบัญชี login อยู่แล้ว
const LOGIN_ROLES = {
  owner:   { label: 'เจ้าของ',      icon: '🏆', level: 100 },
  admin:   { label: 'แอดมิน',       icon: '🔑', level: 90 },
  manager: { label: 'ผู้จัดการ',    icon: '🎯', level: 70 },
  finance: { label: 'การเงิน',      icon: '💰', level: 60 },
  hr:      { label: 'HR',           icon: '👨‍💼', level: 60 },
  sales:   { label: 'เซลส์',        icon: '💼', level: 40 },
  service: { label: 'ช่าง/บริการ',  icon: '🔧', level: 40 },
  staff:   { label: 'พนักงาน',      icon: '👤', level: 20 },
}
const MIN_CREATE_LEVEL = 60
function canCreateAccountRole(myRole, targetRole) {
  const myLevel = LOGIN_ROLES[myRole]?.level || 0
  const targetLevel = LOGIN_ROLES[targetRole]?.level || 0
  return myLevel >= MIN_CREATE_LEVEL && myLevel > targetLevel
}

export default async function StaffPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const myRole = getState('role') || getState('user')?.role || 'staff'
  // (v1.0.520) extraGrants — ผู้ที่ได้สิทธิ์เสริม 'hr'/'finance' (ติ๊กมอบที่ Settings > พนักงาน) ต้องเห็น UI
  // ที่ตรงกับสิทธิ์จริงที่ Firestore Rules เปิดให้แล้วด้วย (isHR()/isFinance() รับรู้ extraGrants อยู่แล้ว)
  // ไม่งั้นจะกดได้แต่ query ล้มเหลวเงียบๆ เหมือนปัญหาเดิมที่คอมเมนต์ด้านล่างอธิบายไว้
  const myGrants = getState('user')?.extraGrants || []
  const canViewSalary = SALARY_VIEW_ROLES.includes(myRole) || myGrants.includes('hr')
  const canRunMigration = MIGRATION_ROLES.includes(myRole)
  // เชื่อม staff↔users ต้องดึง collection users ทั้งหมดมาเลือก (มีอีเมล/ข้อมูลอ่อนไหวของทุกคน) — Firestore
  // Rules อนุญาตอ่านทั้ง collection นี้เฉพาะ isManager() (owner/admin/manager) เท่านั้น ต่างจาก canViewSalary
  // ที่ isHR() ครอบคลุมถึง role 'hr' ด้วย — ถ้าใช้ SALARY_VIEW_ROLES เดิม (มี 'hr') ตรงนี้ ผู้ใช้ role 'hr' จะ
  // เห็นปุ่มแต่กดแล้ว query ล้มเหลวเงียบๆ (catch ไว้) กลายเป็นดรอปดาวน์ว่างเปล่าโดยไม่รู้สาเหตุ
  const canLinkAccount = ['owner', 'admin', 'manager'].includes(myRole)
  // audit_log อ่านได้เฉพาะ owner/admin เท่านั้นตาม Firestore Rules จริง (isAdmin()) — ต่างจาก canViewSalary/
  // canLinkAccount ที่รวม manager/hr ด้วย ถ้าเผลอใช้ตัวแปรเดียวกันปุ่มจะโชว์ให้ manager/hr กด แต่ query จะ
  // permission-denied เงียบๆ (จับ error ไว้แล้วไม่ throw) ทำให้เห็น "ไม่พบประวัติ" ทั้งที่จริงมีประวัติอยู่
  const canViewHistory = ['owner', 'admin'].includes(myRole)
  const canViewPII = PII_VIEW_ROLES.includes(myRole) || myGrants.includes('hr') || myGrants.includes('finance')

  let staff = []
  let filtered = []
  let deptFilter = 'all'
  let gapsOnly = false // (v1.0.3027) ดูเฉพาะคนที่ข้อมูลไม่ครบ
  let search = ''
  let loginAccounts = [] // users ที่ยังไม่มี staff doc เชื่อมอยู่ — ใช้เติมตัวเลือก "เชื่อมกับบัญชีผู้ใช้"
  // (v1.0.458) เดิมหน้านี้ไม่รู้จักบริษัทในเครือเลย แม้ staff.companyId จะมีอยู่แล้ว (ใช้กรองข้อมูลตาม
  // companyScopeFilters() อยู่แล้ว) แต่ไม่เคยแสดง/แก้ไขชื่อบริษัทที่หน้าจอเลยสักจุด ("พนักงานคนนี้อยู่บริษัท
  // อะไร" ตอบไม่ได้จากหน้านี้) — โหลดมาเพื่อแสดง+แก้ไขได้จริง
  let companiesList = []
  let scope = null // ผลลัพธ์ล่าสุดจาก getVisibilityScope() — ใช้โชว์แบนเนอร์บอกขอบเขตที่เห็นอยู่

  async function loadData() {
    // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — ถ้าไม่กรองออก พนักงานที่ "ลบ" ไปแล้วจะยังโผล่
    // กลับมาในรายชื่อทุกครั้งที่โหลดหน้านี้ใหม่ (และยังเข้าเกณฑ์ลงเวลา/คำนวณเงินเดือนที่หน้าอื่นต่อไปด้วย)
    try { staff = (await listDocs('staff', companyScopeFilters(), 'startDate', 'asc', 500)).filter(s => !s.deleted) } catch {}
    // (v1.0.530) เดิมถ้า collection ว่างจริงจะเติม DEMO_STAFF (ผสมชื่อเจ้าของจริงกับเงินเดือนสมมติ 4 คน) เข้า
    // มาแสดงแทนโดยไม่มีตัวบอกชัดเจนพอ — ตรวจสอบฐานข้อมูลจริงแล้วยืนยันว่ามีพนักงานจริงอยู่แล้ว (ไม่เคยว่างเปล่า
    // ในทางปฏิบัติ) เอา fallback ปลอมออกให้สอดคล้องกับสต็อกรถ/PDI/คำสั่งซื้อ/ค่าคอม/Job Card/อะไหล่ที่แก้ไปแล้ว
    // (v1.0.465) "ระดับสิทธิ์ผู้ใช้งานเห็นเฉพาะผู้ใต้บังคับบัญชาลงไปเท่านั้น...อิงจากผังองค์กร" — กรองซ้ำ
    // อีกชั้นหลัง companyScopeFilters() (ที่กรองแค่ระดับบริษัท) ด้วยสายบังคับบัญชาจริง (managerId) เจ้าของ
    // โปรแกรม/แอดมิน/เจ้าของบริษัทไม่ถูกกรองชั้นนี้ (ดู getVisibilityScope())
    try {
      scope = await getVisibilityScope()
      staff = staff.filter(s => scopeIncludesStaff(scope, s))
    } catch {}
    // เงินเดือนย้ายไปเก็บที่ staff_salaries แยกต่างหากแล้ว (v1.0.303) — ดึงมาผสานทับ s.salary เฉพาะตอนมี
    // สิทธิ์เห็นเท่านั้น (staff_salaries อ่านได้แค่ HR/การเงิน/ผู้จัดการ ยิงคำขอไปก็ได้แค่ permission-denied
    // เปล่าๆถ้าไม่มีสิทธิ์) เอกสารเก่าที่ยังไม่ได้ย้ายข้อมูลออกจะ fallback ไปใช้ค่าเดิมที่ฝังใน staff doc ต่อไป
    if (canViewSalary) {
      try {
        const salaryDocs = await listDocs('staff_salaries', [], 'updatedAt', 'desc', 500)
        const salaryMap = Object.fromEntries(salaryDocs.map(d => [d.id, d.salary]))
        staff.forEach(s => { if (salaryMap[s.id] != null) s.salary = salaryMap[s.id] })
      } catch {}
    }
    if (canLinkAccount) {
      try { loginAccounts = await listDocs('users', [], 'createdAt', 'desc', 500) } catch { loginAccounts = [] }
    }
    try { companiesList = await listDocs('org_companies', [], 'name', 'asc', 100) } catch { companiesList = [] }
    // (v1.0.444) PII อ่อนไหวสูง (เลขบัตรประชาชน/วันเกิด/ที่อยู่/ผู้ติดต่อฉุกเฉิน/บัญชีธนาคาร) เก็บแยกที่
    // staff_pii เหมือน pattern เดียวกับ staff_salaries ด้านบน — ผสานทับเข้า staff เฉพาะตอนมีสิทธิ์เห็นเท่านั้น
    if (canViewPII) {
      try {
        const piiDocs = await listDocs('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500)
        // ตัด id/createdAt/updatedAt ของเอกสาร staff_pii ทิ้งก่อนผสาน — ไม่งั้นจะไปทับ timestamp ของ
        // staff doc เองโดยไม่ตั้งใจ (2 collection คนละเอกสารกัน แค่ id ตรงกัน)
        const piiMap = Object.fromEntries(piiDocs.map(d => { const { id, createdAt, updatedAt, ...rest } = d; return [d.id, rest] }))
        staff.forEach(s => { if (piiMap[s.id]) Object.assign(s, piiMap[s.id]) })
      } catch {}
    }
    updateStats(); applyFilter()
  }

  function updateStats() {
    const active = staff.filter(s => !s.status || s.status === 'active').length
    const totalEl = document.getElementById('staff-total')
    if (totalEl) totalEl.textContent = `${staff.length} คน (ปฏิบัติงาน ${active} คน)`
    const gapEl = document.getElementById('staff-gaps')
    if (gapEl) {
      const g = staffGaps(staff, canViewPII)
      gapEl.style.display = g.list.length ? '' : 'none'
      gapEl.className = `btn btn-xs ${gapsOnly ? 'btn-primary' : 'btn-secondary'}`
      gapEl.textContent = gapsOnly ? `✕ ดูทั้งหมด` : `⚠️ ข้อมูลไม่ครบ ${g.list.length} คน`
      gapEl.title = Object.entries(g.counts).map(([k, n]) => `ไม่มี${k} ${n} คน`).join(' · ') + ' — ใช้ยื่นภาษี/ประกันสังคม/โอนเงินเดือน/คิดสิทธิ์ลา'
    }
    const salaryEl = document.getElementById('staff-salary')
    if (salaryEl) {
      if (!canViewSalary) { salaryEl.textContent = ''; return }
      const total = staff.filter(s => s.status !== 'inactive').reduce((t, s) => t + (s.salary || 0), 0)
      salaryEl.textContent = `เงินเดือนรวม: ฿${total.toLocaleString()}/เดือน`
    }
  }

  function applyFilter() {
    // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters() ใน loadData()) — ไม่ต้อง
    // กรองซ้ำที่นี่อีก
    filtered = staff.filter(s => {
      const ds = deptFilter === 'all' || s.dept === deptFilter
      const qs = !search || `${s.firstName} ${s.lastName} ${s.nickname} ${s.role}`.toLowerCase().includes(search)
      const gs = !gapsOnly || (s.status !== 'inactive' && staffGapsOf(s, canViewPII).length > 0)
      return ds && qs && gs
    })
    renderCards()
  }

  function renderCards() {
    const wrap = document.getElementById('staff-content')
    if (!wrap) return

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-state" style="padding:48px"><div class="empty-icon">👤</div><div class="empty-title">ไม่พบพนักงาน</div></div>`
      return
    }

    wrap.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px">
      ${filtered.map(s => staffCard(s)).join('')}
    </div>`

    document.querySelectorAll('.staff-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('.edit-staff,.del-staff')) return
        openDetail(staff.find(x => x.id === card.dataset.id))
      })
    })
    document.querySelectorAll('.edit-staff').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openForm(staff.find(x => x.id === btn.dataset.id))
    }))
    document.querySelectorAll('.del-staff').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); const s = staff.find(x => x.id === btn.dataset.id); if (s) deleteStaff(s)
    }))
  }

  async function deleteStaff(s) {
    const ok = await confirmDialog({ title: '🗑️ ลบพนักงาน', message: `ยืนยันลบข้อมูลพนักงาน "${escHtml(s.firstName)} ${escHtml(s.lastName)}"? การลบนี้ไม่สามารถย้อนกลับได้`, confirmText: 'ลบถาวร', danger: true })
    if (!ok) return
    await softDelete('staff', s.id)
    staff = staff.filter(x => x.id !== s.id)
    showToast('🗑️ ลบข้อมูลพนักงานแล้ว', 'success')
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
    updateStats(); applyFilter()
    offerHandover(s)
  }

  // (v1.0.2815) ลาออก/ลบ แต่ยังมีลูกค้าอยู่ในมือ → ชวนโอนเลย (ไม่งั้นไม่มีใครตามลูกค้ากลุ่มนี้)
  async function offerHandover(s) {
    const name = `${s.firstName || ''} ${s.lastName || ''}`.trim(), held = await customersHeldBy(name, s.nickname)
    if (!held) return
    if (await confirmDialog({ title: '🤝 ยังมีลูกค้าอยู่ในมือ', message: `${escHtml(name)} ยังดูแลลูกค้า <b>${held.n} คน</b> — โอนให้คนอื่นดูแลต่อเลยไหม`, confirmText: '🤝 เลือกคนรับช่วง', cancelText: 'ไว้ทีหลัง' })) openHandover({ name, nickname: s.nickname })
  }

  // (v1.0.2816) แก้ชื่อพนักงาน → ลูกค้าและงานค้างที่เป็นชื่อเดิมเปลี่ยนตาม (ไม่งั้นลูกค้าหายจากหน้า "งานของฉัน" ของเขา)
  async function followRename(oldName, newName) {
    const n = await renameSellerWork(oldName, newName)
    if (n.done) showToast(`👤 เปลี่ยนชื่อผู้ดูแลในลูกค้า/งานที่ค้างตามแล้ว ${n.done} รายการ${n.failed ? ` · ไม่สำเร็จ ${n.failed}` : ''}`, n.failed ? 'warning' : 'info')
  }

  function staffCard(s) {
    const role = escHtml(ROLES[s.role] || s.role)
    const stEl = escHtml(STATUS_EMP[s.status] || s.status)
    const initials = escHtml(`${s.firstName?.[0]||''}${s.lastName?.[0]||''}`.toUpperCase())
    const deptColors = { 'ฝ่ายขาย':'primary', 'ฝ่ายบริการ':'warning', 'ผู้บริหาร':'accent', 'ฝ่ายการเงิน':'success', 'ฝ่าย HR':'primary', 'ฝ่าย IT':'danger', 'อื่นๆ':'secondary' }
    const color = deptColors[s.dept] || 'secondary'
    return `
      <div class="card card-lift staff-card" data-id="${s.id}" style="cursor:pointer;padding:16px;${s.status === 'inactive' ? 'opacity:0.5' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:10px">
            <div class="avatar" style="background:var(--${color}-dim);color:var(--${color});font-weight:700">${initials}</div>
            <div>
              <div style="font-weight:700">${escHtml(s.firstName)} ${escHtml(s.lastName)}</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">${s.nickname ? `"${escHtml(s.nickname)}"` : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:2px">
            <button class="btn btn-ghost btn-sm edit-staff" data-id="${s.id}" style="padding:4px">✏️</button>
            <button class="btn btn-ghost btn-sm del-staff" data-id="${s.id}" style="padding:4px" title="ลบ">🗑️</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;font-size:0.82rem">
          <div><span class="badge badge-${color}" style="font-size:0.72rem">${role}</span> <span style="color:var(--text-muted);font-size:0.78rem">${escHtml(s.dept)}</span></div>
          ${s.position ? `<div style="color:var(--text-2);font-weight:600">🏷️ ${escHtml(s.position)}${s.positionSecondary ? ` <span style="color:var(--text-muted);font-weight:400">(+${escHtml(s.positionSecondary)})</span>` : ''}</div>` : ''}
          ${companyNamesOf(companiesList, s) ? `<div style="color:var(--text-muted)">🏢 ${escHtml(companyNamesOf(companiesList, s))}</div>` : ''}
          <div style="color:var(--text-2)">${stEl}</div>
          <div style="color:var(--text-muted)">📅 ${formatDate(s.startDate)}</div>
          ${s.phone ? `<div style="color:var(--text-muted)">${callLink(s.phone)}</div>` : ''}
          ${canViewSalary && s.salary ? `<div style="color:var(--accent);font-weight:600">💰 ฿${s.salary.toLocaleString()}</div>` : ''}
          ${(m => m.length && s.status !== 'inactive' ? `<div style="color:var(--warning);font-size:0.76rem">⚠️ ยังไม่มี${m.join(' · ')}</div>` : '')(staffGapsOf(s, canViewPII))}
        </div>
      </div>`
  }

  function openDetail(s) {
    if (!s) return
    const role = ROLES[s.role] || s.role
    openModal({
      title: '👤 ' + escHtml(s.firstName) + ' ' + escHtml(s.lastName), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px">
          ${dRow('🏷','ชื่อ-นามสกุล',`${s.firstName} ${s.lastName}`)}
          ${s.nickname ? dRow('😊','ชื่อเล่น',s.nickname) : ''}
          ${dRow('💼','ระดับสิทธิ์',role)}
          ${companyNamesOf(companiesList, s) ? dRow('🏢','บริษัท', escHtml(companyNamesOf(companiesList, s))) : ''}
          ${s.position ? dRow('🏷️','ตำแหน่งหลัก',s.position) : ''}
          ${s.positionSecondary ? dRow('🏷️','ตำแหน่งรอง',s.positionSecondary) : ''}
          ${dRow('🏬','แผนก',s.dept||'-')}
          ${managerNamesOf(staff, s) ? dRow('🧑‍💼','หัวหน้างาน', escHtml(managerNamesOf(staff, s))) : ''}
          ${dRow('📱','โทร',s.phone||'-')}
          ${dRow('📧','อีเมล',s.email||'-')}
          ${dRow('📅','วันเริ่มงาน',formatDate(s.startDate))}
          ${weeklyOffLabel(weeklyOffOf(s)) ? dRow('🛌','วันหยุดประจำสัปดาห์', weeklyOffLabel(weeklyOffOf(s))) : ''}
          ${s.contractEndDate ? dRow('📆','สิ้นสุดสัญญา',formatDate(s.contractEndDate)) : ''}
          ${s.gender ? dRow('🧑','เพศ',GENDERS[s.gender]||s.gender) : ''}
          ${s.education ? dRow('🎓','วุฒิการศึกษา',s.education) : ''}
          ${s.eduSchool ? dRow('🏫','สถาบันการศึกษา',s.eduSchool) : ''}
          ${s.eduMajor ? dRow('📚','สาขาวิชา',s.eduMajor) : ''}
          ${canViewSalary && s.salary ? dRow('💰','เงินเดือน',`฿${s.salary.toLocaleString()}/เดือน`) : ''}
          ${dRow('✅','สถานะ',STATUS_EMP[s.status]||s.status)}
          <div id="s-year"></div>
          ${s.workHistory?.length ? `
          <div style="margin-top:4px;padding-top:10px;border-top:1px solid var(--border)">
            <div style="font-size:0.68rem;color:var(--text-muted);font-weight:700;margin-bottom:6px">💼 ประวัติการทำงาน</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${s.workHistory.map(w => `<div style="font-size:0.8rem;color:var(--text-2)">
                <b>${escHtml(w.company||'-')}</b>${w.position ? ' — '+escHtml(w.position) : ''}${w.period ? ` <span style="color:var(--text-muted);font-size:0.72rem">(${escHtml(w.period)})</span>` : ''}
              </div>`).join('')}
            </div>
          </div>` : ''}
          ${canLinkAccount ? dRow('🔗','บัญชีผู้ใช้ (login)', (() => { const u = loginAccounts.find(x=>x.id===s.uid); return u ? escHtml(u.email) : (s.uid ? 'เชื่อมแล้ว (ไม่พบบัญชี)' : 'ยังไม่ได้เชื่อม') })()) : ''}
          ${canViewPII ? `
          <div style="margin-top:4px;padding-top:10px;border-top:1px solid var(--border)">
            <div style="font-size:0.68rem;color:var(--text-muted);font-weight:700;margin-bottom:6px">🔒 ข้อมูลอ่อนไหว (จำกัดสิทธิ์)</div>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${s.nationalId ? dRow('🪪','เลขบัตรประชาชน',s.nationalId) : ''}
              ${s.birthDate ? dRow('🎂','วันเกิด',formatDate(s.birthDate)) : ''}
              ${s.address ? dRow('🏠','ที่อยู่',s.address) : ''}
              ${s.emergencyContactName ? dRow('🆘','ผู้ติดต่อฉุกเฉิน',`${s.emergencyContactName}${s.emergencyContactPhone ? ' · '+s.emergencyContactPhone : ''}`) : ''}
              ${s.bankName || s.bankAccount ? dRow('🏦','บัญชีธนาคาร',`${s.bankName||'-'} · ${s.bankAccount||'-'}`) : ''}
            </div>
          </div>` : ''}
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               ${canViewHistory ? `<button class="btn btn-secondary" id="s-hist">🕐 ประวัติการแก้ไข</button>` : ''}
               <button class="btn btn-secondary" id="s-docs">📎 เอกสาร/เรซูเม่</button>
               ${canViewPII ? `<button class="btn btn-secondary" id="s-cert">📄 หนังสือรับรอง</button>` : ''}
               <button class="btn btn-primary" id="s-edit">✏️ แก้ไข</button>
               <button class="btn btn-danger" id="s-del">🗑️ ลบ</button>`
    })
    document.getElementById('s-edit')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(s) })
    // (v1.0.3078) สรุปปีนี้ของคนนี้: อายุงาน · วันลาที่ใช้/เหลือ · OT (OT อ่านได้เฉพาะ HR/ผู้จัดการ)
    ;(async () => {
      const box = document.getElementById('s-year')
      if (!box) return
      const nm = `${s.firstName || ''} ${s.lastName || ''}`.trim(), y = +todayBangkok().slice(0, 4)
      const [leaves, ots, policy, warns, wl] = await Promise.all([
        listDocs('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
        listDocs('overtime_records', companyScopeFilters(), 'date', 'desc', 1000).catch(() => null),
        import('../../utils/leaveForm.js').then(m => m.loadLeavePolicy()).catch(() => undefined),
        // (v1.0.3091) ใบเตือนที่ยังมีผล (อ่านได้เฉพาะ HR/ผู้จัดการตาม rules — คนอื่นได้ null)
        ['hr', 'manager', 'admin', 'owner'].includes(getState('role') || getState('user')?.role) ? listDocs('disciplinary_records', companyScopeFilters(), 'date', 'desc', 300).catch(() => null) : null,
        import('../../utils/warningLetter.js').catch(() => null),
      ])
      if (!document.body.contains(box)) return
      const b = leaveBalance({ name: nm, leaves, year: y, policy, startDate: s.startDate || '' })
      const lv = ['annual', 'sick', 'personal'].map(t => b[t] && b[t].total != null ? `${LEAVE_TYPES[t].short} ${b[t].used}/${b[t].total}` : '').filter(Boolean).join(' · ')
      const otH = ots ? ots.filter(o => o && !o.deleted && String(o.staff || '').trim() === nm && ['approved', 'paid'].includes(o.status) && String(o.date || '').startsWith(y + '-')).reduce((a, o) => a + (Number(o.hours) || 0), 0) : null
      const ten = s.startDate ? tenureLabel(tenureDays(s.startDate, todayBangkok())) : ''
      const parts = [ten && ten !== '-' ? `อายุงาน ${ten}` : '', lv ? `ลาแล้ว (ใช้/สิทธิ์) ${lv}` : '', otH != null ? `OT ${otH} ชม.` : ''].filter(Boolean)
      const live = warns && wl ? warns.filter(r => String(r.staff || '').trim() === nm && wl.warningUntil(r) >= todayBangkok()) : []
      if (live.length) parts.push(`⚠️ ใบเตือนที่ยังมีผล ${live.length} ฉบับ (ถึง ${formatDate(live.map(wl.warningUntil).sort().pop())})`)
      if (parts.length) box.innerHTML = dRow('📊', `ปี ${y + 543}`, parts.join(' · '))
    })()
    document.getElementById('s-del')?.addEventListener('click', () => deleteStaff(s))
    document.getElementById('s-hist')?.addEventListener('click', () => openHistory(s))
    document.getElementById('s-docs')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); navigate('/hr/documents') })
    document.getElementById('s-cert')?.addEventListener('click', () => openCert(s))
  }

  // (v1.0.3022) หนังสือรับรองการทำงาน (และเงินเดือน) — พิมพ์ได้ทันที ลงชื่อผู้มีอำนาจเอง
  function openCert(s) {
    const me = getState('user') || {}
    const { el, close } = openModal({ title: '📄 หนังสือรับรอง — ' + escHtml(s.firstName) + ' ' + escHtml(s.lastName), size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px">
        <div class="input-group"><label class="input-label">แบบ</label><select class="input" id="ct-kind"><option value="work">รับรองการทำงาน</option>${canViewSalary && s.salary ? '<option value="salary">รับรองการทำงานและเงินเดือน</option>' : ''}</select></div>
        <div class="input-group"><label class="input-label">ออกให้เพื่อ</label><input class="input" id="ct-purpose" placeholder="เช่น ยื่นขอสินเชื่อกับธนาคาร"></div>
        <div class="input-group"><label class="input-label">ผู้ลงนาม *</label><input class="input" id="ct-signer" value="${__escA(me.displayName || '')}"></div>
        <div class="input-group"><label class="input-label">ตำแหน่งผู้ลงนาม</label><input class="input" id="ct-title" placeholder="เช่น ผู้จัดการฝ่ายบุคคล"></div>
        ${s.nationalId ? '' : '<div style="font-size:0.75rem;color:var(--warning)">⚠️ ยังไม่มีเลขบัตรประชาชน — ธนาคารมักขอ (กรอกที่ ✏️ แก้ไข)</div>'}
      </div>`,
      footer: '<button class="btn btn-secondary" id="ct-no">ยกเลิก</button><button class="btn btn-primary" id="ct-ok">🖨 พิมพ์</button>' })
    el.querySelector('#ct-no')?.addEventListener('click', close)
    el.querySelector('#ct-ok')?.addEventListener('click', () => {
      const signer = el.querySelector('#ct-signer').value.trim()
      if (!signer) { showToast('❗ กรอกชื่อผู้ลงนาม', 'error'); return }
      const withSalary = el.querySelector('#ct-kind').value === 'salary'
      const org = getOrgInfo()
      const title = employmentCertTitle(withSalary)
      const html = '<div class="doc">' + docHeader(title, '', formatDate(todayBangkok())) +
        employmentCertBody({ org, staff: { ...s, position: s.position || ROLES[s.role] || "" }, withSalary, salary: s.salary, bahtText, purpose: el.querySelector('#ct-purpose').value.trim(), today: todayBangkok() }) +
        `<div class="sign-row" style="margin-top:40px"><div class="sign-box"><div class="sign-line"></div><div class="sign-cap">(${escHtml(signer)})</div><div class="sign-cap">${escHtml(el.querySelector('#ct-title').value.trim())}</div><div class="sign-cap">${escHtml(org.name || '')}</div></div></div>` +
        docFooter() + '</div>'
      printDocument(html, { title: title + ' ' + s.firstName })
      close()
    })
  }

  // (v1.0.430) เดิมไม่มีวิธีดูประวัติการแก้ไขข้อมูลพนักงานคนหนึ่งๆเลย ทั้งที่ audit_log บันทึกทุก
  // create/update/delete ของทุก collection อยู่แล้วโดยอัตโนมัติ (logAction() ใน core/db.js) รวมถึง staff —
  // แค่ไม่เคยมีหน้าไหน filter มาแสดงเจาะจงต่อพนักงาน 1 คน ใช้ข้อมูลที่มีอยู่แล้วทั้งหมด ไม่ต้องสร้าง
  // ระบบบันทึกประวัติใหม่ซ้ำซ้อน
  async function openHistory(s) {
    openModal({ title: `🕐 ประวัติการแก้ไข — ${escHtml(s.firstName)} ${escHtml(s.lastName)}`, size: 'md', body: `<div class="empty-state" style="padding:24px"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div>` })
    let entries = []
    // ไม่ใช้ where(module)+where(resource)+orderBy(ts) รวมกัน (ต้องมี composite index ที่ยังไม่ได้สร้างไว้ —
    // บั๊กคลาสเดิมที่เคยตั้งใจเลี่ยงไว้แล้วในโปรเจกต์นี้) ดึงมากรองฝั่ง client แทนเหมือน AuditLog.js เดิม
    try {
      entries = (await listDocs('audit_log', [], 'ts', 'desc', 500)).filter(e => e.module === 'staff' && e.resource === s.id)
    } catch {}
    const body = document.querySelector('.modal-overlay .modal-body')
    if (!body) return
    if (!entries.length) {
      body.innerHTML = `<div class="empty-state" style="padding:24px"><div class="empty-icon">📭</div><div class="empty-title">ไม่พบประวัติการแก้ไข</div></div>`
      return
    }
    const ACTION_LABEL = { create:'➕ สร้าง', update:'✏️ แก้ไข', delete:'🗑️ ลบ' }
    body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow-y:auto">
      ${entries.map(e => `<div style="padding:8px 10px;background:var(--surface-2);border-radius:8px;font-size:0.78rem">
        <div style="display:flex;justify-content:space-between;gap:8px">
          <span style="font-weight:700">${ACTION_LABEL[e.action]||escHtml(e.action)}</span>
          <span style="color:var(--text-muted);font-size:0.68rem">${e.ts ? formatDate(e.ts) : '-'}</span>
        </div>
        <div style="color:var(--text-2);margin-top:2px">${escHtml(e.detail||'')}</div>
        <div style="color:var(--text-muted);font-size:0.68rem;margin-top:2px">โดย ${escHtml(e.user||'-')}</div>
      </div>`).join('')}
    </div>`
  }

  function openForm(existing = null) {
    const isEdit = !!existing?.id, opened = { ...existing } // ค่าตอนเปิดฟอร์ม
    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขข้อมูล ' + escHtml(existing.firstName) : '➕ เพิ่มพนักงาน', size: 'lg',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อ *</label><input class="input" id="sf-fn" value="${escHtml(existing?.firstName||'')}"><span class="input-error" id="sf-fn-e"></span></div>
            <div class="input-group"><label class="input-label">นามสกุล *</label><input class="input" id="sf-ln" value="${escHtml(existing?.lastName||'')}"><span class="input-error" id="sf-ln-e"></span></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อเล่น</label><input class="input" id="sf-nn" value="${escHtml(existing?.nickname||'')}"></div>
            <div class="input-group"><label class="input-label">ระดับสิทธิ์ในระบบ</label>
              <select class="input" id="sf-role">
                ${keepOpt(existing?.role, Object.keys(ROLES), existing)}${Object.entries(ROLES).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.role===k?'selected':''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>
          ${companiesList.length ? (() => {
            const selectedIds = isEdit ? companyIdsOf(existing) : (myEffectiveCompanyId() ? [myEffectiveCompanyId()] : [])
            return `<div class="input-group"><label class="input-label">บริษัท (เลือกได้หลายบริษัท) <span style="font-size:0.65rem;color:var(--text-muted)">(พนักงานคนนี้อยู่บริษัทไหนในเครือได้มากกว่า 1 บริษัท — แก้รายชื่อบริษัทได้ที่ Settings > บริษัทในเครือ)</span></label>
            <div style="display:flex;flex-wrap:wrap;gap:12px;padding:8px 0">
              ${companiesList.map(c => `<label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;cursor:pointer">
                <input type="checkbox" class="sf-company-cb" value="${__escA(c.id)}" ${selectedIds.includes(c.id) ? 'checked' : ''}> ${escHtml(c.name)}
              </label>`).join('')}
            </div>
          </div>`
          })() : ''}
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ตำแหน่งหลัก (ชื่อตำแหน่งจริง) <span style="font-size:0.65rem;color:var(--text-muted)">(เลือกจากรายชื่อมาตรฐาน หรือพิมพ์เองได้ — แก้รายชื่อมาตรฐานได้ที่ Settings > Master Data)</span></label>
              ${positionSelectHtml('sf-position', existing?.position || '', isEdit && !existing?.position)}
            </div>
            <div class="input-group"><label class="input-label">ตำแหน่งรอง <span style="font-size:0.65rem;color:var(--text-muted)">(ถ้ามี — เช่น รักษาการตำแหน่งอื่นควบ)</span></label>
              ${positionSelectHtml('sf-position2', existing?.positionSecondary || '', true)}
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">แผนก</label>
              <select class="input" id="sf-dept">
                ${keepOpt(existing?.dept, DEPARTMENTS, existing)}${DEPARTMENTS.map(d => `<option value="${__escA(d)}" ${existing?.dept===d?'selected':''}>${d}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">สถานะ</label>
              <select class="input" id="sf-status">
                ${keepOpt(existing?.status, Object.keys(STATUS_EMP))}${Object.entries(STATUS_EMP).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.status===k?'selected':''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">โทร</label><input class="input" id="sf-phone" value="${escHtml(existing?.phone||'')}"></div>
            <div class="input-group"><label class="input-label">อีเมล</label><input class="input" type="email" id="sf-email" value="${escHtml(existing?.email||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">วันเริ่มงาน</label><input class="input" type="date" id="sf-start" value="${isEdit ? (existing.startDate || '') : todayBangkok()}"></div>
            <div class="input-group"><label class="input-label">สิ้นสุดสัญญา <span style="font-size:0.65rem;color:var(--text-muted)">(ถ้าเป็นสัญญาจ้างแบบมีกำหนดเวลา)</span></label><input class="input" type="date" id="sf-contract-end" value="${__escA(existing?.contractEndDate||'')}"></div>
          </div>
          <div class="input-group"><label class="input-label">วันหยุดประจำสัปดาห์ <span style="font-size:0.65rem;color:var(--text-muted)">(ลาตรงวันนี้ไม่ถูกหักวันลา)</span></label>
            <div role="group" aria-label="วันหยุดประจำสัปดาห์" style="display:flex;gap:6px 12px;flex-wrap:wrap">
              ${WEEKDAYS_SHORT.map((d, i) => `<label style="display:flex;align-items:center;gap:4px;font-size:0.85rem;cursor:pointer"><input type="checkbox" class="sf-wkoff" value="${i}" ${weeklyOffOf(existing).includes(i) ? 'checked' : ''} style="accent-color:var(--primary)"> ${d}</label>`).join('')}
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เพศ</label>
              <select class="input" id="sf-gender">
                <option value="">— ไม่ระบุ —</option>
                ${keepOpt(existing?.gender, Object.keys(GENDERS))}${Object.entries(GENDERS).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.gender===k?'selected':''}>${v}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">วุฒิการศึกษา</label>
              <input class="input" id="sf-education" list="sf-education-options" value="${escHtml(existing?.education||'')}">
              <datalist id="sf-education-options">${EDUCATION_LEVELS.map(e => `<option value="${__escA(e)}">`).join('')}</datalist>
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">สถาบันการศึกษา</label><input class="input" id="sf-edu-school" value="${escHtml(existing?.eduSchool||'')}" placeholder="เช่น มหาวิทยาลัยธรรมศาสตร์"></div>
            <div class="input-group"><label class="input-label">สาขาวิชา</label><input class="input" id="sf-edu-major" value="${escHtml(existing?.eduMajor||'')}" placeholder="เช่น บริหารธุรกิจ"></div>
          </div>
          ${canViewSalary ? `<div class="input-group"><label class="input-label">เงินเดือน (บาท)</label><input class="input" type="number" id="sf-salary" value="${__escA(existing?.salary||'')}"></div>` : ''}
          <div class="input-group">
            <label class="input-label">ประวัติการทำงาน (ที่อื่นก่อนหน้า)</label>
            <div id="sf-wh-list" style="display:flex;flex-direction:column;gap:8px">
              ${(existing?.workHistory?.length ? existing.workHistory : [{}]).map(w => workHistoryRow(w)).join('')}
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="sf-wh-add" style="margin-top:8px;align-self:flex-start">+ เพิ่มประวัติการทำงาน</button>
          </div>
          ${(() => {
            // (v1.0.475) พนักงาน 1 คนมีหัวหน้างานได้มากกว่า 1 คน — เปลี่ยนจาก select เดี่ยวเป็น checkbox
            // หลายตัวเลือก (แพทเทิร์นเดียวกับช่องบริษัทด้านบน) กันตัวเองและ "ลูกทีมของตัวเอง" (ทางตรง/ทางอ้อม)
            // ออกจากตัวเลือกเสมอ — เลือกลูกทีมตัวเองเป็นหัวหน้าตัวเองจะทำให้เกิดสายบังคับบัญชาวนกลับ
            const selectedManagerIds = staffManagerIds(existing)
            const descendantIds = new Set()
            if (existing) {
              const queue = [existing.id]
              while (queue.length) {
                const id = queue.shift()
                staff.forEach(s => { if (staffManagerIds(s).includes(id) && !descendantIds.has(s.id)) { descendantIds.add(s.id); queue.push(s.id) } })
              }
            }
            const options = staff.filter(s => s.id !== existing?.id && !descendantIds.has(s.id))
            return `<div class="input-group"><label class="input-label">หัวหน้างาน (เลือกได้หลายคน — ใช้แสดงในแผนผังองค์กร)</label>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px">
                ${options.length ? options.map(s => `<label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer">
                  <input type="checkbox" class="sf-manager-cb" value="${__escA(s.id)}" ${selectedManagerIds.includes(s.id) ? 'checked' : ''}> ${escHtml(s.firstName)} ${escHtml(s.lastName)}
                </label>`).join('') : `<span style="font-size:0.78rem;color:var(--text-muted)">— ไม่มีตัวเลือก (เป็นระดับสูงสุด) —</span>`}
              </div>
            </div>`
          })()}
          ${canLinkAccount ? renderAccessPanel(existing, loginAccounts, staff) : ''}
          ${canViewPII ? `
          <div style="padding-top:10px;border-top:1px solid var(--border)">
            <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;margin-bottom:8px">🔒 ข้อมูลอ่อนไหว (เก็บแยกจากข้อมูลทั่วไป จำกัดสิทธิ์เห็นเฉพาะเจ้าของ/แอดมิน/ผู้จัดการ/HR/การเงิน)</div>
            <div style="display:flex;flex-direction:column;gap:12px">
              <div class="input-group"><label class="input-label">เลขบัตรประชาชน</label>
                <input class="input" id="sf-nid" value="${escHtml(existing?.nationalId||'')}" maxlength="17" placeholder="x-xxxx-xxxxx-xx-x">
                <span class="input-error" id="sf-nid-e"></span>
              </div>
              <div class="grid-2">
                <div class="input-group"><label class="input-label">วันเกิด</label><input class="input" type="date" id="sf-dob" value="${__escA(existing?.birthDate||'')}"></div>
                <div></div>
              </div>
              <div class="input-group"><label class="input-label">ที่อยู่</label><textarea class="input" id="sf-address" rows="2">${escHtml(existing?.address||'')}</textarea></div>
              <div class="grid-2">
                <div class="input-group"><label class="input-label">ผู้ติดต่อฉุกเฉิน</label><input class="input" id="sf-emc-name" value="${escHtml(existing?.emergencyContactName||'')}"></div>
                <div class="input-group"><label class="input-label">เบอร์ผู้ติดต่อฉุกเฉิน</label><input class="input" id="sf-emc-phone" value="${escHtml(existing?.emergencyContactPhone||'')}"></div>
              </div>
              <div class="grid-2">
                <div class="input-group"><label class="input-label">ธนาคาร</label><input class="input" id="sf-bank-name" value="${escHtml(existing?.bankName||'')}" placeholder="เช่น กสิกรไทย"></div>
                <div class="input-group"><label class="input-label">เลขบัญชี</label><input class="input" id="sf-bank-acc" value="${escHtml(existing?.bankAccount||'')}"></div>
              </div>
            </div>
          </div>` : ''}
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="sfc">ยกเลิก</button><button class="btn btn-primary" id="sfs">💾 บันทึก</button>`
    })
    el.querySelector('#sfc').addEventListener('click', close)
    // ตรวจเลขบัตรประชาชนแบบ real-time (MOD-11 checksum เดียวกับที่ใช้ตรวจเลขบัตรลูกค้าอยู่แล้ว) — เตือนทันที
    // ไม่ต้องรอกดบันทึกก่อนถึงจะรู้ว่าพิมพ์ผิด ช่องว่างไม่ถือว่าผิด (ไม่บังคับกรอก)
    el.querySelector('#sf-nid')?.addEventListener('input', e => {
      const v = e.target.value.trim()
      const errEl = el.querySelector('#sf-nid-e')
      if (!v) { errEl.textContent = ''; return }
      const r = validateThaiId(v)
      errEl.textContent = r.valid ? '' : r.error
    })
    // (v1.0.452) แถวประวัติการทำงานเพิ่ม/ลบได้ไดนามิก — ใช้ event delegation ที่ container เดียว (#sf-wh-list)
    // แทนการ bind listener ทีละแถว เพราะแถวใหม่ที่เพิ่มเข้ามาทีหลังด้วย insertAdjacentHTML ไม่มี listener
    // ของตัวเองอยู่แล้วโดยธรรมชาติ — delegation จับ event จาก parent ที่ยังอยู่ตลอดแทน ใช้ได้กับทุกแถวไม่ว่า
    // จะเพิ่มเข้ามาเมื่อไหร่ก็ตาม
    const whList = el.querySelector('#sf-wh-list')
    el.querySelector('#sf-wh-add')?.addEventListener('click', () => {
      whList.insertAdjacentHTML('beforeend', workHistoryRow())
    })
    whList?.addEventListener('click', e => {
      const btn = e.target.closest('.wh-remove')
      if (!btn) return
      // เหลือแถวเดียวไว้เสมอ (ลบเป็นค่าว่างแทนการลบ DOM ทิ้งหมด) กันฟอร์มดูพังถ้าลบจนหมด
      if (whList.querySelectorAll('.wh-row').length <= 1) {
        btn.closest('.wh-row').querySelectorAll('input').forEach(i => i.value = '')
      } else {
        btn.closest('.wh-row').remove()
      }
    })
    el.querySelectorAll('.position-select').forEach(sel => {
      sel.addEventListener('change', () => {
        const other = el.querySelector('#' + sel.dataset.otherId)
        if (other) other.style.display = sel.value === '__other__' ? 'block' : 'none'
      })
    })
    // (v1.0.473) ปุ่มจัดการบัญชี login ในแผง 🔐 — เป็น action ทันที ไม่ต้องรอกด "บันทึก" หลัก (ตรงกับ UX เดิม
    // ของหน้า User Management) เสร็จแล้วปิดฟอร์มนี้แล้วโหลดใหม่ทั้งหมด เพราะข้อมูลบัญชี login เปลี่ยนไปแล้ว
    el.querySelector('#sf-acc-create-toggle')?.addEventListener('change', e => {
      const fields = el.querySelector('#sf-acc-create-fields')
      if (fields) fields.style.display = e.target.checked ? 'flex' : 'none'
    })
    el.querySelector('#sf-acc-genpw')?.addEventListener('click', () => {
      const pwEl = el.querySelector('#sf-acc-password'); if (pwEl) pwEl.value = genPassword()
    })
    el.querySelector('#sf-acc-resetpw')?.addEventListener('click', async e => {
      const email = e.currentTarget.dataset.email
      const r = await sendStaffPasswordReset(email)
      if (r.ok) showToast('📧 ส่งอีเมลลิงก์ตั้งรหัสผ่านใหม่ไปที่ ' + email + ' แล้ว', 'success')
      else showToast('❗ ' + r.error, 'error')
    })
    el.querySelector('#sf-acc-toggle')?.addEventListener('click', async e => {
      const t = e.currentTarget
      const nowActive = t.dataset.active !== 'true'
      try {
        await updateDocData('users', t.dataset.uid, { active: nowActive })
        showToast(nowActive ? '✅ เปิดใช้งานบัญชีแล้ว' : '⛔ ระงับบัญชีแล้ว', nowActive ? 'success' : 'warning')
        close(); await loadData()
      } catch (e2) { showToast('บันทึกไม่สำเร็จ: ' + (e2?.message || 'เกิดข้อผิดพลาด'), 'error', 8000) }
    })
    el.querySelector('#sf-acc-unlink')?.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: '🔓 ยกเลิกการเชื่อมบัญชี', message: 'บัญชี login จะยังใช้งานได้ตามปกติ แค่ไม่ผูกกับข้อมูลพนักงานคนนี้อีกต่อไป (เชื่อมใหม่ทีหลังได้)', confirmText: 'ยกเลิกการเชื่อม' })
      if (!ok || !existing) return
      try {
        await updateDocData('staff', existing.id, { uid: null })
        showToast('🔓 ยกเลิกการเชื่อมบัญชีแล้ว', 'success')
        close(); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาด'), 'error', 8000) }
    })
    el.querySelector('#sf-acc-delete')?.addEventListener('click', async btn => {
      const uid = btn.currentTarget.dataset.uid
      const ok = await confirmDialog({
        title: '🗑️ ลบบัญชี login',
        message: 'ลบบัญชี login นี้ถาวร — เข้าระบบไม่ได้อีกต่อไปทันที ข้อมูลพนักงานจะไม่ถูกลบ แค่หลุดการเชื่อมโยงเท่านั้น การลบนี้ย้อนกลับไม่ได้',
        confirmText: 'ลบถาวร', danger: true,
      })
      if (!ok || !existing) return
      try {
        await hardDeleteDoc('users', uid)
        await updateDocData('staff', existing.id, { uid: null })
        showToast('🗑️ ลบบัญชี login แล้ว', 'success')
        close(); await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาด'), 'error', 8000) }
    })
    el.querySelector('#sfs').addEventListener('click', async () => {
      const fn = el.querySelector('#sf-fn').value.trim()
      const ln = el.querySelector('#sf-ln').value.trim()
      if (!fn) { el.querySelector('#sf-fn-e').textContent = 'กรุณาระบุ'; return }
      if (!ln) { el.querySelector('#sf-ln-e').textContent = 'กรุณาระบุ'; return }
      const nidRaw = el.querySelector('#sf-nid')?.value.trim() || ''
      if (nidRaw) {
        const r = validateThaiId(nidRaw)
        if (!r.valid) { el.querySelector('#sf-nid-e').textContent = r.error; return }
      }
      const btn = el.querySelector('#sfs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      const readPosition = (selId, otherId) => {
        const v = el.querySelector('#' + selId)?.value || ''
        return v === '__other__' ? (el.querySelector('#' + otherId)?.value.trim() || '') : v
      }
      const selectedCompanyIds = [...el.querySelectorAll('.sf-company-cb:checked')].map(cb => cb.value)
      const selectedManagerIds = [...el.querySelectorAll('.sf-manager-cb:checked')].map(cb => cb.value)
      const data = {
        firstName: fn, lastName: ln, nickname: el.querySelector('#sf-nn').value.trim(),
        role: el.querySelector('#sf-role').value, position: readPosition('sf-position', 'sf-position-other'),
        positionSecondary: readPosition('sf-position2', 'sf-position2-other'),
        ...(el.querySelector('.sf-company-cb') ? { companyIds: selectedCompanyIds, companyId: selectedCompanyIds[0] || null } : {}),
        dept: el.querySelector('#sf-dept').value,
        status: el.querySelector('#sf-status').value, phone: el.querySelector('#sf-phone').value.trim(),
        email: el.querySelector('#sf-email').value.trim(), startDate: el.querySelector('#sf-start').value,
        weeklyOff: [...el.querySelectorAll('.sf-wkoff:checked')].map(cb => Number(cb.value)),
        contractEndDate: el.querySelector('#sf-contract-end').value || null,
        gender: el.querySelector('#sf-gender').value || null,
        education: el.querySelector('#sf-education').value.trim(),
        eduSchool: el.querySelector('#sf-edu-school').value.trim(),
        eduMajor: el.querySelector('#sf-edu-major').value.trim(),
        // (v1.0.452) กรองแถวที่ว่างทั้งแถวทิ้งก่อนบันทึก (เช่นแถวเริ่มต้นที่ไม่ได้กรอกอะไรเลย) ไม่งั้นจะมี
        // entry ว่างเปล่าติดไปในอาร์เรย์ทุกครั้งที่บันทึกโดยไม่มีข้อมูลจริงอะไรเลย
        workHistory: [...el.querySelectorAll('.wh-row')].map(row => ({
          company: row.querySelector('.wh-company').value.trim(),
          position: row.querySelector('.wh-position').value.trim(),
          period: row.querySelector('.wh-period').value.trim(),
        })).filter(w => w.company || w.position || w.period),
        // เขียนทั้ง managerIds (ค่าใหม่) และ managerId (ค่าเดี่ยวเดิม = ตัวแรก) พร้อมกันเสมอ ไม่งั้นถ้าลบหัวหน้า
        // ออกจนเหลือ [] จะยัง fallback ไปหา managerId เดิมที่ค้างอยู่ผ่าน staffManagerIds() โดยไม่ตั้งใจ
        managerIds: selectedManagerIds, managerId: selectedManagerIds[0] || null,
      }
      // เงินเดือนเก็บแยกที่ staff_salaries เสมอ (v1.0.303) ไม่เขียนลง staff doc อีกต่อไปเลย (Firestore Rules
      // บล็อกไว้แล้วด้วย) — ช่อง #sf-salary ไม่ถูกสร้างใน DOM เลยถ้าไม่มีสิทธิ์เห็น จึงเขียนเฉพาะตอน canViewSalary
      const newSalary = canViewSalary ? (Number(el.querySelector('#sf-salary').value)||0) : null
      // (v1.0.444) เลขบัตรประชาชน/วันเกิด/ที่อยู่/ผู้ติดต่อฉุกเฉิน/บัญชีธนาคาร เก็บแยกที่ staff_pii เสมอ
      // เหมือนเงินเดือนด้านบน (Firestore Rules จำกัดเฉพาะ HR/การเงิน/ผู้จัดการ) — ช่องพวกนี้ไม่ถูกสร้างใน DOM
      // เลยถ้าไม่มีสิทธิ์เห็น (canViewPII) จึงเขียนเฉพาะตอนมีสิทธิ์เท่านั้น
      const piiData = canViewPII ? {
        nationalId: nidRaw, birthDate: el.querySelector('#sf-dob').value || null,
        address: el.querySelector('#sf-address').value.trim(),
        emergencyContactName: el.querySelector('#sf-emc-name').value.trim(),
        emergencyContactPhone: el.querySelector('#sf-emc-phone').value.trim(),
        bankName: el.querySelector('#sf-bank-name').value.trim(),
        bankAccount: el.querySelector('#sf-bank-acc').value.trim(),
        // (v1.0.517) staff_pii บังคับ canSeeCompanyDoc() มาตั้งแต่ v1.0.507 แต่จุดนี้ไม่เคยติด companyId เลย —
        // ทำให้ HR/การเงิน/ผู้จัดการที่ถูกจำกัดสิทธิ์ตามบริษัทบันทึก PII พนักงานไม่ได้เลย (permission-denied ทุกครั้ง)
        companyId: data.companyId ?? existing?.companyId ?? myEffectiveCompanyId(),
      } : null
      try {
        let staffId = existing?.id
        const oldName = isEdit ? `${existing.firstName || ''} ${existing.lastName || ''}`.trim() : ''
        const justLeft = isEdit && data.status === 'inactive' && existing.status !== 'inactive'
        if (isEdit) { const patch = onlyChanged(data, opened); if (Object.keys(patch).length) await updateDocData('staff', existing.id, patch); Object.assign(existing, patch) }
        else {
          // Phase 2 หลายบริษัท — ติด companyId ของบริษัทหลักที่พนักงานคนสร้างสังกัดอยู่ (ถ้ามี) พนักงานเดิม
          // ที่ไม่มี companyId ยังเห็นได้ทุกคนเหมือนเดิม (ไม่ถูกกรองออก)
          const payload = { ...data, companyId: data.companyId ?? myEffectiveCompanyId(), companyIds: data.companyIds?.length ? data.companyIds : (myEffectiveCompanyId() ? [myEffectiveCompanyId()] : []) }
          staffId = await createDoc('staff', payload)
          staff.unshift({ ...payload, id: staffId })
        }
        if (newSalary != null) {
          await setDocData('staff_salaries', staffId, { salary: newSalary })
          const rec = staff.find(x => x.id === staffId); if (rec) rec.salary = newSalary
        }
        if (piiData) {
          await setDocData('staff_pii', staffId, piiData)
          const rec = staff.find(x => x.id === staffId); if (rec) Object.assign(rec, piiData)
        }
        // (v1.0.473) "ทำที่เดียวจบ ข้อมูลประสานกัน" — จัดการบัญชี login ต่อจากการบันทึกพนักงานสำเร็จเสมอ ไม่ให้
        // ปัญหาตรงนี้ทำให้ข้อมูลพนักงานที่เพิ่งบันทึกไปแล้วหายไปด้วย (แยก try/catch ของตัวเอง) — ใช้ data.role
        // (ช่อง "ระดับสิทธิ์ในระบบ" เดียวกับด้านบน) เป็นระดับสิทธิ์ login ด้วยเลย ไม่มีดรอปดาวน์ที่สองให้ซ้ำซ้อน
        // แต่ต้องเช็ค canCreateAccountRole ก่อนเสมอ กันคนแก้มอบ/คงสิทธิ์ login สูงกว่าระดับตัวเองได้
        let accountMsg = ''
        if (canLinkAccount) {
          const roleAllowed = canCreateAccountRole(myRole, data.role)
          try {
            if (!existing?.uid && el.querySelector('#sf-acc-create-toggle')?.checked) {
              const accEmail = el.querySelector('#sf-acc-email')?.value.trim()
              const accPassword = el.querySelector('#sf-acc-password')?.value
              if (!accEmail || !accPassword) { accountMsg = ' (ยังไม่ได้สร้างบัญชี login — กรอกอีเมล/รหัสผ่านไม่ครบ)' }
              else if (!roleAllowed) { accountMsg = ` (ยังไม่ได้สร้างบัญชี login — คุณไม่มีสิทธิ์มอบระดับ "${ROLES[data.role]||data.role}" ให้ login ได้)` }
              else {
                const r = await linkNewAccountForStaff(staffId, { name: `${fn} ${ln}`, email: accEmail, password: accPassword, role: data.role, companyIds: selectedCompanyIds, department: data.dept, position: data.position })
                accountMsg = r.ok ? ' + สร้างบัญชี login แล้ว' : ` (สร้างบัญชี login ไม่สำเร็จ: ${r.error})`
              }
            } else if (!existing?.uid && el.querySelector('#sf-uid')?.value) {
              await updateDocData('staff', staffId, { uid: el.querySelector('#sf-uid').value })
              accountMsg = ' + เชื่อมบัญชี login แล้ว'
            } else if (existing?.uid) {
              if (!roleAllowed) {
                accountMsg = ` (ไม่ได้ซิงค์ระดับสิทธิ์ login — คุณไม่มีสิทธิ์มอบระดับ "${ROLES[data.role]||data.role}" ให้ login ได้ แก้เฉพาะข้อมูลพนักงานเท่านั้น)`
              } else {
                await updateDocData('users', existing.uid, {
                  displayName: `${fn} ${ln}`, role: data.role,
                  ...(data.role !== 'owner' && data.role !== 'admin' ? {
                    groupWide: el.querySelector('#sf-acc-groupwide')?.checked === true,
                    extraGrants: [...el.querySelectorAll('.sf-acc-grant:checked')].map(cb => cb.value),
                  } : {}),
                })
                const memberships = selectedCompanyIds.map(companyId => ({ companyId, role: data.role, department: data.dept, position: data.position, managerId: null }))
                const cmResult = await updateCompanyMemberships(existing.uid, memberships)
                if (!cmResult.ok) accountMsg = ` (ซิงค์บัญชี login บางส่วนไม่สำเร็จ: ${cmResult.error})`
              }
            }
          } catch (e) { accountMsg = ` (ซิงค์บัญชี login ไม่สำเร็จ: ${e?.message || 'เกิดข้อผิดพลาด'})` }
        }
        showToast((isEdit ? 'แก้ไขแล้ว' : '✅ เพิ่มพนักงานแล้ว') + accountMsg, accountMsg.includes('ไม่สำเร็จ') ? 'warning' : 'success', accountMsg ? 8000 : 4000)
        close(); updateStats(); applyFilter()
        if (isEdit && !justLeft) await followRename(oldName, `${fn} ${ln}`)
        if (justLeft) offerHandover(existing)
      } catch (e) {
        // (v1.0.444) เดิมข้อความ error ทั่วไปเกินไป ("บันทึกไม่สำเร็จ") ไม่บอกสาเหตุจริงเลย — ถ้าเป็น
        // permission-denied จาก Firestore Rules หรือ error อื่นที่วินิจฉัยได้ ให้โชว์ข้อความจริงแทน
        showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000)
        btn.disabled = false; btn.innerHTML = '💾 บันทึก'
      }
    })
  }

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">👥 พนักงาน</div>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <span class="page-subtitle" id="staff-total">กำลังโหลด...</span>
            <span style="font-size:0.8rem;color:var(--accent)" id="staff-salary"></span>
            <button class="btn btn-xs btn-secondary" id="staff-gaps" style="display:none"></button>
            ${canViewPII ? `<button class="btn btn-xs btn-secondary" id="staff-pii-xl" title="กรอกเลขบัตรประชาชน ธนาคาร เลขบัญชี วันเริ่มงาน ของทุกคนทีเดียวจาก Excel">📥 กรอกจาก Excel</button>` : ''}
          </div>
        </div>
        <div class="page-actions">
          ${canRunMigration ? `<button class="btn btn-secondary btn-sm" id="migrate-salary-btn" title="ย้ายเงินเดือนที่ยังฝังอยู่ใน staff doc เก่าไปเก็บที่ collection แยกต่างหาก">🔧 ย้ายข้อมูลเงินเดือน</button>` : ''}
          <button class="btn btn-secondary btn-sm" id="staff-handover" title="โอนลูกค้าและนัดที่ค้างทั้งหมดของเซลส์คนหนึ่งให้คนอื่น">🤝 โอนลูกค้า</button>
          <button class="btn btn-secondary btn-sm" id="staff-export">📥 ส่งออก</button>
          <button class="btn btn-primary" id="add-staff-btn">+ เพิ่มพนักงาน</button>
        </div>
      </div>
      </section>

      <!-- Filter -->
      <div class="card mb-4" style="padding:12px 16px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <div style="position:relative;flex:1;min-width:180px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
            <input class="input" id="staff-search" placeholder="ค้นหาชื่อ ชื่อเล่น ตำแหน่ง..." style="padding-left:32px">
          </div>
          <select class="input" id="dept-filter" style="width:160px">
            <option value="all">ทุกแผนก</option>
            ${DEPARTMENTS.map(d => `<option value="${__escA(d)}">${d}</option>`).join('')}
          </select>
        </div>
      </div>

      <div id="staff-content">
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px">
          ${[...Array(5)].map(() => `<div class="skeleton" style="height:160px;border-radius:var(--radius-lg)"></div>`).join('')}
        </div>
      </div>
    </div>
  `

  document.getElementById('add-staff-btn').addEventListener('click', () => openForm())
  // (v1.0.3349) รับผู้สมัครเข้าทำงานแล้วกดเพิ่มเป็นพนักงาน: เปิดฟอร์มพร้อมข้อมูลจากใบสมัคร
  try { const pre = JSON.parse(sessionStorage.getItem('lamom_staff_prefill') || 'null'); sessionStorage.removeItem('lamom_staff_prefill'); if (pre?.firstName) openForm({ ...pre, startDate: '' }) } catch { /* ไม่มีข้อมูลส่งมา */ }
  document.getElementById('migrate-salary-btn')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '🔧 ย้ายข้อมูลเงินเดือน',
      message: 'จะย้ายเงินเดือนที่ยังฝังอยู่ในเอกสารพนักงานเก่าไปเก็บที่ collection แยกต่างหาก (staff_salaries) ที่จำกัดสิทธิ์อ่านเฉพาะผู้บริหาร/ผู้จัดการ/HR/การเงินเท่านั้น แล้วลบ field เงินเดือนออกจากเอกสารพนักงานเดิม — เป็นการแก้ไขข้อมูลจริงของพนักงานทุกคน ปลอดภัยที่จะกดซ้ำได้ (เอกสารที่ย้ายไปแล้วจะถูกข้ามอัตโนมัติ) ต้องการดำเนินการหรือไม่?',
      confirmText: 'ย้ายข้อมูลเลย', danger: true,
    })
    if (!ok) return
    const btn = document.getElementById('migrate-salary-btn')
    btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span> กำลังย้าย...'
    try {
      const result = await migrateStaffSalaries()
      showToast(`✅ ย้ายข้อมูลเงินเดือนสำเร็จ ${result.migrated} คน (ข้าม ${result.skipped} คนที่ย้ายไปแล้ว/ไม่มีข้อมูล)${result.errors.length ? ` — พลาด ${result.errors.length} คน` : ''}`, result.errors.length ? 'warning' : 'success', 8000)
      await loadData()
    } catch {
      showToast('ย้ายข้อมูลไม่สำเร็จ', 'error')
    } finally {
      btn.disabled = false; btn.innerHTML = '🔧 ย้ายข้อมูลเงินเดือน'
    }
  })
  document.getElementById('staff-search').addEventListener('input', e => { search = e.target.value.toLowerCase(); applyFilter() })
  document.getElementById('dept-filter').addEventListener('change', e => { deptFilter = e.target.value; applyFilter() })
  document.getElementById('staff-gaps')?.addEventListener('click', () => { gapsOnly = !gapsOnly; updateStats(); applyFilter() })
  // (v1.0.3063) โหลดแบบฟอร์มรายชื่อ → กรอกใน Excel → อัปโหลดกลับ บันทึกทีเดียว (ช่องว่าง = ไม่แก้)
  document.getElementById('staff-pii-xl')?.addEventListener('click', () => {
    const piiOf = Object.fromEntries(staff.map(x => [x.id, { nationalId: x.nationalId || '', bankName: x.bankName || '', bankAccount: x.bankAccount || '' }]))
    const { el, close } = openModal({ title: '📥 กรอกข้อมูลพนักงานจาก Excel', size: 'sm', body: `
      <ol style="font-size:0.85rem;padding-left:18px;margin:0 0 10px;line-height:1.7">
        <li>โหลดแบบฟอร์ม (มีรายชื่อพนักงานทุกคนให้แล้ว)</li>
        <li>กรอกเลขบัตรประชาชน ธนาคาร เลขบัญชี วันเริ่มงาน${canViewSalary ? ' เงินเดือน' : ''} — ช่องที่เว้นว่างจะไม่แก้ของเดิม · เลขบัญชีที่ขึ้นต้นด้วย 0 ให้ใส่ขีดด้วย (เช่น 012-3-45678-9) กัน Excel ตัด 0 ทิ้ง</li>
        <li>อัปโหลดไฟล์กลับมา ตรวจแล้วกดบันทึก</li>
      </ol>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-secondary btn-sm" id="px-dl">⬇️ โหลดแบบฟอร์ม</button>
      <label class="btn btn-primary btn-sm" style="cursor:pointer">⬆️ อัปโหลดไฟล์<input type="file" id="px-file" accept=".xlsx,.xls,.csv" style="display:none"></label></div>
      <div id="px-out" style="margin-top:10px;font-size:0.82rem"></div>` })
    el.querySelector('#px-dl').addEventListener('click', () => exportToExcel(piiTemplateRows(staff, piiOf, { withSalary: canViewSalary }), `ข้อมูลพนักงาน_${todayBangkok()}.xlsx`, 'พนักงาน'))
    el.querySelector('#px-file').addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return
      const out = el.querySelector('#px-out')
      let plan
      try { const { importFile } = await import('../../utils/importExport.js'); plan = piiImportPlan((await importFile(f)).rows.map(r => canViewSalary ? r : { ...r, 'เงินเดือน': '' }), staff, piiOf) } catch (err) { out.innerHTML = `<div style="color:var(--danger)">${escHtml(err?.message || 'อ่านไฟล์ไม่ได้')}</div>`; return }
      const li = (t, arr) => arr.length ? `<div style="margin-top:6px"><b>${t}</b><div style="color:var(--text-muted)">${arr.slice(0, 8).map(escHtml).join('<br>')}${arr.length > 8 ? `<br>…และอีก ${arr.length - 8}` : ''}</div></div>` : ''
      out.innerHTML = `<div>✅ จะอัปเดต <b>${plan.updates.length}</b> คน</div>${li('⚠️ ข้าม (ข้อมูลผิด):', plan.invalid)}${li('❓ ไม่พบชื่อในทะเบียน:', plan.unknown)}
        ${plan.updates.length ? `<button class="btn btn-success btn-sm" id="px-save" style="margin-top:10px">💾 บันทึก ${plan.updates.length} คน</button>` : '<div style="color:var(--text-muted);margin-top:6px">ไม่มีอะไรต้องอัปเดต (ข้อมูลตรงกับในระบบแล้ว)</div>'}`
      out.querySelector('#px-save')?.addEventListener('click', async ev => {
        ev.currentTarget.disabled = true
        let ok = 0
        for (const u of plan.updates) {
          try {
            if (Object.keys(u.pii).length) await setDocData('staff_pii', u.id, { ...u.pii, companyId: u.companyId ?? myEffectiveCompanyId() })
            if (u.startDate) await updateDocData('staff', u.id, { startDate: u.startDate })
            if (u.salary && canViewSalary) await setDocData('staff_salaries', u.id, { salary: u.salary })
            const rec = staff.find(x => x.id === u.id); if (rec) Object.assign(rec, u.pii, u.startDate ? { startDate: u.startDate } : {}, u.salary && canViewSalary ? { salary: u.salary } : {})
            ok++
          } catch {}
        }
        showToast(ok === plan.updates.length ? `✅ บันทึกข้อมูล ${ok} คนแล้ว` : `บันทึกได้ ${ok}/${plan.updates.length} คน — ที่เหลือไม่มีสิทธิ์หรือเน็ตสะดุด ลองใหม่`, ok === plan.updates.length ? 'success' : 'error')
        close(); updateStats(); applyFilter()
      })
    })
  })
    document.getElementById('staff-handover')?.addEventListener('click', e => { const b = e.currentTarget; b.disabled = true; openHandover().finally(() => { b.disabled = false }) })
    // (v1.0.3088) มาจากแจ้งเตือนหน้าแรก (?handover=ชื่อ) → เปิดโอนลูกค้าของคนนั้นเลย (ครั้งเดียว)
    { const sp = new URLSearchParams(location.search), hv = sp.get('handover'); if (hv && !container.__hvOpened) { container.__hvOpened = true; history.replaceState(history.state, '', location.pathname); openHandover({ name: hv, to: sp.get('to') || '' }) } }
  document.getElementById('staff-export').addEventListener('click', () => {
    exportToExcel(staff.map(s => ({
      ชื่อ:s.firstName, นามสกุล:s.lastName, ชื่อเล่น:s.nickname, ระดับสิทธิ์:ROLES[s.role]||s.role, ตำแหน่งงาน:s.position||'', แผนก:s.dept,
      เพศ:GENDERS[s.gender]||'', วุฒิการศึกษา:s.education||'', สถาบันการศึกษา:s.eduSchool||'', สาขาวิชา:s.eduMajor||'',
      ประวัติการทำงาน:(s.workHistory||[]).map(w => `${w.company||''}${w.position?' ('+w.position+')':''}${w.period?' '+w.period:''}`).join('; '),
      โทร:s.phone, อีเมล:s.email, วันเริ่มงาน:s.startDate, สิ้นสุดสัญญา:s.contractEndDate||'',
      ...(canViewSalary ? { เงินเดือน:s.salary } : {}),
      ...(canViewPII ? { เลขบัตรประชาชน:s.nationalId||'', วันเกิด:s.birthDate||'', ที่อยู่:s.address||'', ผู้ติดต่อฉุกเฉิน:s.emergencyContactName||'', เบอร์ฉุกเฉิน:s.emergencyContactPhone||'', ธนาคาร:s.bankName||'', เลขบัญชี:s.bankAccount||'' } : {}),
      สถานะ:STATUS_EMP[s.status]||s.status,
    })), `staff-${todayBangkok()}.xlsx`, 'พนักงาน')
  })

  if (container.__routerGen === myGen) await loadData()

  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — หน้านี้ไม่มี live
  // subscription (แค่โหลดครั้งเดียว) ต้อง reload ใหม่เองทุกครั้งที่ activeCompanyFilter (ตัวกรอง Topbar)
  // เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงานจนกว่าจะรีเฟรชหน้าเอง
  const offCompanyFilter = on('activeCompanyFilter', () => { if (container.__routerGen === myGen) loadData() })
  return function cleanupStaff() { offCompanyFilter() }
}

// (v1.0.452) ประวัติการทำงานที่อื่นก่อนหน้า — เก็บเป็น array บน staff doc เอง (ไม่ใช่ข้อมูลอ่อนไหวระดับ
// เดียวกับเลขบัตรประชาชน/บัญชีธนาคาร จึงไม่ต้องแยกไป staff_pii) แต่ละแถวแก้/ลบเองได้อิสระผ่าน event
// delegation บน #sf-wh-list (รองรับแถวที่เพิ่มเข้ามาใหม่แบบไดนามิกด้วย ไม่ต้อง bind listener ทีละแถว)
function workHistoryRow(w = {}) {
  return `<div class="wh-row" style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px;align-items:start">
    <input class="input wh-company" value="${escHtml(w.company||'')}" placeholder="บริษัท/องค์กร">
    <input class="input wh-position" value="${escHtml(w.position||'')}" placeholder="ตำแหน่ง">
    <input class="input wh-period" value="${escHtml(w.period||'')}" placeholder="ช่วงเวลา เช่น 2563-2565">
    <button type="button" class="btn btn-ghost btn-sm wh-remove" style="padding:6px" title="ลบแถวนี้">🗑️</button>
  </div>`
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${escHtml(String(value ?? ''))}</span></div>`
}
