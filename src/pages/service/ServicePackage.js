/**
 * Service Package — แพ็กเกจบริการ
 * Route: /service/packages
 */
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { closeSideJob } from '../../utils/sideJobs.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'

const PKG_TYPES = {
  basic:    { label: 'พื้นฐาน', color: 'secondary', icon: '🔧' },
  standard: { label: 'มาตรฐาน', color: 'primary', icon: '⭐' },
  premium:  { label: 'พรีเมียม', color: 'warning', icon: '👑' },
  ev:       { label: 'รถไฟฟ้า', color: 'success', icon: '⚡' },
}

// (v1.0.3294) แก้ราคาและรายการ หรือลบแพ็กเกจได้ (เดิมสร้างแล้วแก้ไม่ได้)
const PKG_FORM = {
  icon: '📦', col: 'service_packages', nameOf: p => p.name || 'แพ็กเกจ',
  fields: [
    { key: 'name', label: 'ชื่อแพ็กเกจ', required: true, wide: true }, { key: 'type', label: 'ประเภท', type: 'select', options: Object.fromEntries(Object.entries(PKG_TYPES).map(([k, v]) => [k, `${v.icon} ${v.label}`])), required: true },
    { key: 'price', label: 'ราคา (บาท)', type: 'number', required: true }, { key: 'duration', label: 'ระยะเวลา (นาที)', type: 'number' }, { key: 'items', label: 'รายการที่ได้ (บรรทัดละอย่าง)', type: 'textarea', list: '\n' },
  ],
  keep: p => p.soldCount > 0 ? 'ขายไปแล้ว ลบไม่ได้ กดปิดใช้แทนได้' : '',
}

