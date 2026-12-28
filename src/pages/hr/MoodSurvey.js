/**
 * ความรู้สึกทีม — พนักงานแตะบอกวันละครั้ง หัวหน้าเห็นแนวโน้มและคนที่ควรคุยด้วย
 * Route: /hr/mood-survey
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { MOODS, moodOf, moodDays, moodBoard } from '../../utils/moodBoard.js'

export default async function MoodSurveyPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), me = getState('user') || {}
  const boss = ['owner', 'admin', 'manager', 'hr'].includes(getState('role') || me.role)
  let mine = [], all = [], people = 0, dept = '', date = today, sent = false
  async function load() {
    try {
      const [m, a, s] = await Promise.all([listLive('mood_responses', [['uid', '==', me.uid || '-']], 'date', 'desc', 60), boss ? listLive('mood_responses', [], 'date', 'desc', 3000) : [], boss ? listLive('staff', [], 'firstName', 'asc', 1000).catch(() => []) : []])
      mine = moodDays(m); all = a; people = s.filter(x => !['inactive', 'resigned', 'ลาออก'].includes(x.status)).length
    } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  async function save(score, note) {
    const old = mine.find(r => r.date === today)
    try {
      if (old) await updateDocData('mood_responses', old.id, { score, note })
      else await createDoc('mood_responses', { staff: me.displayName || me.email || '', uid: me.uid || '', dept: (me.companyMemberships || []).map(m => m.department).filter(Boolean)[0] || '', date: today, score, note })
      showToast('ขอบคุณที่บอกกัน', 'success'); await load()
    } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }
  function render() {
    const my = mine.find(r => r.date === today), g = boss ? moodBoard(all, { date, dept, people }) : null, m = g?.avg == null ? null : moodOf(g.avg)
    const depts = boss ? [...new Set(all.map(r => r.dept).filter(d => d && d !== '—'))].sort((a, b) => a.localeCompare(b, 'th')) : []
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">😊 ความรู้สึกทีม</div><div class="page-subtitle">แตะบอกวันละครั้ง ใช้เวลาไม่ถึงนาที</div></div>${boss ? `<div class="page-actions"><button class="btn btn-secondary" id="md-ask" ${sent ? 'disabled' : ''}>${sent ? '✅ แจ้งแล้ว' : '📣 ชวนทีมตอบ'}</button></div>` : ''}</div></section>
        <div class="card" style="padding:16px;margin-bottom:14px"><b>${my ? 'วันนี้คุณตอบแล้ว เปลี่ยนได้' : 'วันนี้เป็นยังไงบ้าง'}</b>
          <div role="radiogroup" aria-label="ความรู้สึกวันนี้" style="display:flex;gap:6px;margin:12px 0">${MOODS.map(([n, e, l]) => `<button type="button" role="radio" aria-checked="${my?.score === n}" class="btn ${my?.score === n ? 'btn-primary' : 'btn-secondary'} md-n" data-n="${n}" style="flex-direction:column;gap:2px;padding:9px 2px;height:auto;min-width:0;flex:1"><span style="font-size:1.7rem;line-height:1.2">${e}</span><span style="font-size:0.72rem;white-space:normal">${l}</span></button>`).join('')}</div>
          <div style="display:flex;gap:8px"><input class="input" id="md-note" placeholder="อยากบอกอะไรเพิ่มไหม" aria-label="บอกเพิ่มเติม" value="${escHtml(my?.note || '')}" style="min-width:0;flex:1"><button class="btn btn-primary" id="md-ok" style="flex:none">ส่ง</button></div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">🔒 ฝ่ายบุคคลและผู้จัดการเห็นชื่อคุณ เพื่อนร่วมงานไม่เห็น</div>
          ${mine.length ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:12px">${mine.slice(0, 14).reverse().map(r => `<span title="${formatDate(r.date)}" style="font-size:1.15rem">${moodOf(r.score)?.[1] || ''}</span>`).join('')}</div>` : ''}</div>
        ${boss ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><input class="input" type="date" id="md-date" aria-label="วันที่" max="${today}" value="${date}" style="width:auto">${depts.length > 1 ? `<select class="input" id="md-dept" aria-label="แผนก" style="width:auto;max-width:100%"><option value="">ทุกแผนก</option>${depts.map(d => `<option ${d === dept ? 'selected' : ''}>${escHtml(d)}</option>`).join('')}</select>` : ''}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('😊 เฉลี่ย', m ? `${m[1]} ${g.avg}` : '—', m ? m[3] : 'text-muted')}${kpi('🙋 ตอบแล้ว', `${g.count} คน${g.rate == null || dept ? '' : ` (${g.rate}%)`}`, 'primary')}${kpi('💬 ควรคุยด้วย', g.care.length + ' คน', g.care.length ? 'danger' : 'success')}</div>
        ${g.care.length ? `<div class="card" style="padding:12px 15px;margin-bottom:12px;--tone:var(--danger);font-size:0.88rem">💬 <b>${g.care.map(escHtml).join(' · ')}</b> บอกว่าไม่ค่อยดีติดกัน 3 ครั้งล่าสุด ลองชวนคุย</div>` : ''}
        <div class="card" style="padding:14px 16px;margin-bottom:12px"><b>14 วันที่ผ่านมา</b><div style="display:flex;align-items:flex-end;gap:4px;height:84px;margin-top:12px">${g.trend.map(t => `<div title="${formatDate(t.date)} ${t.avg ?? 'ไม่มีคนตอบ'}" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%;text-align:center"><div style="height:${t.avg == null ? 3 : t.avg / 5 * 100}%;border-radius:4px 4px 0 0;background:var(--${t.avg == null ? 'surface-2' : moodOf(t.avg)[3]})"></div><div style="font-size:0.66rem;color:var(--text-muted);margin-top:3px">${+t.date.slice(8)}</div></div>`).join('')}</div></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px"><div class="card" style="padding:14px 16px"><b>คำตอบ ${formatDate(date)}</b>${g.day.map(r => `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.88rem"><span style="font-size:1.3rem">${moodOf(r.score)?.[1] || ''}</span><span style="min-width:0;overflow-wrap:anywhere"><b>${escHtml(r.staff || '')}</b>${r.dept && r.dept !== '—' ? ` <span style="color:var(--text-muted)">${escHtml(r.dept)}</span>` : ''}${r.note ? `<br>${escHtml(r.note)}` : ''}</span></div>`).join('') || '<div style="font-size:0.86rem;color:var(--text-muted);padding-top:8px">ยังไม่มีคนตอบ</div>'}</div>
          ${g.depts.length ? `<div class="card" style="padding:14px 16px"><b>แยกตามแผนก</b>${g.depts.map(d => `<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.88rem"><span>${escHtml(d.name)} <span style="color:var(--text-muted)">${d.n} คน</span></span><b style="color:var(--${moodOf(d.avg)[3]})">${moodOf(d.avg)[1]} ${d.avg}</b></div>`).join('')}</div>` : ''}</div>` : ''}
      </div>`
    let score = my?.score || 0
    container.querySelectorAll('.md-n').forEach(b => b.addEventListener('click', () => { score = +b.dataset.n; container.querySelectorAll('.md-n').forEach(x => { const on = x === b; x.classList.toggle('btn-primary', on); x.classList.toggle('btn-secondary', !on); x.setAttribute('aria-checked', on) }) }))
    container.querySelector('#md-ok').addEventListener('click', () => score ? save(score, container.querySelector('#md-note').value.trim()) : showToast('แตะเลือกหน้าก่อน', 'warning'))
    container.querySelector('#md-date')?.addEventListener('change', e => { date = e.target.value || today; render() })
    container.querySelector('#md-dept')?.addEventListener('change', e => { dept = e.target.value; render() })
    container.querySelector('#md-ask')?.addEventListener('click', async () => { if (!await confirmDialog({ title: 'ชวนทีมตอบ', message: 'แจ้งเตือนในแอปถึงพนักงานทุกฝ่าย', confirmText: '📣 แจ้ง' })) return; await notifyTeam({ title: '😊 วันนี้เป็นยังไงบ้าง', body: 'แตะบอกความรู้สึกวันนี้ ใช้เวลาไม่ถึงนาที', link: '/hr/mood-survey', roles: ['sales', 'service', 'finance', 'hr', 'manager'] }); sent = true; render(); showToast('📣 แจ้งทีมแล้ว', 'success') })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
