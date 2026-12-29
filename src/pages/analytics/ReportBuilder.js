/**
 * สร้างรายงานเอง — /analytics/report-builder
 * (v1.0.3319) เลือกแล้วเห็นกราฟกับตารางทันที ไม่ต้องกดรัน (utils/reportMaker.js)
 */
import { showToast, getState } from '../../core/store.js'
import { getSoldData, listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { mineRows } from '../../utils/sellerView.js'
import { todayBangkok, formatDate } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { exportToExcel } from '../../utils/importExport.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { SUBJECTS, READY, subjectRows, makeReport, showNum, isUsable } from '../../utils/reportMaker.js'

const SPANS = { month: 'เดือนนี้', last: 'เดือนก่อน', q: '3 เดือน', year: 'ปีนี้', all: 'ทั้งหมด', custom: 'กำหนดเอง' }
const MONEY_ROLES = ['owner', 'admin', 'manager', 'finance', 'accounting']

export default async function ReportBuilderPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), cache = {}
  const role = getState('role') || getState('user')?.role || 'staff', money = MONEY_ROLES.includes(role) || (getState('user')?.extraGrants || []).includes('finance')
  const numsOf = s => Object.entries(SUBJECTS[s].num).filter(([k]) => money || !['profit', 'com'].includes(k))
  let cur = { ...READY[0], span: 'month' }, saved = [], openId = '', first1 = true

  const range = r => {
    if (r.span === 'custom') return { from: r.from || '', to: r.to || '' }
    const [y, m] = today.split('-').map(Number), ym = (a, b) => { const d = new Date(Date.UTC(a, b - 1, 1)); return d.toISOString().slice(0, 7) }
    return r.span === 'last' ? { from: ym(y, m - 1) + '-01', to: new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10) } : r.span === 'q' ? { from: ym(y, m - 2) + '-01', to: today } : r.span === 'year' ? { from: `${y}-01-01`, to: today } : r.span === 'all' ? {} : { from: today.slice(0, 7) + '-01', to: today }
  }
  // โหลดเฉพาะเรื่องที่เปิดดู (เซลส์เห็นเฉพาะของตัวเอง)
  function data(subject) {
    const f = companyScopeFilters(), books = () => cache.books ||= mineRows(listLive('bookings', f, 'createdAt', 'desc', 10000), 'salesName')
    return cache[subject] ||= (async () => subjectRows(subject, {
      sold: subject === 'sold' ? await mineRows(getSoldData(), 'salesName') : [], bookings: ['booking', 'lead'].includes(subject) ? await books() : [],
      customers: subject === 'lead' ? await mineRows(listLive('customers', f, 'createdAt', 'desc', 10000), 'assignedTo') : [], jobs: subject === 'service' ? await listLive('job_cards', f, 'createdAt', 'desc', 10000) : [],
    }))().catch(e => { delete cache[subject]; delete cache.books; throw e })
  }

  async function show() {
    let rows
    try { rows = await data(cur.subject) } catch { rows = null }
    if (container.__routerGen !== myGen) return
    const S = SUBJECTS[cur.subject]
    cur.nums = cur.nums.filter(n => numsOf(cur.subject).some(([k]) => k === n)); if (!cur.nums.length) cur.nums = ['n']
    // เปิดครั้งแรกแล้วเดือนนี้ยังไม่มีข้อมูล = ขยายช่วงให้เอง
    if (rows && first1) { first1 = false; for (const span of ['month', 'q', 'year', 'all']) { cur.span = span; if (makeReport(rows, { subject: cur.subject, by: cur.by, nums: ['n'], ...range(cur) }).n) break } }
    const rep = rows && makeReport(rows, { subject: cur.subject, by: cur.by, nums: cur.nums, ...range(cur) }), first = S.num[cur.nums[0]]
    const chip = (cls, k, on, t) => `<button class="btn btn-xs ${on ? 'btn-primary' : 'btn-secondary'} ${cls}" data-k="${escHtml(k)}" aria-pressed="${on}">${escHtml(t)}</button>`
    const line = (label, html) => `<div style="display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center"><span style="font-size:0.78rem;color:var(--text-muted);min-width:64px">${label}</span><div class="chip-scroll" style="display:flex;gap:6px;flex-wrap:wrap;flex:1 1 260px;min-width:0;overflow-x:auto">${html}</div></div>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🔧 สร้างรายงานเอง</div><div class="page-subtitle">เลือกเรื่องที่อยากรู้ กราฟกับตารางขึ้นให้ทันที</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="rp-xls">📤 ส่งออก</button><button class="btn btn-primary" id="rp-save">💾 บันทึก</button></div>
        </div></section>
        <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:14px;padding-bottom:2px">${saved.map(r => `<button class="btn btn-sm ${openId === r.id ? 'btn-primary' : 'btn-secondary'} rp-mine" data-id="${escHtml(r.id)}" style="flex:none">⭐ ${escHtml(r.name)}</button>`).join('')}${READY.map((r, i) => `<button class="btn btn-sm ${!openId && cur.name === r.name ? 'btn-primary' : 'btn-secondary'} rp-ready" data-i="${i}" style="flex:none">${escHtml(r.name)}</button>`).join('')}</div>
        <div class="card" style="padding:15px 16px;margin-bottom:14px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px">
          ${line('เรื่อง', Object.entries(SUBJECTS).map(([k, s]) => chip('rp-sub', k, k === cur.subject, s.label)).join(''))}
          ${line('แยกตาม', Object.entries(S.by).map(([k, b]) => chip('rp-by', k, k === cur.by, b[0])).join(''))}
          ${line('ดูอะไร', numsOf(cur.subject).map(([k, n]) => chip('rp-num', k, cur.nums.includes(k), n[0])).join(''))}
          ${line('ช่วงเวลา', Object.entries(SPANS).map(([k, t]) => chip('rp-span', k, k === cur.span, t)).join('') + (cur.span === 'custom' ? `<input class="input" type="date" id="rp-from" aria-label="ตั้งแต่วันที่" value="${escHtml(cur.from || '')}" style="width:auto"><input class="input" type="date" id="rp-to" aria-label="ถึงวันที่" value="${escHtml(cur.to || '')}" style="width:auto">` : ''))}
        </div>
        ${!rep ? '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านข้อมูลไม่ได้ ลองอีกครั้ง</div></div>' : !rep.n ? `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-title">ช่วงนี้ยังไม่มีข้อมูล</div><div class="empty-desc">ลองเลือกช่วงเวลาที่กว้างขึ้น</div></div>` : `
        <div class="card" style="padding:16px;margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px"><b>${escHtml(first[0])} แยกตาม${escHtml(S.by[cur.by][0])}</b><b>${showNum(rep.total[cur.nums[0]], first[1])}</b></div>${cur.by === 'month' ? columns(rep, first) : bars(rep, first)}</div>
        <div class="card" style="padding:0;overflow-x:auto"><table class="tbl-cards" style="width:100%;border-collapse:collapse"><thead><tr style="font-size:0.78rem;color:var(--text-muted)"><th style="text-align:left;padding:10px 14px">${escHtml(S.by[cur.by][0])}</th>${cur.nums.map(n => `<th style="text-align:right;padding:10px 14px">${escHtml(S.num[n][0])}</th>`).join('')}</tr></thead>
          <tbody>${[...rep.groups.slice(0, 200), { name: 'รวม', vals: rep.total, sum: true }].map(g => `<tr style="border-top:1px solid var(--border);font-size:0.86rem;${g.sum ? 'font-weight:800' : ''}"><td style="padding:10px 14px;overflow-wrap:anywhere">${escHtml(g.name)}</td>${cur.nums.map(n => `<td data-l="${escHtml(S.num[n][0])}" style="text-align:right;padding:10px 14px;white-space:nowrap">${showNum(g.vals[n], S.num[n][1])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:10px">${escHtml(S.from)}${spanText()}${openId ? ' · <button class="btn btn-ghost btn-xs" id="rp-del" style="color:var(--danger)">ลบรายงานนี้</button>' : ''}</div>`}
      </div>`
    const set = patch => { cur = { ...cur, name: '', ...patch }; show() }, on = (sel, fn) => container.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => fn(b)))
    on('.rp-ready', b => { openId = ''; cur = { span: 'month', ...READY[b.dataset.i], ...(READY[b.dataset.i].span ? {} : { span: cur.span, from: cur.from, to: cur.to }) }; show() })
    on('.rp-mine', b => { const r = saved.find(x => x.id === b.dataset.id); openId = r.id; cur = { name: r.name, subject: r.subject, by: r.by, nums: [...r.nums], span: r.span || 'month', from: r.from || '', to: r.to || '' }; show() })
    on('.rp-sub', b => { if (b.dataset.k !== cur.subject) set({ subject: b.dataset.k, by: Object.keys(SUBJECTS[b.dataset.k].by)[0], nums: Object.keys(SUBJECTS[b.dataset.k].num).slice(0, 2) }) })
    on('.rp-by', b => set({ by: b.dataset.k }))
    on('.rp-num', b => { const k = b.dataset.k, has = cur.nums.includes(k); if (has && cur.nums.length === 1) return showToast('เลือกไว้อย่างน้อย 1 อย่าง', 'warning'); set({ nums: has ? cur.nums.filter(x => x !== k) : [...cur.nums, k] }) })
    on('.rp-span', b => set({ span: b.dataset.k }))
    for (const k of ['from', 'to']) container.querySelector('#rp-' + k)?.addEventListener('change', e => set({ [k]: e.target.value }))
    container.querySelector('#rp-xls').addEventListener('click', () => rep?.n ? exportToExcel(rep.groups.map(g => ({ [S.by[cur.by][0]]: g.name, ...Object.fromEntries(cur.nums.map(n => [`${S.num[n][0]} (${S.num[n][1] === '฿' ? 'บาท' : S.num[n][1]})`, g.vals[n] ?? ''])) })), cur.name || `${S.label.replace(/^\S+ /, '')}แยกตาม${S.by[cur.by][0]}`) : showToast('ช่วงนี้ยังไม่มีข้อมูลให้ส่งออก', 'warning'))
    container.querySelector('#rp-save').addEventListener('click', save)
    container.querySelector('#rp-del')?.addEventListener('click', remove)
  }
  const spanText = () => { const { from, to } = range(cur); return from || to ? ` · ${from ? formatDate(from) : 'เริ่มแรก'} ถึง ${to ? formatDate(to) : 'วันนี้'}` : ' · ทั้งหมด' }

  function bars(rep, [, unit]) {
    const max = Math.max(1, ...rep.groups.map(g => g.vals[cur.nums[0]] || 0)), top = rep.groups.slice(0, 12)
    return `<div style="display:grid;gap:11px">${top.map(g => { const v = g.vals[cur.nums[0]]; return `<div><div style="display:flex;justify-content:space-between;gap:12px;font-size:0.84rem;margin-bottom:4px"><span style="min-width:0;overflow-wrap:anywhere">${escHtml(g.name)}</span><b style="flex:none">${showNum(v, unit)}</b></div><div style="height:10px;border-radius:5px;background:var(--surface-2);overflow:hidden"><div style="height:100%;border-radius:5px;background:var(--primary);width:${v > 0 ? Math.max(1.5, v / max * 100) : 0}%"></div></div></div>` }).join('')}</div>${rep.groups.length > 12 ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:10px">แสดง 12 อันดับแรก อีก ${rep.groups.length - 12} รายการดูในตาราง</div>` : ''}`
  }
  function columns(rep, [, unit]) {
    const g = rep.groups.slice(-18), max = Math.max(1, ...g.map(x => x.vals[cur.nums[0]] || 0))
    return `<div style="overflow-x:auto"><div style="display:flex;align-items:flex-end;gap:10px;min-width:${g.length * 54}px">${g.map(x => { const v = x.vals[cur.nums[0]] || 0; return `<div title="${escHtml(x.name)} ${showNum(v, unit)}" style="flex:1;max-width:64px;text-align:center;font-size:0.76rem"><div style="font-weight:700;margin-bottom:4px;white-space:nowrap">${unit === '฿' ? (v >= 1e6 ? Math.round(v / 1e5) / 10 + ' ล้าน' : Math.round(v).toLocaleString('en-US')) : v.toLocaleString('en-US')}</div><div style="height:${Math.max(v > 0 ? 4 : 1, Math.round(v / max * 150))}px;border-radius:5px 5px 0 0;background:var(--primary)"></div><div style="color:var(--text-muted);margin-top:6px;white-space:nowrap">${escHtml(x.name)}</div></div>` }).join('')}</div></div>`
  }

  function save() {
    const mine = saved.find(r => r.id === openId)
    openModal({
      title: '💾 บันทึกรายงาน', size: 'sm', confirmText: '💾 บันทึก',
      body: `<div class="input-group"><label class="input-label" for="rp-name">ชื่อรายงาน *</label><input class="input" id="rp-name" value="${escHtml(mine?.name || cur.name || '')}" placeholder="เช่น ยอดเซลส์รายไตรมาส"></div>`,
      async onConfirm() {
        const name = document.getElementById('rp-name').value.trim()
        if (!name) { showToast('❗ ใส่ชื่อรายงาน', 'error'); return false }
        const row = { name, subject: cur.subject, by: cur.by, nums: cur.nums, span: cur.span, from: cur.from || '', to: cur.to || '', savedAt: new Date().toISOString() }, same = saved.find(r => r.name === name) || mine
        try { if (same) await updateDocData('custom_reports', same.id, row); openId = same ? same.id : await createDoc('custom_reports', row); cur.name = name; showToast('✅ บันทึกแล้ว', 'success'); await loadSaved(); show() } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }
  async function remove() {
    const r = saved.find(x => x.id === openId)
    if (!r || !await confirmDialog({ title: 'ลบรายงาน', message: `ลบ "${escHtml(r.name)}"? ข้อมูลจริงในระบบไม่หายไป`, confirmText: 'ลบ', danger: true })) return
    try { await softDelete('custom_reports', r.id); openId = ''; showToast('ลบแล้ว', 'success'); await loadSaved(); show() } catch { showToast('ลบไม่สำเร็จ', 'error') }
  }
  const loadSaved = async () => { saved = (await listLive('custom_reports', [], 'savedAt', 'desc', 200).catch(() => [])).filter(isUsable) }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await loadSaved()
  if (container.__routerGen === myGen) await show()
}
