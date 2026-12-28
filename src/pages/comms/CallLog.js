/**
 * Call Log — บันทึกสายโทรเข้า-ออก
 * Route: /comms/calls
 */
import { timeAgo, ymdBangkok, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { allCalls } from '../../utils/callRows.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { touchCustomerContact } from '../../utils/customerContact.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { callLink } from '../../utils/callLink.js'


const CALL_TYPES = {
  inbound:  { label: 'สายเข้า', color: 'primary', icon: '📥' },
  outbound: { label: 'โทรออก', color: 'success', icon: '📤' },
  missed:   { label: 'สายที่ไม่ได้รับ', color: 'danger', icon: '📵' },
}

const CALL_TOPICS = {
  sales:    { label: 'สอบถามรถ', icon: '🚗' },
  service:  { label: 'นัด/สอบถามบริการ', icon: '🔧' },
  complaint:{ label: 'ร้องเรียน', icon: '📢' },
  finance:  { label: 'การเงิน/ค้างชำระ', icon: '💰' },
  other:    { label: 'อื่นๆ', icon: '📌' },
}

function fmtDur(sec) {
  if (!sec) return '—'
  const m = Math.floor(sec / 60), s = sec % 60
  return m + ':' + String(s).padStart(2, '0') + ' นาที'
}

export default async function CallLogPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let calls = [], customers = []
  let loading = true
  let typeFilter = 'all'

  async function loadData() {
    loading = true
    // (v1.0.3263) รวมสายที่เซลส์บันทึกจากหน้าลูกค้า/คิวโทร/LAMI/ไลน์ (comm_logs) — เดิมหน้านี้เห็นแค่ที่พิมพ์หน้านี้เอง
    const [own, logs, custs] = await Promise.all([
      listDocs('call_logs', [], 'time', 'desc', 1000).catch(() => []),
      listDocs('comm_logs', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => []),
    ])
    customers = custs.filter(c => !c.deleted)
    calls = allCalls(own, logs, customers)
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = calls.filter(c => typeFilter === 'all' || c.type === typeFilter)
    const missed = calls.filter(c => c.type === 'missed').length
    const needFollow = calls.filter(c => c.followUp && !c.followed).length
    const isToday = c => c.time && ymdBangkok(c.time) === todayBangkok()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">☎️ Call Log</div>
            <div class="page-subtitle">สายเข้า สายออก และผลการโทรลูกค้าจากทุกหน้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-call-btn">+ บันทึกสาย</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('☎️ สายวันนี้', calls.filter(isToday).length, 'primary')}
          ${kpi('📵 ไม่ได้รับ', missed, missed > 0 ? 'danger' : 'success')}
          ${kpi('📞 รอ Follow-up', needFollow, needFollow > 0 ? 'warning' : 'success')}
          ${kpi('📤 โทรออกวันนี้', calls.filter(c => c.type === 'outbound' && isToday(c)).length, 'secondary')}
        </div>

        ${missed > 0 ? `
          <div style="padding:10px 14px;background:var(--danger)11;border:1px solid var(--danger)33;border-radius:var(--radius);margin-bottom:12px;font-size:0.78rem">
            📵 <strong>มีสายที่ไม่ได้รับ ${missed} สาย</strong> — โทรกลับภายใน 15 นาทีเพิ่มโอกาสปิดดีล 10 เท่า
          </div>
        ` : ''}

        <!-- Type filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
          ${Object.entries(CALL_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.length ? '' : '<div class="empty-state"><div class="empty-icon">☎️</div><div class="empty-title">ยังไม่มีสายในกลุ่มนี้</div></div>'}
          ${list.slice(0, 200).map(c => {
            const ct = CALL_TYPES[c.type]
            const tp = CALL_TOPICS[c.topic]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${ct?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:4px">
                <div>
                  <div style="font-weight:700;font-size:0.84rem">${ct?.icon ?? ''} ${escHtml(c.caller)} <span style="font-size:0.7rem;color:var(--text-muted)">${callLink(c.phone, c.caller, { icon: '' })}</span></div>
                  <div style="font-size:0.7rem;color:var(--text-muted)">${tp?.icon ?? ''} ${tp?.label ?? '-'} ${c.duration ? '· ' + fmtDur(c.duration) : ''} ${c.staff ? '· 👤 ' + escHtml(c.staff) : ''} · ${timeAgo(c.time)}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px">
                  <span class="badge badge-${ct?.color ?? 'secondary'}" style="font-size:0.6rem">${ct?.label ?? '-'}</span>
                  ${c.followUp ? (c.followed
                    ? '<span class="badge badge-success" style="font-size:0.58rem">✅ ติดตามแล้ว</span>'
                    : '<span class="badge badge-warning" style="font-size:0.58rem">⏳ รอติดตาม</span>') : ''}
                </div>
              </div>
              ${c.note ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:6px">📝 ${escHtml(c.note)}</div>` : ''}
              <div style="display:flex;gap:6px">
                ${c.type === 'missed' ? `<button class="btn btn-xs btn-danger callback-btn" data-id="${c.id}">📞 โทรกลับด่วน</button>` : ''}
                ${c.followUp && !c.followed ? `<button class="btn btn-xs btn-success follow-btn" data-id="${c.id}">✅ ติดตามแล้ว</button>` : ''}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    container.querySelectorAll('.callback-btn').forEach(b => b.addEventListener('click', async () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('call_logs', c.id, { type: 'outbound', followed: true, staff: myName(), note: 'โทรกลับแล้ว' })
        showToast('📞 บันทึกการโทรกลับ ' + c.phone, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.follow-btn').forEach(b => b.addEventListener('click', async () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('call_logs', c.id, { followed: true })
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-call-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ บันทึกสาย',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ชื่อผู้โทร/ผู้รับ *</label><input class="input" id="cl-caller"><div id="cl-sug" class="cp-box"></div></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="cl-phone"></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="cl-type">${Object.entries(CALL_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เรื่อง</label>
            <select class="input" id="cl-topic">${Object.entries(CALL_TOPICS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">บันทึก</label><input class="input" id="cl-note"></div>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;cursor:pointer">
            <input type="checkbox" id="cl-follow" style="accent-color:var(--primary)"> ต้องติดตามต่อ
          </label>
        </div>`,
        async onConfirm() {
          const picked = customers.find(c => c.id === picker?.id)
          const caller = document.getElementById('cl-caller')?.value?.trim()
          if (!caller) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
          try {
            const type = document.getElementById('cl-type')?.value || 'inbound', note = document.getElementById('cl-note')?.value?.trim() || ''
            // ผูกกับลูกค้า = ลงประวัติการติดต่อของลูกค้าคนนั้นด้วย (นับเป็นการโทรของเซลส์)
            if (picked && type !== 'missed') {
              const logId = await createDoc('comm_logs', { customerId: picked.id, type: 'call', note: `${type === 'inbound' ? '📥 ลูกค้าโทรเข้า' : '📤 โทรออก'}${note ? ' — ' + note : ''}`, createdBy: myName(), companyId: picked.companyId ?? myEffectiveCompanyId() })
              touchCustomerContact(picked.id)
              if (!document.getElementById('cl-follow')?.checked) { showToast('✅ บันทึกในประวัติลูกค้าแล้ว', 'success'); await loadData(); return }
              await createDoc('call_logs', { type, topic: document.getElementById('cl-topic')?.value || 'other', caller, phone: document.getElementById('cl-phone')?.value || '', duration: 0, staff: myName(), time: new Date().toISOString(), note, followUp: true, followed: false, customerId: picked.id, commLogId: logId })
              showToast('✅ บันทึกในประวัติลูกค้าแล้ว', 'success'); await loadData(); return
            }
            await createDoc('call_logs', {
              ...(picked ? { customerId: picked.id } : {}),
              type: document.getElementById('cl-type')?.value||'inbound',
              topic: document.getElementById('cl-topic')?.value||'other',
              caller, phone: document.getElementById('cl-phone')?.value||'', duration: 0,
              staff: myName(), time: new Date().toISOString(),
              note: document.getElementById('cl-note')?.value||'',
              followUp: document.getElementById('cl-follow')?.checked||false, followed: false
            })
            showToast('✅ บันทึกสายแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
      const picker = attachCustomerPicker({ nameEl: document.getElementById('cl-caller'), phoneEl: document.getElementById('cl-phone'), box: document.getElementById('cl-sug'), load: () => customers })
    })
  }

  await loadData()
}

