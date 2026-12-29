/**
 * Referral Program — โปรแกรมแนะนำเพื่อน
 * Route: /crm/referral
 */
import { formatCurrency, formatDate, timeAgo } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, listAllDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { referralProgress, referralReady } from '../../utils/referralProgress.js'
import { kpi } from '../../utils/kpiCard.js'
import { needNum } from '../../utils/numInput.js'
import { loadRefTiers, askRefTiers, tierFor } from '../../utils/referralTiers.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'

const APPROVER_ROLES = ['finance', 'manager', 'owner', 'admin']

const REF_STATUS = {
  pending:   { label: 'รอตรวจสอบ', color: 'warning' },
  qualified: { label: 'ผ่านเกณฑ์', color: 'primary' },
  paid:      { label: 'จ่ายแล้ว', color: 'success' },
  rejected:  { label: 'ไม่ผ่าน', color: 'danger' },
}


function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString() }

const REF_FORM = {
  icon: '🤝', editText: 'แก้รายการแนะนำ', col: 'referrals', nameOf: r => `${r.referrer} → ${r.referee}`,
  fields: [
    { key: 'referrer', label: 'ผู้แนะนำ', required: true },
    { key: 'referrerPhone', label: 'เบอร์ผู้แนะนำ', type: 'tel' },
    { key: 'referee', label: 'ผู้ถูกแนะนำ', required: true },
    { key: 'refereePhone', label: 'เบอร์ผู้ถูกแนะนำ', type: 'tel' },
    { key: 'model', label: 'รุ่นรถ' },
    { key: 'reward', label: 'รางวัล (บาท)', type: 'number' },
  ],
  toSave: row => ({ ...row, reward: row.reward || 0 }),
}

