/**
 * แบบฟอร์มออนไลน์ — สร้างฟอร์ม ส่งลิงก์หรือ QR ให้ลูกค้ากรอก แล้วดูคำตอบที่นี่
 * Route: /documents/form-builder · หน้าที่ลูกค้าเห็น: public/form.html · ตัวรับ: workers/publicForm.js
 */
import { formatDateTime, timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { qrSvg, qrDownloadLink } from '../../utils/qr.js'
import { sellerView } from '../../utils/sellerView.js'
import { copyText } from '../../utils/copyText.js'
import { publicFormUrl } from '../../utils/publicLinks.js'
import { FIELD_TYPES, CHOICE, TEMPLATES, cleanFields, canLead, answerText, formSummary, formTable, toCsv } from '../../utils/publicForm.js'

const newId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export default async function FormBuilderPage(container) {
  const myGen = container.__routerGen
  let forms = [], answers = [], failed = false, view = 'list', seeMine = () => true, cur = null, draft = null, was = ''
  async function load() {
    try { seeMine = await sellerView().catch(() => () => false); [forms, answers] = await Promise.all([listLive('forms', [], 'name', 'asc', 1000), listLive('form_responses', [], 'createdAt', 'desc', 5000)]) } catch { failed = true; showToast('โหลดฟอร์มไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const of = f => answers.filter(a => a.formId === f.id), byId = id => forms.find(f => f.id === id)
  const on = (s, fn, ev = 'click') => container.querySelectorAll(s).forEach(b => b.addEventListener(ev, () => fn(b.dataset, b)))
  const head = (title, sub, btns) => `<section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">${title}</div><div class="page-subtitle">${sub}</div></div><div class="page-actions">${btns}</div></div></section>`

  const back = id => `<button class="btn btn-sm btn-ghost" id="${id}" style="margin-bottom:10px">← ฟอร์มทั้งหมด</button>`

  function edit(f) { cur = f; draft = { name: f?.name || '', desc: f?.desc || '', thanks: f?.thanks || '', asLead: !!f?.asLead, fields: cleanFieldsKeep(f?.fields) }; was = f?.id ? JSON.stringify(draft) : ''; view = 'edit'; render() }
  /** ในหน้าแก้ เก็บช่องที่ยังไม่มีตัวเลือกไว้ให้เติม (ฟอร์มเก่าไม่เคยมีที่ใส่ตัวเลือก) */
  const cleanFieldsKeep = fs => { const list = (fs || []).map((x, i) => typeof x === 'string' ? cleanFields([x]).map(y => ({ ...y, id: 'fx' + (i + 1), required: i < 2 }))[0] : x).filter(Boolean); return list.map(x => ({ id: x.id || newId(), type: FIELD_TYPES[x.type] ? x.type : 'text', label: x.label || '', required: !!x.required, ...(CHOICE.includes(x.type) ? { options: x.options || [] } : {}) })) }
  async function toggle(f) {
    if (!f.active && !cleanFields(f.fields).length) return showToast('ฟอร์มนี้ยังไม่มีช่องให้กรอก', 'warning')
    try { await updateDocData('forms', f.id, { active: !f.active }); showToast(f.active ? 'ปิดรับคำตอบแล้ว' : '✅ เปิดรับคำตอบแล้ว', 'success'); await load() } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }
  function share(f) {
    const uid = getState('user')?.uid || '', urls = { all: publicFormUrl(f.id), me: publicFormUrl(f.id, uid) }
    let k = 'all'
    const { el } = openModal({ title: `🔗 ส่งฟอร์มให้ลูกค้า`, size: 'sm', body: '<div id="fs-b"></div>', footer: '' })
    const draw = () => {
      el.querySelector('#fs-b').innerHTML = `<b style="overflow-wrap:anywhere">${escHtml(f.name)}</b>${!f.active ? '<div style="color:var(--warning);font-size:0.86rem;margin-top:6px">⚠️ ฟอร์มนี้ปิดรับอยู่ ลูกค้าเปิดแล้วจะกรอกไม่ได้</div>' : ''}
        ${f.asLead && uid ? `<div style="display:flex;gap:6px;margin-top:12px">${[['all', 'ลิงก์ของร้าน'], ['me', 'ลิงก์ของฉัน']].map(([x, l]) => `<button class="btn btn-sm ${k === x ? 'btn-primary' : 'btn-secondary'}" data-k="${x}">${l}</button>`).join('')}</div>${k === 'me' ? '<div style="font-size:0.82rem;color:var(--text-muted);margin-top:6px">ลูกค้าที่กรอกจากลิงก์นี้เข้าชื่อคุณเป็นผู้ดูแล</div>' : ''}` : ''}
        <div style="background:#fff;padding:12px;border-radius:14px;width:max-content;margin:14px auto">${qrSvg(urls[k], { size: 200 })}</div>
        <div style="font-size:0.8rem;overflow-wrap:anywhere;color:var(--text-muted);text-align:center">${escHtml(urls[k])}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px"><button class="btn btn-primary" id="fs-c">📋 คัดลอกลิงก์</button>${qrDownloadLink(urls[k], 'qr-form.png', '💾 บันทึก QR', 'btn btn-secondary')}<a class="btn btn-secondary" href="${escHtml(urls[k])}" target="_blank" rel="noopener">👁 เปิดดู</a></div>`
      el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { k = b.dataset.k; draw() }))
      el.querySelector('#fs-c').addEventListener('click', () => copyText(urls[k], '📋 คัดลอกลิงก์แล้ว วางส่งลูกค้าได้เลย'))
    }
    draw()
  }

  function renderList() {
    const card = f => { const r = of(f), n = cleanFields(f.fields).length; return `<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;--tone:var(--${f.active && n ? 'success' : 'border'})"><div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(f.name)}</b><span style="flex:none;font-size:0.82rem;font-weight:700;color:var(--${!n ? 'warning' : f.active ? 'success' : 'text-muted'})">${!n ? 'ยังไม่มีช่อง' : f.active ? 'เปิดรับ' : 'ปิดรับ'}</span></div>
      ${f.desc ? `<div style="font-size:0.84rem;color:var(--text-muted);margin-top:3px;overflow-wrap:anywhere">${escHtml(f.desc)}</div>` : ''}
      <div style="font-size:0.88rem;margin:10px 0"><b>${r.length}</b> คำตอบ${r[0] ? ` · ล่าสุด ${timeAgo(r[0].createdAt)}` : ''} · ${n} ช่อง${f.asLead ? ' · 👥 เข้ารายชื่อลูกค้า' : ''}</div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:auto">${n ? `<button class="btn btn-sm btn-primary fb-s" data-id="${escHtml(f.id)}">🔗 ส่งให้ลูกค้า</button>` : ''}${r.length ? `<button class="btn btn-sm btn-secondary fb-a" data-id="${escHtml(f.id)}">📊 คำตอบ</button>` : ''}<button class="btn btn-sm btn-secondary fb-e" data-id="${escHtml(f.id)}">แก้ไข</button><button class="btn btn-sm btn-ghost fb-t" data-id="${escHtml(f.id)}">${f.active ? 'ปิดรับ' : 'เปิดรับ'}</button></div></div>` }
    const week = answers.filter(a => Date.now() - +new Date(a.createdAt?.toDate?.() || a.createdAt) < 7 * 864e5).length
    container.innerHTML = `<div class="page-content animate-slide fx-page">${head('📝 แบบฟอร์มออนไลน์', 'สร้างฟอร์ม ส่งลิงก์หรือ QR ให้ลูกค้ากรอก', '<button class="btn btn-primary" id="fb-new">+ สร้างฟอร์ม</button>')}
      ${forms.length ? `<div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('🟢 เปิดรับอยู่', forms.filter(f => f.active && cleanFields(f.fields).length).length, 'success')}${kpi('📥 คำตอบทั้งหมด', answers.length, 'primary')}${kpi('🗓 7 วันนี้', week, 'primary')}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${[...forms].sort((a, b) => !!b.active - !!a.active).map(card).join('')}</div>` : failed ? '' : '<div style="font-size:0.9rem;color:var(--text-muted);margin-bottom:10px">เริ่มจากแบบสำเร็จ แล้วปรับได้ตามใจ</div>'}
      ${!forms.length && !failed ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:10px">${tplCards()}</div>` : ''}</div>`
    on('#fb-new', pickNew); on('.fb-s', d => share(byId(d.id))); on('.fb-a', d => { cur = byId(d.id); view = 'answers'; render() }); on('.fb-e', d => edit(byId(d.id))); on('.fb-t', d => toggle(byId(d.id))); on('.fb-x', d => fromTpl(+d.i))
  }
  const tplCards = () => [...TEMPLATES, { icon: '➕', name: 'เริ่มจากฟอร์มเปล่า', desc: 'เพิ่มช่องเองทั้งหมด' }].map((t, i) => `<button type="button" class="card fb-x" data-i="${i}" style="padding:15px;text-align:left;cursor:pointer;color:inherit;font:inherit"><span style="font-size:1.6rem">${t.icon}</span><b style="display:block;margin-top:6px">${t.name}</b><span style="font-size:0.84rem;color:var(--text-muted)">${t.desc}</span></button>`).join('')
  const fromTpl = i => { const t = TEMPLATES[i]; edit(t ? { name: t.name, desc: t.desc, asLead: t.asLead, fields: t.fields } : null) }
  function pickNew() {
    const { el, close } = openModal({ title: '+ สร้างฟอร์ม', size: 'md', body: `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr));gap:10px">${tplCards()}</div>`, footer: '' })
    el.querySelectorAll('.fb-x').forEach(b => b.addEventListener('click', () => { close(); fromTpl(+b.dataset.i) }))
  }

  function renderEdit() {
    const row = (f, i) => `<div class="card" style="padding:12px 14px;margin-bottom:9px"><div style="display:flex;gap:8px;align-items:center"><span style="font-size:1.2rem">${FIELD_TYPES[f.type][0]}</span><input class="input fe-l" data-i="${i}" value="${escHtml(f.label)}" placeholder="คำถาม" aria-label="คำถามข้อ ${i + 1}" maxlength="200" style="flex:1;min-width:0"></div>
      ${CHOICE.includes(f.type) ? `<textarea class="input fe-o" data-i="${i}" rows="${Math.max(3, (f.options || []).length + 1)}" placeholder="ตัวเลือก บรรทัดละ 1 ข้อ" aria-label="ตัวเลือกข้อ ${i + 1}" style="margin-top:8px">${escHtml((f.options || []).join('\n'))}</textarea>` : ''}
      <div style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:0.84rem"><label style="display:flex;align-items:center;gap:7px;cursor:pointer;min-height:36px"><input type="checkbox" class="fe-r" data-i="${i}" ${f.required ? 'checked' : ''} style="width:18px;height:18px"> ต้องตอบ</label><span style="color:var(--text-muted);flex:1;text-align:right">${FIELD_TYPES[f.type][1]}</span><button class="btn btn-sm btn-ghost fe-m" data-i="${i}" data-n="-1" aria-label="เลื่อนขึ้น" ${i ? '' : 'disabled'}>▲</button><button class="btn btn-sm btn-ghost fe-m" data-i="${i}" data-n="1" aria-label="เลื่อนลง" ${i < draft.fields.length - 1 ? '' : 'disabled'}>▼</button><button class="btn btn-sm btn-ghost fe-d" data-i="${i}" aria-label="ลบช่องนี้" style="color:var(--danger)">✕</button></div></div>`
    container.innerHTML = `<div class="page-content animate-slide fx-page">${head(cur?.id ? '✏️ แก้ไขฟอร์ม' : '📝 ฟอร์มใหม่', 'ลูกค้าเห็นตามลำดับนี้', '<button class="btn btn-primary" id="fe-ok">💾 บันทึก</button>')}
      ${back('fe-b')}<div style="max-width:720px"><div class="card" style="padding:14px 16px;margin-bottom:12px"><label class="input-label" for="fe-n">ชื่อฟอร์ม *</label><input class="input" id="fe-n" value="${escHtml(draft.name)}" maxlength="150"><label class="input-label" for="fe-dd" style="margin-top:10px;display:block">คำอธิบายใต้ชื่อ</label><input class="input" id="fe-dd" value="${escHtml(draft.desc)}" maxlength="500"><label class="input-label" for="fe-th" style="margin-top:10px;display:block">ข้อความหลังส่งแล้ว</label><input class="input" id="fe-th" value="${escHtml(draft.thanks)}" maxlength="300" placeholder="เช่น เจ้าหน้าที่จะโทรกลับภายในวันนี้">
        <label style="display:flex;gap:10px;align-items:center;margin-top:14px;cursor:pointer;min-height:40px"><input type="checkbox" id="fe-lead" ${draft.asLead ? 'checked' : ''} style="width:20px;height:20px;flex:none"><span>เอาคนที่กรอกเข้ารายชื่อลูกค้าด้วย <span style="font-size:0.82rem;color:var(--text-muted)">(ต้องมีช่องชื่อและเบอร์มือถือ)</span></span></label></div>
        ${draft.fields.map(row).join('') || '<div style="padding:14px 4px;color:var(--text-muted)">ยังไม่มีช่อง เลือกเพิ่มด้านล่าง</div>'}
        <b style="display:block;margin:16px 0 9px">+ เพิ่มช่อง</b><div style="display:flex;gap:7px;flex-wrap:wrap">${Object.entries(FIELD_TYPES).map(([k, [i, l]]) => `<button class="btn btn-sm btn-secondary fe-a" data-k="${k}">${i} ${l}</button>`).join('')}</div>
        <div style="margin-top:18px"><button class="btn btn-primary fe-ok2" style="width:100%">💾 บันทึก</button></div>
        ${cur?.id ? '<div style="margin-top:18px"><button class="btn btn-sm btn-ghost" id="fe-del" style="color:var(--danger)">🗑 ลบฟอร์มนี้</button></div>' : ''}</div></div>`
    on('#fe-n', (d, b) => { draft.name = b.value }, 'input'); on('#fe-dd', (d, b) => { draft.desc = b.value }, 'input'); on('#fe-th', (d, b) => { draft.thanks = b.value }, 'input'); on('#fe-lead', (d, b) => { draft.asLead = b.checked }, 'change')
    on('.fe-l', (d, b) => { draft.fields[d.i].label = b.value }, 'input'); on('.fe-o', (d, b) => { draft.fields[d.i].options = b.value.split('\n').map(x => x.trim()).filter(Boolean) }, 'input'); on('.fe-r', (d, b) => { draft.fields[d.i].required = b.checked }, 'change')
    on('.fe-m', d => { const i = +d.i, j = i + +d.n; [draft.fields[i], draft.fields[j]] = [draft.fields[j], draft.fields[i]]; render() }); on('.fe-d', d => { draft.fields.splice(+d.i, 1); render() })
    on('.fe-a', d => { draft.fields.push({ id: newId(), type: d.k, label: d.k === 'phone' ? 'เบอร์มือถือ' : d.k === 'email' ? 'อีเมล' : '', required: d.k === 'phone', ...(CHOICE.includes(d.k) ? { options: [] } : {}) }); render(); const l = [...container.querySelectorAll('.fe-l')].pop(); l.scrollIntoView({ block: 'center' }); l.focus() })
    on('#fe-b', async () => { if (JSON.stringify(draft) !== was && (draft.name || draft.fields.length) && !await confirmDialog({ title: 'ยังไม่ได้บันทึก', message: 'ออกโดยไม่บันทึก?', confirmText: 'ออกเลย', danger: true })) return; view = 'list'; render() }); on('#fe-ok, .fe-ok2', save)
    on('#fe-del', async () => { const n = of(cur).length; if (!await confirmDialog({ title: 'ลบฟอร์ม', message: `ลบ "${escHtml(cur.name)}"? ลิงก์ที่ส่งไปแล้วจะเปิดไม่ได้${n ? ` และคำตอบ ${n} รายการจะไม่แสดงอีก` : ''}`, confirmText: 'ลบ', danger: true })) return; try { await softDelete('forms', cur.id); showToast('ลบแล้ว', 'success'); view = 'list'; await load() } catch { showToast('ลบไม่สำเร็จ', 'error') } })
  }
  async function save() {
    const name = draft.name.trim(), bad = draft.fields.findIndex(f => !f.label.trim()), noOpt = draft.fields.find(f => CHOICE.includes(f.type) && f.options.length < 2)
    if (!name) return showToast('❗ ใส่ชื่อฟอร์ม', 'error')
    if (!draft.fields.length) return showToast('❗ เพิ่มช่องอย่างน้อย 1 ช่อง', 'error')
    if (bad >= 0) return showToast(`❗ ข้อ ${bad + 1} ยังไม่มีคำถาม`, 'error')
    if (noOpt) return showToast(`❗ "${noOpt.label}" ใส่ตัวเลือกอย่างน้อย 2 ข้อ`, 'error')
    const fields = cleanFields(draft.fields)
    if (draft.asLead && !canLead(fields)) return showToast('❗ ถ้าจะเอาเข้ารายชื่อลูกค้า ต้องมีช่อง "ชื่อ" และ "เบอร์มือถือ" ที่ติ๊กต้องตอบ', 'error')
    const data = { name, desc: draft.desc.trim(), thanks: draft.thanks.trim(), asLead: draft.asLead, fields }
    try {
      let id = cur?.id
      if (id) await updateDocData('forms', id, data); else id = await createDoc('forms', { ...data, active: true, companyId: myEffectiveCompanyId() })
      showToast('✅ บันทึกแล้ว', 'success'); view = 'list'; const fresh = !cur?.id; await load(); if (fresh) share(byId(id) || { ...data, id, active: true })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  function renderAnswers() {
    const fields = cleanFields(cur.fields), rs = of(cur), sum = formSummary(fields, rs), mine = rs.filter(r => !r.phone || seeMine(r.sellerName, r)), hidden = rs.length - mine.length // เซลส์เห็นชื่อและเบอร์เฉพาะลูกค้าของตัวเอง
    const box = s => s.type === 'rating' ? `<div style="font-size:1.5rem;font-weight:900">${s.avg == null ? '—' : s.avg.toFixed(1)} <span style="font-size:0.84rem;font-weight:400;color:var(--text-muted)">จาก 5 · ${s.n} คน</span></div>` : s.counts.map(c => { const p = s.n ? Math.round(c.n / s.n * 100) : 0; return `<div style="margin-top:8px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:0.86rem"><span style="min-width:0;overflow-wrap:anywhere">${escHtml(c.label)}</span><b style="flex:none">${c.n} · ${p}%</b></div><div style="height:7px;border-radius:4px;background:var(--surface-2);overflow:hidden;margin-top:3px"><div style="height:100%;width:${p}%;background:var(--primary)"></div></div></div>` }).join('')
    container.innerHTML = `<div class="page-content animate-slide fx-page">${head(`📊 ${escHtml(cur.name)}`, `${rs.length} คำตอบ`, `${mine.length ? '<button class="btn btn-primary" id="fa-x">📥 ส่งออก Excel</button>' : ''}`)}
      ${back('fa-b')}<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:10px;margin-bottom:16px">${sum.filter(s => s.type === 'rating' || s.counts).map(s => `<div class="card" style="padding:14px 16px"><b style="overflow-wrap:anywhere">${escHtml(s.label)}</b>${box(s)}</div>`).join('')}</div>
      ${hidden ? `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:9px">อีก ${hidden} คำตอบเป็นลูกค้าของคนอื่น เห็นเฉพาะผลรวม</div>` : ''}
      ${mine.slice(0, 200).map(r => `<div class="card" style="padding:13px 16px;margin-bottom:9px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:6px"><b style="overflow-wrap:anywhere">${escHtml(r.name || r.phone || 'ไม่ระบุชื่อ')}</b><span style="flex:none;font-size:0.8rem;color:var(--text-muted)">${formatDateTime(r.createdAt)}</span></div>${(r.answers || []).map(a => `<div style="font-size:0.88rem;margin-top:4px;overflow-wrap:anywhere"><span style="color:var(--text-muted)">${escHtml(a.label)}</span> ${escHtml(answerText(a))}</div>`).join('')}<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px">${r.customerId ? `<a class="btn btn-xs btn-secondary" href="/crm/customers?id=${encodeURIComponent(r.customerId)}">👤 เปิดแฟ้มลูกค้า</a>` : ''}${r.phone ? `<a class="btn btn-xs btn-secondary" href="tel:${escHtml(r.phone)}">📞 โทร</a>` : ''}<button class="btn btn-xs btn-ghost fa-d" data-id="${escHtml(r.id)}">ลบ</button></div></div>`).join('')}${mine.length > 200 ? `<div style="font-size:0.84rem;color:var(--text-muted)">แสดง 200 คำตอบล่าสุด ส่งออก Excel จะได้ครบ ${mine.length}</div>` : ''}</div>`
    on('#fa-b', () => { view = 'list'; render() })
    on('#fa-x', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(formTable(fields, mine, formatDateTime))], { type: 'text/csv;charset=utf-8' })); a.download = `คำตอบ-${cur.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) })
    on('.fa-d', async d => { if (!await confirmDialog({ title: 'ลบคำตอบ', message: 'ลบคำตอบนี้?', confirmText: 'ลบ', danger: true })) return; try { await softDelete('form_responses', d.id); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') } })
  }
  function render() { view === 'edit' ? renderEdit() : view === 'answers' ? renderAnswers() : renderList() }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
