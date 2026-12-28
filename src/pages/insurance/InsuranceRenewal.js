/**
 * Insurance Renewal — ต่ออายุประกันภัย
 * Route: /insurance/renewal
 */
import { listInsurance, updateInsurance } from '../../utils/insuranceLoad.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { renewalStatus, daysToExpiry, renewalNoticeText, RENEW_WARN_DAYS, insCallQueue } from '../../utils/insuranceRenewal.js'
import { openCallQueue } from '../../utils/callQueue.js'
import { armAfterCall } from '../../utils/callLogger.js'
import { callLink } from '../../utils/callLink.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { loadContactPrefs, phoneKey } from '../../utils/marketingOptOut.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getInsurers } from '../../data/masterData.js'
import { createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { insuranceWrite } from '../../utils/insuranceAll.js'

const INS_TYPE = {
  class1:    { label: 'ประกันชั้น 1', color: 'success' },
  class2:    { label: 'ประกันชั้น 2', color: 'warning' },
  class2plus:{ label: 'ประกันชั้น 2+', color: 'primary' },
  class3:    { label: 'ประกันชั้น 3', color: 'secondary' },
  class3plus:{ label: 'ประกันชั้น 3+', color: 'warning' },
  compulsory:{ label: 'ประกัน พ.ร.บ.', color: 'secondary' },
}

const RENEWAL_STATUS = {
  upcoming:  { label: `ใกล้หมดอายุ (≤${RENEW_WARN_DAYS} วัน)`, color: 'warning' },
  expired:   { label: 'หมดอายุแล้ว', color: 'danger' },
  renewed:   { label: 'ต่อแล้ว', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'secondary' },
}

const POLICY_FORM = {
  icon: '🛡️', editText: 'แก้กรมธรรม์', col: 'insurance_renewals', nameOf: r => `${r.customerName} ${r.vehiclePlate || ''}`.trim(),
  fields: [
    { key: 'customerName', label: 'ชื่อลูกค้า', required: true },
    { key: 'phone', label: 'เบอร์โทร', type: 'tel' },
    { key: 'vehiclePlate', label: 'ทะเบียน' },
    { key: 'vehicleModel', label: 'รุ่นรถ' },
    { key: 'insurer', label: 'บริษัทประกัน', suggest: [] },
    { key: 'policyNo', label: 'เลขกรมธรรม์' },
    { key: 'premium', label: 'เบี้ย (บาท)', type: 'number' },
    { key: 'startDate', label: 'วันเริ่มคุ้มครอง', type: 'date' },
    { key: 'expiryDate', label: 'วันหมดอายุ', type: 'date', required: true },
    { key: 'salesperson', label: 'ผู้ดูแล' },
    { key: 'notes', label: 'หมายเหตุ', type: 'textarea' },
  ],
  check: row => row.startDate && row.expiryDate <= row.startDate ? 'วันหมดอายุต้องหลังวันเริ่มคุ้มครอง' : '',
  toSave: (row, r) => insuranceWrite(r, row)[2], // เขียนกลับด้วยชื่อช่องของที่เก็บเดิม
}

export default async function InsuranceRenewalPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  // เรียกสดทุกครั้งที่ render หน้านี้ (เหมือนหน้าอื่นๆ) — ไม่ใช่ module scope ตอน import
  // เพื่อให้ได้ค่าที่โหลดจาก Firestore ผ่าน loadMasterData() ใน main.js แล้วจริง ไม่ใช่ DEFAULTS ตอน import
  const INSURERS = getInsurers()

  let statusFilter = 'all'
  let policies = []
  let loading = true

  const today = addDays(0)

  async function loadData() {
    loading = true
    try { policies = await listInsurance() } catch (e) { policies = [] }
    // (v1.0.1380) สถานะจากวันหมดอายุจริง (เดิมค่าที่บันทึกไว้ไม่เคยเปลี่ยนเอง) — ไม่เขียนกลับฐานข้อมูล
    policies = policies.filter(p => !p.deleted).map(p => ({ ...p, savedStatus: p.status, status: renewalStatus(p, today) }))
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function daysUntilExpiry(p) {
    return daysToExpiry(p.expiryDate, today) ?? 9999
  }

  function filtered() {
    return policies.filter(p => statusFilter === 'all' || p.status === statusFilter)
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    const expired = policies.filter(p => p.status === 'expired').length
    const upcoming30 = policies.filter(p => p.status === 'upcoming' && daysUntilExpiry(p) <= 30).length
    const totalPremium = policies.filter(p => p.status === 'renewed').reduce((a, p) => a + (Number(p.premium) || 0), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🛡 ต่ออายุประกันภัย</div>
            <div class="page-subtitle">Insurance Renewal — ติดตามและต่ออายุกรมธรรม์</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-ins-btn">+ เพิ่มกรมธรรม์</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('❗ หมดอายุแล้ว', expired, expired > 0 ? 'danger' : 'secondary')}
          ${kpi('⚠️ หมดใน 30 วัน', upcoming30, upcoming30 > 0 ? 'warning' : 'secondary')}
          ${kpi('✅ ต่อแล้ว', policies.filter(p=>p.status==='renewed').length, 'success')}
          ${kpi('💰 เบี้ยรวม (ต่อแล้ว)', formatCurrency(totalPremium), 'primary')}
        </div>

        ${(() => { const n = insCallQueue(policies, today).length; return n >= 2 ? `<button type="button" class="btn btn-primary" id="ins-callq" style="width:100%;margin-bottom:10px;padding:12px">📞 โทรตามต่อประกันทีละคน · ${n} คน</button>` : '' })()}
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(RENEWAL_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(p => {
            const st = RENEWAL_STATUS[p.status]
            const it = INS_TYPE[p.type]
            const days = daysUntilExpiry(p)
            const isExpired = days < 0
            return `<div class="card" style="padding:12px 14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
                <div style="flex:1 1 200px;min-width:0">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
                    <span style="font-weight:700;font-size:0.9rem">${escHtml(p.customerName)}</span>
                    <span class="badge badge-${it?.color ?? 'secondary'}">${it?.label ?? '-'}</span>
                    <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
                  </div>
                  <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">${escHtml([p.vehicleModel, p.vehiclePlate, p.insurer].filter(Boolean).join(' · '))}</div>
                  ${p.phone ? `<div style="font-size:0.78rem;margin-bottom:4px">${callLink(p.phone, p.customerName)}${p.insCallAt ? ` <span style="color:var(--text-muted)">· 📞 โทรแล้ว ${Number(p.insCallCount) || 1} ครั้ง ล่าสุด ${formatDate(p.insCallAt)}${p.insCallNote ? ' — ' + escHtml(p.insCallNote) : ''}</span>` : ''}</div>` : ''}
                  <div style="display:flex;gap:4px 16px;font-size:0.78rem;flex-wrap:wrap">
                    <span>📋 ${escHtml(p.policyNo)}</span>
                    <span>💰 เบี้ย <strong>${formatCurrency(p.premium)}</strong>/ปี</span>
                    <span style="color:${isExpired?'var(--danger)':days<=30?'var(--warning)':'inherit'}">
                      📅 หมดอายุ ${formatDate(p.expiryDate)}
                      ${isExpired ? `(เกิน ${Math.abs(days)} วัน!)` : days <= 30 ? `(อีก ${days} วัน)` : ''}
                    </span>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;gap:4px;flex:none">
                  <button class="btn btn-xs btn-secondary open-ins-btn" data-id="${p.id}">ดู</button>
                  ${editBtn(p.id)}
                  ${p.phone && (p.status === 'upcoming' || p.status === 'expired') ? `<button class="btn btn-xs btn-primary notice-ins-btn" data-id="${p.id}" title="${p.renewNoticeAt ? 'แจ้งล่าสุด ' + __escA(formatDate(p.renewNoticeAt)) : ''}">💬 แจ้งลูกค้า${p.renewNoticeAt ? ' ✓' : ''}</button>` : ''}
                  ${p.status !== 'renewed' && p.status !== 'cancelled' ? `<button class="btn btn-xs btn-success renew-ins-btn" data-id="${p.id}">✓ ต่อแล้ว</button>` : ''}
                </div>
              </div>
            </div>`
          }).join('')}
          ${!list.length ? `<div class="empty-state"><div class="empty-state-icon">🛡</div><div class="empty-title">ไม่พบกรมธรรม์</div></div>` : ''}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('add-ins-btn')?.addEventListener('click', openAddForm)
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(policies.map(p => ({ ID: p.id, ลูกค้า: p.customerName, รถ: p.vehicleModel, ทะเบียน: p.vehiclePlate, บริษัท: p.insurer, ประเภท: INS_TYPE[p.type]?.label, เบี้ย: p.premium, หมดอายุ: p.expiryDate, สถานะ: RENEWAL_STATUS[p.status]?.label })), 'insurance_renewals')
      showToast('📥 Export แล้ว!', 'success')
    })
    bindEdit(container, POLICY_FORM, policies, loadData)
    container.querySelectorAll('.open-ins-btn').forEach(b => b.addEventListener('click', () => {
      const p = policies.find(x => x.id === b.dataset.id); if (p) openDetail(p)
    }))
    // (v1.0.1380) แจ้งลูกค้าว่าประกันใกล้หมด/หมดแล้ว — พนักงานกดเอง · ผูก LINE = LINE · ไม่ผูก = SMS · ลูกค้าที่ปฏิเสธข่าวสารไม่ส่ง
    container.querySelectorAll('.notice-ins-btn').forEach(b => b.addEventListener('click', async () => {
      const p = policies.find(x => x.id === b.dataset.id)
      if (!p?.phone) return
      b.disabled = true
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      if (prefs?.optedOut?.has(phoneKey(p.phone))) { b.disabled = false; showToast('ลูกค้ารายนี้ปฏิเสธรับข่าวสาร — โทรแจ้งเองแทน', 'warning'); return }
      const via = lineUidFor(p.phone, prefs) ? 'LINE' : 'SMS'
      const text = renewalNoticeText(p, today)
      const ok = await confirmDialog({ title: '💬 แจ้งลูกค้าต่อประกัน', message: `ส่งทาง ${via} ถึง ${p.customerName || p.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { b.disabled = false; return }
      try {
        const used = await sendToCustomer(p.phone, text, prefs)
        const patch = { renewNoticeAt: new Date().toISOString(), renewNoticeVia: used }
        await updateInsurance(p, patch).catch(() => {})
        Object.assign(p, patch)
        b.textContent = '💬 แจ้งลูกค้า ✓'
        showToast(`✅ แจ้ง ${p.customerName || 'ลูกค้า'} ทาง ${used} แล้ว`, 'success')
      } catch (err) { showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
      finally { b.disabled = false }
    }))
    // (v1.0.2232) 📞 โทรตามต่อประกันทีละคน — วางสายกลับมา เลือกผล แล้วขึ้นคนถัดไป
    async function logInsCall(p, note) {
      const patch = { insCallAt: new Date().toISOString(), insCallCount: (Number(p.insCallCount) || 0) + 1, insCallNote: note }
      await updateInsurance(p, patch)
      Object.assign(p, patch)
    }
    function openInsResult(p, advance) {
      const { el, close } = openModal({
        title: '📞 ผลโทร: ' + escHtml(p.customerName || 'ลูกค้า'), size: 'sm',
        body: `<div style="display:grid;gap:8px">
          <button type="button" class="btn btn-success" data-k="renew" style="padding:12px">✅ ลูกค้าต่อประกัน → บันทึก</button>
          <button type="button" class="btn btn-secondary" data-k="quote" style="padding:12px">📄 ขอใบเสนอเบี้ยก่อน</button>
          <button type="button" class="btn btn-secondary" data-k="think" style="padding:12px">🤔 ขอคิดดูก่อน</button>
          <button type="button" class="btn btn-secondary" data-k="other" style="padding:12px">🙅 ทำที่อื่น/ไม่ต่อ</button>
          <button type="button" class="btn btn-secondary" data-k="na" style="padding:12px">📵 ไม่รับสาย</button>
        </div>`,
        footer: '<button class="btn btn-secondary" id="insr-x">ยังไม่บันทึก</button>',
      })
      el.querySelector('#insr-x')?.addEventListener('click', close)
      const NOTE = { quote: 'ขอใบเสนอเบี้ยก่อน', think: 'ขอคิดดูก่อน', other: 'ไม่สนใจ ทำที่อื่น/ไม่ต่อ', na: 'ไม่รับสาย' }
      el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', async () => {
        const k = b.dataset.k
        close()
        if (k === 'renew') return openRenewModal(p, advance)
        try { await logInsCall(p, NOTE[k]) } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
        advance(NOTE[k])
        renderPage()
      }))
    }
    document.getElementById('ins-callq')?.addEventListener('click', () => {
      openCallQueue(insCallQueue(policies, today), {
        onCall: (e, advance) => { const p = policies.find(x => x.id === e.c.id); if (p) armAfterCall(() => openInsResult(p, advance)) },
      })
    })
    // (v1.0.2233) /insurance/renewal?callq=1 (จาก LAMI) → เปิดคิวโทรให้เลยครั้งเดียว
    if (new URLSearchParams(globalThis.location?.search || '').get('callq') === '1' && document.getElementById('ins-callq')) {
      globalThis.history?.replaceState(globalThis.history.state, '', globalThis.location.pathname)
      setTimeout(() => document.getElementById('ins-callq')?.click(), 50)
    }
    container.querySelectorAll('.renew-ins-btn').forEach(b => b.addEventListener('click', () => {
      const p = policies.find(x => x.id === b.dataset.id)
      if (p) openRenewModal(p)
    }))
  }

  function openDetail(p) {
    const st = RENEWAL_STATUS[p.status]
    const it = INS_TYPE[p.type]
    const days = daysUntilExpiry(p)
    openModal({
      title: '🛡 ' + escHtml(p.id) + ' — ' + escHtml(p.customerName),
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">รถ</div>
            ${row('รุ่น', escHtml(p.vehicleModel))}${row('ทะเบียน', escHtml(p.vehiclePlate))}${row('ปี', p.vehicleYear)}
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">กรมธรรม์</div>
            ${row('บริษัท', escHtml(p.insurer))}${row('เลขที่', escHtml(p.policyNo))}${row('ประเภท', `<span class="badge badge-${it?.color ?? 'secondary'}">${it?.label ?? '-'}</span>`)}
          </div>
        </div>
        <div style="margin-top:14px">
          ${row('เบี้ยประกัน', `<strong>${formatCurrency(p.premium)}/ปี</strong>`)}
          ${row('ทุนประกัน', formatCurrency(p.coverAmount))}
          ${row('เริ่ม', formatDate(p.startDate))}
          ${row('หมดอายุ', `<span style="color:${days<0?'var(--danger)':days<=30?'var(--warning)':'inherit'}">${formatDate(p.expiryDate)} ${days<0?'(หมดอายุ '+Math.abs(days)+' วันที่แล้ว)':days<=30?'(อีก '+days+' วัน)':''}</span>`)}
          ${row('สถานะ', `<span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>`)}
        </div>
        ${p.notes ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem">📌 ${escHtml(p.notes)}</div>` : ''}
      `,
      footer: p.status !== 'renewed' && p.status !== 'cancelled' ? `<button class="btn btn-success renew-modal-btn">✓ บันทึกการต่อประกัน</button>` : ''
    })
    setTimeout(() => {
      document.querySelector('.modal .renew-modal-btn')?.addEventListener('click', () => {
        Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
        openRenewModal(p)
      })
    }, 50)
  }

  function openRenewModal(p, onDone) {
    openModal({
      title: '✓ ต่อประกัน — ' + escHtml(p.customerName),
      size: 'md',
      body: `
        <div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.83rem">
          <strong>${escHtml(p.vehicleModel)} ${escHtml(p.vehiclePlate)}</strong>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">บริษัทประกัน</label>
            <select class="input" id="rn-insurer">${keepOpt(p.insurer, INSURERS, p)}${INSURERS.map(i => `<option ${i===p.insurer?'selected':''}>${i}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ประเภทประกัน</label>
            <select class="input" id="rn-type">${keepOpt(p.type, Object.keys(INS_TYPE))}${Object.entries(INS_TYPE).map(([k,v]) => `<option value="${__escA(k)}" ${p.type===k?'selected':''}>${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เบี้ยประกัน (บาท)</label><input type="number" class="input" id="rn-premium" value="${__escA(p.premium)}"></div>
          <div class="input-group"><label class="input-label">วันเริ่มกรมธรรม์ใหม่ (ต่อจากวันหมดอายุเดิม)</label><input type="date" class="input" id="rn-start" value="${__escA(/^\d{4}-\d{2}-\d{2}/.test(p.expiryDate || '') && String(p.expiryDate).slice(0, 10) > today ? String(p.expiryDate).slice(0, 10) : today)}"></div>
        </div>
      `,
      confirmText: '✅ บันทึกการต่อประกัน',
      async onConfirm() {
        const newStart = document.getElementById('rn-start')?.value || today
        const expiry = new Date(newStart); expiry.setFullYear(expiry.getFullYear() + 1)
        const patch = {
          status: 'renewed',
          insurer: document.getElementById('rn-insurer')?.value || p.insurer,
          type: document.getElementById('rn-type')?.value || p.type,
          premium: +document.getElementById('rn-premium')?.value || p.premium,
          startDate: newStart,
          expiryDate: expiry.toISOString().slice(0, 10),
          lastRenewedDate: today,
        }
        try {
          await updateInsurance(p, patch)
          showToast(`✅ ต่อประกัน ${p.customerName} เรียบร้อย!`, 'success')
          try { onDone?.(`ต่อประกันแล้ว ${patch.insurer || ''}`.trim()) } catch {}
          await loadData()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  function openAddForm() {
    openModal({
      title: '+ เพิ่มกรมธรรม์ประกัน',
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="inf-name" placeholder="ชื่อลูกค้า"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="inf-phone" placeholder="08x-xxx-xxxx"></div>
          <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="inf-model" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">ทะเบียนรถ</label><input class="input" id="inf-plate" placeholder="กก 1234"></div>
          <div class="input-group"><label class="input-label">บริษัทประกัน</label>
            <select class="input" id="inf-insurer">${INSURERS.map(i => `<option>${i}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="inf-type">${Object.entries(INS_TYPE).map(([k,v]) => `<option value="${__escA(k)}">${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เลขกรมธรรม์</label><input class="input" id="inf-policy" placeholder="ABC-2025-XXXXXX"></div>
          <div class="input-group"><label class="input-label">เบี้ยประกัน (บาท)</label><input type="number" class="input" id="inf-premium" placeholder="25000"></div>
          <div class="input-group"><label class="input-label">วันเริ่ม</label><input type="date" class="input" id="inf-start" value="${__escA(today)}"></div>
          <div class="input-group"><label class="input-label">เซลส์</label><input class="input" id="inf-sales" placeholder="ชื่อเซลส์"></div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('inf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const start = document.getElementById('inf-start')?.value || today
        const expiry = new Date(start); expiry.setFullYear(expiry.getFullYear() + 1)
        try {
          await createDoc('insurance_renewals', {
            customerId: '', customerName: name, phone: document.getElementById('inf-phone')?.value||'',
            vehiclePlate: document.getElementById('inf-plate')?.value||'',
            vehicleModel: document.getElementById('inf-model')?.value||'', vehicleYear: '',
            insurer: document.getElementById('inf-insurer')?.value||'',
            policyNo: document.getElementById('inf-policy')?.value||'',
            type: document.getElementById('inf-type')?.value||'class1',
            premium: +document.getElementById('inf-premium')?.value||0,
            coverAmount: 0, expiryDate: expiry.toISOString().slice(0,10),
            startDate: start, status: 'renewed', lastRenewedDate: start,
            salesperson: document.getElementById('inf-sales')?.value||'', notes: '',
          })
          showToast('✅ เพิ่มกรมธรรม์แล้ว!', 'success')
          await loadData()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
