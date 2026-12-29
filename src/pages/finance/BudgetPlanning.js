/**
 * วางแผนงบประมาณ — ตั้งงบรายเดือน เทียบกับของจริงที่ระบบดึงให้
 * Route: /finance/budget  (?y=2027 เลือกปี)
 * เก็บใน budget_planning (1 เอกสารต่อปี) เฉพาะงบ และยอดจริงของหมวดที่ระบบไม่มีข้อมูล
 */
import { navigate } from '../../core/router.js'
import { listDocs, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getState, showToast } from '../../core/store.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { MON_TH as MON } from '../../utils/monthShort.js'
import { openModal } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { loadMoney } from '../../utils/moneyLoad.js'
import { loadSalesBudget } from '../../utils/salesBudget.js'
import { BUDGET_CATS, budgetRows, budgetDoc, budgetActuals, budgetView } from '../../utils/budgetBook.js'

export default async function BudgetPlanningPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), nowYear = +today.slice(0, 4), nowMonth = +today.slice(5, 7)
  const qy = Number(new URLSearchParams(location.search).get('y')), year = qy >= nowYear - 1 && qy <= nowYear + 1 ? qy : nowYear
  const canManage = ['owner', 'admin', 'manager', 'finance'].includes(getState('role') || getState('user')?.role || 'staff')
  const upto = year < nowYear ? 12 : year > nowYear ? 0 : nowMonth
  let month = 0, docId = null, rows = [], act = null, missing = [], prev = null

  const read = async y => (await listDocs('budget_planning', [['year', '==', y], ...companyScopeFilters()], 'createdAt', 'asc', 1))[0] || null
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  let failed = false
  const [doc, last, sb, d] = await Promise.all([read(year).catch(() => { failed = true; return null }), read(year - 1).catch(() => null), loadSalesBudget(year),
    loadMoney(['sales', 'jobs', 'claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual', 'consign', 'used', 'policies'])])
  if (container.__routerGen !== myGen) return
  docId = doc?.id || null; prev = last; missing = failed ? ['งบที่ตั้งไว้', ...d.missing] : d.missing
  rows = budgetRows(doc, sb.targets); act = budgetActuals(d, year)

  async function save(next) {
    if (failed) { showToast('อ่านงบเดิมไม่ได้ จึงยังไม่บันทึกทับ ลองเปิดหน้านี้ใหม่', 'error'); return false }
    const body = budgetDoc(next)
    try {
      if (docId) await updateDocData('budget_planning', docId, body)
      else docId = await createDoc('budget_planning', { year, ...body, companyId: myEffectiveCompanyId() })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    rows = budgetRows(body, sb.targets); render()
    return true
  }

  function rowHtml(r) {
    const cost = r.cat !== 'revenue', base = r.budget, pct = base > 0 ? Math.round(r.actual / base * 100) : null
    // รายได้เทียบว่าควรได้เท่าไหร่ถึงเดือนนี้ · ค่าใช้จ่ายเทียบว่าใช้เกินที่วางไว้ถึงเดือนนี้ไหม
    const gap = r.actual - r.due, bad = r.due > 0 && (cost ? gap > 0 : gap < 0), tone = !(base > 0) ? 'text-muted' : bad ? (cost ? 'danger' : 'warning') : 'success'
    const say = !(base > 0) || !(r.due > 0) ? '' : Math.abs(gap) < 1 ? 'ตรงงบ' : cost ? (gap > 0 ? `เกินงบ ${formatCurrency(gap)}` : `ต่ำกว่างบ ${formatCurrency(-gap)}`) : gap > 0 ? `เกินเป้า ${formatCurrency(gap)}` : `ขาดอีก ${formatCurrency(-gap)}`
    return `<button class="bp-row" data-n="${escHtml(r.name)}" data-c="${r.cat}" ${canManage ? '' : 'disabled'} style="display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--border);padding:11px 2px;color:inherit;font:inherit;cursor:${canManage ? 'pointer' : 'default'}">
      <span style="display:flex;justify-content:space-between;gap:12px;font-size:0.86rem"><span style="min-width:0">${escHtml(r.label)}${r.fromTarget ? ' <span style="font-size:0.72rem;color:var(--text-muted)">ใช้เป้าขาย</span>' : ''}</span><b style="white-space:nowrap">${r.actual > 0 || r.key ? formatCurrency(r.actual) : '—'}</b></span>
      ${base > 0 ? `<span style="display:block;height:6px;border-radius:99px;background:var(--surface-2);overflow:hidden;margin:7px 0 5px"><span style="display:block;height:100%;width:${Math.min(100, pct)}%;background:var(--${tone})"></span></span>` : ''}
      <span style="display:flex;justify-content:space-between;gap:12px;font-size:0.76rem;color:var(--text-muted)"><span>${base > 0 ? `งบ ${formatCurrency(base)} · ${pct}%` : canManage ? 'แตะเพื่อตั้งงบ' : 'ยังไม่ตั้งงบ'}</span><span style="color:var(--${tone})">${say}</span></span>
    </button>`
  }

  function render() {
    const v = month ? budgetView(rows, act, month, month, year === nowYear && month > nowMonth ? 0 : year > nowYear ? 0 : month) : budgetView(rows, act, 1, 12, upto)
    const [rev, cogs, opex] = v.cats, spend = opex, left = spend.budget - spend.used // เทียบเฉพาะหมวดที่ตั้งงบแล้ว
    const copy = canManage && !rows.some(r => !r.fromTarget && r.budgets.some(Boolean)) && prev && budgetRows(prev).some(r => r.budgets.some(Boolean))
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🧮 งบประมาณปี ${year + 543}</div><div class="page-subtitle">ตั้งงบ แล้วระบบเทียบกับของจริงให้${canManage ? ' แตะแต่ละหมวดเพื่อใส่งบ' : ''}</div></div>
          <div class="page-actions">${[nowYear - 1, nowYear, nowYear + 1].map(y => `<button class="btn btn-sm ${y === year ? 'btn-primary' : 'btn-secondary'} bp-year" data-y="${y}" aria-pressed="${y === year}">ปี ${y + 543}</button>`).join('')}<button class="btn btn-secondary" id="bp-export">📥 ส่งออก</button></div>
        </div></section>
        <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px">${['ทั้งปี', ...MON].map((m, i) => `<button class="btn btn-sm ${i === month ? 'btn-primary' : 'btn-secondary'} bp-m" data-m="${i}" aria-pressed="${i === month}" style="flex:none">${m}</button>`).join('')}</div>
        ${missing.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning);font-size:0.82rem">⚠️ อ่านไม่ได้: ${escHtml(missing.join(', '))} ตัวเลขจึงยังไม่ครบ</div>` : ''}
        ${copy ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;font-size:0.85rem"><span>ปีนี้ยังไม่ได้ตั้งงบ ใช้งบปี ${year - 1 + 543} เป็นตัวตั้งต้นได้</span><button class="btn btn-sm btn-primary" id="bp-copy">คัดลอกงบปีก่อน</button></div>` : ''}
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 รายได้จริง', formatCurrency(rev.actual), 'primary')}
          ${kpi('📋 ค่าใช้จ่ายจริง', formatCurrency(spend.actual), 'warning')}
          ${kpi(spend.budget > 0 && left < 0 ? '⚠️ ใช้เกินงบ' : '🧮 งบค่าใช้จ่ายเหลือ', spend.budget > 0 ? formatCurrency(Math.abs(left)) : 'ยังไม่ตั้งงบ', !(spend.budget > 0) ? 'text-muted' : left < 0 ? 'danger' : 'success')}
          ${kpi('📊 กำไรจริง', v.net == null ? 'รอต้นทุน' : formatCurrency(v.net), v.net == null ? 'text-muted' : v.net >= 0 ? 'success' : 'danger')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:14px;align-items:start">
          ${v.cats.map(c => { const [icon, label, tone] = BUDGET_CATS[c.cat]; return `<div class="card" style="padding:16px 18px"><div class="dash-h" style="font-weight:700;margin-bottom:4px"><span class="fx-chip fx-chip-sm">${icon}</span> ${label}</div>
            ${c.rows.map(r => c.cat === 'cogs' && r.key === 'carCost' && v.blind ? rowHtml({ ...r, actual: 0 }).replace(formatCurrency(0), 'ยังไม่กรอก') : rowHtml(r)).join('')}
            <div style="display:flex;justify-content:space-between;gap:12px;padding-top:12px;font-weight:700;font-size:0.9rem"><span>รวม${c.budget > 0 ? ` <span style="font-weight:400;font-size:0.76rem;color:var(--text-muted)">งบ ${formatCurrency(c.budget)}</span>` : ''}</span><span style="color:var(--${tone})">${c.cat === 'cogs' && v.blind ? 'รอต้นทุน' : formatCurrency(c.actual)}</span></div></div>` }).join('')}
        </div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:12px;line-height:1.7">
          ${v.gap ? `ℹ️ ${v.gap} จาก ${v.cars} คันยังไม่กรอกต้นทุนรถ จึงยังไม่นับกำไรของคันนั้น <a href="/finance/pl">ใส่ต้นทุน</a><br>` : ''}
          ${v.service > 0 ? `ℹ️ กำไรหน้านี้รวมรายได้งานซ่อม ${formatCurrency(v.service)} หน้ากำไรขาดทุนยังไม่รวม<br>` : ''}
          ${v.budgetNet && v.set ? `🎯 กำไรตามงบ ${formatCurrency(v.budgetNet)}` : ''}
        </div>
      </div>`
    container.querySelectorAll('.bp-year').forEach(b => b.addEventListener('click', () => { if (+b.dataset.y !== year) navigate('/finance/budget?y=' + b.dataset.y) }))
    container.querySelectorAll('.bp-m').forEach(b => b.addEventListener('click', () => { month = +b.dataset.m; render() }))
    container.querySelector('.bp-m[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
    container.querySelectorAll('.bp-row').forEach(b => b.addEventListener('click', () => edit(rows.find(r => r.cat === b.dataset.c && r.name === b.dataset.n))))
    container.querySelector('#bp-export').addEventListener('click', exportBudget)
    container.querySelector('#bp-copy')?.addEventListener('click', async () => { if (await save(budgetRows(prev).map(r => ({ ...r, typed: Array(12).fill(0) })))) showToast('คัดลอกงบปีก่อนแล้ว ปรับแต่ละหมวดได้เลย', 'success') })
  }

  function edit(r) {
    if (!canManage || !r) return
    const cell = (cls, v, i) => `<input class="input ${cls}" type="number" inputmode="decimal" min="0" step="any" value="${v || ''}" aria-label="${cls === 'bp-b' ? 'งบ' : 'ยอดจริง'} ${MON[i]}" style="min-width:0">`
    openModal({
      title: `🧮 ${escHtml(r.label)} ปี ${year + 543}`, size: 'md', confirmText: '✅ บันทึก',
      body: `<div style="display:flex;gap:8px;align-items:end;margin-bottom:14px"><div class="input-group" style="flex:1;margin:0"><label class="input-label" for="bp-all">งบเท่ากันทุกเดือน (บาท)</label><input class="input" id="bp-all" type="number" inputmode="decimal" min="0" step="any"></div><button class="btn btn-secondary" id="bp-fill" type="button">ใส่ทุกเดือน</button></div>
        <div style="display:grid;grid-template-columns:52px minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:center;font-size:0.82rem"><span></span><b>งบ</b><b>${r.key ? 'ของจริง' : 'ยอดจริง (กรอกเอง)'}</b>
        ${MON.map((m, i) => `<span>${m}</span>${cell('bp-b', r.fromTarget ? 0 : r.budgets[i], i)}${r.key ? `<span style="text-align:right;color:var(--text-muted)">${act[r.key][i] ? formatCurrency(act[r.key][i]) : '—'}</span>` : cell('bp-a', r.typed[i], i)}`).join('')}</div>
        ${r.fromTarget ? '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:10px">ตอนนี้ใช้ตัวเลขจากหน้าเป้าขาย ใส่งบที่นี่เมื่ออยากตั้งต่างออกไป</div>' : ''}`,
      onConfirm: async () => {
        const get = c => [...document.querySelectorAll(c)].map(x => Number(x.value) || 0), b = get('.bp-b'), a = get('.bp-a')
        if ([...b, ...a].some(x => x < 0)) { showToast('ใส่ตัวเลขไม่ติดลบ', 'warning'); return false }
        const ok = await save(rows.map(x => x === r ? { ...x, budgets: b, typed: r.key ? x.typed : a, fromTarget: false } : x))
        if (!ok) return false
        showToast('บันทึกงบแล้ว', 'success')
      },
    })
    document.getElementById('bp-fill')?.addEventListener('click', () => { const v = document.getElementById('bp-all').value; if (v !== '') document.querySelectorAll('.bp-b').forEach(x => { x.value = v }) })
  }

  function exportBudget() {
    exportToExcel(rows.map(r => {
      const real = r.key ? act[r.key] : r.typed, o = { หมวด: BUDGET_CATS[r.cat][1], รายการ: r.label }, t = l => l.reduce((a, x) => a + x, 0)
      MON.forEach((m, i) => { o[`งบ ${m}`] = r.budgets[i]; o[`จริง ${m}`] = real[i] })
      return { ...o, งบรวม: t(r.budgets), จริงรวม: t(real) }
    }), `งบประมาณ_${year + 543}`)
  }

  render()
}