export default async function ReferralProgramPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const me = getState('user') || {}
  // เดิมพนักงานคนไหนก็กด "ผ่านเกณฑ์/ไม่ผ่านเกณฑ์/จ่ายรางวัล" ได้เลย แก้ Rules ให้จำกัดจริงแล้ว
  // (เฉพาะการเงิน/ผู้จัดการ) ตรงนี้แค่ซ่อนปุ่มเป็นชั้นป้องกันซ้อน
  const canApprove = APPROVER_ROLES.includes(getState('role') || me.role || 'staff')

  let referrals = [], bookings = []
  let tiers = [] // (v1.0.3278) ระดับรางวัลที่ร้านตั้ง · ว่าง = ยังไม่ตั้ง (เดิมฝัง 2,000–25,000 บาทไว้ในโค้ด)
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    tiers = await loadRefTiers()
    try { referrals = await listLive('referrals', companyScopeFilters(), 'submitDate', 'desc', 2000) } catch (e) { referrals = [] }
    referrals = referrals.filter(r => r && !r.deleted)
    // (v1.0.2958) เพื่อนจอง/รับรถแล้วหรือยัง
    try { bookings = referrals.some(r => ['pending', 'qualified'].includes(r.status)) ? await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc') : [] } catch { bookings = [] }
    referrals.sort((a, b) => referralReady(b, bookings) - referralReady(a, bookings))
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // เดิม TOP_REFERRERS เป็น array ปั้นตายตัว ไม่ขยับตาม referrals จริงที่หน้านี้โหลดมาอยู่แล้ว คำนวณจริงจาก
  // ข้อมูล referrals: count = จำนวนครั้งที่ผ่านเกณฑ์/จ่ายแล้ว, earned = ยอดที่จ่ายจริงรวม — (v1.0.537) เดิม
  // ไม่มี referral จริงเลยจะ fallback ไปโชว์ชื่อลูกค้าปลอม 3 คนเป็น "Top Referrer" แบบไม่มีป้ายกำกับว่าเป็น
  // ตัวอย่างเลย (ต่างจาก isDemoData badge ที่ใช้ที่อื่นในระบบ) แก้ให้คืนค่าว่างตรงๆแทน ไปเข้า empty-state
  // ที่มีอยู่แล้วในหน้านี้ ('ยังไม่มีข้อมูล')
  function computeTopReferrers() {
    if (!referrals.length) return []
    const byName = {}
    referrals.forEach(r => {
      const name = r.referrer || 'ไม่ระบุ'
      if (!byName[name]) byName[name] = { name, count: 0, earned: 0 }
      if (r.status === 'qualified' || r.status === 'paid') byName[name].count++
      if (r.status === 'paid') byName[name].earned += (r.reward || 0)
    })
    return Object.values(byName)
      .map(x => ({ ...x, tier: tierFor(tiers, x.count)?.name || '' }))
      .sort((a, b) => b.count - a.count || b.earned - a.earned)
      .slice(0, 5)
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = referrals.filter(r => statusFilter === 'all' || r.status === statusFilter)
    const totalPaid = referrals.filter(r => r.status === 'paid').reduce((a,r) => a + r.reward, 0)
    const pending = referrals.filter(r => r.status === 'pending' || r.status === 'qualified').length
    const topReferrers = computeTopReferrers()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🤝 ลูกค้าแนะนำลูกค้า</div>
            <div class="page-subtitle">โปรแกรมแนะนำเพื่อน — ติดตามและจ่ายรางวัล</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-ref-btn">+ บันทึกการแนะนำ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🤝 แนะนำทั้งหมด', referrals.length, 'primary')}
          ${kpi('⏳ รอดำเนินการ', pending, pending > 0 ? 'warning' : 'secondary')}
          ${kpi('💰 จ่ายรางวัลรวม', formatCurrency(totalPaid), 'success')}
          ${kpi('⭐ ผู้แนะนำอันดับ 1', escHtml(topReferrers[0]?.name?.split(' ')[0] || '-'), 'warning')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 280px;gap:14px">
          <div>
            <!-- Filter -->
            <div style="display:flex;gap:4px;margin-bottom:12px">
              <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
              ${Object.entries(REF_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
            </div>

            <!-- Referral list -->
            <div style="display:flex;flex-direction:column;gap:8px">
              ${(n => n ? `<div class="card" style="padding:10px 14px;--tone:var(--success);font-size:0.8rem">💰 เพื่อนรับรถแล้ว ${n} ราย ยังไม่ได้จ่ายค่าแนะนำ — อยู่บนสุดของรายการ</div>` : '')(referrals.filter(r => referralReady(r, bookings)).length)}
              ${list.map(r => {
                const st = REF_STATUS[r.status]
                return `<div class="card" style="padding:12px 14px;--tone:var(--${st?.color ?? 'secondary'})">
                  <div style="display:flex;justify-content:space-between;align-items:start">
                    <div style="flex:1">
                      <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px">ผู้แนะนำ → ผู้ถูกแนะนำ</div>
                      <div style="font-size:0.87rem;font-weight:700">${escHtml(r.referrer)} → ${escHtml(r.referee)}</div>
                      <div style="font-size:0.72rem;color:var(--text-muted)">🚗 ${escHtml(r.model)} · ${timeAgo(r.submitDate)}</div>
                      ${(p => p ? `<div class="ref-go" style="font-size:0.74rem;font-weight:700;margin-top:4px;color:var(--${p.state === 'delivered' ? 'success' : p.state === 'gone' ? 'danger' : 'primary'})">${escHtml(p.text)}${p.state === 'delivered' && r.status !== 'paid' ? ' → จ่ายค่าแนะนำได้' : ''}</div>` : '')(['pending', 'qualified'].includes(r.status) ? referralProgress(r, bookings) : null)}
                    </div>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
                      <span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span>
                      ${r.reward > 0 ? `<div style="font-weight:700;color:var(--success)">${formatCurrency(r.reward)}</div>` : ''}
                    </div>
                  </div>
                  ${r.status === 'qualified' && canApprove ? `
                    <button class="btn btn-xs btn-success pay-btn" data-id="${r.id}" style="margin-top:8px">💰 จ่ายรางวัล</button>
                  ` : r.status === 'pending' && canApprove ? `
                    <div style="display:flex;gap:6px;margin-top:8px">
                      <button class="btn btn-xs btn-primary qualify-btn" data-id="${r.id}" style="flex:1">✓ ผ่านเกณฑ์</button>
                      <button class="btn btn-xs btn-danger reject-btn" data-id="${r.id}" style="flex:1">✗ ไม่ผ่าน</button>
                    </div>
                  ` : ''}
                  ${canApprove && r.status !== 'paid' ? `<div style="margin-top:8px">${editBtn(r.id)}</div>` : ''}
                </div>`
              }).join('')}
              ${!list.length ? '<div class="empty-state"><div class="empty-state-icon">🤝</div><div class="empty-title">ไม่พบรายการ</div></div>' : ''}
            </div>
          </div>

          <!-- Sidebar: reward tiers + top referrers -->
          <div>
            <div class="card" style="padding:14px;margin-bottom:12px">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">🏆 ระดับรางวัล</div>
              ${tiers.map(t => `
                <div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.8rem">
                  <span>🏅 ${escHtml(t.name)} (แนะนำครบ ${t.min} คน)</span>
                  <span style="font-weight:700;color:var(--success)">${formatCurrency(t.reward)}</span>
                </div>
              `).join('') || '<div style="font-size:0.78rem;color:var(--text-muted)">ร้านยังไม่ได้ตั้งระดับรางวัล</div>'}
              ${canApprove ? '<button class="btn btn-secondary btn-sm" id="rf-tiers" style="margin-top:10px">⚙ ตั้งระดับรางวัล</button>' : ''}
            </div>

            <div class="card" style="padding:14px">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">⭐ ผู้แนะนำยอดเยี่ยม</div>
              ${topReferrers.length ? topReferrers.map((r, i) => `
                <div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
                  <div style="font-size:1.2rem">${['🥇','🥈','🥉'][i] || '🎗️'}</div>
                  <div style="flex:1">
                    <div style="font-size:0.83rem;font-weight:600">${escHtml(r.name)}</div>
                    <div style="font-size:0.7rem;color:var(--text-muted)">${r.count} ครั้ง${r.tier ? ` · ${escHtml(r.tier)}` : ''}</div>
                  </div>
                  <div style="font-weight:700;font-size:0.82rem;color:var(--success)">${formatCurrency(r.earned)}</div>
                </div>
              `).join('') : '<div style="font-size:0.76rem;color:var(--text-muted);text-align:center;padding:10px 0">ยังไม่มีข้อมูล</div>'}
            </div>
          </div>
        </div>
      </div>
    `

    bindEdit(container, REF_FORM, referrals, loadData)
    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('rf-tiers')?.addEventListener('click', () => askRefTiers(tiers, t => { tiers = t; renderPage() }))
    document.getElementById('add-ref-btn')?.addEventListener('click', openAddForm)
    container.querySelectorAll('.qualify-btn').forEach(b => b.addEventListener('click', async () => {
      const r = referrals.find(x => x.id === b.dataset.id)
      if (!r) return
      try { await updateDocData('referrals', r.id, { status: 'qualified' }); showToast('✅ ผ่านเกณฑ์แล้ว', 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const r = referrals.find(x => x.id === b.dataset.id)
      if (!r) return
      try { await updateDocData('referrals', r.id, { status: 'rejected' }); showToast('❌ ไม่ผ่านเกณฑ์', 'warning'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.pay-btn').forEach(b => b.addEventListener('click', async () => {
      const r = referrals.find(x => x.id === b.dataset.id)
      if (!r) return
      try {
        await updateDocData('referrals', r.id, { status: 'paid' })
        showToast(`💰 จ่ายรางวัล ${formatCurrency(r.reward)} ให้ ${r.referrer} แล้ว!`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openAddForm() {
    openModal({
      title: '+ บันทึกการแนะนำ',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ผู้แนะนำ *</label><input class="input" id="rf-referrer"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์ผู้แนะนำ</label><input class="input" id="rf-ref-phone"></div>
          <div class="input-group"><label class="input-label">ผู้ถูกแนะนำ *</label><input class="input" id="rf-referee"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์ผู้ถูกแนะนำ</label><input class="input" id="rf-ree-phone"></div>
          <div class="input-group"><label class="input-label">รุ่นรถที่ซื้อ</label><input class="input" id="rf-model" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">รางวัล (บาท) *</label><input type="number" class="input" id="rf-reward" min="0"></div>
        </div>
      `,
      async onConfirm() {
        const referrer = document.getElementById('rf-referrer')?.value?.trim()
        const referee = document.getElementById('rf-referee')?.value?.trim()
        if (!referrer || !referee) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
        const reward = needNum('#rf-reward', 'รางวัล'); if (reward === null) return false
        try {
          await createDoc('referrals', {
            referrer, referrerPhone: document.getElementById('rf-ref-phone')?.value||'',
            referee, refereePhone: document.getElementById('rf-ree-phone')?.value||'',
            model: document.getElementById('rf-model')?.value.trim() || '',
            status: 'pending', reward,
            submitDate: new Date().toISOString(),
            companyId: myEffectiveCompanyId()
          })
          showToast('✅ บันทึกการแนะนำแล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

