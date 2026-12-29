/**
 * Disciplinary Records — บันทึกตักเตือน / ใบเตือนพนักงาน
 * Route: /hr/disciplinary
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { warningUntil } from '../../utils/warningLetter.js'
import { warningLetterBody } from '../../utils/hrDocs.js'
import { printDocument, docHeader, docFooter, getOrgInfo } from '../../utils/print.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'

const LEVELS = {
  verbal:  { label: 'ตักเตือนวาจา', color: 'var(--text-muted)', score: 1 },
  written: { label: 'ใบเตือนครั้งที่ 1', color: 'var(--warning)', score: 2 },
  written2:{ label: 'ใบเตือนครั้งที่ 2', color: 'var(--warning)', score: 3 },
  final:   { label: 'ใบเตือนสุดท้าย', color: 'var(--danger)', score: 4 },
  suspend: { label: 'พักงาน', color: 'var(--danger)', score: 5 },
}
// (v1.0.3294) พิมพ์ผิดแก้หรือลบได้จนกว่าพนักงานจะลงนาม (ลงนามแล้วเป็นหลักฐาน ห้ามแก้)
const FORM = {
  icon: '⚠️', col: 'disciplinary_records', nameOf: r => `ใบเตือน ${r.staff || ''}`,
  fields: [
    { key: 'staff', label: 'ชื่อพนักงาน', required: true }, { key: 'dept', label: 'แผนก' }, { key: 'level', label: 'ระดับ', type: 'select', options: Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v.label])), required: true },
    { key: 'date', label: 'วันที่', type: 'date', required: true }, { key: 'by', label: 'ผู้ออก' }, { key: 'reason', label: 'สาเหตุ', type: 'textarea', required: true },
  ],
}
// เอกสารเก่า/พิมพ์ผิดบางฉบับอาจไม่มี level ที่ตรงกับ LEVELS เลย — ใช้ fallback นี้กัน LEVELS[r.level] undefined
// แล้วโค้ดพัง (เดิม r.level ผิด/ว่างจะทำให้ .score พังทั้งหน้าเพราะ TypeError)
const LEVEL_FALLBACK = { label: 'ไม่ระบุระดับ', color: 'var(--text-muted)', score: 0 }

// พบว่าหน้านี้ไม่มีการเช็คสิทธิ์เลย ต่างจาก StaffGrievances.js ที่มี HANDLER_ROLES อยู่แล้ว — บันทึกตักเตือน/
// ใบเตือนเป็นข้อมูลอ่อนไหวเกี่ยวกับวินัย/การลงโทษพนักงาน จำกัดให้เห็น/จัดการได้เฉพาะ HR/ผู้จัดการ/แอดมิน/
// เจ้าของเท่านั้น (Firestore Rules บังคับจริงเช่นกัน)
const HANDLER_ROLES = ['hr', 'manager', 'admin', 'owner']

export default async function DisciplinaryRecordsPage(container) {
  const myGen = container.__routerGen
  const myRole = getState('role') || getState('user')?.role || 'staff'
  if (!HANDLER_ROLES.includes(myRole)) {
    container.innerHTML = `
      <div class="page-content animate-slide">
        <div class="empty-state" style="padding:60px 20px">
          <div class="empty-icon">🔒</div>
          <div class="empty-title">ไม่มีสิทธิ์เข้าถึงหน้านี้</div>
          <div class="empty-desc">บันทึกตักเตือน/ใบเตือนพนักงานเปิดให้เฉพาะ HR/ผู้จัดการขึ้นไป — ติดต่อผู้ดูแลระบบหากต้องการสิทธิ์เข้าถึง</div>
        </div>
      </div>`
    return
  }
  seedDemoData()

  let records = []
  let loading = true

  async function loadData() {
    loading = true
    try { records = await listLive('disciplinary_records', companyScopeFilters(), 'date', 'desc', 300) } catch (e) { records = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    // นับสะสมรายคน
    const byStaff = {}
    // (v1.0.3090) นับเฉพาะ 1 ปีล่าสุด (ใบเตือนเก่ากว่านั้นหมดผลตามกฎหมาย)
    const yearAgo = addDaysBangkok(-365)
    records.filter(r => String(r.date || '') >= yearAgo).forEach(r => { byStaff[r.staff] = (byStaff[r.staff] || 0) + (LEVELS[r.level] || LEVEL_FALLBACK).score })
    const watchlist = Object.entries(byStaff).filter(([, s]) => s >= 4)
    const pendingAck = records.filter(r => !r.ack).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⚠️ Disciplinary Records</div>
            <div class="page-subtitle">บันทึกตักเตือน / ใบเตือน · เก็บเป็นหลักฐานตามกฎหมายแรงงาน</div>
          </div>
          <div class="page-actions"><button class="btn btn-primary" id="add-btn">+ ออกใบเตือน</button></div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">
          ${stat('📋 บันทึกทั้งหมด', records.length, 'var(--primary)')}
          ${stat('✍️ รอลงนามรับทราบ', pendingAck, pendingAck>0?'var(--warning)':'var(--success)')}
          ${stat('🚩 ต้องดูแลใกล้ชิด', watchlist.length + ' คน', watchlist.length>0?'var(--danger)':'var(--success)')}
        </div>

        ${watchlist.length ? `
          <div class="card" style="padding:12px 14px;margin-bottom:14px;--tone:var(--danger)">
            <div style="font-size:0.78rem;font-weight:700;color:var(--danger);margin-bottom:4px">🚩 พนักงานที่ต้องจับตา (คะแนนสะสม 1 ปีล่าสุด ≥ 4)</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">${watchlist.map(([n, s]) => escHtml(n) + ' (' + s + ' แต้ม)').join(' · ')} — พิจารณาเข้าสู่กระบวนการ PIP หรือเลิกจ้างตามขั้นตอน</div>
          </div>` : ''}

        <div class="card tbl-cards-wrap" style="overflow-x:auto">
          <table class="tbl-cards" style="width:100%;border-collapse:collapse;min-width:820px">
            <thead><tr style="border-bottom:2px solid var(--border);font-size:0.72rem;color:var(--text-muted);text-align:left">
              <th style="padding:10px 12px">เลขที่</th><th>พนักงาน</th><th style="text-align:center">ระดับ</th>
              <th>สาเหตุ</th><th>ผู้ออก</th><th style="text-align:center">วันที่</th><th style="text-align:center">รับทราบ</th>
            </tr></thead>
            <tbody>
              ${records.map(r => `
                <tr style="border-bottom:1px solid var(--border);font-size:0.8rem">
                  <td style="padding:9px 12px;font-weight:600" data-l="เลขที่">${escHtml(r.caseNo || r.id)}</td>
                  <td data-l="พนักงาน">${escHtml(r.staff)}<div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(r.dept)}</div></td>
                  <td style="text-align:center" data-l="ระดับ"><span style="font-size:0.66rem;background:${(LEVELS[r.level] || LEVEL_FALLBACK).color};color:#fff;padding:2px 8px;border-radius:10px">${(LEVELS[r.level] || LEVEL_FALLBACK).label}</span></td>
                  <td style="font-size:0.76rem;max-width:240px" data-l="สาเหตุ">${escHtml(r.reason)}</td>
                  <td style="font-size:0.74rem;color:var(--text-muted)" data-l="ผู้ออก">${escHtml(r.by)}</td>
                  <td style="text-align:center;font-size:0.74rem" data-l="วันที่">${formatDate(r.date)}${(() => { const u = warningUntil(r); if (!u) return ''; const live = u >= todayBangkok(); return `<div style="font-size:0.66rem;color:var(--${live ? 'warning' : 'text-muted'})">${live ? 'มีผลถึง' : 'หมดผลแล้ว'} ${formatDate(u)}</div>` })()}</td>
                  <td style="text-align:center" data-l="รับทราบ">${r.ack
                    ? '<span style="color:var(--success);font-size:0.74rem">✓ แล้ว</span>'
                    : `<button class="btn btn-xs btn-secondary ack-btn" data-id="${r.id}">ให้ลงนาม</button> ${editBtn(r.id)}`}${!warningUntil(r) ? '' : ` <button class="btn btn-xs btn-ghost pr-btn" data-id="${r.id}" title="พิมพ์หนังสือเตือน" aria-label="พิมพ์หนังสือเตือน">🖨</button>`}</td>
                </tr>`).join('')}
              ${!records.length ? `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">ไม่มีบันทึก</td></tr>` : ''}
            </tbody>
          </table>
        </div>
        <p style="font-size:0.7rem;color:var(--text-muted);margin-top:8px;padding-left:4px">💡 ใบเตือนควรให้พนักงานลงนามรับทราบทุกครั้ง เพื่อใช้เป็นหลักฐานตาม พ.ร.บ.คุ้มครองแรงงาน</p>
      </div>
    `

    bindEdit(container, FORM, records, loadData)
    container.querySelectorAll('.ack-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('disciplinary_records', b.dataset.id, { ack: true })
        const r = records.find(x => x.id === b.dataset.id)
        showToast(`บันทึกการลงนามรับทราบของ ${r?.staff} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    // (v1.0.3093) พิมพ์หนังสือเตือนให้พนักงานลงนาม
    container.querySelectorAll('.pr-btn').forEach(b => b.addEventListener('click', () => {
      const r = records.find(x => x.id === b.dataset.id)
      if (!r) return
      const lv = (LEVELS[r.level] || LEVEL_FALLBACK).label
      const sign = c => `<div class="sign-box"><div class="sign-line"></div><div class="sign-cap">${c}</div></div>`
      const html = '<div class="doc">' + docHeader('หนังสือเตือน', r.caseNo || '', formatDate(r.date)) +
        warningLetterBody({ org: getOrgInfo(), r: { ...r, levelLabel: lv, until: warningUntil(r) } }) +
        `<div class="sign-row" style="margin-top:40px">${sign('ผู้ออกหนังสือ')}${sign('พนักงานลงนามรับทราบ')}${sign('พยาน')}</div>` +
        '<p style="font-size:13px;margin-top:18px">หมายเหตุ: หากพนักงานไม่ยอมลงนาม ให้พยานลงนามว่าได้อ่าน/มอบหนังสือนี้ให้พนักงานแล้ว</p>' + docFooter() + '</div>'
      printDocument(html, { title: `หนังสือเตือน ${r.staff || ''}` })
    }))
    document.getElementById('add-btn')?.addEventListener('click', openAdd)
  }

  function openAdd() {
    openModal({
      title: '➕ ออกใบเตือนพนักงาน',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ชื่อพนักงาน *</label><input class="input" id="dr-staff"></div>
        <div style="display:flex;gap:8px">
          <div class="input-group" style="flex:1"><label class="input-label">แผนก</label><input class="input" id="dr-dept"></div>
          <div class="input-group" style="flex:1"><label class="input-label">ระดับ *</label><select class="input" id="dr-level">${Object.entries(LEVELS).map(([k,v])=>`<option value="${__escA(k)}">${v.label}</option>`).join('')}</select></div>
        </div>
        <div class="input-group"><label class="input-label">สาเหตุ *</label><textarea class="input" id="dr-reason" rows="2"></textarea></div>
        <div class="input-group"><label class="input-label">ผู้ออกใบเตือน</label><input class="input" id="dr-by" placeholder="ตำแหน่ง/ชื่อ"></div>
      </div>`,
      confirmText: '📄 ออกใบเตือน',
      async onConfirm() {
        const staff = document.getElementById('dr-staff').value.trim()
        const reason = document.getElementById('dr-reason').value.trim()
        if (!staff || !reason) { showToast('❗ กรอกชื่อพนักงานและสาเหตุ', 'error'); return false }
        await createDoc('disciplinary_records', {
          caseNo: 'DR-' + Date.now(), staff, dept: document.getElementById('dr-dept').value.trim() || '-',
          level: document.getElementById('dr-level').value, reason,
          by: document.getElementById('dr-by').value.trim() || 'หัวหน้างาน',
          date: todayBangkok(), ack: false,
          companyId: myEffectiveCompanyId(),
        })
        showToast(`ออกใบเตือน ให้ ${staff} แล้ว — รอลงนามรับทราบ`, 'success')
        await loadData()
      }
    })
  }

  function stat(label, value, color) {
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${label}</div><div style="font-size:1.5rem;font-weight:900;color:${color};margin-top:2px">${value}</div></div>`
  }

  await loadData()
}
