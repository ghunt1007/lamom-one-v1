/**
 * ตรวจภายใน — ตรวจทีละข้อบนมือถือ ได้คะแนนและรายการที่ต้องแก้ทันที
 * Route: /quality
 */
import { watchDocs, updateDocData } from '../../core/db.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal, promptDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { openRecord } from '../../utils/recordForm.js'
import { AUDIT_TYPES, LEVELS, TEMPLATES, auditRows, auditScore, finishAudit } from '../../utils/auditBook.js'

const STATE = { late: ['⏰ เลยกำหนด', 'danger'], doing: ['✏️ กำลังตรวจ', 'primary'], plan: ['📅 รอตรวจ', 'text-muted'], done: ['✅ ตรวจแล้ว', 'success'] }

export default async function QualityCompliancePage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  const boss = isManagerRole(), me = () => getState('user')?.displayName || getState('user')?.email || ''
  let audits = [], tab = 'audits'
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'

  const FORM = {
    icon: '📋', addText: 'นัดตรวจ', editText: 'แก้ไขการตรวจ', col: 'compliance_audits', nameOf: a => a.title,
    fields: [{ key: 'title', label: 'เรื่องที่ตรวจ', required: true, wide: true }, { key: 'type', label: 'ประเภท', type: 'select', options: AUDIT_TYPES, required: true }, { key: 'dept', label: 'แผนก' }, { key: 'auditor', label: 'ผู้ตรวจ' }, { key: 'startDate', label: 'วันเริ่ม', type: 'date', required: true }, { key: 'endDate', label: 'ต้องเสร็จภายใน', type: 'date' }, { key: 'list', label: 'ข้อที่จะตรวจ (บรรทัดละข้อ)', type: 'textarea', list: '\n' }],
    formValue: a => ({ ...a, list: (a.items || []).map(i => i.t) }),
    check: r => r.endDate && r.endDate < r.startDate ? 'วันเสร็จอยู่ก่อนวันเริ่ม' : '',
    toSave: ({ list, ...r }, old) => ({ ...r, items: list.map(t => old?.items?.find(i => i.t === t) || { t }), ...(old ? {} : { status: 'planned', score: null, findings: [] }) }),
  }
  const add = key => { const t = TEMPLATES[key]; openRecord({ ...FORM, defaults: () => ({ type: t?.[1] || 'internal', title: t ? `ตรวจ${t[0]}` : '', list: t?.[2] || [], startDate: today, endDate: addDaysBangkok(7) }) }, null, { rows: audits }) }

  function run(a) {
    const items = a.items.map(i => ({ ...i })), locked = !boss || a.state === 'done'
    const { el, close } = openModal({
      title: `📋 ${escHtml(a.title)}`, size: 'md',
      body: `<div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:12px">${[AUDIT_TYPES[a.type], a.dept, a.auditor && a.auditor !== 'TBD' && `ผู้ตรวจ ${a.auditor}`, a.endDate && `ภายใน ${formatDate(a.endDate)}`].filter(Boolean).map(escHtml).join(' · ')}</div><div id="qa-l"></div>`,
      footer: locked ? '<button class="btn btn-secondary" id="qa-x">ปิด</button>' : '<button class="btn btn-secondary" id="qa-x">พักไว้ก่อน</button><button class="btn btn-primary" id="qa-ok">✅ ปิดการตรวจ</button>',
    })
    const draw = () => {
      const s = auditScore(items)
      el.querySelector('#qa-l').innerHTML = `${s == null ? '' : `<div style="font-weight:800;margin-bottom:10px;color:var(--${s >= 80 ? 'success' : s >= 60 ? 'warning' : 'danger'})">ผ่าน ${s}% · ตรวจแล้ว ${items.filter(i => i.r).length}/${items.length} ข้อ</div>`}
        ${items.map((it, i) => `<div style="padding:11px 0;border-bottom:1px solid var(--border)"><div style="font-size:0.9rem;margin-bottom:7px">${i + 1}. ${escHtml(it.t)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">${[['ok', '✅ ผ่าน'], ['no', '❌ ไม่ผ่าน'], ['na', 'ไม่เกี่ยว']].map(([k, l]) => `<button type="button" class="btn btn-sm ${it.r === k ? 'btn-primary' : 'btn-secondary'} qa-r" data-i="${i}" data-r="${k}" ${locked ? 'disabled' : ''}>${l}</button>`).join('')}</div>
          ${it.r === 'no' ? `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin-top:7px"><input class="input qa-n" data-i="${i}" placeholder="พบอะไร" aria-label="พบอะไร ข้อ ${i + 1}" value="${escHtml(it.note || '')}" ${locked ? 'disabled' : ''}><select class="input qa-v" data-i="${i}" aria-label="ความรุนแรง" ${locked ? 'disabled' : ''}>${Object.entries(LEVELS).map(([k, [l]]) => `<option value="${k}" ${k === (it.level || 'minor') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}</div>`).join('') || '<div style="color:var(--text-muted);font-size:0.88rem">ยังไม่มีข้อที่จะตรวจ กดแก้ไขเพื่อใส่รายการ</div>'}`
      el.querySelectorAll('.qa-r').forEach(b => b.addEventListener('click', () => { const it = items[+b.dataset.i]; it.r = it.r === b.dataset.r ? '' : b.dataset.r; dirty = true; draw() }))
      el.querySelectorAll('.qa-n').forEach(n => n.addEventListener('input', () => { items[+n.dataset.i].note = n.value; dirty = true }))
      el.querySelectorAll('.qa-v').forEach(n => n.addEventListener('change', () => { items[+n.dataset.i].level = n.value; dirty = true }))
    }
    let dirty = false
    draw()
    el.querySelector('#qa-x').addEventListener('click', async () => {
      if (!locked && dirty) { try { await updateDocData('compliance_audits', a.id, { items, status: 'ongoing' }); showToast('เก็บที่ตรวจไว้แล้ว', 'success') } catch { return showToast('บันทึกไม่สำเร็จ', 'error') } }
      close()
    })
    el.querySelector('#qa-ok')?.addEventListener('click', async e => {
      const left = items.filter(i => !i.r).length, btn = e.currentTarget
      if (!items.length || left) return showToast(items.length ? `ยังไม่ได้ตรวจ ${left} ข้อ` : 'ยังไม่มีข้อที่จะตรวจ', 'warning')
      btn.disabled = true
      try { await updateDocData('compliance_audits', a.id, finishAudit(a, items, { today, by: me() })); close(); const no = items.filter(i => i.r === 'no').length; showToast(no ? `ปิดการตรวจแล้ว มี ${no} เรื่องต้องแก้` : '✅ ผ่านครบทุกข้อ', no ? 'warning' : 'success') } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }
  async function fixed(f) {
    const how = await promptDialog({ title: 'แก้แล้วยังไง', label: 'สิ่งที่ทำ' })
    if (!how?.trim()) return
    const a = audits.find(x => x.id === f.auditId)
    try { await updateDocData('compliance_audits', a.id, { findings: a.findings.map(x => x.id === f.id ? { ...x, status: 'closed', fix: how.trim(), fixedAt: today, fixedBy: me() } : x) }); showToast('✅ ปิดเรื่องแล้ว', 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  function render() {
    const g = auditRows(audits, today)
    const finding = f => { const [l, c] = LEVELS[f.level] || LEVELS.observation; return `<div class="card" style="padding:13px 15px;--tone:var(--${f.status === 'closed' ? 'success' : c})"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div style="min-width:0;overflow-wrap:anywhere"><b style="font-size:0.9rem">${escHtml(f.desc)}</b><div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">${l} · ${escHtml([f.auditTitle, f.dept].filter(Boolean).join(' · '))}${f.fix ? `<br>✅ ${escHtml(f.fix)} (${formatDate(f.fixedAt)}${f.fixedBy ? ` ${escHtml(f.fixedBy)}` : ''})` : ''}</div></div>${f.status === 'closed' || !boss ? '' : `<button class="btn btn-sm btn-primary qa-f" data-a="${escHtml(f.auditId)}" data-f="${escHtml(f.id)}" style="flex:none">แก้แล้ว</button>`}</div></div>` }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📋 ตรวจภายใน</div><div class="page-subtitle">ตรวจทีละข้อ ข้อที่ไม่ผ่านกลายเป็นเรื่องที่ต้องแก้ให้เอง</div></div><div class="page-actions">${boss ? '<button class="btn btn-primary" id="qa-add">+ นัดตรวจ</button>' : ''}</div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('⏰ เลยกำหนดตรวจ', g.late + ' ครั้ง', g.late ? 'danger' : 'success')}${kpi('🛠 รอแก้', g.open.length + ' เรื่อง', g.open.length ? 'warning' : 'success')}${kpi('🔴 ร้ายแรง', g.open.filter(f => f.level === 'major').length + ' เรื่อง', g.open.some(f => f.level === 'major') ? 'danger' : 'success')}${kpi('⭐ คะแนนเฉลี่ย', g.avg == null ? '—' : g.avg + '%', g.avg == null ? 'text-muted' : g.avg >= 80 ? 'success' : 'warning')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${[['audits', `การตรวจ ${g.rows.length}`], ['open', `รอแก้ ${g.open.length}`], ['closed', `แก้แล้ว ${g.closed.length}`]].map(([k, l]) => `<button class="btn btn-sm ${tab === k ? 'btn-primary' : 'btn-secondary'} qa-t" data-t="${k}">${l}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:12px">${tab === 'audits' ? g.rows.map(a => { const [l, c] = STATE[a.state]; return `<div class="card" style="padding:14px 16px;--tone:var(--${c === 'text-muted' ? 'border' : c})"><div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(a.title)}</b><span style="flex:none;font-size:0.78rem;font-weight:700;color:var(--${c})">${l}</span></div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">${[AUDIT_TYPES[a.type], a.dept, a.auditor !== 'TBD' && a.auditor, a.endDate && formatDate(a.endDate)].filter(Boolean).map(escHtml).join(' · ')}</div>
            <div style="font-size:0.84rem;margin-top:6px">${a.state === 'done' ? `${a.score == null ? 'ไม่มีคะแนน' : `ผ่าน <b>${a.score}%</b>`}${a.open ? ` · <span style="color:var(--warning)">รอแก้ ${a.open} เรื่อง</span>` : ''}` : `${a.items.length ? `ตรวจแล้ว ${a.answered}/${a.items.length} ข้อ` : '<span style="color:var(--warning)">ยังไม่มีข้อที่จะตรวจ</span>'}`}</div>
            <div style="display:flex;gap:7px;margin-top:10px">${a.items.length ? `<button class="btn btn-sm ${a.state === 'done' ? 'btn-secondary' : 'btn-primary'} qa-go" data-id="${escHtml(a.id)}">${a.state === 'done' || !boss ? 'ดูผล' : a.answered ? '▶️ ตรวจต่อ' : '▶️ เริ่มตรวจ'}</button>` : ''}${boss ? `<button class="btn btn-sm btn-secondary qa-e" data-id="${escHtml(a.id)}">✏️ แก้ไข</button>` : ''}</div></div>` }).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">📋</div><div class="empty-title">ยังไม่มีการตรวจ</div></div>'
          : g[tab].map(finding).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-title">${tab === 'open' ? 'ไม่มีเรื่องรอแก้' : 'ยังไม่มีเรื่องที่แก้แล้ว'}</div></div>`}</div>
        ${boss && tab === 'audits' ? `<div style="font-weight:700;margin:20px 0 10px">รายการตรวจสำเร็จรูป</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px">${Object.entries(TEMPLATES).map(([k, [n, , l]]) => `<button class="card qa-tp" data-k="${k}" style="padding:13px 15px;text-align:left;cursor:pointer;color:inherit;font:inherit"><b>${n}</b><div style="font-size:0.8rem;color:var(--text-muted);margin-top:3px">${l.length} ข้อ แก้เพิ่มลดได้</div></button>`).join('')}</div>` : ''}
      </div>`
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset)))
    on('#qa-add', () => add()); on('.qa-tp', d => add(d.k)); on('.qa-t', d => { tab = d.t; render() })
    on('.qa-go', d => run(g.rows.find(a => a.id === d.id))); on('.qa-e', d => openRecord(FORM, audits.find(a => a.id === d.id), { rows: audits }))
    on('.qa-f', d => fixed(g.open.find(f => f.auditId === d.a && f.id === d.f)))
  }
  const off = watchDocs('compliance_audits', [], 'startDate', 'desc', 500, rows => { if (container.__routerGen !== myGen) return off(); audits = rows.filter(a => !a.deleted); render() })
  return () => off()
}
