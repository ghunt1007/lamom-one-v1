/**
 * (v1.0.3410) ทีมขายออนไลน์ — ลีดจากเพจ/LINE/TikTok/IG/เว็บ/Google
 * Route: /crm/online-team
 * ลีดที่ยังไม่มีคนดูแล → แจกวนคิวให้ทีมออนไลน์ (คนที่งานค้างน้อยสุดก่อน) · ใครยังไม่โทรครั้งแรก · ผลงานรายคนเดือนนี้
 */
import { monthBangkok, dmy, hm } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, readDoc, setDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { navigate } from '../../core/router.js'
import { staffChoices, assignCustomer } from '../../utils/leadAssign.js'
import { getSalesChannel, setSalesChannel } from '../../data/masterData.js'
import { sourceName } from '../../utils/sourcePerformance.js'
import { withBookings } from '../../utils/freelance.js'
import { unassignedOnline, planDistribute, waitingFirstContact, waitText, memberStats, bySource, onlineSummary, normName, chatWaiting } from '../../utils/onlineTeam.js'

const MANAGER_ROLES = ['manager', 'owner', 'admin']
const custName = c => `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.lineDisplayName || 'ลูกค้า'

export default async function OnlineTeamPage(container) {
  const myGen = container.__routerGen
  const role = getState('role') || (getState('user') || {}).role || 'staff'
  const isMgr = MANAGER_ROLES.includes(role)
  const month = monthBangkok()
  let customers = [], staff = [], followups = [], appts = null, threads = null, loading = true, custOk = true, autoOn = null, moveOn = false // null = อ่านค่าไม่ได้
  const isOwner = ['owner', 'admin'].includes(role)

  const isOnline = s => getSalesChannel(s.name) === 'online' || (s.nickname && getSalesChannel(s.nickname) === 'online')
  const team = () => staff.filter(isOnline).map(s => s.name)

  async function loadData() {
    loading = true
    const [c, s, f, a, ap, th, bk] = await Promise.allSettled([
      listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000),
      listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000),
      listLive('followups', [...companyScopeFilters(), ['status', '==', 'pending']], 'dueDate', 'asc', 2000),
      readDoc('system_integrations', 'inbox_auto'),
      listLive('appointments', companyScopeFilters(), 'date', 'desc', 2000),
      listLive('social_threads', [], 'lastAt', 'desc', 300),
      listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000),
    ])
    threads = th.status === 'fulfilled' ? th.value : null
    appts = ap.status === 'fulfilled' ? ap.value : null
    autoOn = a.status === 'fulfilled' ? a.value?.onlineAssign === true : null
    moveOn = a.status === 'fulfilled' && a.value?.onlineReassign === true
    custOk = c.status === 'fulfilled'
    // (v1.0.3424) ใบจองจริงยืนยันว่าจอง/ส่งมอบแล้ว (ใบจองจาก Sheet มักไม่ได้ผูกแฟ้มลูกค้า)
    customers = custOk ? withBookings(c.value, bk.status === 'fulfilled' ? bk.value : [], { all: true }) : []
    staff = s.status === 'fulfilled' ? staffChoices(s.value) : []
    followups = f.status === 'fulfilled' ? f.value : []
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'; return }
    const names = team(), now = Date.now()
    const sum = onlineSummary(customers, names, month, now)
    const free = unassignedOnline(customers)
    const wait = waitingFirstContact(customers, names, now)
    const stats = memberStats(names, customers, month, now, { appts })
    const src = bySource(customers, month)
    const chat = threads ? chatWaiting(threads, now) : null
    const fastAll = stats.reduce((s, r) => s + r.fast, 0), leadsTeam = stats.reduce((s, r) => s + r.leads, 0)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">💻 ทีมขายออนไลน์</div>
            <div class="page-subtitle">ลีดจากเพจ LINE TikTok IG เว็บ และ Google ใครดูแล ติดต่อเร็วแค่ไหน ปิดได้กี่คัน</div></div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="ot-team">👥 สมาชิกทีม (${names.length})</button>
            ${free.length && names.length ? `<button class="btn btn-primary" id="ot-auto">⚡ แจกวนคิว ${free.length} ราย</button>` : ''}
          </div>
        </div></section>
        ${!custOk ? '<div class="alert alert-warning" style="margin-bottom:12px">อ่านข้อมูลลูกค้าไม่ได้ในสิทธิ์นี้</div>' : ''}
        ${!names.length ? `<div class="alert alert-warning" style="margin-bottom:12px">ยังไม่ได้เลือกว่าใครอยู่ทีมออนไลน์ กด "👥 สมาชิกทีม" แล้วติ๊กชื่อ${isMgr ? '' : ' (ผู้จัดการเป็นคนตั้ง)'}</div>` : ''}
        <div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <div style="flex:1 1 240px"><b>⚡ แจกลีดใหม่ให้ทีมออนไลน์อัตโนมัติ: ${autoOn === true ? '<span style="color:var(--success)">เปิดอยู่</span>' : autoOn === false ? '<span style="color:var(--text-muted)">ปิดอยู่</span>' : '-'}</b>
            <div style="font-size:0.75rem;color:var(--text-muted)">ลีดใหม่จากฟอร์ม เพจ IG TikTok LINE ที่ยังไม่มีเจ้าของ ส่งให้สมาชิกทีมคนถัดไปทันที พร้อมแจ้งเตือน${isOwner ? '' : ' (เจ้าของโปรแกรมเป็นคนเปิด/ปิด)'}</div></div>
          ${isOwner && autoOn !== null ? `<button class="btn btn-sm ${autoOn ? 'btn-secondary' : 'btn-primary'}" id="ot-switch" ${!names.length && !autoOn ? 'disabled title="เลือกสมาชิกทีมก่อน"' : ''}>${autoOn ? 'ปิด' : 'เปิด'}</button>` : ''}
          ${autoOn ? `<div style="flex:1 1 100%;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:8px">
            <div style="flex:1 1 240px"><b>🔁 ไม่ติดต่อใน 30 นาที ส่งต่อคนถัดไป: ${moveOn ? '<span style="color:var(--success)">เปิดอยู่</span>' : '<span style="color:var(--text-muted)">ปิดอยู่</span>'}</b>
              <div style="font-size:0.75rem;color:var(--text-muted)">เฉพาะลีดที่ระบบแจกให้ ถ้าคนแรกยังไม่ได้โทรหรือบันทึกการติดต่อใน 30 นาที (เวลาทำงาน) ส่งต่อให้คนถัดไปครั้งเดียว แจ้งทั้งสองคน</div></div>
            ${isOwner ? `<button class="btn btn-sm ${moveOn ? 'btn-secondary' : 'btn-primary'}" id="ot-move" ${names.length < 2 && !moveOn ? 'disabled title="ต้องมีสมาชิกทีมอย่างน้อย 2 คน"' : ''}>${moveOn ? 'ปิด' : 'เปิด'}</button>` : ''}
          </div>` : ''}
        </div>
        <div class="kpi-grid" style="margin-bottom:14px">
          ${kpi('🧲 ลีดออนไลน์เดือนนี้', sum.leads, 'primary')}
          ${kpi('📥 ยังไม่มีคนดูแล', free.length, free.length ? 'danger' : 'success')}
          ${kpi('⏰ รอโทรครั้งแรก', wait.length, wait.length ? 'warning' : 'success')}
          ${kpi('⚡ ติดต่อใน 1 ชม.', leadsTeam ? Math.round(fastAll / leadsTeam * 100) + '%' : '-', 'info')}
          ${kpi('📝 จอง / 🚗 ส่งมอบ', `${sum.booked} / ${sum.sold}`, 'success')}
        </div>

        ${chat ? `<div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <div style="flex:1 1 240px"><b>💬 แชตลูกค้ารอตอบ ${chat.total}</b>${chat.total ? ` <span style="font-size:0.78rem;color:var(--text-muted)">· ยังไม่มีคนดูแล ${chat.unowned} · รอนานสุด ${waitText(chat.oldest)}</span>` : ' <span style="font-size:0.78rem;color:var(--success)">✅ ตอบครบแล้ว</span>'}
            ${chat.total ? `<div style="font-size:0.75rem;color:var(--text-muted);overflow-wrap:anywhere">${chat.list.slice(0, 5).map(t => `${t.human ? '🙋 ' : ''}${escHtml(t.name)} (${waitText(t.mins)}${t.owner ? ' · ' + escHtml(t.owner) : ''})`).join(' · ')}</div>` : ''}</div>
          <a class="btn btn-sm btn-secondary" href="/marketing/channels" data-nav="/marketing/channels">💬 เปิดกล่องแชต</a></div>` : ''}
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-weight:800;margin-bottom:8px">📥 ลีดออนไลน์ยังไม่มีคนดูแล (${free.length})</div>
          ${free.length ? `<div style="display:flex;flex-direction:column;gap:6px">${free.slice(0, 50).map(c => leadRow(c, `<select class="input ot-to" data-id="${escHtml(c.id)}" aria-label="มอบให้" style="max-width:170px;font-size:0.8rem"><option value="">มอบให้…</option>${(names.length ? names : staff.map(s => s.name)).map(n => `<option>${escHtml(n)}</option>`).join('')}</select>`)).join('')}</div>`
            : '<div style="color:var(--success);font-size:0.85rem">✅ ทุกลีดมีคนดูแลแล้ว</div>'}
        </div>

        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-weight:800;margin-bottom:2px">⏰ มีคนดูแลแล้ว แต่ยังไม่ได้ติดต่อครั้งแรก (${wait.length})</div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">ลีดออนไลน์ยิ่งโทรเร็วยิ่งปิดง่าย กดเบอร์โทรแล้วบันทึกผล ระบบจะนับว่าติดต่อแล้ว</div>
          ${wait.length ? `<div style="display:flex;flex-direction:column;gap:6px">${wait.slice(0, 40).map(({ c, mins }) => leadRow(c, `<span class="badge badge-${mins > 60 ? 'danger' : 'warning'}">รอ ${waitText(mins)} · ${escHtml(c.assignedTo)}</span>`)).join('')}</div>`
            : '<div style="color:var(--success);font-size:0.85rem">✅ ติดต่อครบทุกราย</div>'}
        </div>

        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-weight:800;margin-bottom:8px">📊 ผลงานรายคน (ลีดออนไลน์ที่เข้าเดือนนี้)</div>
          ${stats.length ? `<div class="table-wrap" style="overflow-x:auto"><table class="table" style="width:100%;font-size:0.8rem;min-width:560px"><thead><tr><th>ชื่อ</th><th style="text-align:right">ลีด</th><th style="text-align:right">ติดต่อใน 1 ชม.</th><th style="text-align:right">เฉลี่ยถึงโทรแรก</th><th style="text-align:right">ยังไม่ติดต่อ</th>${chat ? '<th style="text-align:right">แชตรอตอบ</th>' : ''}${appts ? '<th style="text-align:right">นัดโชว์รูม</th><th style="text-align:right">มาจริง</th>' : ''}<th style="text-align:right">จอง</th><th style="text-align:right">ส่งมอบ</th><th style="text-align:right">จอง/ลีด</th></tr></thead><tbody>
            ${stats.map(r => `<tr><td>${escHtml(r.name)}</td><td style="text-align:right">${r.leads}</td><td style="text-align:right">${r.leads ? `${r.fast} (${r.fastRate}%)` : '-'}</td><td style="text-align:right">${r.avgMins == null ? '-' : waitText(r.avgMins)}</td><td style="text-align:right;${r.none ? 'color:var(--danger);font-weight:700' : ''}">${r.none}</td>${chat ? `<td style="text-align:right;${chat.countOf(r.name) ? 'color:var(--warning);font-weight:700' : ''}">${chat.countOf(r.name)}</td>` : ''}${appts ? `<td style="text-align:right">${r.appt}</td><td style="text-align:right">${r.came}</td>` : ''}<td style="text-align:right">${r.booked}</td><td style="text-align:right">${r.sold}</td><td style="text-align:right">${r.leads ? r.closeRate + '%' : '-'}</td></tr>`).join('')}
          </tbody></table></div>` : '<div style="color:var(--text-muted);font-size:0.85rem">เลือกสมาชิกทีมก่อน</div>'}
        </div>

        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-weight:800;margin-bottom:8px">📣 แยกตามช่องทาง (เดือนนี้)</div>
          ${src.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr));gap:8px">${src.map(s => `<div style="border:1px solid var(--border);border-radius:10px;padding:10px"><div style="font-weight:700">${escHtml(s.name)}</div><div style="font-size:0.78rem;color:var(--text-muted)">ลีด ${s.leads} · จอง ${s.booked} · ส่งมอบ ${s.sold}${s.leads ? ` · ${Math.round(s.booked / s.leads * 100)}%` : ''}</div></div>`).join('')}</div>` : '<div style="color:var(--text-muted);font-size:0.85rem">เดือนนี้ยังไม่มีลีดออนไลน์</div>'}
          <div style="margin-top:10px;font-size:0.78rem"><a href="/analytics/sales-channel" data-nav="/analytics/sales-channel">⚖️ เทียบทีมหน้าร้าน vs ออนไลน์ (ยอดขาย)</a> · <a href="/marketing/channels" data-nav="/marketing/channels">🔗 บัญชีโซเชียล</a></div>
        </div>
      </div>`

    container.querySelectorAll('[data-nav]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); navigate(a.dataset.nav) }))
    container.querySelectorAll('.ot-open').forEach(b => b.addEventListener('click', () => navigate('/crm/customers?id=' + encodeURIComponent(b.dataset.id))))
    container.querySelector('#ot-team')?.addEventListener('click', editTeam)
    container.querySelector('#ot-switch')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      try { await setDocData('system_integrations', 'inbox_auto', { onlineAssign: !autoOn }); autoOn = !autoOn; showToast(autoOn ? '✅ เปิดแจกอัตโนมัติแล้ว ลีดใหม่จะเริ่มแจกภายใน 1 นาที' : 'ปิดแจกอัตโนมัติแล้ว', 'success'); render() }
      catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ (เฉพาะเจ้าของโปรแกรม)', 'error') }
    })
    container.querySelector('#ot-move')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      try { await setDocData('system_integrations', 'inbox_auto', { onlineReassign: !moveOn }); moveOn = !moveOn; showToast(moveOn ? '✅ เปิดส่งต่อแล้ว' : 'ปิดส่งต่อแล้ว', 'success'); render() }
      catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ (เฉพาะเจ้าของโปรแกรม)', 'error') }
    })
    container.querySelector('#ot-auto')?.addEventListener('click', () => autoAssign(free, names))
    container.querySelectorAll('.ot-to').forEach(sel => sel.addEventListener('change', async () => {
      const c = customers.find(x => x.id === sel.dataset.id), to = sel.value
      if (!c || !to) return
      sel.disabled = true
      try { await give(c, to); showToast(`✅ มอบ ${custName(c)} ให้ ${to} แล้ว`, 'success'); render() } catch { sel.disabled = false; showToast('มอบไม่สำเร็จ', 'error') }
    }))
  }

  function leadRow(c, right) {
    const when = c.createdAt ? `${dmy(c.createdAt)} ${hm(c.createdAt)}` : ''
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;border:1px solid var(--border);border-radius:10px;flex-wrap:wrap">
      <div style="min-width:0;flex:1 1 200px"><button class="btn btn-ghost ot-open" data-id="${escHtml(c.id)}" style="padding:0;font-weight:700;text-align:left;overflow-wrap:anywhere">${escHtml(custName(c))}</button>
        <div style="font-size:0.74rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(sourceName(c.source || c.utmSource, 'ออนไลน์'))}${c.sourceAccountName ? ' · ' + escHtml(c.sourceAccountName) : ''}${c.interestedModel ? ' · ' + escHtml(c.interestedModel) : ''} · ${when}</div>
        ${c.phone ? `<div style="margin-top:2px">${callLink(c.phone, custName(c), { cid: c.id })}</div>` : ''}</div>
      <div style="flex-shrink:0">${right}</div></div>`
  }

  const give = async (c, to) => {
    const s = staff.find(x => normName(x.name) === normName(to))
    await assignCustomer(c, to, s?.companyId || null, followups)
  }

  async function autoAssign(free, names) {
    const plan = planDistribute(free, names, customers)
    if (!plan.length) return
    const per = {}
    plan.forEach(p => { per[p.to] = (per[p.to] || 0) + 1 })
    const ok = await confirmDialog({ title: '⚡ แจกวนคิวลีดออนไลน์', message: `แจก ${plan.length} ราย ให้คนที่งานค้างน้อยสุดก่อน: ${Object.entries(per).map(([n, k]) => `${escHtml(n)} ${k} ราย`).join(', ')} · ระบบสร้างนัดโทรวันที่ 1/3/7 ให้ด้วย`, confirmText: 'แจกเลย' })
    if (!ok) return
    let done = 0
    for (const p of plan) { try { await give(p.c, p.to); done++ } catch { /* ข้าม */ } }
    showToast(done === plan.length ? `✅ แจกแล้ว ${done} ราย` : `แจกได้ ${done}/${plan.length} ราย`, done === plan.length ? 'success' : 'warning')
    render()
  }

  function editTeam() {
    if (!staff.length) return showToast('อ่านรายชื่อพนักงานไม่ได้', 'error')
    const { el, close } = openModal({
      title: '👥 สมาชิกทีมขายออนไลน์', size: 'sm',
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">ติ๊กคนที่ดูแลลูกค้าจากช่องทางออนไลน์ (ไม่ติ๊ก = ทีมหน้าร้าน) ใช้ที่หน้านี้และหน้าเทียบทีมหน้าร้าน vs ออนไลน์</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto">${staff.map((s, i) => `<label style="display:flex;gap:8px;align-items:center;padding:6px;border:1px solid var(--border);border-radius:8px"><input type="checkbox" class="ot-m" data-i="${i}" ${isOnline(s) ? 'checked' : ''} ${isMgr ? '' : 'disabled'}><span>${escHtml(s.name)}${s.nickname ? ` <span style="color:var(--text-muted)">(${escHtml(s.nickname)})</span>` : ''}</span></label>`).join('')}</div>`,
      footer: isMgr ? '<button class="btn btn-secondary" id="ot-x">ยกเลิก</button><button class="btn btn-primary" id="ot-s">💾 บันทึก</button>' : '<button class="btn btn-secondary" id="ot-x">ปิด</button>',
    })
    el.querySelector('#ot-x').addEventListener('click', close)
    el.querySelector('#ot-s')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      try {
        for (const b of el.querySelectorAll('.ot-m')) {
          const s = staff[Number(b.dataset.i)], want = b.checked ? 'online' : 'showroom'
          if (isOnline(s) !== b.checked) { await setSalesChannel(s.name, want); if (s.nickname && getSalesChannel(s.nickname) !== want) await setSalesChannel(s.nickname, want) }
        }
        close(); showToast('✅ บันทึกสมาชิกทีมแล้ว', 'success'); render()
      } catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ (ต้องเป็นผู้จัดการ)', 'error') }
    })
  }

  render()
  await loadData()
}
