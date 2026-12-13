import { colLabel, labelInText } from '../../utils/collectionLabels.js'
/**
 * Audit Log — บันทึกการใช้งานระบบ
 * Route: /settings/audit
 */
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { showToast } from '../../core/store.js'
import { listDocs } from '../../core/db.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { dmy as fmtDMY, hm as fmtHM } from '../../utils/format.js'

const ACTION_TYPES = {
  login:    { label: 'เข้าระบบ', color: 'primary', icon: '🔐' },
  logout:   { label: 'ออกจากระบบ', color: 'secondary', icon: '🚪' },
  create:   { label: 'สร้าง', color: 'success', icon: '➕' },
  update:   { label: 'แก้ไข', color: 'warning', icon: '✏️' },
  delete:   { label: 'ลบ', color: 'danger', icon: '🗑' },
  export:   { label: 'ส่งออก', color: 'primary', icon: '📥' },
  view:     { label: 'ดู', color: 'secondary', icon: '👁' },
  approve:  { label: 'อนุมัติ', color: 'success', icon: '✅' },
  reject:   { label: 'ปฏิเสธ', color: 'danger', icon: '❌' },
}

// (v1.0.2337) ตัวกรองข้อมูลสร้างจากบันทึกจริงแล้ว (ดูช่องเลือกด้านล่าง)

export default async function AuditLogPage(container) {
  if (!isProgramOwner()) {
    container.innerHTML = `<div class="page-content"><div class="empty-state" style="padding:60px 20px"><div class="empty-icon">🔒</div><div class="empty-title">ไม่มีสิทธิ์เข้าถึงหน้านี้</div><div class="empty-desc">Audit Log เห็นกิจกรรมข้ามทุกบริษัทได้ เปิดให้เฉพาะเจ้าของโปรแกรมเท่านั้น</div></div></div>`
    return
  }

  let actionFilter = 'all'
  let moduleFilter = 'all'
  let userFilter = ''
  let logs = []

  try {
    logs = await listDocs('audit_log', [], 'ts', 'desc', 500)
  } catch (e) {
    logs = []
  }

  function filtered() {
    return logs.filter(l => {
      if (actionFilter !== 'all' && l.action !== actionFilter) return false
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false
      if (userFilter && !(l.user || '').toLowerCase().includes(userFilter.toLowerCase())) return false
      return true
    })
  }

  const users = [...new Set(logs.map(l => l.user))]

  function renderPage() {
    const list = filtered()
    const today = logs.filter(l => (l.ts || '').startsWith(addDays(0))).length
    const highRisk = logs.filter(l => ['delete','reject'].includes(l.action)).length

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📋 Audit Log</div>
            <div class="page-subtitle">บันทึกการใช้งานระบบ — ตรวจสอบย้อนหลัง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📋 ทั้งหมด', logs.length, 'primary')}
          ${kpi('📅 วันนี้', today, 'success')}
          ${kpi('👥 ผู้ใช้', users.length, 'secondary')}
          ${kpi('⚠️ เสี่ยงสูง', highRisk, highRisk > 0 ? 'danger' : 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
          <input class="input" id="user-search" placeholder="🔍 ค้นหาผู้ใช้..." style="max-width:180px" value="${__escA(userFilter)}">
          <select class="input" id="action-sel" style="max-width:150px">
            <option value="all">ทุกการกระทำ</option>
            ${Object.entries(ACTION_TYPES).map(([k,v]) => `<option value="${__escA(k)}" ${actionFilter===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
          <select class="input" id="module-sel" style="max-width:150px">
            <option value="all">ทุกข้อมูล</option>
            ${/* (v1.0.2337) เดิมใช้รายการตายตัว CRM/DMS/… แต่บันทึกเก็บชื่อ collection → เลือกแล้วไม่เจออะไรเลย ตอนนี้สร้างจากที่มีจริงในบันทึก */ [...new Set(logs.map(l => l.module).filter(Boolean))].sort((a, b) => colLabel(a).localeCompare(colLabel(b), 'th')).map(m => `<option value="${escHtml(m)}" ${moduleFilter===m?'selected':''}>${escHtml(colLabel(m))}</option>`).join('')}
          </select>
        </div>

        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>ดำเนินการ</th><th>ข้อมูล</th><th>รายการ</th><th>รายละเอียด</th><th>IP</th></tr></thead>
            <tbody>
              ${list.map(l => {
                const at = ACTION_TYPES[l.action] || { color: 'secondary', icon: '•', label: l.action || '-' }
                const ts = l.ts || l.createdAt || ''
                return `<tr style="${['delete','reject'].includes(l.action) ? 'background:rgba(239,68,68,.04)' : ''}">
                  <td>
                    <div style="font-size:0.78rem">${ts ? timeAgo(ts) : '-'}</div>
                    <div style="font-size:0.68rem;color:var(--text-muted)">${ts ? fmtHM(new Date(ts)) : ''}</div>
                  </td>
                  <td>
                    <div style="font-size:0.82rem;font-weight:600">${escHtml(l.user) || '-'}</div>
                    <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(l.role) || '-'}</div>
                  </td>
                  <td><span class="badge badge-${at.color}">${at.icon} ${escHtml(at.label)}</span></td>
                  <td><span class="badge badge-secondary" style="font-size:0.68rem" title="${escHtml(l.module || '')}">${escHtml(colLabel(l.module)) || '-'}</span></td>
                  <td style="font-size:0.8rem;color:var(--text-muted)">${escHtml(l.resource) || '-'}</td>
                  <td style="font-size:0.82rem">${escHtml(labelInText(l.detail)) || '-'}</td>
                  <td style="font-family:monospace;font-size:0.75rem;color:var(--text-muted)">${escHtml(l.ip) || '-'}</td>
                </tr>`
              }).join('')}
              ${!list.length ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบ Log</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px;text-align:right">แสดง ${list.length} จาก ${logs.length} รายการ</div>
      </div>
    `)

    document.getElementById('user-search')?.addEventListener('input', e => { userFilter = e.target.value; renderPage() })
    document.getElementById('action-sel')?.addEventListener('change', e => { actionFilter = e.target.value; renderPage() })
    document.getElementById('module-sel')?.addEventListener('change', e => { moduleFilter = e.target.value; renderPage() })
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(list.map(l => ({ เวลา: l.ts || '-', ผู้ใช้: l.user || '-', Role: l.role || '-', Action: l.action || '-', Module: l.module || '-', Resource: l.resource || '-', รายละเอียด: l.detail || '-', IP: l.ip || '-' })), 'audit_log')
      showToast('📥 Export Audit Log แล้ว!', 'success')
    })
  }

  renderPage()
}

