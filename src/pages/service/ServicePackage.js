/**
 * Service Package — แพ็กเกจบริการ
 * Route: /service/packages
 */
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { closeSideJob } from '../../utils/sideJobs.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { editBtn, bindEdit, openRecord } from '../../utils/recordForm.js'
import { confirmDialog } from '../../utils/modal.js'
import { myName } from '../../utils/myName.js'
import { RIGHT_FROM, rightFromPackage, rightEnded, rightLeft, rightStats, useRight, usedOf } from '../../utils/serviceRights.js'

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
    { key: 'price', label: 'ราคา (บาท)', type: 'number', required: true }, { key: 'duration', label: 'ระยะเวลา (นาที)', type: 'number' }, { key: 'uses', label: 'ใช้ได้กี่ครั้ง (ว่างไว้ = ครั้งเดียว)', type: 'number' }, { key: 'months', label: 'ใช้ได้ภายในกี่เดือน (ว่างไว้ = ไม่หมดอายุ)', type: 'number' }, { key: 'items', label: 'รายการที่ได้ (บรรทัดละอย่าง)', type: 'textarea', list: '\n' },
  ],
  keep: p => p.soldCount > 0 ? 'ขายไปแล้ว ลบไม่ได้ กดปิดใช้แทนได้' : '',
}

// (v1.0.3360) สิทธิ์ที่ลูกค้าถืออยู่ แถมมากับรถหรือซื้อหลายครั้ง
const RIGHT_FORM = {
  icon: '🎫', addText: 'เพิ่มสิทธิ์ให้ลูกค้า', editText: 'แก้สิทธิ์', col: 'service_rights', scoped: true, nameOf: r => `${r.name} ของ ${r.customer || r.plate}`,
  extra: { used: [] }, defaults: () => ({ from: 'gift', startAt: todayBangkok() }),
  fields: [
    { key: 'name', label: 'สิทธิ์อะไร', required: true, wide: true, suggest: ['เช็กระยะฟรี', 'ล้างรถฟรี', 'ค่าแรงฟรี'] }, { key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'plate', label: 'ทะเบียนรถ' },
    { key: 'total', label: 'ใช้ได้กี่ครั้ง', type: 'number', required: true }, { key: 'expires', label: 'ใช้ได้ถึงวันที่ (ว่างไว้ = ไม่หมดอายุ)', type: 'date' }, { key: 'from', label: 'ที่มา', type: 'select', options: RIGHT_FROM, required: true },
  ],
  check: (row, r) => !row.phone && !row.plate ? 'ใส่เบอร์โทรหรือทะเบียนรถ ใบงานซ่อมจะได้รู้ว่าคันไหนมีสิทธิ์' : !Number.isInteger(row.total) ? 'จำนวนครั้งต้องเป็นเลขเต็ม' : r && row.total < usedOf(r).length ? `ใช้ไปแล้ว ${usedOf(r).length} ครั้ง` : '',
  detail: r => usedOf(r).length ? `<div style="margin-bottom:14px;font-size:0.83rem"><b>ใช้ไปแล้ว</b>${usedOf(r).map(u => `<div>${formatDate(u.at)}${u.jobNo ? ' ใบงาน ' + esc(u.jobNo) : ''}${u.by ? ' โดย ' + esc(u.by) : ''}</div>`).join('')}</div>` : '',
  actions: (r, reload) => usedOf(r).length ? [{ label: '↩️ เอาครั้งล่าสุดออก', run: async () => { try { await updateDocData('service_rights', r.id, { used: usedOf(r).slice(0, -1) }); showToast('คืนสิทธิ์แล้ว 1 ครั้ง', 'success'); await reload?.() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } } }] : [],
}

