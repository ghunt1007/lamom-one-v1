/**
 * แต้ม ภารกิจ และอันดับ — หน้าเดียว นับจากงานจริงของแต่ละคน
 * Route: /gamification (รวมหน้าอันดับ เหรียญ และภารกิจประจำวันเดิม)
 */
import { showToast, getState } from '../../core/store.js'
import { todayBangkok } from '../../utils/format.js'
import { listDocs, listLive, getSalesData, claimMission } from '../../core/db.js'
import { getCurrentUser, computeMyBadges } from './gamificationData.js'
import { escHtml } from '../../utils/escape.js'
import { openRecord } from '../../utils/recordForm.js'
import { MEASURES, levelOf, missionRows, streakOf, rankBoard } from '../../utils/gameBoard.js'

const nf = n => Number(n || 0).toLocaleString('en-US')
const PERIODS = { month: 'เดือนนี้', year: 'ปีนี้', all: 'ทั้งหมด' }

export default async function GamificationDashboard(container) {
  const myGen = container.__routerGen, today = todayBangkok(), me = String(getCurrentUser().name || '').trim()
  const boss = ['owner', 'admin', 'manager'].includes(getState('role') || getState('user')?.role)
  let missions = [], events = [], wallet = 0, sales = [], badges = [], period = 'month'
  async function load() {
    const [m, e, p, s, b] = await Promise.all([listLive('daily_missions', [], 'title', 'asc', 500).catch(() => []), listDocs('gamification_events', [], 'createdAt', 'desc', 20000).catch(() => []), listDocs('staff_points', [], 'points', 'desc', 1000).catch(() => []), getSalesData().catch(() => []), computeMyBadges().catch(() => [])])
    missions = m; events = e; sales = s; badges = b; wallet = Number(p.find(x => x.name === me)?.points) || 0
    if (container.__routerGen === myGen) render()
  }
  const FORM = {
    icon: '🎯', addText: 'เพิ่มภารกิจ', editText: 'แก้ภารกิจ', col: 'daily_missions', nameOf: m => m.title,
    fields: [{ key: 'measure', label: 'นับจากอะไร', type: 'select', required: true, options: Object.fromEntries(Object.entries(MEASURES).map(([k, [l, , i]]) => [k, `${i} ${l}`])) }, { key: 'period', label: 'รอบ', type: 'select', required: true, options: { daily: 'ทุกวัน', weekly: 'ทุกสัปดาห์' } }, { key: 'target', label: 'ทำกี่ครั้งถึงครบ', type: 'number', required: true }, { key: 'xp', label: 'ได้กี่แต้ม', type: 'number', required: true }, { key: 'title', label: 'ชื่อภารกิจ (ไม่ใส่ก็ได้)', wide: true }],
    defaults: () => ({ measure: 'contact', period: 'daily' }),
    toSave: r => ({ ...r, title: r.title || `${MEASURES[r.measure][0]} ${r.target} ${MEASURES[r.measure][1]}`, icon: MEASURES[r.measure][2] }),
  }
  function render() {
    const mine = events.filter(e => String(e.userName || '').trim() === me), rows = missionRows(missions, mine, today), old = missions.filter(m => !MEASURES[m.measure])
    const earned = Math.max(wallet, mine.reduce((s, e) => s + (Number(e.points) || 0), 0)), lv = levelOf(earned), board = rankBoard({ events, sales, today, period }), my = board.find(r => r.name === me), streak = streakOf(mine, today)
    const month = rankBoard({ events: mine, today })[0]?.points || 0
    const got = badges.filter(b => b.unlocked)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🏆 แต้มและอันดับ</div><div class="page-subtitle">ได้แต้มเองจากงานที่ทำจริง</div></div><div class="page-actions"><a class="btn btn-primary" href="/gamification/rewards">🎁 แลกรางวัล</a></div></div></section>
        <div class="card" style="padding:18px;margin-bottom:14px;--tone:var(--primary)"><div style="display:flex;gap:14px;align-items:center"><div style="font-size:2.8rem;line-height:1">${lv.icon}</div><div style="min-width:0;flex:1"><b style="font-size:1.05rem;overflow-wrap:anywhere">${escHtml(me)}</b><div style="font-size:0.84rem;color:var(--text-muted)">ระดับ ${lv.no} ${lv.name}</div></div><div style="text-align:right;flex:none"><div style="font-size:1.6rem;font-weight:900;color:var(--primary)">${nf(wallet)}</div><div style="font-size:0.78rem;color:var(--text-muted)">แต้มที่แลกได้</div></div></div>
          <div style="height:9px;border-radius:5px;background:var(--surface-2);overflow:hidden;margin:14px 0 6px" role="progressbar" aria-valuenow="${lv.pct}"><div style="height:100%;width:${lv.pct}%;background:var(--primary)"></div></div>
          <div style="font-size:0.82rem;color:var(--text-muted)">${lv.next ? `อีก ${nf(lv.left)} แต้มถึงระดับ ${lv.next}` : 'ถึงระดับสูงสุดแล้ว'}</div>
          <div style="display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:12px;font-size:0.88rem"><span>📅 เดือนนี้ <b>+${nf(month)}</b></span><span>🔥 ติดต่อกัน <b>${streak} วัน</b></span><span>🏅 เหรียญ <b>${got.length}/${badges.length}</b></span></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:18px 0 10px"><b>🎯 ภารกิจ</b>${boss ? '<button class="btn btn-sm btn-secondary" id="gm-add">+ เพิ่มภารกิจ</button>' : ''}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:10px">${rows.map(m => { const [, unit, icon, path] = MEASURES[m.measure]; return `<div class="card" style="padding:13px 15px;--tone:var(--${m.claimed ? 'success' : m.done ? 'warning' : 'border'})"><div style="display:flex;gap:10px"><span style="font-size:1.4rem">${icon}</span><div style="min-width:0;flex:1"><b style="overflow-wrap:anywhere">${escHtml(m.title)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${m.period === 'weekly' ? 'สัปดาห์นี้' : 'วันนี้'} · ได้ ${nf(m.xp)} แต้ม</div></div><b style="flex:none">${m.count}/${m.target} <span style="font-weight:400;font-size:0.8rem">${unit}</span></b></div>
          <div style="height:6px;border-radius:3px;background:var(--surface-2);overflow:hidden;margin:10px 0"><div style="height:100%;width:${m.pct}%;background:var(--${m.done ? 'success' : 'primary'})"></div></div>
          <div style="display:flex;gap:7px">${m.claimed ? '<span style="font-size:0.84rem;color:var(--success);font-weight:700">✅ รับแต้มแล้ว</span>' : m.done ? `<button class="btn btn-sm btn-primary gm-c" data-id="${escHtml(m.id)}">🎉 รับ ${nf(m.xp)} แต้ม</button>` : `<a class="btn btn-sm btn-secondary" href="${path}">ไปทำ</a>`}${boss ? `<button class="btn btn-sm btn-ghost gm-e" data-id="${escHtml(m.id)}">✏️ แก้ไข</button>` : ''}</div></div>` }).join('') || `<div class="card" style="padding:14px 16px;font-size:0.88rem;color:var(--text-muted);grid-column:1/-1">${boss ? 'ยังไม่มีภารกิจ เพิ่มได้ เช่น คุยกับลูกค้า 10 ครั้งต่อวัน ระบบนับให้เอง' : 'วันนี้ยังไม่มีภารกิจ'}</div>`}</div>
        ${boss && old.length ? `<div class="card" style="padding:12px 15px;margin-top:10px;--tone:var(--warning);font-size:0.86rem"><b>ภารกิจเดิม ${old.length} รายการยังไม่บอกว่านับจากอะไร</b> ทีมจะยังไม่เห็นจนกว่าจะเลือก<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px">${old.slice(0, 20).map(m => `<button class="btn btn-sm btn-secondary gm-e" data-id="${escHtml(m.id)}">${escHtml(m.title || 'ไม่มีชื่อ')}</button>`).join('')}</div></div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:22px 0 10px"><b>🏆 อันดับ${my ? ` <span style="font-weight:400;color:var(--text-muted)">คุณอยู่ที่ ${my.rank} จาก ${board.length}</span>` : ''}</b><div style="display:flex;gap:6px">${Object.entries(PERIODS).map(([k, l]) => `<button class="btn btn-sm ${k === period ? 'btn-primary' : 'btn-secondary'} gm-p" data-p="${k}">${l}</button>`).join('')}</div></div>
        <div class="card" style="padding:6px 16px">${board.slice(0, 30).map(r => `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border);${r.name === me ? 'font-weight:700' : ''}"><span style="width:34px;text-align:center;font-size:${r.rank < 4 ? '1.4rem' : '0.95rem'};flex:none">${['', '🥇', '🥈', '🥉'][r.rank] || r.rank}</span><span style="min-width:0;flex:1;overflow-wrap:anywhere">${escHtml(r.name)}${r.cars ? `<span style="font-size:0.8rem;font-weight:400;color:var(--text-muted)"> · ส่งมอบ ${r.cars} คัน</span>` : ''}</span><b style="flex:none;color:var(--primary)">${nf(r.points)}</b></div>`).join('') || '<div style="padding:14px 0;font-size:0.88rem;color:var(--text-muted)">ช่วงนี้ยังไม่มีใครได้แต้ม</div>'}</div>
        <b style="display:block;margin:22px 0 10px">🏅 เหรียญของฉัน</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:10px">${[...badges].sort((a, b) => b.unlocked - a.unlocked || (b.now || 0) / (b.goal || 1) - (a.now || 0) / (a.goal || 1)).map(b => `<div class="card" style="padding:12px 14px;display:flex;gap:11px;align-items:center;--tone:var(--${b.unlocked ? 'success' : 'border'})"><span style="font-size:1.8rem;${b.unlocked ? '' : 'filter:grayscale(1);opacity:.55'}">${b.icon}</span><div style="min-width:0"><b>${escHtml(b.name)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${escHtml(b.desc)}</div><div style="font-size:0.8rem;color:var(--${b.unlocked ? 'success' : 'text-muted'})">${b.unlocked ? '✅ ได้แล้ว' : b.goal ? `ตอนนี้ ${b.now}/${b.goal}` : 'ยังไม่ได้'}</div></div></div>`).join('')}</div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-top:18px">ได้แต้มจาก ใบจองใหม่ 20 · ส่งมอบรถ 100 · ยกระดับลูกค้าเป็นสนใจจริง 10 · งานเสร็จ 5 · บันทึกการคุยกับลูกค้า 2</div>
      </div>`
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset, b)))
    on('#gm-add', () => openRecord(FORM, null, { rows: missions, reload: load })); on('.gm-e', d => openRecord(FORM, missions.find(m => m.id === d.id), { rows: missions, reload: load }))
    on('.gm-p', d => { period = d.p; render() })
    on('.gm-c', async (d, b) => { b.disabled = true; try { const m = rows.find(x => x.id === d.id), ok = await claimMission(m); showToast(ok ? `🎉 ได้ ${nf(m.xp)} แต้ม` : 'รอบนี้รับไปแล้ว', ok ? 'success' : 'info'); await load() } catch { b.disabled = false; showToast('รับแต้มไม่สำเร็จ ลองอีกครั้ง', 'error') } })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
