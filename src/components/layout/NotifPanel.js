import { listDocs, updateDocData, seedDemoData } from '../../core/db.js'
import { timeAgo } from '../../utils/format.js'
import { setState } from '../../core/store.js'
import { notifFilters, mineOrGeneral } from '../../utils/notifScope.js'
import { navigate } from '../../core/router.js'
import { t } from '../../i18n/index.js'
import { escHtml } from '../../utils/escape.js'
import { ackBookingId, ackFromNotice, apprRefFor, decideFromNotice } from '../../utils/handoffNotice.js'
export { ackBookingId }

const NOTIF_ICONS = { lead: '🧲', reminder: '⏰', system: '⚙️', finance: '💰', service: '🔧', warning: '⚠️', handoff: '📣', approval: '💰', announce: '📢' }

export async function openNotifPanel(anchorEl) {
  const existing = document.getElementById('notif-panel')
  if (existing) { existing.remove(); return }

  seedDemoData()
  const nf = notifFilters()
  const notifs = nf ? mineOrGeneral(await listDocs('notifications', nf, 'createdAt', 'desc', nf.length ? 20 : 60).catch(() => [])).slice(0, 20) : []
  const unread = notifs.filter(n => !n.read)
  setState('unreadCount', unread.length)

  const panel = document.createElement('div')
  panel.id = 'notif-panel'
  panel.style.cssText = `
    position:fixed; top:60px; right:12px; z-index:500;
    width:340px; max-width:calc(100vw - 24px); max-height:480px;
    background:var(--surface); border:1px solid var(--border);
    border-radius:var(--radius-xl); overflow:hidden;
    box-shadow:0 8px 40px rgba(0,0,0,0.5);
    animation:slideDown 150ms ease;
    display:flex; flex-direction:column;
  `
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border);flex-shrink:0">
      <div style="font-weight:700;font-size:0.95rem">🔔 ${t('notifications')}</div>
      <div style="display:flex;gap:8px;align-items:center">
        ${unread.length ? `<span class="badge badge-danger">${unread.length} ${t('newBadge')}</span>` : ''}
        ${unread.length ? `<button class="btn btn-ghost btn-sm" id="mark-all-read" style="font-size:0.75rem">${t('markAllRead')}</button>` : ''}
      </div>
    </div>
    <div style="overflow-y:auto;flex:1">
      ${notifs.length ? notifs.map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}" data-id="${n.id}"
          style="display:flex;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border);cursor:pointer;transition:background 150ms;
                 ${!n.read ? 'background:var(--primary-dim)' : ''}">
          <div style="font-size:1.3rem;flex-shrink:0">${NOTIF_ICONS[n.type] || '🔔'}</div>
          <div style="flex:1;min-width:0">
            <div style="font-size:0.85rem;font-weight:${n.read?'400':'600'};color:var(--text)">${escHtml(n.title)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;white-space:pre-line;overflow-wrap:anywhere">${escHtml(n.body)}</div>
            ${ackBookingId(n) ? `<button class="btn btn-secondary btn-xs notif-ack" data-bid="${escHtml(ackBookingId(n))}" style="margin-top:6px">✋ รับเรื่อง</button>` : ''}
            ${apprRefFor(n) ? `<span class="notif-appr-wrap" style="display:inline-flex;gap:6px;margin-top:6px"><button class="btn btn-success btn-xs notif-appr" data-ref="${escHtml(n.apprRef)}" data-ok="1">✅ อนุมัติ</button><button class="btn btn-ghost btn-xs notif-appr" data-ref="${escHtml(n.apprRef)}" data-ok="0" style="color:var(--danger)">❌ ไม่อนุมัติ</button></span>` : ''}
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">${timeAgo(n.createdAt)}</div>
          </div>
          ${!n.read ? '<div style="width:8px;height:8px;border-radius:50%;background:var(--primary);flex-shrink:0;margin-top:4px"></div>' : ''}
        </div>
      `).join('') : `
        <div class="empty-state" style="padding:32px">
          <div class="empty-icon">🔔</div>
          <div class="empty-title">${t('noNotifications')}</div>
        </div>
      `}
    </div>
  `

  document.body.appendChild(panel)

  // Mark all read
  panel.querySelector('#mark-all-read')?.addEventListener('click', async () => {
    await Promise.all(unread.map(n => updateDocData('notifications', n.id, { read: true })))
    panel.querySelectorAll('.unread').forEach(el => {
      el.style.background = ''
      el.classList.remove('unread')
      el.querySelector('[style*="border-radius:50%"]')?.remove()
    })
    panel.querySelector('.badge-danger')?.remove()
    setState('unreadCount', 0)
  })

  // เดิมคลิกรายการแจ้งเตือน panel.remove() ตรงๆ ไม่เคย removeEventListener('click', handler) เลย ทำให้
  // listener บน document ค้างอยู่จนกว่าจะมีคนคลิกที่อื่นอีกครั้ง แก้ให้มีจุดปิดเดียวที่เคลียร์ทั้งคู่เสมอ
  function closePanel() { panel.remove(); document.removeEventListener('click', onDocClick) }
  function onDocClick(e) { if (!panel.contains(e.target) && e.target.id !== 'notif-btn') closePanel() }

  // Mark single read on click
  panel.querySelectorAll('.notif-item').forEach(item => {
    item.addEventListener('mouseenter', () => { item.style.background = 'var(--surface-2)' })
    item.addEventListener('mouseleave', () => { item.style.background = item.classList.contains('unread') ? 'var(--primary-dim)' : '' })
    item.addEventListener('click', async () => {
      if (item.classList.contains('unread')) {
        await updateDocData('notifications', item.dataset.id, { read: true })
        item.style.background = ''
        item.classList.remove('unread')
        item.querySelector('[style*="border-radius:50%"]')?.remove()
        setState('unreadCount', Math.max(0, panel.querySelectorAll('.unread').length))
      }
      closePanel()
      const n = notifs.find(x => x.id === item.dataset.id)
      if (n?.link) navigate(n.link)
    })
  })

  // (v1.0.1746) ✋ รับเรื่องจากกระดิ่ง — อ่านใบจองล่าสุดก่อน (รับไปแล้ว = บอก)
  panel.querySelectorAll('.notif-ack').forEach(btn => btn.addEventListener('click', async e => {
    e.stopPropagation()
    btn.disabled = true
    try { const t = await ackFromNotice(btn.dataset.bid); if (t) btn.textContent = t; else btn.disabled = false } catch { btn.disabled = false }
  }))


  // (v1.0.1813) ✅/❌ จากแจ้งเตือนคำขอ
  panel.querySelectorAll('.notif-appr').forEach(btn => btn.addEventListener('click', async e => {
    e.stopPropagation()
    const wrap = btn.closest('.notif-appr-wrap'); wrap?.querySelectorAll('button').forEach(b => { b.disabled = true })
    const [col, id] = String(btn.dataset.ref).split('/')
    let t = ''; try { t = await decideFromNotice(col, id, btn.dataset.ok === '1') } catch { t = '' }
    if (t && wrap) wrap.innerHTML = `<span style="font-size:0.78rem;font-weight:600">${t}</span>`
    else wrap?.querySelectorAll('button').forEach(b => { b.disabled = false })
  }))
  // Close on outside click
  setTimeout(() => { document.addEventListener('click', onDocClick) }, 100)
}
