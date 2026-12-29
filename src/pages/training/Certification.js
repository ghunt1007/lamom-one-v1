/**
 * Certification — ใบรับรองและสอบ
 * Route: /training/certification
 */
import { needNum } from '../../utils/numInput.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { printDocument, docHeader, docFooter, esc as pesc } from '../../utils/print.js'

const CERT_STATUS = {
  active:  { label: 'ใช้งาน', color: 'success' },
  expired: { label: 'หมดอายุ', color: 'danger' },
  pending: { label: 'รอสอบ', color: 'warning' },
}

// (v1.0.3277) ใบรับรองที่ร้านออกเอง — เดิมพิมพ์ชื่อหน่วยงานอื่นเป็นผู้ออก (BYD Thailand ฯลฯ) ทั้งที่ออกจากระบบนี้
const CERTS = [
  { id: 'C001', name: 'ความรู้รถที่ร้านขาย', level: 'ผ่านเกณฑ์', icon: '🚗', validMonths: 12 },
  { id: 'C002', name: 'ความรู้รถไฟฟ้า', level: 'ผ่านเกณฑ์', icon: '⚡', validMonths: 24 },
  { id: 'C003', name: 'ทักษะงานขาย', level: 'ผ่านเกณฑ์', icon: '📈', validMonths: 18 },
  { id: 'C004', name: 'งานบริการลูกค้า', level: 'ผ่านเกณฑ์', icon: '🤝', validMonths: 12 },
]

// (v1.0.1327) ปุ่ม "ดู" ของใบรับรองที่ใช้งานอยู่ เดิมกดแล้วไม่มีอะไรเกิดขึ้น — ตอนนี้เปิดใบรับรองพร้อมพิมพ์ได้จริง
function printStaffCert(sc, cert) {
  const row = (a, b) => '<tr><td class="lbl">' + a + '</td><td class="val">' + pesc(b == null || b === '' ? '-' : b) + '</td></tr>'
  printDocument('<div class="doc">' + docHeader('ใบรับรองพนักงาน', sc.id) +
    '<div style="text-align:center;margin:28px 0 18px"><div style="font-size:14px;color:#475569">ขอรับรองว่า</div>' +
    '<div style="font-size:26px;font-weight:800;margin:8px 0">' + pesc(sc.staff || '') + '</div>' +
    '<div style="font-size:14px;color:#475569">ผ่านการทดสอบและได้รับใบรับรอง</div>' +
    '<div style="font-size:20px;font-weight:700;margin-top:8px">' + pesc(cert?.name || sc.certId || '') + '</div></div>' +
    '<table class="kv"><tbody>' + row('ระดับ', cert?.level) +
      row('คะแนน', sc.score != null ? sc.score + '%' : '') + row('วันที่ออก', sc.issueDate ? formatDate(sc.issueDate) : '') +
      row('หมดอายุ', sc.expDate ? formatDate(sc.expDate) : '') + '</tbody></table>' +
    '<div class="sign-row"><div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้จัดการ / ผู้ประเมิน</div></div></div>' +
    docFooter() + '</div>', { title: pesc('ใบรับรอง ' + (sc.staff || '')) })
}

// (v1.0.3294) แก้คะแนน วันออก วันหมดอายุ หรือลบใบที่ออกผิดได้
const CERT_FORM = {
  icon: '🏆', col: 'staff_certifications', nameOf: c => `ใบรับรอง ${c.staff || ''}`,
  fields: [{ key: 'certId', label: 'ใบรับรอง', type: 'select', options: Object.fromEntries(CERTS.map(c => [c.id, `${c.icon} ${c.name}`])), required: true }, { key: 'score', label: 'คะแนน', type: 'number' }, { key: 'issueDate', label: 'วันที่ออก', type: 'date' }, { key: 'expDate', label: 'วันหมดอายุ', type: 'date' }],
  check: row => row.score > 100 ? 'คะแนน 0-100' : row.issueDate && row.expDate && row.expDate < row.issueDate ? 'วันหมดอายุต้องหลังวันที่ออก' : '',
  toSave: (row, r) => ({ ...row, issueDate: row.issueDate || null, expDate: row.expDate || null, status: r.status === 'pending' && !row.issueDate ? 'pending' : 'active' }),
}

