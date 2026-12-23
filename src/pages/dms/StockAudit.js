import { carOf } from '../../utils/carLabel.js'
/**
 * Stock Audit — ตรวจนับรถจริง vs ระบบ
 * Route: /dms/stock-audit
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, updateDocData, createDoc, seedDemoData } from '../../core/db.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getState } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const LOCATIONS = ['โชว์รูม', 'ลานหลัง A', 'ลานหลัง B', 'ศูนย์บริการ', 'อื่นๆ']

// (v1.0.2441) รอบตรวจนับล่าสุดมาจากที่บันทึกจริงใน stock_audits (เดิมเป็นข้อความตายตัว "30 วันก่อน ครบ 100%")
const auditResult = a => `พบ ${a.found}/${a.total} คัน${a.missing?.length ? ` · หาไม่เจอ ${a.missing.length}` : ''}${a.moved ? ` · ย้ายตำแหน่ง ${a.moved}` : ''}${a.extra?.length ? ` · ไม่มีในระบบ ${a.extra.length}` : ''}${a.place ? ` · เฉพาะ${a.place}` : a.partial ? ' · นับบางส่วน' : ''}`

export default async function StockAuditPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let stock = []
  let audits = []
  let auditStarted = false
  let loading = true

  async function loadData() {
    loading = true
    try {
      // เดิม query collection 'stock_audit' ที่ไม่มีใครเขียนข้อมูลจริงลงไปเลย ทำให้การนับสต็อกไม่มีวันตรง
      // กับรถจริงในระบบ แก้ให้ตรวจนับเทียบกับ 'vehicles' จริง (เขียนโดย Stock.js) — เก็บ checked/foundLoc
      // เป็น field เสริมบนตัวเอกสารรถจริงเลย (ไม่แยก collection) กันไม่ให้ audit หลุดจากสต็อกจริงอีก
      // ไม่รวมรถที่ขายแล้ว/ลบแล้ว เพราะไม่ได้อยู่ในโชว์รูมให้เดินตรวจนับจริง
      audits = (await listDocs('stock_audits', companyScopeFilters(), 'createdAt', 'desc', 24).catch(() => [])).filter(a => !a.deleted && a.date).sort((a, b) => String(b.date).localeCompare(String(a.date)))
      const docs = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'asc', 300)
      stock = docs.filter(v => !v.deleted && v.status !== 'sold').map(v => ({
        id: v.id,
        vin: v.vin || '-',
        model: carOf(v),
        systemLoc: v.location || '-',
        checked: v.auditChecked || false,
        foundLoc: v.auditFoundLoc || null,
      }))
    } catch (e) { stock = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const checked = stock.filter(s => s.checked)
    const pct = stock.length ? Math.round(checked.length / stock.length * 100) : 0
    const mismatched = checked.filter(s => s.foundLoc && s.foundLoc !== s.systemLoc)
    const missing = checked.filter(s => s.foundLoc === 'ไม่พบ!')
    const done = checked.length === stock.length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📋 Stock Audit</div>
            <div class="page-subtitle">ตรวจนับรถจริง vs ระบบ — ทำทุกเดือน</div>
          </div>
          <div class="page-actions">
            ${!auditStarted ? `<button class="btn btn-primary" id="start-btn">▶️ เริ่มตรวจนับรอบใหม่</button>` :
              done ? `<button class="btn btn-success" id="finish-btn">✅ ปิดรอบตรวจนับ</button>` : ''}
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚗 รถในระบบ', stock.length + ' คัน', 'primary')}
          ${kpi('✅ ตรวจแล้ว', checked.length + '/' + stock.length + ' (' + pct + '%)', done ? 'success' : 'warning')}
          ${kpi('📍 ผิดตำแหน่ง', mismatched.length, mismatched.length > 0 ? 'warning' : 'success')}
          ${kpi('🚨 หาไม่เจอ', missing.length, missing.length > 0 ? 'danger' : 'success')}
        </div>

        ${!auditStarted ? `
          ${(() => { const t = todayBangkok(), y = t.slice(0, 4); const doneDec = audits.some(a => String(a.date).startsWith(y + '-12')); return t.slice(5, 7) === '12' && !doneDec ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;--tone:var(--warning);font-size:0.82rem">🗓 ใกล้สิ้นปี — ตรวจนับรถจริงก่อน 31/12 แล้วกด 📥 ส่งออกผลตรวจนับ ให้บัญชีใช้ปิดงบปี ${Number(y) + 543}</div>` : '' })()}
          <div class="card" style="padding:24px;text-align:center">
            <div style="font-size:2rem;margin-bottom:8px">📋</div>
            ${audits[0] ? `<div style="font-weight:700;margin-bottom:4px">รอบล่าสุด: ${formatDate(audits[0].date)}</div>
            <div style="font-size:0.8rem;color:var(--text-muted)">ผล: ${escHtml(auditResult(audits[0]))}</div>` : `<div style="font-weight:700;margin-bottom:4px">ยังไม่เคยปิดรอบตรวจนับในระบบ</div>`}
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:10px">💡 เดินตรวจตาม VIN ทีละคัน — ระบุตำแหน่งจริงที่พบ</div>
          </div>
          ${audits.length ? `<div class="card" style="padding:12px 14px;margin-top:12px"><div style="font-weight:700;font-size:0.85rem;margin-bottom:6px">🗂 รอบที่ผ่านมา</div>${audits.slice(0, 12).map(a => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-subtle);font-size:0.8rem"><span>${formatDate(a.date)} · ${escHtml(auditResult(a))}${a.by ? ` · ${escHtml(a.by)}` : ''}</span><button class="btn btn-xs btn-secondary audit-xls" data-id="${escHtml(a.id)}">📥 ส่งออก</button></div>`).join('')}</div>` : ''}
        ` : `
          ${missing.length > 0 ? `
            <div style="padding:10px 14px;background:var(--danger)11;border:1px solid var(--danger)33;border-radius:var(--radius);margin-bottom:12px;font-size:0.78rem">
              🚨 <strong>หาไม่เจอ:</strong> ${missing.map(s => escHtml(s.model) + ' (' + escHtml(s.vin) + ')').join(' · ')} — แจ้งผู้จัดการด่วน + เช็คกล้องวงจรปิด
            </div>
          ` : ''}
          <div style="margin-bottom:12px">
            <div style="background:var(--surface-2);border-radius:4px;height:10px">
              <div style="width:${pct}%;background:var(--${done?'success':'primary'});height:10px;border-radius:4px;transition:width .3s"></div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${stock.map(s => {
              const mismatch = s.checked && s.foundLoc && s.foundLoc !== s.systemLoc && s.foundLoc !== 'ไม่พบ!'
              const notFound = s.foundLoc === 'ไม่พบ!'
              return `<div class="card" style="padding:11px 14px;--tone:var(--${!s.checked?'border':notFound?'danger':mismatch?'warning':'success'})">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <div>
                    <div style="font-weight:700;font-size:0.83rem">${escHtml(s.model)}</div>
                    <div style="font-size:0.68rem;color:var(--text-muted)">${s.vin ? `VIN ${escHtml(s.vin)} · ` : ''}ระบบ: 📍 ${escHtml(s.systemLoc)}</div>
                    ${s.checked ? `<div style="font-size:0.7rem;color:var(--${notFound?'danger':mismatch?'warning':'success'})">
                      ${notFound ? '🚨 ไม่พบรถ!' : mismatch ? `⚠️ พบที่ "${s.foundLoc}" (ระบบว่า ${escHtml(s.systemLoc)}) — อัปเดตระบบแล้ว` : '✅ พบตรงตำแหน่ง'}
                    </div>` : ''}
                  </div>
                  ${!s.checked ? `
                    <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">
                      ${LOCATIONS.map(loc => `<button class="btn btn-xs ${loc===s.systemLoc?'btn-success':'btn-secondary'} found-btn" data-id="${escHtml(s.id)}" data-loc="${loc}">${loc===s.systemLoc?'✓ ':''}${loc}</button>`).join('')}
                      <button class="btn btn-xs btn-danger found-btn" data-id="${escHtml(s.id)}" data-loc="ไม่พบ!">🚨 ไม่พบ</button>
                    </div>
                  ` : `<button class="btn btn-xs btn-secondary recheck-btn" data-id="${escHtml(s.id)}">↺</button>`}
                </div>
              </div>`
            }).join('')}
          </div>
        `}
      </div>
    `

    container.querySelectorAll('.audit-xls').forEach(b => b.addEventListener('click', () => {
      const a = audits.find(x => x.id === b.dataset.id); if (!a) return
      exportToExcel((a.rows || []).map(r => ({ 'รุ่น': r.model, 'VIN': r.vin, 'ตำแหน่งในระบบ': r.systemLoc, 'พบที่': r.foundLoc === 'ไม่พบ!' ? 'ไม่พบ' : r.foundLoc || '-' })), `StockAudit_${a.date}`)
    }))
    document.getElementById('start-btn')?.addEventListener('click', () => { auditStarted = true; showToast('▶️ เริ่มตรวจนับ — เดินเช็คทีละคัน', 'primary'); renderPage() })
    document.getElementById('finish-btn')?.addEventListener('click', async () => {
      try {
        // ปิดรอบ: รถที่พบตำแหน่งไม่ตรง → อัปเดต location จริงของรถใน 'vehicles' เลย (ไม่ใช่แค่ field ตรวจนับ)
        // ให้สต็อกจริงตรงกับที่เจอจริงหลังตรวจนับเสร็จ แล้วล้าง flag ตรวจนับเพื่อเริ่มรอบถัดไปได้
        // (v1.0.2441) เก็บผลรอบนี้ไว้ (วันที่ จำนวน คันที่หาไม่เจอ รายการรถ) — ส่งออกให้บัญชีได้ภายหลัง
        const u = getState('user') || {}
        await createDoc('stock_audits', {
          date: todayBangkok(), total: stock.length, found: stock.length - missing.length, moved: mismatched.length,
          missing: missing.map(s => ({ vin: s.vin, model: s.model })),
          rows: stock.map(s => ({ vin: s.vin, model: s.model, systemLoc: s.systemLoc, foundLoc: s.foundLoc || '' })),
          by: u.displayName || u.email || '',
        }).catch(() => null)
        await Promise.all(stock.map(s => updateDocData('vehicles', s.id, {
          location: (s.foundLoc && s.foundLoc !== 'ไม่พบ!') ? s.foundLoc : s.systemLoc,
          auditChecked: false,
          auditFoundLoc: null,
        })))
        showToast(`✅ ปิดรอบ — ครบ ${stock.length - missing.length}/${stock.length} คัน${mismatched.length > 0 ? ' อัปเดตตำแหน่ง ' + mismatched.length + ' คัน' : ''} — บันทึกรายงาน`, 'success')
        auditStarted = false
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    container.querySelectorAll('.found-btn').forEach(b => b.addEventListener('click', async () => {
      const s = stock.find(x => x.id === b.dataset.id)
      if (!s) return
      try { await updateDocData('vehicles', s.id, { auditChecked: true, auditFoundLoc: b.dataset.loc }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.recheck-btn').forEach(b => b.addEventListener('click', async () => {
      const s = stock.find(x => x.id === b.dataset.id)
      if (!s) return
      try { await updateDocData('vehicles', s.id, { auditChecked: false, auditFoundLoc: null }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  await loadData()
}

