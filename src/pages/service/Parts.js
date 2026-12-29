/**
 * คลังอะไหล่ — เหลือเท่าไหร่ พออีกกี่วัน ต้องสั่งอะไร
 * Route: /service/parts-inventory
 */
import { watchDocs, listLive, updateDocData, incrementField } from '../../core/db.js'
import { showToast, on } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { formatCurrency, formatDate, todayBangkok, dmy } from '../../utils/format.js'
import { openModal, promptDialog } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { partsPlan, stockLog, countDue, idleParts, partsHealth, COUNT_WHY } from '../../utils/partsPlan.js'
import { jobParts } from '../../utils/partsFlow.js'
import { myName } from '../../utils/myName.js'

const CATS = ['น้ำมันและของเหลว','ระบบเบรก','ระบบกันสะเทือน','ระบบไฟฟ้า','แบตเตอรี่ EV','ยางและล้อ','ตัวถัง','ฟิลเตอร์','อุปกรณ์เสริม','อื่นๆ']
const ST = { out: ['หมด', 'danger'], low: ['ถึงจุดสั่ง', 'danger'], soon: ['ใกล้หมด', 'warning'], ok: ['พอใช้', 'success'] }
const WHY = [COUNT_WHY, 'รับของเข้า', 'ใช้ในงานซ่อม', 'ส่งคืนผู้ขาย', 'ชำรุดหรือสูญหาย']
const RULE = [
  { key: 'name', label: 'ชื่ออะไหล่', required: true, wide: true }, { key: 'sku', label: 'รหัส', required: true }, { key: 'category', label: 'หมวด', suggest: CATS }, { key: 'brand', label: 'ยี่ห้อ' }, { key: 'unit', label: 'หน่วยนับ' },
  { key: 'minQty', label: 'เหลือเท่าไหร่ให้เตือน', type: 'number' }, { key: 'unitCost', label: 'ราคาทุน (บาท)', type: 'number' }, { key: 'unitPrice', label: 'ราคาขาย (บาท)', type: 'number' }, { key: 'location', label: 'เก็บไว้ที่' },
]

