/**
 * Sales Budget — เป้าทั้งปี (คัน + ยอดเงิน) + งบแถม
 * Route: /finance/sales-budget
 * (v1.0.2417) เขียนใหม่: เลือกปีได้ (ปีก่อน/ปีนี้/ปีหน้า) · ตั้งเป้าปีหน้าได้ตั้งแต่ ต.ค. · ยังไม่ตั้ง = บอกตรงๆ
 *   (เดิมโชว์เป้าตัวอย่าง 9 ล้าน ฯลฯ เหมือนเป้าจริง) · แก้ได้ทุกเดือน (เดิมแก้ได้แค่เดือนที่ผ่านมาแล้ว)
 *   · ช่อง "คัน" ที่หน้าคาดการณ์ส่งมอบ/ตัวชี้วัดใช้ (เดิมไม่มีที่กรอก) · ปุ่มเดียว: ใช้เป้าปีก่อน / ตั้งจากยอดจริงปีก่อน +%
 * เก็บใน Firestore 'sales_budgets' 1 เอกสารต่อปี { year, targets[12], units[12], focBudget[12] }
 */
import { getSalesData, listDocs, createDoc, updateDocData, readDoc, setDocData } from '../../core/db.js'
import { planToDate } from '../../utils/yearSummary.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as esc } from '../../utils/escape.js'
import { actualByMonthOf, copyPlan, planFromActual, hasPlan, sum12, splitMonthly } from '../../utils/yearPlan.js'
import { SALES_TARGETS_COLLECTION } from '../../utils/salesTargets.js'
import { confirmDialog } from '../../utils/modal.js'

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const zeros = () => Array(12).fill(0)
const be = y => y + 543
// ยอดเงินในการ์ดสรุป: ล้านบาทแบบสั้น (เลขเต็ม 9 หลักล้นการ์ดบนมือถือ)
const baht = v => (Math.abs(v) >= 1e6 ? '฿' + (v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ล้าน' : formatCurrency(v))
const n0 = v => Number(String(v ?? '').replace(/[,\s฿]/g, '')) || 0

async function loadYear(year) {
  try {
    const docs = await listDocs('sales_budgets', [['year', '==', year], ...companyScopeFilters()], 'createdAt', 'asc', 1)
    return docs[0] || null
  } catch { return null }
}

export default async function SalesBudgetPage(container) {
  const myGen = container.__routerGen
  const today = todayBangkok()
  const thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1
  // ปีหน้าให้ตั้งล่วงหน้าได้ตั้งแต่ ต.ค.
  const years = [thisYear - 1, thisYear, ...(thisMonth >= 9 ? [thisYear + 1] : [])]
  const qy = Number(new URLSearchParams(location.search).get('y'))
  let year = years.includes(qy) ? qy : thisYear
  let doc = null, prevDoc = null
  let plan = { targets: zeros(), units: zeros(), focBudget: zeros() }
  let rows = []
  let tab = 'sales'
  let editMode = false, draftNote = ''
  let uplift = 10

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  try { rows = await getSalesData() } catch { showToast('❗ โหลดยอดขายจริงไม่สำเร็จ', 'error') }
  if (container.__routerGen !== myGen) return

  async function loadPlan() {
    ;[doc, prevDoc] = await Promise.all([loadYear(year), loadYear(year - 1)])
    if (container.__routerGen !== myGen) return
    const a = v => (Array.isArray(v) && v.length === 12 ? v.map(n0) : zeros())
    plan = { targets: a(doc?.targets), units: a(doc?.units), focBudget: a(doc?.focBudget) }
    editMode = false; draftNote = ''
    render()
  }

  const actual = () => actualByMonthOf(rows, year)
  const isSet = () => hasPlan(doc)

  function suggestionCard() {
    if (isSet() || editMode) return ''
    const fromCopy = copyPlan(prevDoc, uplift)
    const fromActual = planFromActual(actualByMonthOf(rows, year - 1), uplift)
    return `<div class="card" style="padding:16px;margin-bottom:14px;--tone:var(--primary)">
      <div style="font-weight:800;font-size:1rem;margin-bottom:4px">🎯 ยังไม่ได้ตั้งเป้าปี ${be(year)}</div>
      <div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:10px;line-height:1.6">หน้าภาพรวม ตัวชี้วัด และคาดการณ์ส่งมอบจะขึ้น "ยังไม่ได้ตั้งเป้า" จนกว่าจะตั้ง — กดปุ่มเดียวให้ระบบร่างให้ แล้วแก้ตัวเลขก่อนบันทึกได้</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
        <label for="sb-uplift" style="font-size:0.84rem">เพิ่มจากปีก่อน</label>
        <input id="sb-uplift" class="input" inputmode="decimal" style="width:76px;text-align:right" value="${uplift}"> <span style="font-size:0.84rem">%</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${fromCopy ? `<button class="btn btn-primary mgr-only" id="sb-copy">📋 ใช้เป้าปี ${be(year - 1)} +${uplift}%</button>` : ''}
        ${fromActual ? `<button class="btn ${fromCopy ? 'btn-secondary' : 'btn-primary'} mgr-only" id="sb-fromactual">✨ ตั้งจากยอดส่งมอบจริงปี ${be(year - 1)} +${uplift}%</button>` : ''}
        <button class="btn btn-secondary mgr-only" id="sb-manual">✏️ กรอกเอง</button>
      </div>
      ${!fromCopy && !fromActual ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px">ปี ${be(year - 1)} ยังไม่มีเป้าหรือยอดส่งมอบในระบบ จึงร่างให้ไม่ได้ — กรอกเองได้เลย</div>` : ''}
    </div>`
  }

  function kpis() {
    const a = actual()
    const tU = sum12(plan.units), tR = sum12(plan.targets), aU = sum12(a.units), aR = sum12(a.revenue)
    const pctU = tU > 0 ? Math.round(aU / tU * 100) : null, pctR = tR > 0 ? Math.round(aR / tR * 100) : null
    const tone = p => (p == null ? 'text-muted' : p >= 100 ? 'success' : p >= 80 ? 'warning' : 'danger')
    const card = (t, v, c, sub = '') => `<div class="kpi-card"><div class="kpi-title">${t}</div><div class="kpi-value" style="color:var(--${c})">${v}</div>${sub ? `<div style="font-size:0.74rem;color:var(--text-muted)">${sub}</div>` : ''}</div>`
    return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px">
      ${card('🚗 เป้าส่งมอบทั้งปี', tU ? tU.toLocaleString() + ' คัน' : '—', 'primary', (() => {
        // (v1.0.2443) ปีนี้: แผนสะสมถึงเดือนนี้ เทียบที่ส่งจริง
        const t = todayBangkok(), y = Number(t.slice(0, 4))
        if (!tU || year !== y) return ''
        const m = Number(t.slice(5, 7)), planTo = planToDate(plan.units || [], m, t), d = aU - planTo
        return `แผนถึงวันนี้ ${planTo} คัน · ${d >= 0 ? `นำ ${d}` : `ตามหลัง ${-d}`}`
      })())}
      ${card('✅ ส่งมอบแล้ว', aU.toLocaleString() + ' คัน', 'success', pctU != null ? `ทำได้ ${pctU}%` : '')}
      ${card('🎯 เป้ายอดเงินทั้งปี', tR ? baht(tR) : '—', 'primary')}
      ${card('💰 ยอดส่งมอบจริง', baht(aR), tone(pctR), pctR != null ? `ทำได้ ${pctR}%` : '')}
    </div>`
  }

  const cell = (id, v) => `<input class="input sb-in" id="${id}" inputmode="numeric" aria-label="${id}" style="width:100%;max-width:150px;min-width:64px;text-align:right;padding:4px 6px" value="${v ? Number(v).toLocaleString() : ''}" placeholder="0">`

  function salesTab() {
    const a = actual()
    // ตอนแก้: เหลือ 3 คอลัมน์ (เดือน · คัน · ยอดเงิน) ให้พอดีจอมือถือ ไม่ต้องเลื่อนข้าง
    if (editMode) return `<div class="card" style="padding:0;overflow-x:auto"><table>
      <thead><tr><th>เดือน</th><th class="text-right">เป้า (คัน)</th><th class="text-right">เป้ายอดเงิน (บาท)</th></tr></thead>
      <tbody>${MONTHS_TH.map((mo, m) => `<tr><td><strong>${mo}</strong></td><td class="text-right">${cell('u-' + m, plan.units[m])}</td><td class="text-right">${cell('t-' + m, plan.targets[m])}</td></tr>`).join('')}</tbody>
    </table></div>`
    const cur = year === thisYear ? thisMonth : -1
    const body = MONTHS_TH.map((mo, m) => {
      const tu = plan.units[m], tr = plan.targets[m], au = a.units[m], ar = a.revenue[m]
      const pct = tu > 0 ? Math.round(au / tu * 100) : tr > 0 ? Math.round(ar / tr * 100) : null
      const future = year > thisYear || (year === thisYear && m > thisMonth)
      const badge = pct == null || (future && !au) ? '<span style="color:var(--text-muted)">—</span>' : `<span class="badge badge-${pct >= 100 ? 'success' : pct >= 80 ? 'warning' : 'danger'}">${pct}%</span>`
      return `<tr style="${m === cur ? 'background:var(--surface-2)' : ''}">
        <td><strong>${mo}</strong>${m === cur ? ' <span style="font-size:0.68rem;color:var(--primary)">◀ เดือนนี้</span>' : ''}</td>
        <td class="text-right">${tu ? tu + ' คัน' : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td class="text-right">${au ? au + ' คัน' : future ? '' : '0'}</td>
        <td class="text-right">${tr ? formatCurrency(tr) : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td class="text-right">${ar ? formatCurrency(ar) : future ? '' : '฿0'}</td>
        <td class="text-right">${badge}</td></tr>`
    }).join('')
    return `<div class="card" style="padding:0;overflow-x:auto"><table data-cards>
      <thead><tr><th>เดือน</th><th class="text-right">เป้า (คัน)</th><th class="text-right">ส่งมอบจริง</th><th class="text-right">เป้ายอดเงิน</th><th class="text-right">ยอดจริง</th><th class="text-right">ทำได้</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr style="background:var(--surface-2);font-weight:800"><td>รวม</td><td class="text-right">${sum12(plan.units) || '—'}</td><td class="text-right">${sum12(a.units)}</td><td class="text-right">${sum12(plan.targets) ? formatCurrency(sum12(plan.targets)) : '—'}</td><td class="text-right">${formatCurrency(sum12(a.revenue))}</td><td></td></tr></tfoot>
    </table></div>
    <div style="font-size:0.76rem;color:var(--text-muted);margin-top:8px;padding:0 4px">ยอดจริง = ใบจองที่ส่งมอบ/ตัดตัวเลขแล้วในเดือนนั้น · เป้า "คัน" ใช้ในหน้าคาดการณ์ส่งมอบ ตัวชี้วัดการขาย และรายงาน LINE</div>`
  }

  function focTab() {
    const a = actual()
    const body = MONTHS_TH.map((mo, m) => {
      const b = plan.focBudget[m], used = a.foc[m]
      const pct = b > 0 ? Math.round(used / b * 100) : null
      return `<tr><td><strong>${mo}</strong></td>
        <td class="text-right">${editMode ? cell('f-' + m, b) : b ? formatCurrency(b) : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td class="text-right">${used ? formatCurrency(used) : '-'}</td>
        <td class="text-right">${pct == null ? '—' : `<span class="badge badge-${pct > 100 ? 'danger' : pct >= 80 ? 'warning' : 'success'}">${pct}%</span>`}</td>
        <td class="text-right">${b ? formatCurrency(b - used) : '—'}</td></tr>`
    }).join('')
    return `<div class="card" style="padding:0;overflow-x:auto"><table data-cards>
      <thead><tr><th>เดือน</th><th class="text-right">งบแถม</th><th class="text-right">ใช้จริง</th><th class="text-right">%</th><th class="text-right">คงเหลือ</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr style="background:var(--surface-2);font-weight:800"><td>รวม</td><td class="text-right">${formatCurrency(sum12(plan.focBudget))}</td><td class="text-right">${formatCurrency(sum12(a.foc))}</td><td></td><td class="text-right">${formatCurrency(sum12(plan.focBudget) - sum12(a.foc))}</td></tr></tfoot>
    </table></div>
    <div style="font-size:0.76rem;color:var(--text-muted);margin-top:8px;padding:0 4px">ใช้จริง = ช่อง "งบที่ใช้" ในใบจองที่ส่งมอบแล้ว</div>`
  }

  // (v1.0.2444) แบ่งเป้าคันรายเดือนของปีนี้/ปีหน้าให้เซลส์ตามสัดส่วนส่งมอบ 12 เดือนล่าสุด → sales_targets/{YYYY-MM}
  function splitPlan() {
    const t = todayBangkok(), y = Number(t.slice(0, 4))
    if (year < y || !sum12(plan.units)) return null
    const from = year === y ? Number(t.slice(5, 7)) - 1 : 0
    const since = `${y - 1}-${t.slice(5, 10)}`
    const shares = {}
    for (const r of rows) {
      if (!r?.delivered || !r.salesName || String(r.soldDate || r.date || '') < since) continue
      shares[r.salesName] = (shares[r.salesName] || 0) + 1
    }
    if (!Object.keys(shares).length) return null
    const months = []
    for (let i = from; i < 12; i++) months.push({ ym: `${year}-${String(i + 1).padStart(2, '0')}`, split: splitMonthly(plan.units[i], shares) })
    const perYear = Object.fromEntries(Object.keys(shares).map(n => [n, months.reduce((a, m) => a + (m.split[n] || 0), 0)]))
    return { months, perYear, shares }
  }

  function personTab() {
    const per = {}
    for (const r of rows) {
      if (!r?.delivered || String(r.soldDate || r.date || '').slice(0, 4) !== String(year)) continue // (v1.0.3249) ปีของวันตัดตัวเลข
      const k = r.salesName || 'ไม่ระบุ'
      per[k] = per[k] || { units: 0, revenue: 0 }
      per[k].units++; per[k].revenue += Number(r.salePrice) || 0
    }
    const list = Object.entries(per).sort((a, b) => b[1].units - a[1].units || b[1].revenue - a[1].revenue)
    if (!list.length) return `<div class="card"><div class="empty-state"><div class="empty-icon">👤</div><div class="empty-title">ปี ${be(year)} ยังไม่มีรถส่งมอบ</div></div></div>`
    const tot = list.reduce((s, [, v]) => s + v.units, 0)
    return `<div class="card" style="padding:0;overflow-x:auto"><table data-cards>
      <thead><tr><th>เซลส์</th><th class="text-right">ส่งมอบ</th><th class="text-right">ยอดเงิน</th><th class="text-right">สัดส่วน</th></tr></thead>
      <tbody>${list.map(([n, v]) => `<tr><td><strong>${esc(n)}</strong></td><td class="text-right">${v.units} คัน</td><td class="text-right">${formatCurrency(v.revenue)}</td><td class="text-right">${Math.round(v.units / tot * 100)}%</td></tr>`).join('')}</tbody>
    </table></div>
    <div style="font-size:0.76rem;color:var(--text-muted);margin-top:8px;padding:0 4px">เป้ารายคนตั้งเป็นรายเดือนที่หน้า <a href="/crm/sales-income" data-link>รายได้รายเซลส์</a></div>` + splitCard()
  }
  function splitCard() {
    const sp = splitPlan()
    if (!sp) return ''
    return `<div class="card" style="padding:14px;margin-top:12px">
      <div style="font-weight:700;margin-bottom:4px">📋 แบ่งเป้าปี ${be(year)} ให้เซลส์รายเดือนในคลิกเดียว</div>
      <div style="font-size:0.8rem;color:var(--text-2);margin-bottom:8px">ตามสัดส่วนส่งมอบ 12 เดือนล่าสุด · ${esc(sp.months[0].ym.slice(5))}–12/${be(year)} · เดือนที่ตั้งเป้ารายคนไว้แล้วจะไม่ทับ</div>
      ${Object.entries(sp.perYear).sort((a, b) => b[1] - a[1]).map(([n, u]) => `<div style="display:flex;justify-content:space-between;font-size:0.84rem;padding:4px 0;border-bottom:1px solid var(--border-subtle)"><span>${esc(n)}</span><b>${u} คัน</b></div>`).join('')}
      <button class="btn btn-primary mgr-only" id="sb-split" style="margin-top:10px">📋 ตั้งเป้ารายเดือนให้ทุกคน</button>
    </div>`
  }

  function render() {
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div>
        <div class="page-title">🎯 เป้าทั้งปี & งบแถม</div>
        <div class="page-subtitle">เป้าส่งมอบ (คัน) + ยอดเงิน รายเดือน เทียบของจริง · งบแถม FOC</div>
      </div><div class="page-actions">
        ${editMode ? '<button class="btn btn-success mgr-only" id="sb-save">✅ บันทึกเป้า</button><button class="btn btn-secondary" id="sb-cancel">ยกเลิก</button>'
          : `${isSet() ? '<button class="btn btn-secondary mgr-only" id="sb-edit">✏️ แก้ไขเป้า</button>' : ''}<button class="btn btn-secondary" id="sb-export">📥 ส่งออก</button>`}
      </div></div></section>
      <div role="group" aria-label="เลือกปี" style="display:flex;gap:6px;margin-bottom:12px;overflow-x:auto">
        ${years.map(y => `<button class="btn btn-sm ${y === year ? 'btn-primary on' : 'btn-secondary'} sb-year" data-y="${y}">ปี ${be(y)}${y === thisYear ? ' (ปีนี้)' : y > thisYear ? ' (ปีหน้า)' : ''}</button>`).join('')}
      </div>
      ${draftNote ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;font-size:0.84rem;--tone:var(--warning)">📝 ${esc(draftNote)} — ตรวจตัวเลขแล้วกด ✅ บันทึกเป้า</div>` : ''}
      ${suggestionCard()}
      ${kpis()}
      <div role="group" aria-label="มุมมอง" style="display:flex;gap:6px;margin-bottom:12px;overflow-x:auto">
        <button class="btn btn-sm ${tab === 'sales' ? 'btn-primary on' : 'btn-secondary'} sb-tab" data-t="sales">🚗 เป้ารายเดือน</button>
        <button class="btn btn-sm ${tab === 'foc' ? 'btn-primary on' : 'btn-secondary'} sb-tab" data-t="foc">🎁 งบแถม</button>
        <button class="btn btn-sm ${tab === 'person' ? 'btn-primary on' : 'btn-secondary'} sb-tab" data-t="person">👤 แยกเซลส์</button>
      </div>
      ${tab === 'sales' ? salesTab() : tab === 'foc' ? focTab() : personTab()}
      ${editMode ? `<div class="card" style="position:sticky;bottom:calc(var(--bottom-nav-h, 0px) + 8px);margin-top:12px;padding:10px;display:flex;gap:8px;z-index:5">
        <button class="btn btn-success mgr-only mgr-only" id="sb-save2" style="flex:1">✅ บันทึกเป้าปี ${be(year)}</button><button class="btn btn-secondary" id="sb-cancel2">ยกเลิก</button></div>` : ''}
    </div>`
    bind()
  }

  function readInputs() {
    for (let m = 0; m < 12; m++) {
      const u = container.querySelector('#u-' + m), t = container.querySelector('#t-' + m), f = container.querySelector('#f-' + m)
      if (u) plan.units[m] = Math.max(0, Math.round(n0(u.value)))
      if (t) plan.targets[m] = Math.max(0, n0(t.value))
      if (f) plan.focBudget[m] = Math.max(0, n0(f.value))
    }
  }

  function startDraft(p, note) {
    plan = { targets: [...p.targets], units: [...p.units], focBudget: [...p.focBudget] }
    editMode = true; draftNote = note; tab = 'sales'
    render()
  }

  function bind() {
    const $ = s => container.querySelector(s)
    container.querySelectorAll('.sb-year').forEach(b => b.addEventListener('click', () => {
      if (editMode) readInputs()
      year = Number(b.dataset.y); loadPlan()
    }))
    $('#sb-split')?.addEventListener('click', async e => {
      const sp = splitPlan(); if (!sp) return
      if (!(await confirmDialog({ title: '📋 ตั้งเป้ารายคน', message: `ตั้งเป้ารายคน ${sp.months.length} เดือน (${Object.keys(sp.perYear).length} คน)? เดือนที่ตั้งไว้แล้วจะไม่ถูกแก้`, confirmText: '✅ ตั้งเป้า' }).catch(() => false))) return
      e.target.disabled = true
      let done = 0, skipped = 0
      for (const m of sp.months) {
        try {
          const cur = await readDoc(SALES_TARGETS_COLLECTION, m.ym).catch(() => null)
          if (cur?.targets && Object.values(cur.targets).some(v => Number(v) > 0)) { skipped++; continue }
          await setDocData(SALES_TARGETS_COLLECTION, m.ym, { month: m.ym, targets: Object.fromEntries(Object.entries(m.split).filter(([, v]) => v > 0)) })
          done++
        } catch {}
      }
      if (!done && !skipped) showToast('❗ บันทึกเป้ารายคนไม่สำเร็จ ลองใหม่อีกครั้ง', 'error')
      else showToast(`✅ ตั้งเป้ารายคนแล้ว ${done} เดือน${skipped ? ` · ข้าม ${skipped} เดือนที่ตั้งไว้แล้ว` : ''}`, 'success')
      e.target.disabled = false
    })
    container.querySelectorAll('.sb-tab').forEach(b => b.addEventListener('click', () => { if (editMode) readInputs(); tab = b.dataset.t; render() }))
    $('#sb-uplift')?.addEventListener('change', e => { uplift = Math.max(-50, Math.min(200, n0(e.target.value))); render() })
    $('#sb-copy')?.addEventListener('click', () => startDraft(copyPlan(prevDoc, uplift), `ร่างจากเป้าปี ${be(year - 1)} +${uplift}%`))
    $('#sb-fromactual')?.addEventListener('click', () => {
      const p = planFromActual(actualByMonthOf(rows, year - 1), uplift)
      startDraft(p, `ร่างจากยอดส่งมอบจริงปี ${be(year - 1)} +${uplift}%${p.filled ? ` (${p.filled} เดือนที่ไม่มีข้อมูลใช้ค่าเฉลี่ย)` : ''}`)
    })
    $('#sb-manual')?.addEventListener('click', () => { editMode = true; draftNote = ''; render() })
    $('#sb-edit')?.addEventListener('click', () => { editMode = true; render() })
    $('#sb-cancel')?.addEventListener('click', () => loadPlan())
    $('#sb-cancel2')?.addEventListener('click', () => loadPlan())
    $('#sb-save2')?.addEventListener('click', () => $('#sb-save')?.click())
    container.querySelectorAll('.sb-in').forEach(i => i.addEventListener('focus', () => i.select()))
    $('#sb-save')?.addEventListener('click', async e => {
      readInputs()
      const btn = e.currentTarget; btn.disabled = true
      const data = { targets: plan.targets, units: plan.units, focBudget: plan.focBudget }
      try {
        if (doc?.id) await updateDocData('sales_budgets', doc.id, data)
        else await createDoc('sales_budgets', { year, ...data, companyId: myEffectiveCompanyId() })
        showToast(`💾 บันทึกเป้าปี ${be(year)} แล้ว`, 'success')
        await loadPlan()
      } catch {
        btn.disabled = false
        showToast('บันทึกไม่สำเร็จ — เฉพาะผู้จัดการ/ฝ่ายการเงินตั้งเป้าได้', 'error')
      }
    })
    $('#sb-export')?.addEventListener('click', () => {
      const a = actual()
      exportToExcel(MONTHS_TH.map((mo, m) => ({
        เดือน: `${mo} ${be(year)}`, 'เป้า (คัน)': plan.units[m], 'ส่งมอบจริง (คัน)': a.units[m],
        เป้ายอดเงิน: plan.targets[m], ยอดจริง: a.revenue[m], งบแถม: plan.focBudget[m], แถมใช้จริง: a.foc[m],
      })), 'sales_budget_' + be(year))
    })
  }

  await loadPlan()
}
