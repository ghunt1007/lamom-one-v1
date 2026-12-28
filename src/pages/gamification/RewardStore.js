/**
 * Reward Store — ร้านแลกของรางวัล (แต้มพนักงาน)
 * Route: /gamification/rewards
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { timeAgo, toDate, formatDate, todayBangkok } from '../../utils/format.js'
import { listDocs, listLive, createDoc, updateDocData, incrementField, seedDemoData } from '../../core/db.js'
import { myName } from '../../utils/myName.js'
import { openRecord } from '../../utils/recordForm.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const REWARD_CATS = {
  cash:    { label: 'เงิน/บัตรกำนัล', icon: '💰' },
  time:    { label: 'วันหยุด/เวลา', icon: '🏖' },
  item:    { label: 'ของรางวัล', icon: '🎁' },
  perk:    { label: 'สิทธิพิเศษ', icon: '✨' },
}

const REWARD_FORM = {
  icon: '🎁', addText: 'เพิ่มของรางวัล', editText: 'แก้ของรางวัล', col: 'gamification_rewards', nameOf: r => r.name,
  fields: [
    { key: 'name', label: 'ชื่อของรางวัล', required: true, wide: true },
    { key: 'cat', label: 'หมวด', type: 'select', required: true, options: Object.fromEntries(Object.entries(REWARD_CATS).map(([k, v]) => [k, `${v.icon} ${v.label}`])) },
    { key: 'points', label: 'ใช้กี่แต้ม', type: 'number', required: true },
    { key: 'stock', label: 'เหลือกี่ชิ้น (99 = ไม่จำกัด)', type: 'number' },
  ],
  defaults: () => ({ cat: 'item', stock: 99 }),
  toSave: row => ({ ...row, stock: row.stock ?? 99 }),
}

export default async function RewardStorePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let rewards = []
  let staffPoints = []
  let redemptions = []
  let catFilter = 'all'
  let loading = true
  const canManage = ['owner', 'admin', 'manager', 'hr'].includes(getState('role') || getState('user')?.role || 'staff')

  async function loadData() {
    loading = true
    try {
      rewards = (await listDocs('gamification_rewards', [], 'points', 'asc', 100)).filter(r => !r.deleted)
      staffPoints = await listDocs('staff_points', [], 'points', 'desc', 100)
      redemptions = await listLive('reward_redemptions', [], 'createdAt', 'desc', 1000)
    } catch (e) { /* keep whatever loaded */ }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = rewards.filter(r => catFilter === 'all' || r.cat === catFilter)
    // นับจากรายการแลกจริงใน 30 วัน (เดิมใช้ตัวนับที่บวกไปเรื่อยๆ ไม่เคยลด)
    const since = Date.now() - 30 * 864e5, recent = redemptions.filter(x => (toDate(x.createdAt)?.getTime() || 0) >= since)
    const totalRedeemed = recent.length, taken = r => recent.filter(x => x.rewardId ? x.rewardId === r.id : x.reward === r.name).length
    const top = Math.max(2, ...rewards.map(taken)), owed = redemptions.filter(x => x.status === 'pending')
    const totalPoints = staffPoints.reduce((a, s) => a + (s.points||0), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🎁 ร้านแลกของรางวัล</div>
            <div class="page-subtitle">แลกแต้มสะสมเป็นของรางวัล — สร้างแรงจูงใจทีม</div>
          </div>
          <div class="page-actions">
            ${canManage ? '<button class="btn btn-primary" id="add-reward-btn">+ เพิ่มของรางวัล</button>' : ''}
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🎁 ของรางวัล', rewards.length + ' รายการ', 'primary')}
          ${kpi('🔄 แลกแล้ว (30 วัน)', totalRedeemed + ' ครั้ง', 'success')}
          ${kpi('📦 รอมอบของ', owed.length + ' ชิ้น', owed.length ? 'warning' : 'secondary')}
          ${kpi('⭐ แต้มที่ทีมถืออยู่', totalPoints.toLocaleString(), 'warning')}
        </div>

        <div style="display:grid;grid-template-columns:2fr 1fr;gap:14px">
          <div>
            <!-- Category filter -->
            <div style="display:flex;gap:4px;margin-bottom:12px">
              <button class="btn btn-xs ${catFilter==='all'?'btn-primary':'btn-secondary'} cf-btn" data-c="all">ทั้งหมด</button>
              ${Object.entries(REWARD_CATS).map(([k,v]) => `<button class="btn btn-xs ${catFilter===k?'btn-primary':'btn-secondary'} cf-btn" data-c="${k}">${v.icon} ${v.label}</button>`).join('')}
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
              ${list.map(r => {
                const rc = REWARD_CATS[r.cat]
                const out = r.stock === 0
                return `<div class="card" style="padding:12px;display:flex;flex-direction:column${out?';opacity:0.5':''}">
                  <div style="display:flex;justify-content:space-between;margin-bottom:6px">
                    <span style="font-size:1.2rem">${rc?.icon ?? ''}</span>
                    ${taken(r) >= top ? '<span class="badge badge-danger" style="font-size:0.55rem">🔥 ฮิต</span>' : ''}
                  </div>
                  <div style="font-weight:700;font-size:0.8rem;flex:1;margin-bottom:6px">${esc(r.name)}</div>
                  <div style="font-size:0.95rem;font-weight:900;color:var(--warning);margin-bottom:4px">⭐ ${(r.points||0).toLocaleString()}</div>
                  <div style="font-size:0.63rem;color:var(--text-muted);margin-bottom:8px">${r.stock >= 99 ? 'ไม่จำกัด' : 'เหลือ ' + r.stock} · 30 วันนี้แลก ${taken(r)} ครั้ง</div>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-primary redeem-btn" data-id="${r.id}" ${out?'disabled':''} style="flex:1">${out?'หมด':'🎁 แลก'}</button>
                    ${canManage ? `<button class="btn btn-xs btn-secondary edit-reward-btn" data-id="${r.id}" aria-label="แก้ไข">✏️</button>` : ''}
                  </div>
                </div>`
              }).join('')}
              ${!list.length ? `<div class="empty-state"><div class="empty-icon">🎁</div><div class="empty-title">ไม่มีของรางวัล</div>${!rewards.length ? '<div class="empty-desc">กดปุ่ม "➕ เพิ่มของรางวัล" ด้านบนเพื่อเริ่มเพิ่มของรางวัลแรก</div>' : ''}</div>` : ''}
            </div>
          </div>

          <div>
            <!-- Staff points -->
            <div class="card" style="padding:14px;margin-bottom:12px">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">⭐ แต้มสะสมพนักงาน</div>
              ${staffPoints.map((s, i) => `
                <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.78rem">
                  <span>${['🥇','🥈','🥉'][i] || (i+1)+'.'} ${esc(s.name)}</span>
                  <strong style="color:var(--warning)">⭐ ${(s.points||0).toLocaleString()}</strong>
                </div>
              `).join('')}
            </div>

            <!-- Recent redemptions -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">🔄 แลกล่าสุด</div>
              ${[...owed, ...redemptions.filter(x => x.status !== 'pending').slice(0, 10)].map(r => `
                <div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:0.73rem">
                  <div><strong>${esc(r.staff)}</strong> แลก ${esc(r.reward)}</div>
                  <div style="color:var(--text-muted);font-size:0.65rem">−${r.points} แต้ม · ${timeAgo(r.createdAt)}${r.handedAt ? ` · มอบแล้ว ${formatDate(r.handedAt)}` : ''}</div>
                  ${r.status === 'pending' && canManage ? `<div style="display:flex;gap:6px;margin-top:6px"><button class="btn btn-xs btn-success" data-hand="${r.id}">✅ มอบของแล้ว</button><button class="btn btn-xs btn-ghost" data-undo="${r.id}">ยกเลิก คืนแต้ม</button></div>` : r.status === 'pending' ? '<span class="badge badge-warning" style="font-size:0.62rem">รอรับของ</span>' : ''}
                </div>
              `).join('')}
              ${!redemptions.length ? `<div style="font-size:0.73rem;color:var(--text-muted)">ยังไม่มีการแลกของรางวัล</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `

    container.querySelectorAll('.cf-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    container.querySelectorAll('.edit-reward-btn').forEach(b => b.addEventListener('click', () => openRecord(REWARD_FORM, rewards.find(x => x.id === b.dataset.id), { reload: loadData })))
    document.getElementById('add-reward-btn')?.addEventListener('click', () => openRecord(REWARD_FORM, null, { reload: loadData }))
    container.querySelectorAll('[data-hand]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true
      try { await updateDocData('reward_redemptions', b.dataset.hand, { status: 'done', handedAt: todayBangkok() }); showToast('บันทึกว่ามอบของแล้ว', 'success'); await loadData() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('[data-undo]').forEach(b => b.addEventListener('click', () => undoRedeem(redemptions.find(x => x.id === b.dataset.undo))))
    container.querySelectorAll('.redeem-btn').forEach(b => b.addEventListener('click', () => {
      const r = rewards.find(x => x.id === b.dataset.id)
      if (r) openModal({
        title: '🎁 แลกรางวัล: ' + esc(r.name),
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div style="font-size:0.85rem">ใช้ <strong style="color:var(--warning)">⭐ ${r.points.toLocaleString()}</strong> แต้ม</div>
          <div class="input-group"><label class="input-label">พนักงานที่แลก</label>
            <select class="input" id="rd-staff">${staffPoints.filter(s => canManage || s.name === myName()).map(s=>`<option value="${__escA(s.id)}" ${s.points<r.points?'disabled':''}>${esc(s.name)} (⭐ ${s.points.toLocaleString()})${s.points<r.points?' — แต้มไม่พอ':''}</option>`).join('')}</select>
          </div>
        </div>`,
        confirmText: '🎁 ยืนยันแลก',
        async onConfirm() {
          const staffId = document.getElementById('rd-staff')?.value
          const s = staffPoints.find(x => x.id === staffId)
          if (!s || s.points < r.points) { showToast('❗ แต้มไม่พอ', 'error'); return false }
          if (r.stock <= 0) { showToast('❗ ของรางวัลหมดสต็อกแล้ว', 'error'); return false }
          // (แก้ไข) เดิมหักสต็อก/แต้มด้วย read-then-write ธรรมดา (อ่านค่า r.stock/s.points ที่โหลดไว้ก่อนหน้า
          // มาลบเองแล้วเขียนกลับ) ถ้ามี 2 คนแลกพร้อมกันจะเกิด stale read แต้ม/สต็อกไม่ตรงจริงได้ — เปลี่ยนเป็น
          // incrementField (Firestore increment() แบบอะตอมมิก, มีอยู่แล้วใน core/db.js) กันแข่งกัน
          try {
            await incrementField('staff_points', s.id, 'points', -r.points)
            if (r.stock < 99) await incrementField('gamification_rewards', r.id, 'stock', -1) // 99 = สต็อกไม่จำกัด (sentinel)
            await createDoc('reward_redemptions', { staff: s.name, staffId: s.id, reward: r.name, rewardId: r.id, points: r.points, status: 'pending', stocked: r.stock < 99 })
            showToast(`🎉 ${s.name} แลก "${r.name}" สำเร็จ!`, 'success'); await loadData()
          } catch (e) { showToast('แลกของรางวัลไม่สำเร็จ', 'error') }
        }
      })
    }))
  }

  async function undoRedeem(x) {
    if (!x || !await confirmDialog({ title: 'ยกเลิกการแลก', message: `คืน ${x.points} แต้มให้ ${esc(x.staff)}?`, confirmText: 'คืนแต้ม' })) return
    try {
      await updateDocData('reward_redemptions', x.id, { status: 'cancelled', deleted: true })
      if (x.staffId) await incrementField('staff_points', x.staffId, 'points', x.points)
      if (x.stocked && x.rewardId) await incrementField('gamification_rewards', x.rewardId, 'stock', 1)
      showToast('คืนแต้มแล้ว', 'success'); await loadData()
    } catch { showToast('ยกเลิกไม่สำเร็จ', 'error') }
  }

  await loadData()
}

