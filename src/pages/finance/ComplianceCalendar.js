/**
 * Compliance Calendar — ต่ออายุใบอนุญาต ภาษี กฎหมาย ครบกำหนด
 * Route: /finance/compliance-calendar
 */
import { openModal } from '../../utils/modal.js'
import { todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { upcomingDeadlines, dmyTh } from '../../utils/taxDeadlines.js'
import { navigate } from '../../core/router.js'
import { ssoRegList } from '../../utils/ssoReg.js'

// (v1.0.3006) วันที่แบบ DD/MM/YYYY (พ.ศ.) — เดิมโชว์ YYYY-MM-DD ดิบ
const dmyDate = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? dmyTh(String(d).slice(0, 10)) : escHtml(String(d || '-'))

const CATEGORIES = ['ใบอนุญาต','ภาษี','แรงงาน','สัญญา']

export default async function ComplianceCalendarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const TODAY = new Date()

  let EVENTS = []
  let SSO = []
  let filterCat = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { EVENTS = await listDocs('compliance_events', companyScopeFilters(), 'dueDate', 'asc', 500) } catch (e) { EVENTS = [] }
    // (v1.0.3014) แจ้งเข้า/ออกประกันสังคมที่ยังไม่ได้ทำ (อ่านไม่ได้ตามสิทธิ์ = ไม่แสดง)
    try {
      const [st, off] = await Promise.all([listDocs('staff', companyScopeFilters(), 'startDate', 'desc', 500).catch(() => []), listDocs('offboarding_staff', companyScopeFilters(), 'lastDay', 'desc', 200).catch(() => [])])
      SSO = ssoRegList({ staff: st, offboard: off, today: todayBangkok() })
    } catch { SSO = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function urgencyColor(dueDate, status) {
    if(status==='done') return 'var(--success)'
    const diff = Math.ceil((new Date(dueDate)-TODAY)/(1000*60*60*24))
    if(diff<0) return 'var(--danger)'
    if(diff<=14) return 'var(--danger)'
    if(diff<=30) return 'var(--warning)'
    return 'var(--text-muted)'
  }

  function daysLabel(dueDate, status) {
    if(status==='done') return 'เสร็จแล้ว'
    const diff = Math.ceil((new Date(dueDate)-TODAY)/(1000*60*60*24))
    if(diff<0) return 'เกินกำหนด '+Math.abs(diff)+' วัน'
    if(diff===0) return 'วันนี้!'
    return 'อีก '+diff+' วัน'
  }

  function eventRow(e) {
    const uc = urgencyColor(e.dueDate, e.status)
    const dl = daysLabel(e.dueDate, e.status)
    const catColors = { 'ใบอนุญาต':'var(--primary)','ภาษี':'var(--danger)','แรงงาน':'var(--warning)','สัญญา':'var(--success)' }
    return '<tr class="event-row" data-id="'+escHtml(e.id)+'" style="border-bottom:1px solid var(--border-subtle);cursor:pointer">' +
      '<td style="padding:9px 10px">' +
        '<div style="font-weight:600;font-size:0.78rem;margin-bottom:2px">'+escHtml(e.title)+'</div>' +
        '<div style="font-size:0.66rem;color:var(--text-muted)">ผู้รับผิดชอบ: '+escHtml(e.responsible)+'</div>' +
      '</td>' +
      '<td style="padding:9px 10px"><span style="font-size:0.62rem;background:'+(catColors[e.category]||'var(--surface-2)')+';color:#fff;padding:2px 8px;border-radius:8px">'+escHtml(e.category)+'</span></td>' +
      '<td style="padding:9px 10px;font-size:0.74rem;white-space:nowrap">'+dmyDate(e.dueDate)+'</td>' +
      '<td style="padding:9px 10px;font-size:0.74rem;font-weight:700;color:'+uc+'">'+dl+'</td>' +
      '<td style="padding:9px 10px">' +
        (e.status==='done'
          ? '<span style="font-size:0.62rem;color:var(--success)">✅ เสร็จแล้ว</span>'
          : '<button class="btn btn-sm btn-primary done-btn" data-id="'+e.id+'">ทำเสร็จ</button>') +
      '</td>' +
    '</tr>'
  }

  // (v1.0.3006) กำหนดยื่นภาษี/ประกันสังคมประจำ 45 วันข้างหน้า (คิดให้เอง) · กด ✓ ยื่นแล้ว = เก็บเป็นรายการเสร็จ ไม่เตือนซ้ำ
  function autoCard() {
    const done = new Set(EVENTS.filter(e => e.key && !e.deleted).map(e => e.key))
    const list = upcomingDeadlines(todayBangkok(), 45, done)
    if (!list.length && !SSO.length) return ''
    return `<div class="card" id="cc-auto" style="padding:12px 14px;margin-bottom:14px">
      <div style="font-weight:700;margin-bottom:2px">🧾 กำหนดยื่นประจำ (คิดให้เอง)</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:8px">รอบบัญชี ม.ค.–ธ.ค. · ตรงวันหยุดไม่เลื่อนให้ ยื่นก่อนกำหนดเสมอ</div>
      ${SSO.map(x => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--border)">
        <span style="flex:1;min-width:180px;font-size:0.84rem"><a href="/hr" class="cc-go" data-go="/hr" style="color:inherit;font-weight:600">🛡 ${x.kind === 'in' ? 'แจ้งเข้า สปส.1-03' : 'แจ้งออก สปส.6-09'} · ${escHtml(x.name)}</a>
          <div style="font-size:0.72rem;color:var(--text-muted)">ภายใน ${dmyTh(x.due)} · กด ✓ แจ้งแล้ว ที่หน้า HR</div></span>
        <span style="font-size:0.78rem;font-weight:700;color:${x.daysLeft < 0 ? 'var(--danger)' : x.daysLeft <= 3 ? 'var(--warning)' : 'var(--text-muted)'}">${x.daysLeft < 0 ? 'เลย ' + (-x.daysLeft) + ' วัน' : x.daysLeft === 0 ? 'วันนี้' : 'อีก ' + x.daysLeft + ' วัน'}</span></div>`).join('')}
      ${list.map(x => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--border)">
        <span style="flex:1;min-width:180px;font-size:0.84rem"><a href="${x.link}" class="cc-go" data-go="${x.link}" style="color:inherit;font-weight:600">${escHtml(x.title)}</a>
          <div style="font-size:0.72rem;color:var(--text-muted)">${dmyTh(x.date)}${x.online ? ` · ออนไลน์ถึง ${dmyTh(x.online)}` : ''}</div></span>
        <span style="font-size:0.78rem;font-weight:700;color:${x.daysLeft < 0 ? 'var(--danger)' : x.daysLeft <= 3 ? 'var(--warning)' : 'var(--text-muted)'}">${x.daysLeft < 0 ? 'เลยวันยื่นกระดาษ' : x.daysLeft === 0 ? 'วันนี้' : 'อีก ' + x.daysLeft + ' วัน'}</span>
        <button class="btn btn-xs btn-secondary auto-done" data-k="${x.key}">✓ ยื่นแล้ว</button></div>`).join('')}
    </div>`
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    let list = filterCat==='all' ? EVENTS : EVENTS.filter(e=>e.category===filterCat)
    list = [...list].sort((a,b)=>new Date(a.dueDate)-new Date(b.dueDate))

    const overdue = EVENTS.filter(e=>e.status!=='done' && new Date(e.dueDate)<TODAY).length
    const soon = EVENTS.filter(e=>{
      if(e.status==='done') return false
      const d = Math.ceil((new Date(e.dueDate)-TODAY)/(1000*60*60*24))
      return d>=0 && d<=30
    }).length
    const done = EVENTS.filter(e=>e.status==='done').length
    const catBtns = ['all',...CATEGORIES].map(c=>'<button class="btn btn-sm '+(filterCat===c?'btn-primary':'btn-secondary')+' cat-btn" data-c="'+c+'">'+( c==='all'?'ทั้งหมด':c)+'</button>').join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📅 Compliance Calendar</div>
            <div class="page-subtitle">ใบอนุญาต · ภาษี · กฎหมาย · สัญญา — ครบกำหนด</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-event-btn">+ เพิ่มรายการ</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px">
          ${sc('⚠️ เกินกำหนด', overdue+' รายการ', 'var(--danger)')}
          ${sc('🔔 ครบกำหนดใน 30 วัน', soon+' รายการ', 'var(--warning)')}
          ${sc('✅ เสร็จแล้ว', done+' รายการ', 'var(--success)')}
          ${sc('📋 ทั้งหมด', EVENTS.length+' รายการ', 'var(--primary)')}
        </div>

        ${autoCard()}
        <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">${catBtns}</div>

        <div class="card" style="padding:0;overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:0.78rem">
            <thead>
              <tr style="border-bottom:2px solid var(--border);background:var(--surface-2)">
                <th style="text-align:left;padding:10px 10px;font-weight:600;color:var(--text-muted)">รายการ</th>
                <th style="text-align:left;padding:10px 10px;font-weight:600;color:var(--text-muted)">ประเภท</th>
                <th style="text-align:left;padding:10px 10px;font-weight:600;color:var(--text-muted)">กำหนดวัน</th>
                <th style="text-align:left;padding:10px 10px;font-weight:600;color:var(--text-muted)">เหลือเวลา</th>
                <th style="padding:10px 10px"></th>
              </tr>
            </thead>
            <tbody>
              ${list.map(e=>eventRow(e)).join('')}
            </tbody>
          </table>
        </div>
      </div>`

    container.querySelectorAll('.cc-go').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); navigate(a.dataset.go) }))
    container.querySelectorAll('.auto-done').forEach(b => b.addEventListener('click', async () => {
      const x = upcomingDeadlines(todayBangkok(), 60).find(i => i.key === b.dataset.k)
      if (!x) return
      b.disabled = true
      try {
        await createDoc('compliance_events', { title: x.title, category: x.category, dueDate: x.date, responsible: 'ฝ่ายบัญชี', status: 'done', key: x.key, auto: true, desc: 'ยื่นแล้ว (จากกำหนดยื่นประจำ)', companyId: myEffectiveCompanyId() })
        showToast('✅ บันทึกว่ายื่นแล้ว: ' + x.title, 'success'); await loadData()
      } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.cat-btn').forEach(b=>b.addEventListener('click',()=>{filterCat=b.dataset.c;render()}))
    container.querySelectorAll('.done-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const e = EVENTS.find(x=>x.id===b.dataset.id)
      if(!e) return
      try {
        await updateDocData('compliance_events', e.id, { status: 'done' })
        showToast('✅ บันทึกเสร็จสิ้น: '+e.title,'success')
        await loadData()
      } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.event-row').forEach(r=>r.addEventListener('click',(ev)=>{
      if(ev.target.tagName==='BUTTON') return
      const e = EVENTS.find(x=>x.id===r.dataset.id)
      if(!e) return
      openModal({ title:'📅 '+escHtml(e.title), size:'sm',
        body:'<div style="font-size:0.84rem;line-height:2"><div><b>ประเภท:</b> '+escHtml(e.category)+'</div><div><b>กำหนด:</b> '+dmyDate(e.dueDate)+'</div><div><b>ผู้รับผิดชอบ:</b> '+escHtml(e.responsible)+'</div><div><b>รายละเอียด:</b> '+escHtml(e.desc)+'</div></div>',
        confirmText:'รับทราบ', onConfirm:()=>true })
    }))
    document.getElementById('add-event-btn')?.addEventListener('click', openAddEventModal)
  }

  function openAddEventModal() {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const todayStr = todayBangkok()
    openModal({
      title: '📅 เพิ่มรายการ Compliance ใหม่',
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ชื่อรายการ *</label>
            <input id="cc-title" class="input" placeholder="เช่น ต่อใบอนุญาต / ยื่นภาษี..."></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ประเภท</label>
              <select id="cc-cat" class="input">
                ${CATEGORIES.map(c=>`<option>${c}</option>`).join('')}
              </select>
            </div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">กำหนดวันครบ</label>
              <input id="cc-due" type="date" class="input" value="${__escA(todayStr)}"></div>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ผู้รับผิดชอบ</label>
            <input id="cc-resp" class="input" placeholder="ฝ่ายบัญชี / HR / ผู้จัดการ..."></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">รายละเอียด</label>
            <textarea id="cc-desc" class="input" rows="2" placeholder="รายละเอียดเพิ่มเติม..."></textarea></div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="cc-save">💾 บันทึก</button>
        </div>
      `
    })
    document.getElementById('cc-save')?.addEventListener('click', async () => {
      const title = document.getElementById('cc-title')?.value.trim()
      if (!title) { showToast('⚠️ กรุณากรอกชื่อรายการ', 'warning'); return }
      try {
        await createDoc('compliance_events', {
          title,
          category: document.getElementById('cc-cat')?.value || 'ใบอนุญาต',
          dueDate: document.getElementById('cc-due')?.value || todayStr,
          responsible: document.getElementById('cc-resp')?.value.trim() || '-',
          status: 'pending',
          desc: document.getElementById('cc-desc')?.value.trim() || '',
          companyId: myEffectiveCompanyId(),
        })
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ เพิ่มรายการแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function sc(l,v,c){
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
