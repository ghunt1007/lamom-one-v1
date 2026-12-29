/**
 * Call Log — บันทึกสายโทรเข้า-ออก
 * Route: /comms/calls
 */
import { timeAgo, ymdBangkok, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { allCalls, followedElsewhere, needsFollow } from '../../utils/callRows.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { touchCustomerContact } from '../../utils/customerContact.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { buildManualFollowup } from '../../utils/customerFollowups.js'
import { callLink } from '../../utils/callLink.js'
import { openQuickLead } from '../../utils/quickLead.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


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

const CALL_FORM = {
  icon: '📞', editText: 'แก้บันทึกสาย', col: 'call_logs', nameOf: r => `สายของ ${r.caller}`,
  fields: [
    { key: 'caller', label: 'ชื่อผู้โทร', required: true },
    { key: 'phone', label: 'เบอร์โทร', type: 'tel' },
    { key: 'type', label: 'ประเภทสาย', type: 'select', required: true, options: Object.fromEntries(Object.entries(CALL_TYPES).map(([k, t]) => [k, t.label])) },
    { key: 'topic', label: 'เรื่อง', type: 'select', required: true, options: Object.fromEntries(Object.entries(CALL_TOPICS).map(([k, t]) => [k, t.label])) },
    { key: 'note', label: 'บันทึก', type: 'textarea' },
  ],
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
    const [own, logs, custs, ...linked] = await Promise.all([
      listDocs('call_logs', [], 'time', 'desc', 1000).catch(() => []),
      listDocs('comm_logs', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => []),
      listLive('followups', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      listLive('tasks', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
    ])
    customers = custs.filter(c => !c.deleted)
    calls = followedElsewhere(allCalls(own, logs, customers), linked.flat())
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  async function closeFollow(c) {
    if (c.followId) await updateDocData(c.followCol, c.followId, c.followCol === 'followups' ? { status: 'done', result: 'โทรแล้ว' } : { status: 'done' }).catch(() => {})
    if (c.customerId && c.type === 'missed') {
      await createDoc('comm_logs', { customerId: c.customerId, type: 'call', note: '📤 โทรกลับสายที่ไม่ได้รับ', createdBy: myName(), companyId: customers.find(x => x.id === c.customerId)?.companyId ?? myEffectiveCompanyId() }).catch(() => {})
      touchCustomerContact(c.customerId)
    }
  }
  // ลูกค้าในระบบ = นัดโทรวันนี้ของเซลส์ผู้ดูแล · ยังไม่มีในระบบ = งานวันนี้ของคนที่บันทึก
  async function openFollow({ picked, caller, phone, note, type, to }) {
    const mine = !to || to === myName()
    const title = type === 'missed' ? 'โทรกลับสายที่ไม่ได้รับ' : 'ตามต่อจากสายที่คุย', companyId = picked?.companyId ?? myEffectiveCompanyId() ?? null
    if (!mine) notifyTeam({ type: 'crm', title: `📞 ฝากคุณ${title}`, body: `${caller} ${phone}${note ? ` · ${note}` : ''}`, link: '/comms/calls', names: [to] }).catch(() => {})
    if (picked) return { followCol: 'followups', followId: await createDoc('followups', { ...buildManualFollowup(picked, { dueDate: todayBangkok(), purpose: title, note, me: myName() }), ...(to ? { salesperson: to } : {}), companyId }) }
    return { followCol: 'tasks', followId: await createDoc('tasks', { title: `📞 ${title} ${caller} ${phone}`.trim(), desc: note, priority: 'high', status: 'todo', dueDate: todayBangkok(), assignedTo: to || myName(), department: '', originDept: '', companyId }) }
  }

  const team = () => [...new Set([...customers.map(c => c.assignedTo), ...calls.map(c => c.staff)].map(x => String(x || '').trim()).filter(x => x && !x.includes('@')))].sort((a, b) => a.localeCompare(b, 'th'))

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = typeFilter === 'wait' ? calls.filter(needsFollow).reverse() : calls.filter(c => typeFilter === 'all' || c.type === typeFilter) // รอตาม = คนที่รอนานสุดก่อน
    const missed = calls.filter(c => c.type === 'missed' && !c.followed).length
    const needFollow = calls.filter(needsFollow).length
    const isToday = c => c.time && ymdBangkok(c.time) === todayBangkok()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">☎️ บันทึกการโทร</div>
            <div class="page-subtitle">สายเข้า สายออก และผลการโทรลูกค้าจากทุกหน้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-call-btn">+ บันทึกสาย</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:16px">
          ${kpi('☎️ สายวันนี้', calls.filter(isToday).length, 'primary')}
          ${kpi('📵 ยังไม่โทรกลับ', missed, missed > 0 ? 'danger' : 'success')}
          ${kpi('📞 รอตามต่อ', needFollow, needFollow > 0 ? 'warning' : 'success')}
          ${kpi('📤 โทรออกวันนี้', calls.filter(c => c.type === 'outbound' && isToday(c)).length, 'secondary')}
        </div>

        ${missed > 0 ? `
          <div style="padding:10px 14px;background:var(--danger)11;border:1px solid var(--danger)33;border-radius:var(--radius);margin-bottom:12px;font-size:0.78rem">
            📵 <strong>ยังไม่ได้โทรกลับ ${missed} สาย</strong>
          </div>
        ` : ''}

        <!-- Type filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          ${needFollow ? `<button class="btn btn-xs ${typeFilter==='wait'?'btn-danger':'btn-secondary'} tf-btn" data-t="wait">⏳ รอตาม ${needFollow}</button>` : ''}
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
                  <div style="font-size:0.7rem;color:var(--text-muted)">${tp?.icon ?? ''} ${tp?.label ?? '-'} ${c.duration ? '· ' + fmtDur(c.duration) : ''} ${c.staff ? '· 👤 ' + escHtml(c.staff) : ''}${c.assignedTo && !c.followed ? ' · ให้ ' + escHtml(c.assignedTo) + ' โทรกลับ' : ''}${c.tries && !c.followed ? ' · โทรแล้วไม่รับ ' + c.tries + ' ครั้ง' : ''} · ${timeAgo(c.time)}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px">
                  <span class="badge badge-${ct?.color ?? 'secondary'}" style="font-size:0.6rem">${ct?.label ?? '-'}</span>
                  ${c.followUp ? (c.followed
                    ? '<span class="badge badge-success" style="font-size:0.58rem">✅ ติดตามแล้ว</span>'
                    : '<span class="badge badge-warning" style="font-size:0.58rem">⏳ รอติดตาม</span>') : ''}
                </div>
              </div>
              ${c.note ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:6px">📝 ${escHtml(c.note)}</div>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${c.type === 'missed' && !c.followed ? `<button class="btn btn-xs btn-danger callback-btn" data-id="${c.id}">📞 โทรกลับแล้ว</button>` : ''}
                ${c.type !== 'missed' && c.followUp && !c.followed ? `<button class="btn btn-xs btn-success follow-btn" data-id="${c.id}">✅ ติดตามแล้ว</button>` : ''}
                ${!c._comm && needsFollow(c) ? `<button class="btn btn-xs btn-secondary try-btn" data-id="${c.id}">📵 ไม่รับ</button>` : ''}
                ${!c._comm && !c.customerId && c.phone ? `<button class="btn btn-xs btn-secondary lead-btn" data-id="${c.id}">➕ เพิ่มเป็นลูกค้า</button>` : ''}
                ${c._comm ? '' : editBtn(c.id)}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    bindEdit(container, CALL_FORM, calls, loadData)
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    container.querySelectorAll('.callback-btn').forEach(b => b.addEventListener('click', async () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('call_logs', c.id, { followed: true, calledBackAt: new Date().toISOString(), staff: myName() })
        await closeFollow(c)
        showToast('📞 บันทึกการโทรกลับ ' + c.phone, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    // โทรกลับแล้วเขาไม่รับ: นับครั้งไว้ แล้วเลื่อนนัดไปพรุ่งนี้ ยังไม่หลุดจากรายการรอตาม
    container.querySelectorAll('.try-btn').forEach(b => b.addEventListener('click', async () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('call_logs', c.id, { tries: (c.tries || 0) + 1, lastTryAt: new Date().toISOString() })
        if (c.followId) await updateDocData(c.followCol, c.followId, { dueDate: addDaysBangkok(1) }).catch(() => {})
        showToast('📵 จดแล้ว นัดโทรใหม่พรุ่งนี้', 'success')
        await loadData()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.lead-btn').forEach(b => b.addEventListener('click', () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (c) openQuickLead({ name: c.caller, contact: c.phone, source: 'phone', onSaved: async d => { await updateDocData('call_logs', c.id, { customerId: d.id }).catch(() => {}); await loadData() } })
    }))
    container.querySelectorAll('.follow-btn').forEach(b => b.addEventListener('click', async () => {
      const c = calls.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('call_logs', c.id, { followed: true })
        await closeFollow(c)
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
          <div class="input-group" id="cl-to-g" style="display:none"><label class="input-label">ให้ใครโทรกลับ</label><input class="input" id="cl-to" list="cl-team" autocomplete="off" placeholder="ไม่ใส่ = เซลส์ผู้ดูแล หรือคุณเอง"><datalist id="cl-team">${team().map(n => `<option value="${escHtml(n)}">`).join('')}</datalist></div>
        </div>`,
        async onConfirm() {
          const picked = customers.find(c => c.id === picker?.id)
          const caller = document.getElementById('cl-caller')?.value?.trim()
          if (!caller) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
          const val = id => document.getElementById(id)?.value?.trim() || ''
          const type = val('cl-type') || 'inbound', topic = val('cl-topic') || 'other', note = val('cl-note'), phone = val('cl-phone')
          const follow = type === 'missed' || !!document.getElementById('cl-follow')?.checked
          if (follow && !picked && !phone) { showToast('❗ ใส่เบอร์โทรไว้โทรกลับ', 'error'); return false }
          try {
            // ผูกกับลูกค้า = ลงประวัติการติดต่อของลูกค้าคนนั้นด้วย (นับเป็นการโทรของเซลส์)
            const talked = picked && type !== 'missed'
            const commLogId = talked ? await createDoc('comm_logs', { customerId: picked.id, type: 'call', note: `${type === 'inbound' ? '📥 ลูกค้าโทรเข้า' : '📤 โทรออก'}${note ? ' — ' + note : ''}`, createdBy: myName(), companyId: picked.companyId ?? myEffectiveCompanyId() }) : ''
            if (talked) touchCustomerContact(picked.id)
            if (!talked || follow) await createDoc('call_logs', { ...(picked ? { customerId: picked.id } : {}), ...(commLogId ? { commLogId } : {}), type, topic, caller, phone, duration: 0, staff: myName(), time: new Date().toISOString(), note, followUp: follow, followed: false, ...(follow ? await openFollow({ picked, caller, phone, note, type, to: val('cl-to') }) : {}), ...(follow && val('cl-to') ? { assignedTo: val('cl-to') } : {}) })
            showToast(follow ? '✅ บันทึกแล้ว ขึ้นในงานวันนี้ให้แล้ว' : '✅ บันทึกแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
      const showTo = () => { document.getElementById('cl-to-g').style.display = document.getElementById('cl-type').value === 'missed' || document.getElementById('cl-follow').checked ? '' : 'none' }
      for (const id of ['cl-type', 'cl-follow']) document.getElementById(id).addEventListener('change', showTo)
      const picker = attachCustomerPicker({ nameEl: document.getElementById('cl-caller'), phoneEl: document.getElementById('cl-phone'), box: document.getElementById('cl-sug'), load: () => customers })
    })
  }

  await loadData()
}