export default async function ServicePackagePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let packages = [], rights = [], view = new URLSearchParams(location.search).get('view') === 'rights' ? 'rights' : 'pack', find = ''
  let typeFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    ;[packages, rights] = await Promise.all([listLive('service_packages', [], 'name', 'asc', 500).catch(() => []), listLive('service_rights', [], 'createdAt', 'desc', 2000).catch(() => null)])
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
            <div class="page-title">📦 แพ็กเกจบริการ</div>
            <div class="page-subtitle">แพ็กเกจที่ขาย และสิทธิ์ที่ลูกค้าถืออยู่</div>
          </div>
          <div class="page-actions">
            ${view === 'pack' ? '<button class="btn btn-primary" id="add-pkg-btn">+ สร้างแพ็กเกจ</button>' : '<button class="btn btn-primary" id="add-right">+ เพิ่มสิทธิ์</button>'}
          </div>
        </div>
        </section>
        <div class="tabs" style="display:flex;gap:6px;margin-bottom:12px">
          <button class="btn btn-sm ${view === 'pack' ? 'btn-primary' : 'btn-secondary'} vw-btn" data-v="pack">📦 แพ็กเกจ</button>
          <button class="btn btn-sm ${view === 'rights' ? 'btn-primary' : 'btn-secondary'} vw-btn" data-v="rights">🎫 สิทธิ์ของลูกค้า${rights?.length ? ` (${rightStats(rights, todayBangkok()).live})` : ''}</button>
        </div>
        ${view === 'rights' ? rightsHtml() : `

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
        </div>`}
      </div>
    `
    container.querySelectorAll('.vw-btn').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; renderPage() }))
    if (view === 'rights') return bindRights()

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

  function rightsHtml() {
    if (!rights) return '<div class="empty-state"><div class="empty-title">อ่านข้อมูลสิทธิ์ไม่ได้ ลองเปิดหน้านี้ใหม่</div></div>'
    const today = todayBangkok(), s = rightStats(rights, today)
    return `
      <div class="kpi-grid" style="margin-bottom:16px">
        ${kpi('🎫 สิทธิ์ที่ยังไม่ได้ใช้', s.left + ' ครั้ง', 'primary')}
        ${kpi('⏳ หมดอายุใน 60 วัน', s.soon.length + ' ราย', s.soon.length ? 'warning' : 'success')}
        ${kpi('💰 รับเงินแล้ว ยังไม่ได้ให้บริการ', formatCurrency(s.owed), 'accent')}
        ${kpi('หมดอายุโดยไม่ได้ใช้', s.lost + ' ครั้ง', 'secondary')}
      </div>
      ${rights.length ? `<input class="input" id="rt-find" type="search" placeholder="ค้นชื่อ เบอร์ หรือทะเบียน" value="${esc(find)}" style="margin-bottom:12px"><div id="rt-list"></div>`
        : '<div class="empty-state"><div class="empty-icon">🎫</div><div class="empty-title">ยังไม่มีสิทธิ์ค้างอยู่</div><p>แถมเช็กระยะฟรีไปกับรถ กดเพิ่มสิทธิ์ได้เลย ใบงานซ่อมของคันนั้นจะบอกเองว่าเหลือกี่ครั้ง</p></div>'}`
  }
  function bindRights() {
    const today = todayBangkok()
    document.getElementById('add-right')?.addEventListener('click', () => openRecord(RIGHT_FORM, null, { rows: rights || [], reload: loadData }))
    const box = document.getElementById('rt-list')
    if (!box) return
    const draw = () => {
      const q = find.trim().toLowerCase(), order = r => rightLeft(r) <= 0 || rightEnded(r, today) ? '9' : r.expires || '5'
      const rows = rights.filter(r => !q || [r.name, r.customer, r.phone, r.plate].join(' ').toLowerCase().includes(q)).sort((a, b) => order(a).localeCompare(order(b)))
      box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px">${rows.slice(0, 200).map(r => {
        const left = rightLeft(r), dead = rightEnded(r, today), on = left > 0 && !dead
        return `<div class="card" style="padding:14px;${on ? '' : 'opacity:.65'}">
          <div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><b>${esc(r.name)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${esc([r.customer, r.plate, r.phone].filter(Boolean).join(' · '))}</div></div>
            <div style="text-align:right;white-space:nowrap"><b style="font-size:1.2rem">${left}</b><small style="color:var(--text-muted)"> / ${Number(r.total) || 0} ครั้ง</small></div></div>
          <div style="font-size:0.78rem;color:var(--${dead ? 'danger' : 'text-muted'});margin:8px 0 10px">${RIGHT_FROM[r.from] || ''}${r.expires ? ` · ${dead ? 'หมดอายุแล้ว' : 'ใช้ได้ถึง'} ${formatDate(r.expires)}` : ' · ไม่หมดอายุ'}</div>
          <div style="display:flex;gap:6px">${on ? `<button class="btn btn-xs btn-primary use-right" data-id="${esc(r.id)}" style="flex:1">ใช้ 1 ครั้ง</button>` : ''}${editBtn(r.id)}</div></div>`
      }).join('')}</div>${rows.length > 200 ? `<p style="font-size:0.8rem;color:var(--text-muted)">แสดง 200 จาก ${rows.length} รายการ ค้นชื่อเพื่อหารายอื่น</p>` : ''}`
      bindEdit(box, RIGHT_FORM, rights, loadData)
      box.querySelectorAll('.use-right').forEach(b => b.addEventListener('click', async () => {
        const r = rights.find(x => x.id === b.dataset.id), u = useRight(r, { today, by: myName() })
        if (u.bad) return showToast(u.bad, 'warning')
        if (!await confirmDialog({ title: '🎫 ใช้สิทธิ์', message: `${esc(r.name)} ของ ${esc(r.customer || r.plate)} จะเหลือ ${rightLeft(r) - 1} ครั้ง`, confirmText: 'ใช้ 1 ครั้ง' })) return
        try { await updateDocData('service_rights', r.id, u.patch); showToast('✅ ใช้สิทธิ์แล้ว', 'success'); await loadData() } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      }))
    }
    document.getElementById('rt-find').addEventListener('input', e => { find = e.target.value; draw() })
    draw()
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
        ${Number(p.uses) > 1 ? row('ใช้ได้', `${p.uses} ครั้ง${Number(p.months) > 0 ? ` ภายใน ${p.months} เดือน` : ''}`) : ''}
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
        const right = rightFromPackage(p, { customer, plate, phone: g('ps-phone'), companyId: myEffectiveCompanyId() }, todayBangkok())
        if (right && !plate && !g('ps-phone')) { showToast('❗ ใส่ทะเบียนรถหรือเบอร์โทร ครั้งหน้าจะได้รู้ว่าเหลือกี่ครั้ง', 'error'); return false }
        try {
          await closeSideJob({ createDoc, updateDocData }, 'pack', { id: p.id, customer, plate, phone: g('ps-phone') }, { soldCount: (Number(p.soldCount) || 0) + 1, lastSoldAt: todayBangkok() }, { amount: p.price, desc: p.name, companyId: myEffectiveCompanyId() })
          const kept = right ? await createDoc('service_rights', right).then(() => true, () => false) : true
          kept ? showToast(right ? `✅ ขายแล้ว ลูกค้ามีสิทธิ์ ${right.total} ครั้ง รอรับเงินที่จุดรับเงิน` : '✅ ขายแล้ว รอรับเงินที่จุดรับเงิน', 'success') : showToast('ขายแล้ว แต่บันทึกจำนวนครั้งไม่สำเร็จ กดเพิ่มสิทธิ์ที่แท็บสิทธิ์ของลูกค้า', 'warning')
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
          <div class="input-group"><label class="input-label">ใช้ได้กี่ครั้ง</label><input type="number" class="input" id="pg-uses" min="1" step="1" placeholder="ครั้งเดียว"></div>
          <div class="input-group"><label class="input-label">ภายในกี่เดือน</label><input type="number" class="input" id="pg-months" min="0" placeholder="ไม่หมดอายุ"></div>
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
            uses: Math.floor(+document.getElementById('pg-uses')?.value) || 1, months: +document.getElementById('pg-months')?.value || null,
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