export default async function PartsPage(container) {
  const myGen = container.__routerGen
  let parts = [], jobs = [], orders = [], rows = [], view = 'all', cat = '', q = '', shown = 60, loaded = false
  const alive = () => container.__routerGen === myGen, FORM = r => ({
    icon: '🔩', addText: 'เพิ่มอะไหล่', editText: 'แก้ไขอะไหล่', col: 'parts', scoped: true, nameOf: p => p.name || 'อะไหล่',
    fields: r ? RULE : [...RULE.slice(0, 5), { key: 'qty', label: 'มีอยู่กี่ชิ้น', type: 'number' }, ...RULE.slice(5)],
    defaults: () => ({ unit: 'ชิ้น' }),
    check: row => { const same = parts.find(p => p.id !== r?.id && String(p.sku || '').trim().toLowerCase() === row.sku.toLowerCase()); return same ? `รหัสนี้มีแล้ว คือ ${same.name}` : '' },
    toSave: row => ({ ...row, minQty: row.minQty || 0, unitCost: row.unitCost || 0, unitPrice: row.unitPrice || 0, unit: row.unit || 'ชิ้น', ...(r ? {} : { qty: row.qty || 0 }) }),
  })
  const plan = () => { rows = partsPlan(parts, jobs, orders, todayBangkok()) }

  // มีคนแก้คลังจากเครื่องอื่น หน้านี้เปลี่ยนตามทันที
  let unsub = () => {}
  const watch = () => { unsub(); unsub = watchDocs('parts', companyScopeFilters(), 'name', 'asc', 3000, list => { if (!alive()) return unsub(); parts = list.filter(p => !p.deleted); loaded = true; plan(); render() }) }
  const history = async () => { [jobs, orders] = await Promise.all([listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => []), listLive('parts_orders', [], 'createdDate', 'desc', 500).catch(() => [])]); if (alive() && loaded) { plan(); render() } }
  const offCompany = on('activeCompanyFilter', () => { watch(); history() })

  const facts = p => [p.month ? `ใช้เดือนละ ${p.month}` : p.lastUsed ? '' : 'ยังไม่เคยใช้ในใบงาน', p.days != null && p.qty > 0 && `พออีกประมาณ ${p.days} วัน`, p.coming && `สั่งแล้ว ${p.coming}`, p.lost?.times && `ลูกค้าถามหาแต่ไม่มีของ ${p.lost.times} ครั้ง`].filter(Boolean).join(' · ')

  function openPart(p) {
    const used = jobs.flatMap(j => jobParts(j).filter(x => x.partId === p.id).map(x => ({ at: j.doneAt || j.createdAt, text: `ใช้ ${x.qty} ในงาน ${[j.plate, j.customer || j.custName].filter(Boolean).join(' ')}` })))
    const log = [...(p.log || []).map(x => ({ at: x.at, text: `${x.why} ${x.from} เป็น ${x.to}${x.by ? ` · ${x.by}` : ''}` })), ...used].map(x => ({ ...x, k: typeof x.at?.toDate === 'function' ? x.at.toDate().toISOString() : String(x.at || '') })).sort((a, b) => b.k.localeCompare(a.k)).slice(0, 8)
    const gain = p.unitPrice && p.unitCost ? p.unitPrice - p.unitCost : null, line = (l, v) => v ? `<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.86rem"><span style="color:var(--text-muted)">${l}</span><span style="text-align:right">${v}</span></div>` : ''
    const { el, close } = openModal({
      title: `🔩 ${escHtml(p.name)}`, size: 'md',
      body: `<div style="text-align:center;margin-bottom:12px"><div style="font-size:2rem;font-weight:800">${p.qty} <span style="font-size:0.9rem;font-weight:400">${escHtml(p.unit || 'ชิ้น')}</span></div><span class="badge badge-${ST[p.st][1]}">${ST[p.st][0]}</span><div style="font-size:0.84rem;color:var(--text-muted);margin-top:6px">${facts(p)}</div></div>
        ${line('รหัส', escHtml(p.sku || ''))}${line('ยี่ห้อ', escHtml(p.brand || ''))}${line('หมวด', escHtml(p.category || ''))}${line('เก็บไว้ที่', escHtml(p.location || ''))}${line('เตือนเมื่อเหลือ', p.min ? `${p.min}` : 'ยังไม่ตั้ง')}
        ${line('ราคาทุน', p.unitCost ? formatCurrency(p.unitCost) : 'ยังไม่ใส่')}${line('ราคาขาย', p.unitPrice ? formatCurrency(p.unitPrice) : 'ยังไม่ใส่')}${line('กำไรต่อหน่วย', gain != null && `<b style="color:var(--${gain >= 0 ? 'success' : 'danger'})">${formatCurrency(gain)}</b>`)}
        <div style="font-weight:700;margin:14px 0 4px">ความเคลื่อนไหว</div>${log.map(x => `<div style="font-size:0.82rem;color:var(--text-muted);padding:3px 0">${formatDate(x.k)} · ${escHtml(x.text)}</div>`).join('') || '<div style="font-size:0.82rem;color:var(--text-muted)">ยังไม่มี</div>'}`,
      footer: `<button class="btn btn-ghost" id="pt-ask" style="margin-right:auto">🙋 ถามหาแต่ไม่มีของ</button><button class="btn btn-secondary" id="pt-e">✏️ แก้ไข</button><button class="btn btn-primary" id="pt-a">📦 ปรับจำนวน</button>`,
    })
    // ขายไม่ได้เพราะของไม่มี: จดครั้งละแตะเดียว แล้วยอดที่ควรสั่งจะคิดรวมให้
    el.querySelector('#pt-ask').addEventListener('click', async e => {
      const qty = Number(await promptDialog({ title: '🙋 ลูกค้าถามหาแต่ไม่มีของ', label: `ต้องการกี่${p.unit || 'ชิ้น'}`, value: '1', type: 'number' })), btn = e.target
      if (!(qty > 0)) return
      btn.disabled = true
      try { await updateDocData('parts', p.id, { asks: [{ at: new Date().toISOString(), qty, by: myName() || '' }, ...(p.asks || [])].slice(0, 60) }); showToast('จดแล้ว จำนวนที่ควรสั่งคิดรวมให้แล้ว', 'success'); close() } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    el.querySelector('#pt-e').addEventListener('click', () => { close(); openRecord(FORM(p), p) })
    el.querySelector('#pt-a').addEventListener('click', () => { close(); adjust(p) })
  }

  function adjust(p) {
    const { el, close } = openModal({
      title: `📦 ปรับจำนวน ${escHtml(p.name)}`, size: 'sm',
      body: `<div style="text-align:center;color:var(--text-muted);margin-bottom:10px">ในระบบมี ${p.qty} ${escHtml(p.unit || 'ชิ้น')}</div>
        <div style="display:flex;gap:10px;align-items:center;justify-content:center;margin-bottom:14px"><button type="button" class="btn btn-secondary" data-d="-1" aria-label="ลด">−</button><input class="input" id="pa-q" type="number" inputmode="numeric" min="0" value="${p.qty}" aria-label="จำนวนจริง" style="width:110px;text-align:center;font-size:1.3rem;font-weight:700"><button type="button" class="btn btn-secondary" data-d="1" aria-label="เพิ่ม">+</button></div>
        <label class="input-label" for="pa-w">เพราะอะไร</label><select class="input" id="pa-w">${WHY.map(w => `<option>${w}</option>`).join('')}</select>`,
      footer: '<button class="btn btn-secondary" id="pa-x">ยกเลิก</button><button class="btn btn-primary" id="pa-ok">💾 บันทึก</button>',
    })
    const inp = el.querySelector('#pa-q')
    el.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => { inp.value = Math.max(0, (Number(inp.value) || 0) + Number(b.dataset.d)) }))
    el.querySelector('#pa-x').addEventListener('click', close)
    el.querySelector('#pa-ok').addEventListener('click', async e => {
      const to = Number(inp.value), btn = e.currentTarget
      if (inp.value === '' || !(to >= 0)) return showToast('ใส่จำนวนที่ถูกต้อง', 'warning')
      const why = el.querySelector('#pa-w').value
      // นับแล้วตรง ก็ต้องจำไว้ว่านับแล้ว
      if (to === p.qty && why !== COUNT_WHY) return close()
      btn.disabled = true
      try {
        // บวกลบจากยอดล่าสุดในฐานข้อมูล ใบงานที่เบิกพร้อมกันจึงไม่ถูกทับ
        const log = updateDocData.bind(null, 'parts', p.id, { log: stockLog(p, { at: new Date().toISOString(), by: myName() || '', from: p.qty, to, why }) })
        if (to === p.qty) await log()
        else { await incrementField('parts', p.id, 'qty', to - p.qty); await log().catch(() => {}) }
        showToast(to === p.qty ? '✅ นับแล้ว ตรงกับในระบบ' : '✅ ปรับจำนวนแล้ว', 'success'); close()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function render() {
    const n = k => rows.filter(p => k.includes(p.st)).length, need = rows.filter(p => p.st !== 'ok'), toBuy = rows.filter(p => p.order > 0), s = q.trim().toLowerCase(), noCost = rows.filter(p => !p.unitCost).length
    const due = countDue(rows, todayBangkok()), dueIds = new Map(due.map((p, i) => [p.id, i])), idle = idleParts(rows, todayBangkok()), idleBy = new Map(idle.map((p, i) => [p.id, { ...p, i }]))
    const list = rows.filter(p => (view === 'all' || (view === 'count' ? dueIds.has(p.id) : view === 'idle' ? idleBy.has(p.id) : p.st !== 'ok')) && (!cat || p.category === cat) && (!s || [p.sku, p.name, p.brand, p.location].join(' ').toLowerCase().includes(s))), cats = [...new Set(rows.map(p => p.category).filter(Boolean))]
    const h = partsHealth(rows, todayBangkok()), health = h.turns == null ? '' : [
      ['หมุนต่อปี', `${h.turns} รอบ`, h.turns >= 6 ? 'success' : h.turns >= 3 ? 'warning' : 'danger', 'เป้าสากล 8 รอบ'], ['ต้องใช้แล้วมีของ', `${h.fill}%`, h.fill >= 90 ? 'success' : h.fill >= 80 ? 'warning' : 'danger', h.lost ? `ถามแล้วไม่มี ${h.lost} ชิ้น เป้า 90%` : 'ยังไม่มีบันทึกว่าของขาด'], ['เงินในของนิ่ง', `${h.idlePct}%`, h.idlePct < 5 ? 'success' : h.idlePct <= 10 ? 'warning' : 'danger', 'ควรต่ำกว่า 5%'],
    ].map(([t, v, c, w]) => `<div style="flex:1 1 90px;min-width:0"><div style="font-size:0.76rem;color:var(--text-muted)">${t}</div><b style="font-size:1.05rem;color:var(--${c})">${v}</b><div style="font-size:0.74rem;color:var(--text-muted)">${w}</div></div>`).join('')
    if (view === 'count') list.sort((a, b) => dueIds.get(a.id) - dueIds.get(b.id))
    if (view === 'idle') list.sort((a, b) => idleBy.get(a.id).i - idleBy.get(b.id).i)
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🔩 คลังอะไหล่</div><div class="page-subtitle">เหลือเท่าไหร่ พออีกกี่วัน ต้องสั่งอะไร</div></div>
          <div class="page-actions">${rows.length ? '<button class="btn btn-secondary" id="pt-x">📥 ส่งออก</button>' : ''}<button class="btn btn-primary" id="pt-n">+ เพิ่มอะไหล่</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('🔩 อะไหล่', rows.length + ' รายการ', 'primary')}${kpi('⛔ หมด', n(['out']), n(['out']) ? 'danger' : 'success')}${kpi('⚠️ ใกล้หมด', n(['low', 'soon']), n(['low', 'soon']) ? 'warning' : 'success')}${kpi('💰 มูลค่าทุน', formatCurrency(rows.reduce((a, p) => a + Math.max(0, p.qty) * (Number(p.unitCost) || 0), 0)), 'primary')}</div>
        ${health ? `<div class="card" style="padding:12px 14px;margin-bottom:14px"><div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">สุขภาพคลัง จากการใช้จริง 90 วัน</div><div style="display:flex;flex-wrap:wrap;gap:12px">${health}</div></div>` : ''}
        ${toBuy.length ? `<div class="card" style="padding:14px;margin-bottom:14px;--tone:var(--warning)"><b>ควรสั่ง ${toBuy.length} รายการ</b><div style="font-size:0.84rem;color:var(--text-muted);margin:4px 0 10px">${toBuy.slice(0, 4).map(p => `${escHtml(p.name)} ${p.order} ${escHtml(p.unit || 'ชิ้น')}`).join(', ')}${toBuy.length > 4 ? ` และอีก ${toBuy.length - 4} รายการ` : ''}</div><button class="btn btn-primary btn-sm" id="pt-buy">🛒 เปิดใบสั่งซื้อให้เลย</button></div>` : ''}
        ${noCost ? `<div style="font-size:0.82rem;color:var(--warning);margin-bottom:10px">ยังไม่ใส่ราคาทุน ${noCost} รายการ มูลค่าคลังจึงยังไม่ครบ</div>` : ''}
        ${rows.length ? `<div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px"><input class="input" id="pt-q" type="search" placeholder="ค้นหาชื่อ รหัส ยี่ห้อ ที่เก็บ" value="${escHtml(q)}" style="flex:1 1 200px;min-width:0">
          ${cats.length > 1 ? `<select class="input" id="pt-c" aria-label="หมวด" style="flex:0 1 170px;min-width:0"><option value="">ทุกหมวด</option>${cats.map(c => `<option ${c === cat ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}</select>` : ''}
          ${[['all', `ทั้งหมด ${rows.length}`], ['need', `ใกล้หมด ${need.length}`], ['count', `ถึงรอบนับ ${due.length}`], ['idle', `ไม่เคลื่อนไหว ${idle.length}`]].map(([k, l]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} pt-v" data-v="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>` : ''}
        ${view === 'idle' ? `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:10px">${idle.length ? `ไม่ถูกใช้หรือรับเข้าเกิน 180 วัน เงินจม ${formatCurrency(idle.reduce((a, p) => a + p.tied, 0))} ลองคืนผู้ขาย จัดชุดขาย หรือลดราคา` : 'ไม่มีอะไหล่ที่นิ่งเกิน 180 วัน'}</div>` : ''}
        ${view === 'count' ? `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:10px">${due.length ? 'นับวันละไม่กี่ตัวก็ครบ ตัวที่ใช้เงินหมุนมากขึ้นก่อน กดแล้วเลือกปรับจำนวน ถ้าตรงกดบันทึกได้เลย' : 'นับครบตามรอบแล้ว'}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${list.slice(0, shown).map(p => `<button type="button" class="card pt-o" data-id="${escHtml(p.id)}" style="padding:13px 14px;text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%;display:flex;gap:12px;align-items:flex-start">
          <span style="flex:1;min-width:0"><b style="display:block;overflow-wrap:anywhere">${escHtml(p.name)}</b><span style="display:block;font-size:0.8rem;color:var(--text-muted);margin-top:3px;overflow-wrap:anywhere">${[p.sku, p.brand, p.location].filter(Boolean).map(escHtml).join(' · ')}</span><span style="display:block;font-size:0.8rem;color:var(--text-muted);margin-top:3px">${view === 'idle' ? `นิ่งมา ${idleBy.get(p.id).idle} วัน · เงินจม ${p.unitCost ? formatCurrency(idleBy.get(p.id).tied) : 'ยังไม่ใส่ราคาทุน'}` : facts(p)}</span></span>
          <span style="flex:none;text-align:right"><b style="font-size:1.3rem;color:var(--${ST[p.st][1] === 'success' ? 'text' : ST[p.st][1]})">${p.qty}</b><span style="display:block;font-size:0.72rem;color:var(--text-muted)">${escHtml(p.unit || 'ชิ้น')}</span>${p.st !== 'ok' ? `<span class="badge badge-${ST[p.st][1]}" style="margin-top:4px">${ST[p.st][0]}</span>` : ''}</span></button>`).join('')}</div>
        ${list.length > shown ? '<button class="btn btn-secondary" id="pt-m" style="display:block;margin:14px auto 0">ดูเพิ่ม</button>' : ''}
        ${!list.length ? `<div class="card empty-state" style="padding:30px"><div class="empty-title">${rows.length ? 'ไม่พบอะไหล่ที่ค้นหา' : 'ยังไม่มีอะไหล่ในคลัง'}</div></div>` : ''}
      </div>`)
    const at = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset)))
    at('#pt-n', () => openRecord(FORM(null), null)); at('.pt-v', d => { view = d.v; shown = 60; render() }); at('#pt-m', () => { shown += 60; render() }); at('.pt-o', d => openPart(rows.find(p => p.id === d.id))); at('#pt-buy', () => navigate('/service/parts-order?low=1'))
    at('#pt-x', () => exportToExcel(list.map(p => ({ รหัส: p.sku, ชื่อ: p.name, หมวด: p.category, ยี่ห้อ: p.brand, คงเหลือ: p.qty, หน่วย: p.unit, เตือนเมื่อเหลือ: p.min, ใช้เดือนละ: p.month, พออีกวัน: p.days ?? '', สั่งแล้ว: p.coming, นิ่งมากี่วัน: idleBy.get(p.id)?.idle ?? '', ควรสั่ง: p.order, ราคาทุน: p.unitCost, ราคาขาย: p.unitPrice, ที่เก็บ: p.location })), `คลังอะไหล่-${dmy(todayBangkok()).replace(/\//g, '-')}`))
    container.querySelector('#pt-q')?.addEventListener('input', e => { q = e.target.value; shown = 60; render() })
    container.querySelector('#pt-c')?.addEventListener('change', e => { cat = e.target.value; render() })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  watch(); history()
  return () => { unsub(); offCompany() }
}
