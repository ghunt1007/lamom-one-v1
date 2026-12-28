/**
 * พูดบันทึกลูกค้า — อัดเสียงหรือเลือกไฟล์ AI สรุปให้ ตรวจแล้วลงแฟ้มลูกค้าพร้อมนัดครั้งถัดไป
 * Route: /crm/voice-crm
 */
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { formatDateTime, formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { listLive, createDoc, updateDocData, listDocs } from '../../core/db.js'
import { myEffectiveCompanyId, companyScopeFilters } from '../../core/companyScope.js'
import { uploadFile } from '../../utils/storage.js'
import { analyzeVoiceNote } from '../../utils/ai.js'
import { startMicRecording, stopMicRecording, blobToWavBase64, extFromMime } from '../../utils/audio.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { bindDel, delBtn } from '../../utils/recordForm.js'
import { noteCustomer, visibleNotes, voiceResult, matchCustomers, customerFullName } from '../../utils/voiceNote.js'

const TEMP = { hot: ['🔥 สนใจมาก', 'danger'], warm: ['🌤 สนใจ', 'warning'], cold: ['❄️ ยังไม่สนใจ', 'primary'] }
const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// แปลงเป็น WAV ก่อนส่ง (AI ไม่รับ webm) · ยาวหรือแปลงไม่ได้ = null ให้คนสรุปเอง ไฟล์เสียงยังเก็บไว้ฟังได้
async function listen(blob) {
  try { const wav = await blobToWavBase64(blob); return wav.tooLarge || wav.unsupported || !wav.base64 ? null : voiceResult(await analyzeVoiceNote(wav.base64, wav.mimeType)) } catch { return null }
}
const lengthOf = file => new Promise(done => {
  const url = URL.createObjectURL(file), a = new Audio(url), end = v => { URL.revokeObjectURL(url); done(v) }
  a.addEventListener('loadedmetadata', () => end(isFinite(a.duration) ? clock(a.duration) : '')); a.addEventListener('error', () => end(''))
})

export default async function VoiceCrmPage(container) {
  const myGen = container.__routerGen, me = getState('user')?.displayName || getState('user')?.email || ''
  let notes = [], custs = [], rec = null, sec = 0, timer = null

  async function load() {
    try {
      const [n, c] = await Promise.all([listLive('voice_notes', [], 'date', 'desc', 1000), import('../../utils/lamiCommandCard.js').then(m => m.visibleCustomersForCommands())])
      custs = c; notes = visibleNotes(n, c, { boss: isManagerRole(), me })
    } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }

  // เลือกลูกค้าจริงก่อน แล้วค่อยให้ AI ฟัง
  function askCustomer(blob, length) {
    let c = null
    const { el, close } = openModal({
      title: '🎙 คุยกับลูกค้าคนไหน', size: 'sm',
      body: `<div class="input-group" style="margin:0"><label class="input-label" for="vn-q">ชื่อหรือเบอร์ลูกค้า</label><input class="input" id="vn-q" data-cp="1" autocomplete="off"></div><div id="vn-l" style="display:grid;gap:6px;margin-top:9px"></div>`,
      footer: '<button class="btn btn-secondary" id="vn-x">ทิ้งเสียงนี้</button><button class="btn btn-primary" id="vn-ok" disabled>🤖 ให้ AI สรุป</button>',
    })
    const q = el.querySelector('#vn-q'), ok = el.querySelector('#vn-ok')
    q.addEventListener('input', () => {
      c = null; ok.disabled = true
      const hit = matchCustomers(custs, q.value, 5)
      el.querySelector('#vn-l').innerHTML = hit.map(x => `<button type="button" class="btn btn-secondary vn-c" data-id="${escHtml(x.id)}" style="justify-content:space-between;gap:10px"><span>${escHtml(customerFullName(x))}</span><span style="font-size:0.8rem;color:var(--text-muted)">${escHtml(x.phone || '')}</span></button>`).join('') || (q.value.trim().length > 1 ? '<div style="font-size:0.84rem;color:var(--text-muted)">ไม่พบลูกค้าคนนี้ <a href="/crm/customers">เพิ่มลูกค้าก่อน</a></div>' : '')
      el.querySelectorAll('.vn-c').forEach(b => b.addEventListener('click', () => { c = custs.find(x => x.id === b.dataset.id); q.value = customerFullName(c); ok.disabled = false; el.querySelectorAll('.vn-c').forEach(x => { x.classList.toggle('btn-primary', x === b); x.classList.toggle('btn-secondary', x !== b) }) }))
    })
    el.querySelector('#vn-x').addEventListener('click', close)
    ok.addEventListener('click', async () => {
      ok.disabled = true; ok.textContent = '⏳ กำลังฟัง...'
      try {
        const [up, ai] = await Promise.all([uploadFile(new File([blob], `voice-${Date.now()}.${blob.name?.split('.').pop() || extFromMime(blob.type)}`, { type: blob.type || 'audio/webm' }), 'voice-notes'), listen(blob)])
        const n = { customer: customerFullName(c), customerId: c.id, by: me, duration: length || '', date: new Date().toISOString(), summary: ai?.summary || '', followUps: ai?.followUps || [], sentiment: ai?.sentiment || '', tags: ai?.tags || [], aiAnalyzed: !!ai, audioUrl: up.url, audioKey: up.key, savedToCrm: false, companyId: c.companyId ?? myEffectiveCompanyId() }
        const id = await createDoc('voice_notes', n)
        close(); await load(); saveToFile({ ...n, id }, c)
      } catch (e) { ok.disabled = false; ok.textContent = '🤖 ลองอีกครั้ง'; showToast('บันทึกไม่สำเร็จ เสียงยังอยู่ ลองอีกครั้ง', 'error') }
    })
  }

  // ตรวจสรุปแล้วลงแฟ้ม: ปิดนัดที่ถึงกำหนด อัปเดตความสนใจ และนัดครั้งถัดไป (ทางเดียวกับที่ LAMI บันทึกผลโทร)
  function saveToFile(n, c) {
    const { el, close } = openModal({
      title: `📒 ลงแฟ้ม ${escHtml(customerFullName(c))}`, size: 'md',
      body: `${n.aiAnalyzed ? '' : '<div style="font-size:0.84rem;color:var(--warning);margin-bottom:10px">AI สรุปเสียงนี้ไม่ได้ พิมพ์สรุปเองได้เลย เสียงเก็บไว้แล้ว</div>'}
        <div class="input-group"><label class="input-label" for="vs-t">คุยอะไรกัน</label><textarea class="input" id="vs-t" rows="5">${escHtml([n.summary, n.followUps?.length ? `ต้องทำต่อ: ${n.followUps.join(' / ')}` : ''].filter(Boolean).join('\n'))}</textarea></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px"><div class="input-group" style="margin:0"><label class="input-label" for="vs-h">ความสนใจ</label><select class="input" id="vs-h"><option value="">ไม่เปลี่ยน</option>${Object.entries(TEMP).map(([k, [l]]) => `<option value="${k}" ${k === n.sentiment ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="vs-d">นัดคุยครั้งถัดไป</label><input class="input" type="date" id="vs-d" min="${todayBangkok()}" value="${addDaysBangkok(n.sentiment === 'hot' ? 1 : 3)}"></div></div>`,
      footer: '<button class="btn btn-secondary" id="vs-x">ไว้ทีหลัง</button><button class="btn btn-primary" id="vs-ok">💾 ลงแฟ้มลูกค้า</button>',
    })
    el.querySelector('#vs-x').addEventListener('click', close)
    el.querySelector('#vs-ok').addEventListener('click', async e => {
      const btn = e.currentTarget, text = el.querySelector('#vs-t').value.trim(), temp = el.querySelector('#vs-h').value, next = el.querySelector('#vs-d').value
      if (!text) return showToast('พิมพ์สรุปก่อน', 'warning')
      btn.disabled = true
      try {
        const { runLamiCommand } = await import('../../utils/lamiCommands.js')
        await runLamiCommand({ kind: 'log', customer: c, type: 'call', contacted: true, text, today: todayBangkok(), ...(temp ? { temp } : {}), ...(next ? { next: { dueDate: next } } : {}) }, { me, db: { listDocs, createDoc, updateDocData }, companyId: myEffectiveCompanyId(), followupFilters: companyScopeFilters() })
        await updateDocData('voice_notes', n.id, { savedToCrm: true, customerId: c.id, summary: text, followUps: [], ...(temp ? { sentiment: temp } : {}), nextDate: next || '' })
        showToast(`✅ ลงแฟ้มแล้ว${next ? ` นัดคุย ${formatDate(next)}` : ''}`, 'success'); close(); await load()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  async function toggle() {
    if (rec) { const r = rec; rec = null; clearInterval(timer); const s = sec; render(); const blob = await stopMicRecording(r); return s < 1 ? showToast('สั้นเกินไป ลองอัดใหม่', 'warning') : askCustomer(blob, clock(s)) }
    try { rec = await startMicRecording() } catch { return showToast('เปิดไมค์ไม่ได้ อนุญาตให้ใช้ไมค์ในเบราว์เซอร์ก่อน', 'error') }
    if (container.__routerGen !== myGen) { rec.stream?.getTracks().forEach(t => t.stop()); rec = null; return }
    sec = 0; render()
    timer = setInterval(() => { sec++; const t = container.querySelector('#vn-time'); if (t) t.textContent = clock(sec) }, 1000)
  }

  function render() {
    const wait = notes.filter(n => !n.savedToCrm), month = todayBangkok().slice(0, 7)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🎙 พูดบันทึกลูกค้า</div><div class="page-subtitle">อัดเสียง AI สรุปให้ ตรวจแล้วลงแฟ้มลูกค้าพร้อมนัดครั้งถัดไป</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="vn-file">📁 เลือกไฟล์เสียง</button><button class="btn btn-primary" id="vn-rec">${rec ? '⏹ หยุดอัด' : '🎙 อัดเสียง'}</button></div></div></section>
        <input type="file" id="vn-f" accept="audio/*,.mp3,.wav,.m4a,.ogg" hidden>
        ${rec ? `<div class="card" style="padding:18px;margin-bottom:14px;text-align:center;--tone:var(--danger)"><div style="color:var(--danger);font-weight:700;font-size:0.9rem">⏺ กำลังอัด</div><div id="vn-time" style="font-size:2.2rem;font-weight:900;font-variant-numeric:tabular-nums">${clock(sec)}</div></div>` : ''}
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('📒 รอลงแฟ้ม', wait.length + ' รายการ', wait.length ? 'warning' : 'success')}${kpi('🔥 สนใจมาก', wait.filter(n => n.sentiment === 'hot').length + ' รายการ', 'danger')}${kpi('🎙 เดือนนี้', notes.filter(n => String(n.date).startsWith(month)).length + ' รายการ', 'primary')}</div>
        <div style="display:grid;gap:12px">${notes.map(n => { const c = noteCustomer(n, custs), [l, k] = TEMP[n.sentiment] || []; return `<div class="card" style="padding:14px 16px;--tone:var(--${n.savedToCrm ? 'success' : 'warning'})">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div style="min-width:0"><b>${c ? `<a href="/crm/customers?id=${encodeURIComponent(c.id)}">${escHtml(n.customer)}</a>` : escHtml(n.customer)}</b>${l ? ` <span style="font-size:0.8rem;color:var(--${k})">${l}</span>` : ''}<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml([formatDateTime(n.date), n.duration, n.by].filter(Boolean).join(' · '))}</div></div>${n.savedToCrm ? '<span style="font-size:0.8rem;color:var(--success);font-weight:700">✅ ลงแฟ้มแล้ว</span>' : ''}</div>
          <div style="font-size:0.88rem;line-height:1.6;margin-top:8px;white-space:pre-line;overflow-wrap:anywhere">${escHtml(n.summary || 'ยังไม่มีสรุป')}</div>
          ${(n.followUps || []).length && !n.savedToCrm ? `<ul style="margin:8px 0 0;padding-left:20px;font-size:0.84rem">${n.followUps.map(f => `<li>${escHtml(f)}</li>`).join('')}</ul>` : ''}
          ${n.audioUrl ? `<audio controls preload="none" src="${escHtml(n.audioUrl)}" style="width:100%;margin-top:10px;height:38px"></audio>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${n.savedToCrm ? '' : c ? `<button class="btn btn-sm btn-primary vn-s" data-id="${escHtml(n.id)}">📒 ตรวจแล้วลงแฟ้ม</button>` : '<span style="font-size:0.82rem;color:var(--warning)">ไม่พบลูกค้าชื่อนี้ในระบบ</span>'}${delBtn(n.id)}</div></div>` }).join('') || '<div class="empty-state"><div class="empty-icon">🎙</div><div class="empty-title">ยังไม่มีบันทึกเสียง</div><div class="empty-desc">คุยกับลูกค้าเสร็จ กดอัดเสียงแล้วเล่าให้ฟังได้เลย</div></div>'}</div>
      </div>`
    container.querySelector('#vn-rec').addEventListener('click', toggle)
    const f = container.querySelector('#vn-f')
    container.querySelector('#vn-file').addEventListener('click', () => f.click())
    f.addEventListener('change', async () => { const file = f.files[0]; f.value = ''; if (file) askCustomer(file, await lengthOf(file)) })
    container.querySelectorAll('.vn-s').forEach(b => b.addEventListener('click', () => { const n = notes.find(x => x.id === b.dataset.id); saveToFile(n, noteCustomer(n, custs)) }))
    bindDel(container, { col: 'voice_notes', nameOf: n => `บันทึกเสียง ${n.customer}` }, notes, load)
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  // ออกจากหน้าขณะอัดอยู่ ต้องปิดไมค์
  return () => { clearInterval(timer); rec?.stream?.getTracks().forEach(t => t.stop()) }
}