export default async function CertificationPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let staffCerts = []
  let staffList = []
  let statusFilter = 'all'
  let loading = true

  // (v1.0.537) เดิม dropdown "พนักงาน" ในฟอร์มออกใบรับรอง hardcode รายชื่อพนักงานปลอม 4 คน (S001-S004)
  // ไม่เคยผูกกับ staff จริงในระบบเลยตั้งแต่สร้าง — ทุกใบรับรองที่เคยออกผ่านฟอร์มนี้จะได้ staffId ปลอมที่ไม่มี
  // อยู่จริงเสมอ ดึงรายชื่อพนักงานจริงมาแทน
  async function loadData() {
    loading = true
    try {
      const [certs, staff] = await Promise.all([
        listDocs('staff_certifications', [], 'expDate', 'asc', 2000),
        listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
      ])
      // (v1.0.3294) หมดอายุคิดจากวันนี้ (เดิมสถานะค้างว่าใช้งาน แม้เลยวันหมดอายุแล้ว)
      staffCerts = certs.map(c => c.status === 'active' && c.expDate && c.expDate < todayBangkok() ? { ...c, status: 'expired' } : c)
      staffList = staff.filter(s => !s.deleted).map(s => ({ id: s.id, name: ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน' }))
    } catch (e) { staffCerts = []; staffList = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = staffCerts.filter(c => statusFilter === 'all' || c.status === statusFilter)
    const active = staffCerts.filter(c => c.status === 'active').length
    const expired = staffCerts.filter(c => c.status === 'expired').length
    const pending = staffCerts.filter(c => c.status === 'pending').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏆 ใบรับรอง</div>
            <div class="page-subtitle">ใบรับรองและการสอบ — ติดตามความสำเร็จ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="issue-cert-btn">+ ออกใบรับรอง</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📜 ทั้งหมด', staffCerts.length, 'primary')}
          ${kpi('✅ ใช้งาน', active, 'success')}
          ${kpi('⚠️ หมดอายุ', expired, expired > 0 ? 'danger' : 'secondary')}
          ${kpi('⏳ รอสอบ', pending, pending > 0 ? 'warning' : 'secondary')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(CERT_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div class="card" style="overflow-x:auto;margin-bottom:14px">
          <table data-cards style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--text-muted)">
                <th style="padding:10px 14px;text-align:left">พนักงาน</th>
                <th style="padding:10px 14px;text-align:left">ใบรับรอง</th>
                <th style="padding:10px 10px;text-align:center">คะแนน</th>
                <th style="padding:10px 10px;text-align:center">หมดอายุ</th>
                <th style="padding:10px 14px;text-align:center">สถานะ</th>
                <th style="padding:10px 14px;text-align:center">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(sc => {
                const cert = CERTS.find(c => c.id === sc.certId)
                const st = CERT_STATUS[sc.status]
                const daysLeft = sc.expDate ? Math.ceil((new Date(sc.expDate) - new Date()) / 86400000) : null
                return `<tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:10px 14px;font-weight:600;font-size:0.85rem">${escHtml(sc.staff)}</td>
                  <td style="padding:10px 14px;font-size:0.83rem">
                    <span style="font-size:1.1rem">${cert?.icon ?? ''}</span> ${escHtml(cert?.name || sc.certName || 'ใบรับรอง')}
                    <div style="font-size:0.68rem;color:var(--text-muted)">${cert?.level || ''}</div>
                  </td>
                  <td style="padding:10px 10px;text-align:center;font-weight:700;color:${sc.score >= 90 ? 'var(--success)' : sc.score >= 80 ? 'var(--primary)' : 'var(--warning)'}">${sc.score != null ? sc.score + '%' : '-'}</td>
                  <td style="padding:10px 10px;text-align:center;font-size:0.75rem">
                    ${sc.expDate ? `${formatDate(sc.expDate)}<br><span style="color:${daysLeft < 0 ? 'var(--danger)' : daysLeft < 60 ? 'var(--warning)' : 'var(--text-muted)'}">${daysLeft < 0 ? `หมดแล้ว ${Math.abs(daysLeft)} วัน` : `เหลือ ${daysLeft} วัน`}</span>` : '-'}
                  </td>
                  <td style="padding:10px 14px;text-align:center"><span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span></td>
                  <td style="padding:10px 14px;text-align:center">
                    ${sc.status === 'expired' ? `<button class="btn btn-xs btn-warning renew-btn" data-id="${escHtml(sc.id)}">🔄 ต่ออายุ</button>` : ''}
                    ${sc.status === 'pending' ? `<button class="btn btn-xs btn-primary exam-btn" data-id="${escHtml(sc.id)}">📝 บันทึกผล</button>` : ''}
                    ${sc.status === 'active' ? `<button class="btn btn-xs btn-secondary view-btn" data-id="${escHtml(sc.id)}">🖨 ใบรับรอง</button>` : ''} ${editBtn(sc.id)}
                  </td>
                </tr>`
              }).join('')}
              ${!list.length ? `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีรายการ</td></tr>` : ''}
            </tbody>
          </table>
        </div>

        <!-- Available Certs -->
        <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📚 ใบรับรองที่รองรับ</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${CERTS.map(c => `
            <div class="card" style="padding:12px 14px">
              <div style="font-size:1.4rem">${c.icon}</div>
              <div style="font-weight:700;font-size:0.85rem;margin:4px 0">${escHtml(c.name)}</div>
              <div style="font-size:0.72rem;color:var(--text-muted)">${c.level} · ${c.validMonths} เดือน</div>
            </div>
          `).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('issue-cert-btn')?.addEventListener('click', openIssueCert)
    bindEdit(container, CERT_FORM, staffCerts, loadData)
    container.querySelectorAll('.renew-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('staff_certifications', b.dataset.id, { status: 'pending', issueDate: null, expDate: null, score: null })
        showToast('🔄 ตั้งเป็น "รอสอบ" แล้ว — บันทึกผลสอบใหม่เมื่อสอบเสร็จ', 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const sc = staffCerts.find(x => x.id === b.dataset.id)
      if (sc) printStaffCert(sc, CERTS.find(c => c.id === sc.certId))
    }))
    container.querySelectorAll('.exam-btn').forEach(b => b.addEventListener('click', () => {
      const sc = staffCerts.find(x => x.id === b.dataset.id)
      if (!sc) return
      openModal({
        title: '📝 บันทึกผลสอบ',
        size: 'sm',
        body: `<div class="input-group"><label class="input-label">คะแนน (0-100) *</label><input type="number" class="input" id="exam-score" min="0" max="100"></div>`,
        async onConfirm() {
          const score = needNum('#exam-score', 'คะแนน', { max: 100 }); if (score === null) return false
          if (score < 0 || score > 100) { showToast('❗ คะแนน 0-100', 'error'); return false }
          try {
            if (score >= 70) {
              const cert = CERTS.find(c => c.id === sc.certId)
              await updateDocData('staff_certifications', sc.id, {
                score, status: 'active', issueDate: addDays(0), expDate: addDays((cert?.validMonths || 12) * 30),
              })
              showToast(`🎉 ผ่าน! ${sc.staff} ได้รับใบรับรองแล้ว`, 'success')
            } else {
              await updateDocData('staff_certifications', sc.id, { score })
              showToast(`❌ ไม่ผ่าน คะแนน ${score}% (ต้องการ 70%+)`, 'error')
            }
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    }))
  }

  function openIssueCert() {
    if (!staffList.length) { showToast('❗ ยังไม่มีข้อมูลพนักงานในระบบ', 'error'); return }
    openModal({
      title: '+ ออกใบรับรอง',
      size: 'sm',
      body: `
        <div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">พนักงาน</label>
            <select class="input" id="ic-staff">
              ${staffList.map(s => `<option value="${__escA(s.id)}">${escHtml(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ใบรับรอง</label>
            <select class="input" id="ic-cert">${CERTS.map(c=>`<option value="${__escA(c.id)}">${c.icon} ${c.name}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">คะแนน (%)</label><input type="number" class="input" id="ic-score" min="0" max="100"></div>
        </div>
      `,
      async onConfirm() {
        const staffId = document.getElementById('ic-staff')?.value
        const certId = document.getElementById('ic-cert')?.value
        const score = needNum('#ic-score', 'คะแนน', { max: 100 }); if (score === null) return false
        const cert = CERTS.find(c => c.id === certId)
        const existing = staffCerts.find(sc => sc.staffId === staffId && sc.certId === certId)
        if (existing) { showToast('⚠️ มีใบรับรองนี้แล้ว', 'warning'); return false }
        const staffName = document.getElementById('ic-staff')?.selectedOptions[0]?.text || ''
        try {
          await createDoc('staff_certifications', {
            staffId, staff: staffName, certId, issueDate: addDays(0),
            expDate: addDays((cert?.validMonths||12)*30), score, status: 'active'
          })
          showToast('✅ ออกใบรับรองแล้ว!', 'success'); await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  await loadData()
}