export default async function ServicePackagePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let packages = []
  let typeFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { packages = await listDocs('service_packages', [], 'name', 'asc', 500) } catch (e) { packages = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = packages.filter(p => typeFilter === 'all' || p.type === typeFilter)
    // (v1.0.1353) soldCount เดิมตั้ง 0 ตอนสร้างแล้วไม่มีจุดไหนเพิ่มเลย (ขายแล้ว 0 ครั้ง / รายได้ 0 ตลอด) — ตอนนี้กด
    // "🧾 บันทึกขาย 1 ครั้ง" ในรายละเอียดแพ็กเกจ · ยังไม่มีการขาย = ขายมากสุดแสดง "—"
    const sold = p => Number(p.soldCount) || 0
    const totalRevenue = packages.reduce((a, p) => a + (Number(p.price) || 0) * sold(p), 0)
    const topPkg = packages.filter(p => sold(p) > 0).sort((a, b) => sold(b) - sold(a))[0] || null

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📦 Service Packages</div>
            <div class="page-subtitle">จัดการแพ็กเกจบริการ — กำหนดราคาและรายการ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-pkg-btn">+ สร้างแพ็กเกจ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📦 แพ็กเกจทั้งหมด', packages.length, 'primary')}
          ${kpi('✅ ใช้งาน', packages.filter(p=>p.active).length, 'success')}
          ${kpi('🏆 ขายมากสุด', topPkg ? esc(String(topPkg.name || '').slice(0, 15)) + (String(topPkg.name || '').length > 15 ? '...' : '') : '—', 'warning')}
          ${kpi('💰 รายได้รวม', formatCurrency(totalRevenue), 'success')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
          ${Object.entries(PKG_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px, 100%),1fr));gap:12px">
          ${list.map(p => {
            const t = PKG_TYPES[p.type]
            return `<div class="card" style="padding:0;overflow:hidden;opacity:${p.active?1:0.6}">
              <div style="padding:14px;--tone:var(--${t?.color ?? 'secondary'})">
                <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:10px">
                  <div>
                    <div style="font-size:1.2rem">${t?.icon ?? ''}</div>
                    <div style="font-weight:700;font-size:0.9rem;margin-top:4px">${esc(p.name)}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">${Number(p.duration) > 0 ? `⏱ ${p.duration} นาที · ` : ''}ขายแล้ว ${Number(p.soldCount) || 0} ครั้ง</div>
                  </div>
                  <div style="text-align:right">
                    <div style="font-size:1.2rem;font-weight:900;color:var(--${t?.color ?? 'secondary'})">${formatCurrency(p.price)}</div>
                    <span class="badge ${p.active?'badge-success':'badge-secondary'}" style="font-size:0.6rem">${p.active?'ใช้งาน':'ปิดใช้'}</span>
                  </div>
                </div>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px">📋 ${(p.items || []).map(esc).join(' · ')}</div>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-primary view-pkg-btn" data-id="${p.id}" style="flex:1">รายละเอียด</button>
                  <button class="btn btn-xs ${p.active?'btn-secondary':'btn-success'} toggle-btn" data-id="${p.id}">${p.active?'ปิดใช้':'เปิดใช้'}</button>
                  ${editBtn(p.id)}
                </div>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    bindEdit(container, PKG_FORM, packages, loadData)
    document.getElementById('add-pkg-btn')?.addEventListener('click', openAddForm)
    container.querySelectorAll('.view-pkg-btn').forEach(b => b.addEventListener('click', () => {
      const p = packages.find(x => x.id === b.dataset.id); if (p) openDetail(p)
    }))
    container.querySelectorAll('.toggle-btn').forEach(b => b.addEventListener('click', async () => {
      const p = packages.find(x => x.id === b.dataset.id)
      if (!p) return
      const active = !p.active
      try {
        await updateDocData('service_packages', p.id, { active })
        showToast(active ? '✅ เปิดใช้แพ็กเกจ' : '❌ ปิดใช้แพ็กเกจ', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(p) {
    const t = PKG_TYPES[p.type]
    openModal({
      title: `${t?.icon ?? ''} ${esc(p.name)}`,
      size: 'sm',
      body: `
        <div style="margin-bottom:10px">
          <span class="badge badge-${t?.color ?? 'secondary'}">${t?.label ?? '-'}</span>
          <span class="badge ${p.active?'badge-success':'badge-secondary'}" style="margin-left:6px">${p.active?'ใช้งาน':'ปิดใช้'}</span>
        </div>
        ${row('ราคา', formatCurrency(p.price))}
        ${Number(p.duration) > 0 ? row('ระยะเวลา', p.duration + ' นาที') : ''}
        ${row('ขายไปแล้ว', (Number(p.soldCount) || 0) + ' ครั้ง' + (p.lastSoldAt ? ` · ล่าสุด ${formatDate(p.lastSoldAt)}` : ''))}
        ${row('รายได้รวม', formatCurrency((Number(p.price) || 0) * (Number(p.soldCount) || 0)))}
        <div style="margin-top:12px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">📋 รายการที่ครอบคลุม</div>
          ${(p.items || []).map(item => `<div style="font-size:0.82rem;padding:4px 0;border-bottom:1px solid var(--border)">✓ ${esc(item)}</div>`).join('')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px;margin-top:14px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า</label><input class="input" id="ps-name"></div>
          <div class="input-group"><label class="input-label">ทะเบียนรถ</label><input class="input" id="ps-plate"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="ps-phone" type="tel"></div>
        </div>
      `,
      confirmText: '🧾 ขายแพ็กเกจนี้',
      cancelText: 'ปิด',
      async onConfirm() {
        // (v1.0.3288) เดิมนับจำนวนอย่างเดียว ไม่รู้ว่าขายใครและเงินไม่เข้าระบบ
        const g = id => document.getElementById(id).value.trim(), customer = g('ps-name'), plate = g('ps-plate')
        if (!customer && !plate) { showToast('❗ ใส่ชื่อลูกค้าหรือทะเบียนรถ', 'error'); return false }
        try {
          await closeSideJob({ createDoc, updateDocData }, 'pack', { id: p.id, customer, plate, phone: g('ps-phone') }, { soldCount: (Number(p.soldCount) || 0) + 1, lastSoldAt: todayBangkok() }, { amount: p.price, desc: p.name, companyId: myEffectiveCompanyId() })
          showToast('✅ ขายแล้ว รอรับเงินที่จุดรับเงิน', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  function openAddForm() {
    openModal({
      title: '+ สร้างแพ็กเกจใหม่',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ชื่อแพ็กเกจ *</label><input class="input" id="pg-name"></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="pg-type">${Object.entries(PKG_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ราคา (บาท) *</label><input type="number" class="input" id="pg-price"></div>
          <div class="input-group"><label class="input-label">ระยะเวลา (นาที)</label><input type="number" class="input" id="pg-duration" placeholder="ไม่ใส่ก็ได้"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">รายการ (คั่นด้วยจุลภาค ,)</label><input class="input" id="pg-items" placeholder="น้ำมันเครื่อง, ไส้กรอง, ..."></div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('pg-name')?.value?.trim()
        const price = +document.getElementById('pg-price')?.value || 0
        if (!name) { showToast('❗ กรุณากรอกชื่อแพ็กเกจ', 'error'); return false }
        if (price <= 0) { showToast('❗ กรุณากรอกราคา', 'error'); return false }
        try {
          await createDoc('service_packages', {
            name,
            type: document.getElementById('pg-type')?.value || 'basic',
            price, duration: +document.getElementById('pg-duration')?.value || null,
            items: (document.getElementById('pg-items')?.value||'').split(',').map(s=>s.trim()).filter(Boolean),
            soldCount: 0, active: true
          })
          showToast('✅ สร้างแพ็กเกจแล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
