/**
 * ความปลอดภัยระบบ
 * Route: /settings/security
 * (v1.0.3312) เดิมมีสวิตช์ "นโยบาย" ที่ไม่มีส่วนไหนของระบบทำตาม แล้วเอาจำนวนสวิตช์ที่เปิดมาเป็นคะแนนความปลอดภัย
 * และปุ่ม Logout แค่ลบรายการออกจากตาราง เครื่องนั้นยังใช้งานต่อได้
 * ตอนนี้ตรวจจากบัญชีจริง และปุ่มให้ออกทำให้เครื่องนั้นออกจากระบบทันที (accountGuard + core/auth.js)
 */
import { timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { leftButActive } from '../../utils/leftActive.js'
import { liveSessions, withKicked, dormantUsers, securityChecks } from '../../utils/accountGuard.js'

export default async function SecuritySettingsPage(container) {
  const myGen = container.__routerGen
  const amOwner = isProgramOwner()
  const mine = localStorage.getItem('lamom_session_id')
  let users = [], sessions = [], checks = [], alerts = [], whitelist = [], readFail = false

  async function loadData() {
    const safe = p => p.catch(() => null)
    // ประวัติเข้าระบบกับเหตุการณ์ อ่านได้เฉพาะเจ้าของโปรแกรม (firestore.rules)
    const [w, u, st, s, a] = await Promise.all([
      safe(listLive('ip_whitelist', [], 'createdAt', 'desc', 200)),
      safe(listLive('users', [], 'createdAt', 'desc', 500)),
      safe(listLive('staff', [], 'createdAt', 'desc', 500)),
      amOwner ? safe(listDocs('security_sessions', [], 'lastActive', 'desc', 1000)) : [],
      amOwner ? safe(listLive('security_alerts', [], 'createdAt', 'desc', 50)) : [],
    ])
    if (container.__routerGen !== myGen) return
    whitelist = w || []; users = u || []; alerts = a || []
    readFail = !u || !st || !s
    sessions = liveSessions(s || [])
    checks = u ? securityChecks({ users, left: st ? leftButActive(st, users) : null, dormant: amOwner && s?.length ? dormantUsers(users, s) : null }) : []
    renderPage()
  }

  async function kick(list) {
    const by = new Map()
    for (const s of list) by.set(s.uid, [...(by.get(s.uid) || []), ...s.ids])
    let ok = 0, fail = 0
    for (const [uid, ids] of by) {
      const u = users.find(x => (x.uid || x.id) === uid)
      try {
        if (u) await updateDocData('users', u.id, { kickedSessions: withKicked(u, ids) })
        await Promise.all(ids.map(id => softDelete('security_sessions', id)))
        ok++
      } catch { fail++ }
    }
    showToast(fail ? `ให้ออกแล้ว ${ok} คน · ไม่สำเร็จ ${fail} คน (สิทธิ์ไม่พอ)` : '🚪 ให้ออกจากระบบแล้ว', fail ? 'warning' : 'success')
    await loadData()
  }

  function renderPage() {
    const todo = checks.filter(c => c.bad).length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔐 ความปลอดภัย</div>
            <div class="page-subtitle">ตรวจจากบัญชีและการเข้าระบบจริง</div>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('ต้องจัดการ', checks.length ? todo + ' เรื่อง' : '—', todo ? 'danger' : 'success')}
          ${kpi('บัญชีที่เข้าได้', users.length ? users.filter(u => u.active !== false && u.role !== 'pending').length : '—', 'primary')}
          ${kpi('เครื่องที่เข้าอยู่', amOwner ? sessions.length : '—', 'primary')}
        </div>
        ${readFail ? '<div class="card" style="padding:10px 14px;margin-bottom:12px;border:1px solid var(--warning);font-size:.8rem">⚠️ อ่านข้อมูลบางส่วนไม่ได้ ผลตรวจจึงอาจไม่ครบ ลองเปิดหน้านี้ใหม่</div>' : ''}

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin-bottom:14px">
          <div class="card" style="padding:14px">
            <div style="font-size:0.85rem;font-weight:700;margin-bottom:6px">🛡 ผลตรวจบัญชี</div>
            ${checks.map(c => `<div style="display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--border)">
              <span>${c.bad ? '⚠️' : '✅'}</span>
              <div style="flex:1;min-width:0"><div style="font-size:.82rem;font-weight:600">${escHtml(c.title)}</div>${c.detail ? `<div style="font-size:.74rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(c.detail)}</div>` : ''}</div>
              ${c.bad ? `<button class="btn btn-xs btn-secondary sec-go" data-go="${c.go}">จัดการ</button>` : ''}
            </div>`).join('') || '<p style="font-size:.78rem;color:var(--text-muted)">ดูผลตรวจได้เฉพาะผู้จัดการขึ้นไป</p>'}
          </div>

          <div class="card" style="padding:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
              <div style="font-size:0.85rem;font-weight:700">💻 เครื่องที่เข้าระบบอยู่</div>
              ${sessions.some(s => !s.ids.includes(mine)) ? '<button class="btn btn-xs btn-danger" id="logout-all-btn">ให้ออกทุกเครื่อง</button>' : ''}
            </div>
            ${!amOwner ? '<p style="font-size:0.76rem;color:var(--text-muted)">🔒 ดูได้เฉพาะเจ้าของโปรแกรม</p>' : sessions.slice(0, 40).map((s, i) => {
              const cur = s.ids.includes(mine)
              return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border)">
                <div style="min-width:0">
                  <div style="font-size:0.8rem;font-weight:600">${escHtml(s.user || '-')} ${cur ? '<span class="badge badge-success" style="font-size:0.62rem">เครื่องนี้</span>' : ''}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(s.device || '-')} · ${escHtml(s.ip || '-')} · เข้าเมื่อ ${timeAgo(s.lastActive)}</div>
                </div>
                ${cur ? '' : `<button class="btn btn-xs btn-secondary kick-btn" data-i="${i}">ให้ออก</button>`}
              </div>` }).join('') || '<p style="font-size:0.76rem;color:var(--text-muted)">ยังไม่มีประวัติเข้าระบบ</p>'}
            ${sessions.length > 40 ? `<p style="font-size:.72rem;color:var(--text-muted);margin-top:8px">แสดง 40 เครื่องล่าสุด จาก ${sessions.length}</p>` : ''}
          </div>
        </div>

        <!-- IP Whitelist (v1.0.533 — บล็อกจริงได้แล้วที่ระดับ edge ถ้าเปิดใช้งาน) -->
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted)">🌐 อินเทอร์เน็ตที่ร้านรู้จัก (IP)</div>
            ${amOwner ? `<button class="btn btn-xs btn-primary" id="add-ip-btn">+ เพิ่ม IP</button>` : ''}
          </div>
          <p style="font-size:0.68rem;color:var(--text-muted);margin-bottom:8px">รายการนี้ยังคงใช้แจ้งเตือน (security_alerts) ที่นี่เสมอเมื่อ login จาก IP นอกรายการ${!amOwner ? ' · 🔒 เพิ่ม/ลบ IP ได้เฉพาะเจ้าของโปรแกรม' : ''}</p>
          ${amOwner ? `<div class="card" style="padding:10px 12px;margin-bottom:10px;background:var(--warning-dim);border:1px solid var(--warning);font-size:0.7rem;line-height:1.6">
            ⚠️ <strong>บล็อกจริงระดับเว็บ (edge) ทำได้แล้ว แต่ต้องเปิดเองเพิ่ม 2 ขั้นตอน (ตั้งใจไม่เปิดอัตโนมัติ — เสี่ยงล็อกตัวเองออกจากระบบธุรกิจจริงถ้าตั้งผิด):</strong><br>
            1) ตั้งค่า <code>IP_BLOCK_BYPASS_KEY</code> เป็นค่าลับยาวๆ ที่ Cloudflare Pages &gt; lamom-one &gt; Settings &gt; Environment variables แล้วเก็บ URL <code>https://lamom-one.pages.dev/?_bypass=&lt;ค่านั้น&gt;</code> ไว้ในที่ปลอดภัย (เผื่อ whitelist ตั้งผิดจนเข้าเว็บไม่ได้ ยังมีทางกลับเข้ามาได้เสมอ)<br>
            2) เปิด <code>IP_BLOCK_ENABLED=true</code> ที่เดียวกัน — จากนั้น IP ที่ไม่อยู่ในรายการด้านล่างจะเข้าเว็บนี้ไม่ได้เลยจริงๆ (ไม่ใช่แค่เตือนอีกต่อไป) ยกเว้นรายการที่ list ไว้ + ผู้ที่เปิดผ่านลิงก์ bypass แล้ว
          </div>` : ''}
          ${whitelist.length ? whitelist.map(w => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.78rem">
              <span>${escHtml(w.label)} — <code>${escHtml(w.ip)}</code></span>
              ${amOwner ? `<button class="btn btn-xs btn-ghost del-ip-btn" data-id="${w.id}" style="color:var(--danger)">✕</button>` : ''}
            </div>
          `).join('') : `<p style="font-size:0.76rem;color:var(--text-muted)">ยังไม่มีเครื่องที่อนุญาต — ยังไม่มีการเตือนใดๆจนกว่าจะเพิ่มรายการแรก</p>`}
        </div>

        <!-- Alerts -->
        <div class="card" style="padding:14px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">🔔 เหตุการณ์ความปลอดภัยล่าสุด</div>
          ${!amOwner ? `<p style="font-size:0.76rem;color:var(--text-muted)">🔒 ดูเหตุการณ์ความปลอดภัยได้เฉพาะเจ้าของโปรแกรมเท่านั้น</p>` : alerts.length ? alerts.map(a => `
            <div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.76rem">
              <span>${a.level==='warning'?'⚠️':'ℹ️'}</span>
              <span style="flex:1">${escHtml(a.msg)}</span>
              <span style="color:var(--text-muted);font-size:0.65rem;white-space:nowrap">${timeAgo(a.createdAt)}</span>
            </div>
          `).join('') : `<p style="font-size:0.76rem;color:var(--text-muted)">✅ ไม่มีเหตุการณ์ผิดปกติ</p>`}
        </div>
      </div>
    `
    container.querySelectorAll('.sec-go').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)))
    container.querySelectorAll('.kick-btn').forEach(b => b.addEventListener('click', async () => {
      const s = sessions[+b.dataset.i]
      if (await confirmDialog({ title: 'ให้เครื่องนี้ออกจากระบบ', message: `${s.user || ''} · ${s.device || ''} จะออกจากระบบทันทีถ้าเปิดแอปอยู่ หรือตอนเปิดครั้งถัดไป และเข้าใหม่ได้ด้วยรหัสผ่าน ถ้าไม่ให้เข้าอีกให้ระงับบัญชีที่หน้าผู้ใช้`, confirmText: 'ให้ออก', danger: true })) await kick([s])
    }))
    document.getElementById('logout-all-btn')?.addEventListener('click', async () => {
      const list = sessions.filter(s => !s.ids.includes(mine))
      if (await confirmDialog({ title: 'ให้ออกทุกเครื่อง', message: `${list.length} เครื่องจะออกจากระบบ ยกเว้นเครื่องนี้ ทุกคนเข้าใหม่ได้ด้วยรหัสผ่าน`, confirmText: 'ให้ออกทั้งหมด', danger: true })) await kick(list)
    })
    document.getElementById('add-ip-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ เพิ่ม IP เข้า Whitelist',
        size: 'sm',
        body: `<div style="display:flex;flex-direction:column;gap:10px">
          <div class="input-group"><label class="input-label">ชื่อ/สถานที่ *</label><input class="input" id="wl-label" placeholder="เช่น ออฟฟิศหลัก"></div>
          <div class="input-group"><label class="input-label">IP Address *</label><input class="input" id="wl-ip" placeholder="203.0.113.5"></div>
        </div>`,
        async onConfirm() {
          const label = document.getElementById('wl-label')?.value?.trim()
          const ip = document.getElementById('wl-ip')?.value?.trim()
          if (!label || !ip) { showToast('❗ กรอกชื่อและ IP ให้ครบ', 'error'); return false }
          try {
            await createDoc('ip_whitelist', { label, ip })
            showToast(`✅ เพิ่ม ${label} (${ip}) แล้ว`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + e.message, 'error') }
        }
      })
    })
    container.querySelectorAll('.del-ip-btn').forEach(b => b.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'ลบ IP ออกจาก Whitelist', message: 'ต้องการลบรายการนี้หรือไม่?', confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('ip_whitelist', b.dataset.id)
        showToast('ลบแล้ว', 'warning')
        await loadData()
      } catch (e) { showToast('ไม่สำเร็จ: ' + e.message, 'error') }
    }))
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await loadData()
}
