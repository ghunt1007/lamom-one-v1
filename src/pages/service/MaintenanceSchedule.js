/**
 * Maintenance Schedule — ตารางบำรุงรักษาเช็คระยะ (ตามยี่ห้อ/รุ่น/ระยะทาง-เวลา)
 * Route: /service/maintenance-schedule
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { formatCurrency } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { getVehicles, getBrands, dealerRank, DEALER_BRANDS } from '../../data/vehicleDatabase.js'
import { planPrompt, parsePlan, mergePlan } from '../../utils/planImport.js'
import { shrinkImage } from '../../utils/shrinkImage.js'

// ยี่ห้อที่ร้านขาย (จากฐานข้อมูลรถ) + ยี่ห้อที่เคยตั้งตารางไว้
const sameBrand = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()
const brandsOf = rows => { const out = getBrands().filter(b => dealerRank(b) < DEALER_BRANDS.length); for (const s of rows) if (s.brand && !out.some(b => sameBrand(b, s.brand))) out.push(s.brand); return out }
const modelsOf = brand => [...new Set(getVehicles().filter(v => sameBrand(v.brand, brand)).map(v => v.model))]
const toB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('อ่านไฟล์ไม่ได้')); r.readAsDataURL(f) })
const BRAND_ICONS = { DEEPAL: '🔵', AION: '🟢', 'OMODA & JAECOO': '🟡', SUZUKI: '🔴', NISSAN: '🟣' }

// รองรับข้อมูลเก่าที่ items ยังเป็น string[] (ก่อนแยกราคาอะไหล่/ค่าแรงต่อรายการ)
function normalizeItems(items) {
  return (items || []).map(it => typeof it === 'string' ? { name: it, partPrice: 0, laborPrice: 0 } : it)
}
function itemsTotal(items) {
  return normalizeItems(items).reduce((sum, it) => sum + (it.partPrice || 0) + (it.laborPrice || 0), 0)
}

export default async function MaintenanceSchedulePage(container) {
  const myGen = container.__routerGen

  let schedules = []
  let brandFilter = 'all'
  let search = ''
  let loading = true
  let BRANDS = []

  async function loadData() {
    loading = true
    try { schedules = (await listDocs('maintenance_schedules', [], 'intervalKm', 'asc', 300)).filter(s => !s.deleted) } catch (e) { schedules = [] }
    BRANDS = brandsOf(schedules)
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = schedules
    if (brandFilter !== 'all') list = list.filter(s => sameBrand(s.brand, brandFilter))
    if (search) {
      const q = search.toLowerCase()
      list = list.filter(s => `${s.brand} ${s.model}`.toLowerCase().includes(q) || normalizeItems(s.items).some(it => it.name.toLowerCase().includes(q)))
    }
    return list
  }

  function groupByModel(list) {
    const groups = {}
    list.forEach(s => {
      const key = s.brand + '||' + s.model
      if (!groups[key]) groups[key] = { brand: s.brand, model: s.model, entries: [] }
      groups[key].entries.push(s)
    })
    Object.values(groups).forEach(g => g.entries.sort((a, b) => (a.intervalKm || 0) - (b.intervalKm || 0)))
    return Object.values(groups).sort((a, b) => (a.brand + a.model).localeCompare(b.brand + b.model))
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const filtered = getFiltered()
    const groups = groupByModel(filtered)
    const modelCount = new Set(schedules.map(s => s.brand + '||' + s.model)).size
    const allItems = schedules.flatMap(s => normalizeItems(s.items))
    const avgItems = schedules.length ? Math.round(allItems.length / schedules.length * 10) / 10 : 0
    const noPrice = schedules.filter(s => !itemsTotal(s.items)).length

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🗓️ ตารางบำรุงรักษาเช็คระยะ</div>
            <div class="page-subtitle">รายการเช็ค/เปลี่ยนตามระยะทาง-เวลา แยกตามยี่ห้อ/รุ่น พร้อมราคาอะไหล่+ค่าแรงต่อรายการ — ใช้อ้างอิงตอนเปิด Job Card</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="ms-export">📥 ส่งออก</button>
            <button class="btn btn-secondary" id="ms-ai">📸 ให้ AI อ่านจากคู่มือ</button>
            <button class="btn btn-primary" id="ms-add-btn">+ เพิ่มระยะเช็ค</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('📋 ระยะเช็คทั้งหมด', schedules.length, 'primary')}
          ${kpi('🚗 รุ่นที่มีตาราง', modelCount, 'accent')}
          ${kpi('🔧 รายการเฉลี่ย/ระยะ', avgItems, 'warning')}
          ${kpi('💰 ยังไม่ใส่ราคา', noPrice + ' ระยะ', noPrice ? 'warning' : 'success')}
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;align-items:center">
          <input class="input" id="ms-search" placeholder="🔍 ค้นหารุ่นรถ/รายการ..." value="${escHtml(search)}" style="width:220px">
          <div style="display:flex;gap:4px;margin-left:auto;flex-wrap:wrap">
            <button class="btn btn-sm ${brandFilter==='all'?'btn-primary':'btn-secondary'} bf-btn" data-b="all">ทั้งหมด</button>
            ${BRANDS.map(b => `<button class="btn btn-sm ${brandFilter===b?'btn-primary':'btn-secondary'} bf-btn" data-b="${escHtml(b)}">${BRAND_ICONS[b]||'🏷️'} ${escHtml(b)}</button>`).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          ${groups.map((g, i) => renderGroup(g, i)).join('')}
          ${!groups.length ? `<div class="empty-state"><div class="empty-icon">🗓️</div><div class="empty-title">ยังไม่มีตารางบำรุงรักษา</div><div class="empty-desc">กด "➕ เพิ่มระยะเช็ค" เพื่อเริ่มสร้างตารางสำหรับรุ่นรถ</div></div>` : ''}
        </div>
      </div>
    `)

    document.getElementById('ms-search')?.addEventListener('input', e => { search = e.target.value; renderPage() })
    document.querySelectorAll('.bf-btn').forEach(b => b.addEventListener('click', () => { brandFilter = b.dataset.b; renderPage() }))
    document.getElementById('ms-add-btn')?.addEventListener('click', () => openEntryForm())
    document.getElementById('ms-ai')?.addEventListener('click', openAiRead)
    container.querySelectorAll('.ms-copy').forEach(b => b.addEventListener('click', () => openCopy(groups[+b.dataset.g])))
    document.getElementById('ms-export')?.addEventListener('click', () => exportToExcel(filtered.flatMap(s => {
      const items = normalizeItems(s.items)
      if (!items.length) return [{ ยี่ห้อ:s.brand, รุ่น:s.model, ระยะ:intervalLabel(s), รายการ:'', 'ราคาอะไหล่':0, 'ค่าแรง':0, รวม:0, หมายเหตุ:s.notes||'' }]
      return items.map(it => ({ ยี่ห้อ:s.brand, รุ่น:s.model, ระยะ:intervalLabel(s), รายการ:it.name, 'ราคาอะไหล่':it.partPrice||0, 'ค่าแรง':it.laborPrice||0, รวม:(it.partPrice||0)+(it.laborPrice||0), หมายเหตุ:s.notes||'' }))
    }), 'MaintenanceSchedule'))
    document.querySelectorAll('.ms-edit').forEach(btn => btn.addEventListener('click', () => {
      const s = schedules.find(x => x.id === btn.dataset.id); if (s) openEntryForm(s)
    }))
    document.querySelectorAll('.ms-del').forEach(btn => btn.addEventListener('click', async () => {
      const s = schedules.find(x => x.id === btn.dataset.id)
      if (!s) return
      const ok = await confirmDialog({ title: '🗑️ ลบระยะเช็ค', message: `ยืนยันลบ "${escHtml(carOf(s))} — ${escHtml(intervalLabel(s))}"?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      await softDelete('maintenance_schedules', s.id)
      deletedToast('maintenance_schedules', s.id, loadData, '🗑️ ลบแล้ว')
      await loadData()
    }))
  }

  function intervalLabel(s) {
    const parts = []
    if (s.intervalKm) parts.push(s.intervalKm.toLocaleString() + ' km')
    if (s.intervalMonths) parts.push(s.intervalMonths + ' เดือน')
    return parts.length ? parts.join(' / ') : '—'
  }

  function renderGroup(g, gi) {
    return `<div class="card" style="padding:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
        <span style="font-size:1.1rem">${BRAND_ICONS[g.brand]||'🏷️'}</span>
        <span style="font-weight:700;font-size:0.95rem">${escHtml(carOf(g))}</span>
        <span class="badge badge-secondary" style="font-size:0.65rem">${g.entries.length} ระยะ</span>
        <button class="btn btn-ghost btn-xs ms-copy" data-g="${gi}" style="margin-left:auto">📋 ใช้กับรุ่นอื่น</button>
      </div>
      <div class="table-wrap"><table class="tbl-cards">
        <thead><tr><th>ระยะ</th><th>รายการเช็ค/เปลี่ยน (อะไหล่ + ค่าแรง)</th><th>รวม</th><th></th></tr></thead>
        <tbody>
          ${g.entries.map(s => {
            const items = normalizeItems(s.items)
            return `<tr>
              <td style="white-space:nowrap;vertical-align:top"><span class="badge badge-primary" style="font-size:0.72rem">${escHtml(intervalLabel(s))}</span></td>
              <td style="font-size:0.8rem">
                ${items.map(it => `<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px dashed var(--border)">
                  <span>${escHtml(it.name)}</span>
                  <span style="color:var(--text-muted);white-space:nowrap;font-size:0.74rem">อะไหล่ ${formatCurrency(it.partPrice||0)} + ค่าแรง ${formatCurrency(it.laborPrice||0)}</span>
                </div>`).join('') || '<span style="color:var(--text-muted)">ไม่มีรายการ</span>'}
              </td>
              <td style="font-size:0.85rem;font-weight:700;color:var(--success);vertical-align:top;white-space:nowrap">${formatCurrency(itemsTotal(s.items))}</td>
              <td style="white-space:nowrap;vertical-align:top">
                <button class="btn btn-ghost btn-xs ms-edit" data-id="${s.id}" title="แก้ไข">✏️</button>
                <button class="btn btn-ghost btn-xs ms-del" data-id="${s.id}" title="ลบ">🗑️</button>
              </td>
            </tr>`
          }).join('')}
        </tbody>
      </table></div>
    </div>`
  }

  function bindModels(el, brandId, listId) {
    const fill = () => { el.querySelector('#' + listId).innerHTML = modelsOf(el.querySelector('#' + brandId).value).map(m => `<option value="${escHtml(m)}"></option>`).join('') }
    el.querySelector('#' + brandId).addEventListener('change', fill); fill()
  }
  const carFields = `<div class="grid-2">
      <div class="input-group"><label class="input-label">ยี่ห้อ *</label><select class="input" id="ma-brand">BRANDS</select></div>
      <div class="input-group"><label class="input-label">รุ่น *</label><input class="input" id="ma-model" list="ma-models" placeholder="เช่น S07"><datalist id="ma-models"></datalist></div>
    </div>`
  const carHtml = () => carFields.replace('BRANDS', BRANDS.map(b => `<option>${escHtml(b)}</option>`).join(''))
  const ownOf = (brand, model) => schedules.filter(s => sameBrand(s.brand, brand) && sameBrand(s.model, model))

  async function savePlan(brand, model, steps) {
    let ok = 0
    for (const s of steps) {
      const data = { brand, model, intervalKm: s.intervalKm || 0, intervalMonths: s.intervalMonths || 0, items: s.items }
      try { if (s.id) await updateDocData('maintenance_schedules', s.id, data); else await createDoc('maintenance_schedules', { ...data, notes: '' }); ok++ } catch { /* นับด้านล่าง */ }
    }
    showToast(ok === steps.length ? `✅ บันทึก ${ok} ระยะแล้ว` : `บันทึกได้ ${ok} จาก ${steps.length} ระยะ ลองใหม่อีกครั้ง`, ok === steps.length ? 'success' : 'warning')
    await loadData()
    return ok === steps.length
  }

  // คัดลอกตารางทั้งชุดไปอีกรุ่น (เช่น รุ่นย่อยที่ใช้ตารางเดียวกัน)
  function openCopy(g) {
    if (!g) return
    const { el, close } = openModal({
      title: `📋 ใช้ตารางของ ${carOf(g)} กับรุ่นอื่น`, size: 'sm',
      body: carHtml() + `<p style="font-size:.8rem;color:var(--text-muted);margin-top:10px">คัดลอก ${g.entries.length} ระยะ ระยะที่รุ่นปลายทางมีอยู่แล้วจะเพิ่มเฉพาะรายการที่ยังไม่มี</p>`,
      footer: '<button class="btn btn-secondary" id="mc-c">ยกเลิก</button><button class="btn btn-primary" id="mc-s">คัดลอก</button>',
    })
    bindModels(el, 'ma-brand', 'ma-models')
    el.querySelector('#mc-c').addEventListener('click', close)
    el.querySelector('#mc-s').addEventListener('click', async e => {
      const brand = el.querySelector('#ma-brand').value, model = el.querySelector('#ma-model').value.trim()
      if (!model) return showToast('เลือกรุ่นปลายทางก่อน', 'warning')
      if (sameBrand(brand, g.brand) && sameBrand(model, g.model)) return showToast('เป็นรุ่นเดียวกับต้นทาง', 'warning')
      e.target.disabled = true
      const steps = g.entries.map(s => ({ intervalKm: Number(s.intervalKm) || 0, intervalMonths: Number(s.intervalMonths) || 0, items: normalizeItems(s.items) }))
      if (await savePlan(brand, model, mergePlan(steps, ownOf(brand, model)))) close(); else e.target.disabled = false
    })
  }

  function openAiRead() {
    let plan = []
    const { el, close } = openModal({
      title: '📸 ให้ AI อ่านตารางเช็กระยะ', size: 'lg',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        ${carHtml()}
        <div class="input-group"><label class="input-label">รูปถ่ายหรือ PDF หน้าตารางในคู่มือ (เลือกได้หลายไฟล์)</label><input class="input" type="file" id="ma-files" accept="image/*,application/pdf" multiple></div>
        <div class="input-group"><label class="input-label">หรือวางข้อความจากตาราง</label><textarea class="input" id="ma-text" rows="3" placeholder="คัดลอกจาก Excel หรือเว็บมาวางได้เลย"></textarea></div>
        <div id="ma-out"></div>
      </div>`,
      footer: '<button class="btn btn-secondary" id="ma-c">ยกเลิก</button><button class="btn btn-secondary" id="ma-read">✨ อ่าน</button><button class="btn btn-primary" id="ma-save" disabled>💾 บันทึกที่เลือก</button>',
    })
    const $ = id => el.querySelector('#' + id)
    bindModels(el, 'ma-brand', 'ma-models')
    $('ma-c').addEventListener('click', close)
    $('ma-read').addEventListener('click', async () => {
      const files = [...$('ma-files').files], text = $('ma-text').value.trim()
      const brand = $('ma-brand').value, model = $('ma-model').value.trim()
      if (!model) return showToast('เลือกรุ่นรถก่อน', 'warning')
      if (!files.length && !text) return showToast('เลือกรูปหรือวางข้อความก่อน', 'warning')
      if (files.length > 6 || files.some(f => f.size > 15e6)) return showToast('ครั้งละไม่เกิน 6 ไฟล์ ไฟล์ละไม่เกิน 15 MB', 'warning')
      $('ma-read').disabled = true; $('ma-out').textContent = '⏳ กำลังอ่าน…'
      try {
        const { readDocumentAi } = await import('../../utils/ai.js')
        const parts = await Promise.all(files.map(async f => { const x = await shrinkImage(f); return { mimeType: x.type || 'image/jpeg', data: await toB64(x) } }))
        plan = mergePlan(parsePlan(await readDocumentAi({ files: parts, text, prompt: planPrompt(`${brand} ${model}`) })), ownOf(brand, model))
      } catch (e) {
        const { aiErrorText } = await import('../../utils/ai.js')
        plan = []; $('ma-out').textContent = aiErrorText(e); $('ma-read').disabled = false; $('ma-save').disabled = true; return
      }
      $('ma-read').disabled = false; $('ma-save').disabled = !plan.length
      $('ma-out').innerHTML = plan.length ? `<div class="card" style="padding:10px 12px;border:1px solid var(--warning);font-size:.8rem;margin-bottom:8px">AI อ่านผิดได้ เทียบกับคู่มือก่อนบันทึก เอาเครื่องหมายออกจากระยะหรือรายการที่ไม่ใช่</div>
        ${plan.map((s, i) => `<details class="card" style="padding:8px 12px;margin-bottom:6px" ${i ? '' : 'open'}><summary style="cursor:pointer;min-height:32px"><label onclick="event.stopPropagation()" style="display:inline-flex;gap:8px;align-items:center"><input type="checkbox" class="ma-step" data-i="${i}" checked><b>${escHtml(s.label)}</b></label> <span style="font-size:.78rem;color:var(--text-muted)">${s.items.length} รายการ${s.id ? (s.added ? ` · มีอยู่แล้ว เพิ่มใหม่ ${s.added}` : ' · เหมือนที่มีอยู่') : ''}</span></summary>
          ${s.items.map((it, k) => `<label style="display:flex;gap:8px;align-items:center;padding:4px 0;font-size:.82rem"><input type="checkbox" class="ma-item" data-i="${i}" data-k="${k}" checked><span style="flex:1;overflow-wrap:anywhere">${escHtml(it.name)}</span>${it.partPrice || it.laborPrice ? `<span style="color:var(--text-muted);white-space:nowrap">${formatCurrency(it.partPrice + it.laborPrice)}</span>` : ''}</label>`).join('')}</details>`).join('')}` : 'ไม่พบตารางเช็กระยะ ลองถ่ายให้ตรงและชัดขึ้น หรือวางเป็นข้อความ'
    })
    $('ma-save').addEventListener('click', async () => {
      const brand = $('ma-brand').value, model = $('ma-model').value.trim()
      const on = (cls, i, k) => el.querySelector(`.${cls}[data-i="${i}"]${k === undefined ? '' : `[data-k="${k}"]`}`)?.checked
      const steps = plan.map((s, i) => ({ ...s, keep: on('ma-step', i), items: s.items.filter((_, k) => on('ma-item', i, k)) })).filter(s => s.keep && s.items.length)
      if (!model || !steps.length) return showToast('เลือกอย่างน้อย 1 ระยะ', 'warning')
      $('ma-save').disabled = true
      if (await savePlan(brand, model, steps)) close(); else $('ma-save').disabled = false
    })
    // เปลี่ยนรุ่นหลังอ่านแล้ว ต้องอ่านใหม่ เพราะเทียบกับตารางเดิมของรุ่นนั้น
    for (const id of ['ma-brand', 'ma-model']) $(id).addEventListener('change', () => { if (plan.length) { plan = []; $('ma-out').textContent = 'เปลี่ยนรุ่นแล้ว กดอ่านอีกครั้ง'; $('ma-save').disabled = true } })
  }

  function openEntryForm(existing = null) {
    const isEdit = !!existing
    let itemRows = normalizeItems(existing?.items).map(it => ({ ...it }))
    if (!itemRows.length) itemRows = [{ name: '', partPrice: 0, laborPrice: 0 }]

    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขระยะเช็ค' : '➕ เพิ่มระยะเช็คใหม่', size: 'lg',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ยี่ห้อ *</label>
            <select class="input" id="ms-brand">${keepOpt(existing?.brand, BRANDS, existing)}${BRANDS.map(b => `<option ${existing?.brand===b?'selected':''}>${escHtml(b)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">รุ่น *</label><input class="input" id="ms-model" list="ms-models" value="${escHtml(existing?.model||'')}" placeholder="เช่น S07"><datalist id="ms-models"></datalist></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ระยะทาง (กม.)</label><input class="input" type="number" id="ms-km" value="${__escA(existing?.intervalKm||'')}" placeholder="10000"></div>
          <div class="input-group"><label class="input-label">หรือ ระยะเวลา (เดือน)</label><input class="input" type="number" id="ms-months" value="${__escA(existing?.intervalMonths||'')}" placeholder="6"></div>
        </div>
        <div>
          <label class="input-label">รายการเช็ค/เปลี่ยน — ราคาอะไหล่ + ค่าแรง ต่อรายการ *</label>
          <div id="ms-items-wrap" style="display:flex;flex-direction:column;gap:6px;margin-top:6px"></div>
          <button type="button" class="btn btn-secondary btn-sm" id="ms-add-item" style="margin-top:8px">+ เพิ่มรายการ</button>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:16px;padding:8px 0;border-top:1px solid var(--border);font-size:0.85rem">
          <span>รวมค่าอะไหล่: <strong id="ms-sum-part">฿0</strong></span>
          <span>รวมค่าแรง: <strong id="ms-sum-labor">฿0</strong></span>
          <span>ยอดรวมทั้งหมด: <strong id="ms-sum-total" style="color:var(--success)">฿0</strong></span>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="ms-notes" value="${escHtml(existing?.notes||'')}" placeholder="หมายเหตุ (ถ้ามี)"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="ms-c">ยกเลิก</button><button class="btn btn-primary" id="ms-s">💾 บันทึก</button>`
    })

    bindModels(el, 'ms-brand', 'ms-models')

    function renderItemRows() {
      const wrap = el.querySelector('#ms-items-wrap')
      wrap.innerHTML = itemRows.map((it, i) => `
        <div style="display:flex;gap:6px;align-items:center" data-row="${i}">
          <input class="input ms-item-name" data-i="${i}" placeholder="เช่น น้ำมันเครื่อง" value="${escHtml(it.name)}" style="flex:2">
          <input class="input ms-item-part" data-i="${i}" type="number" placeholder="ราคาอะไหล่" value="${__escA(it.partPrice || '')}" style="flex:1">
          <input class="input ms-item-labor" data-i="${i}" type="number" placeholder="ค่าแรง" value="${__escA(it.laborPrice || '')}" style="flex:1">
          <button type="button" class="btn btn-ghost btn-xs ms-item-del" data-i="${i}" title="ลบรายการนี้">🗑️</button>
        </div>
      `).join('')
      wrap.querySelectorAll('.ms-item-name').forEach(inp => inp.addEventListener('input', e => { itemRows[+e.target.dataset.i].name = e.target.value }))
      wrap.querySelectorAll('.ms-item-part').forEach(inp => inp.addEventListener('input', e => { itemRows[+e.target.dataset.i].partPrice = +e.target.value || 0; updateSums() }))
      wrap.querySelectorAll('.ms-item-labor').forEach(inp => inp.addEventListener('input', e => { itemRows[+e.target.dataset.i].laborPrice = +e.target.value || 0; updateSums() }))
      wrap.querySelectorAll('.ms-item-del').forEach(btn => btn.addEventListener('click', () => {
        if (itemRows.length <= 1) { itemRows[0] = { name: '', partPrice: 0, laborPrice: 0 } } else { itemRows.splice(+btn.dataset.i, 1) }
        renderItemRows(); updateSums()
      }))
      updateSums()
    }
    function updateSums() {
      const sumPart = itemRows.reduce((a, it) => a + (it.partPrice || 0), 0)
      const sumLabor = itemRows.reduce((a, it) => a + (it.laborPrice || 0), 0)
      el.querySelector('#ms-sum-part').textContent = formatCurrency(sumPart)
      el.querySelector('#ms-sum-labor').textContent = formatCurrency(sumLabor)
      el.querySelector('#ms-sum-total').textContent = formatCurrency(sumPart + sumLabor)
    }
    renderItemRows()

    el.querySelector('#ms-add-item').addEventListener('click', () => { itemRows.push({ name: '', partPrice: 0, laborPrice: 0 }); renderItemRows() })
    el.querySelector('#ms-c').addEventListener('click', close)
    el.querySelector('#ms-s').addEventListener('click', async () => {
      const brand = el.querySelector('#ms-brand').value
      const model = el.querySelector('#ms-model').value.trim()
      const intervalKm = +el.querySelector('#ms-km').value || 0
      const intervalMonths = +el.querySelector('#ms-months').value || 0
      const items = itemRows.filter(it => it.name.trim()).map(it => ({ name: it.name.trim(), partPrice: it.partPrice || 0, laborPrice: it.laborPrice || 0 }))
      if (!model) return showToast('❗ กรุณาระบุรุ่นรถ', 'warning')
      if (!items.length) return showToast('❗ กรุณาระบุรายการเช็ค/เปลี่ยนอย่างน้อย 1 รายการ', 'warning')
      if (!intervalKm && !intervalMonths) return showToast('❗ กรุณาระบุระยะทางหรือระยะเวลาอย่างน้อย 1 อย่าง', 'warning')
      const data = { brand, model, intervalKm, intervalMonths, items, notes: el.querySelector('#ms-notes').value.trim() }
      try {
        if (isEdit) await updateDocData('maintenance_schedules', existing.id, data)
        else await createDoc('maintenance_schedules', data)
      } catch { return showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
      showToast(isEdit ? '✅ แก้ไขแล้ว' : '✅ เพิ่มระยะเช็คแล้ว', 'success'); close(); await loadData()
    })
  }

  await loadData()
}

