/**
 * ปฏิทินโพสต์ — จะลงอะไร วันไหน ใครทำ · เขียนด้วย AI และส่งไปโพสต์จริงได้จากการ์ด
 * Route: /marketing/content
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { openRecord } from '../../utils/recordForm.js'
import { createDoc, updateDocData, listLive } from '../../core/db.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { navigate } from '../../core/router.js'
import { myName } from '../../utils/myName.js'
import { metaPostScheduled } from '../../utils/socialApi.js'
import { PLATS, planGroups, oldDrafts, oldToPlan, sendToPost } from '../../utils/postPlan.js'

const TYPES = { post: '📝 โพสต์', story: '📸 สตอรี่', reel: '🎬 คลิปสั้น', email: '📧 อีเมล', blog: '📖 บทความ', ads: '📣 โฆษณา' }
const STATUS = { idea: 'ไอเดีย', planned: 'วางแผน', in_progress: 'กำลังทำ', review: 'รอตรวจ', scheduled: 'พร้อมลง', published: 'ลงแล้ว' }
const TONE = { idea: 'secondary', planned: 'primary', in_progress: 'warning', review: 'warning', scheduled: 'accent', published: 'success' }

export default async function ContentCalendarPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let rows = [], posts = [], more = 10, err = false
  const FORM = {
    icon: '🗓', col: 'content_calendar', addText: 'เพิ่มโพสต์ที่จะลง', editText: 'แก้แผนโพสต์', nameOf: c => c.title || 'โพสต์',
    defaults: () => ({ type: 'post', status: 'planned', publishDate: today, author: myName(), platforms: ['facebook'] }),
    fields: [
      { key: 'title', label: 'หัวข้อ', required: true, wide: true }, { key: 'publishDate', label: 'วันที่ลง', type: 'date', required: true }, { key: 'type', label: 'ประเภท', type: 'select', options: TYPES, required: true },
      { key: 'author', label: 'ผู้รับผิดชอบ' }, { key: 'status', label: 'สถานะ', type: 'select', options: STATUS, required: true }, { key: 'caption', label: 'ข้อความโพสต์', type: 'textarea' },
    ],
    more: {
      html: c => `<div style="grid-column:1/-1;margin-top:12px"><div class="input-label">ลงที่ไหน</div><div style="display:flex;gap:12px;flex-wrap:wrap">${Object.entries(PLATS).map(([k, v]) => `<label style="display:flex;gap:6px;align-items:center;font-size:0.88rem"><input type="checkbox" class="ct-plat" value="${k}" ${(c?.platforms || ['facebook']).includes(k) ? 'checked' : ''}>${v.icon} ${v.label}</label>`).join('')}</div></div>`,
      read: el => ({ platforms: [...el.querySelectorAll('.ct-plat:checked')].map(x => x.value) }),
    },
  }
  async function load() {
    try { [rows, posts] = await Promise.all([listLive('content_calendar', [], 'publishDate', 'desc', 1000), listLive('social_posts', [], 'createdAt', 'desc', 500).catch(() => [])]); err = false } catch { err = true }
    if (container.__routerGen === myGen) render()
    // โพสต์ที่ตั้งเวลาให้ระบบลงเองและเลยเวลาแล้ว → ถามผลจริง ลงสำเร็จจึงเปลี่ยนเป็น "ลงแล้ว"
    const wait = rows.filter(r => r.autoAt && r.status !== 'published' && Date.parse(r.autoAt) < Date.now())
    if (!wait.length) return
    const res = await metaPostScheduled().catch(() => null)
    let n = 0
    for (const r of wait) { const hit = (res?.recent || []).find(x => Date.parse(x.at) === Date.parse(r.autoAt)); if (!hit) continue; if (['sent', 'partial'].includes(hit.status)) { r.status = 'published'; n++; updateDocData('content_calendar', r.id, { status: 'published' }).catch(() => {}) } else if (['failed', 'missed'].includes(hit.status)) { r.postErr = true; n++ } }
    if (n && container.__routerGen === myGen) render()
  }
  const text = c => [c.caption || c.title, (c.tags || []).map(t => '#' + String(t).replace(/^#/, '')).join(' ')].filter(Boolean).join('\n\n')
  const card = (c, late) => {
    const st = c._post ? 'published' : c.status || 'planned', done = st === 'published'
    return `<div class="card" style="padding:13px 15px;--tone:var(--${late ? 'danger' : TONE[st] || 'secondary'})">
      <div style="display:flex;justify-content:space-between;gap:10px;font-size:0.82rem;color:var(--text-muted)"><span${late ? ' style="color:var(--danger);font-weight:700"' : ''}>${c.publishDate ? formatDate(c.publishDate) : 'ยังไม่กำหนดวัน'}</span><span>${c._post ? '🚀 โพสต์จากระบบ' : c.postErr ? '<b style="color:var(--danger)">โพสต์ไม่สำเร็จ</b>' : !done && c.autoAt ? '⏰ ระบบจะโพสต์ให้' : esc(STATUS[st] || st)}</span></div>
      <div style="font-weight:700;margin-top:5px;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(c.title || 'โพสต์')}</div>
      <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">${[(c.platforms || []).map(p => PLATS[p]?.icon || '').join(' '), c._post ? '' : TYPES[c.type]?.replace(/^\S+ /, ''), esc(c.author || '')].filter(Boolean).join(' · ')}</div>
      ${c._post ? '' : `<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px">${done ? '' : `${c.caption ? `<button class="btn btn-sm btn-primary cc-go" data-id="${c.id}">📣 ไปโพสต์</button>` : `<button class="btn btn-sm btn-primary cc-ai" data-id="${c.id}">✨ ให้ AI เขียน</button>`}<button class="btn btn-sm btn-secondary cc-ok" data-id="${c.id}">✓ ลงแล้ว</button>`}<button class="btn btn-sm btn-ghost cc-e" data-id="${c.id}" aria-label="แก้ไข">✏️</button></div>`}
    </div>`
  }
  function render() {
    const g = planGroups(rows, posts, today), old = oldDrafts(posts), month = g.done.filter(r => String(r.publishDate).startsWith(today.slice(0, 7))).length
    const sec = (t, list, late, cut = list.length) => list.length ? `<div style="font-weight:700;margin:16px 0 8px">${t} <span style="color:var(--text-muted);font-weight:400">${list.length}</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:10px">${list.slice(0, cut).map(c => card(c, late)).join('')}</div>` : ''
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🗓 ปฏิทินโพสต์</div><div class="page-subtitle">จะลงอะไร วันไหน ใครทำ แล้วส่งไปโพสต์ได้เลย</div></div><div class="page-actions"><button class="btn btn-secondary" id="cc-w">✨ เขียนด้วย AI</button><button class="btn btn-primary" id="cc-n">+ เพิ่มโพสต์</button></div></div></section>
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('📌 ต้องลงวันนี้', g.today.length, 'primary')}${kpi('⏰ เลยกำหนด', g.late.length, g.late.length ? 'danger' : 'secondary')}${kpi('🗓 7 วันข้างหน้า', g.week.length, 'warning')}${kpi('✅ ลงแล้วเดือนนี้', month, 'success')}</div>
      ${err ? '<div class="card" style="padding:14px;--tone:var(--danger)">โหลดข้อมูลไม่ได้ ลองเปิดหน้านี้ใหม่</div>' : ''}
      ${old.length ? `<div class="card" style="padding:12px 15px;--tone:var(--warning);display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap"><span style="flex:1 1 240px">มี ${old.length} โพสต์ที่ร่างหรือตั้งเวลาไว้ในหน้าเดิม ซึ่งยังไม่เคยถูกโพสต์จริง</span><button class="btn btn-sm btn-primary" id="cc-old">ย้ายมาที่นี่</button></div>` : ''}
      ${sec('⏰ เลยกำหนด', g.late, true)}${sec('📌 วันนี้', g.today)}${sec('🗓 7 วันข้างหน้า', g.week)}${sec('ถัดไป', g.later)}${sec('✅ ลงแล้ว', g.done, false, more)}
      ${g.done.length > more ? '<div style="text-align:center;margin-top:12px"><button class="btn btn-secondary" id="cc-m">ดูเพิ่ม</button></div>' : ''}
      ${!err && !rows.length && !g.done.length ? '<div class="card empty-state" style="padding:34px"><div class="empty-icon">🗓</div><div class="empty-title">ยังไม่มีแผนโพสต์</div><div class="empty-desc">เริ่มจากเพิ่มหัวข้อที่จะลง หรือให้ AI เขียนจากราคาและโปรที่ใช้อยู่วันนี้</div></div>' : ''}
    </div>`
    const at = (q, f) => container.querySelectorAll(q).forEach(b => b.addEventListener('click', () => f(rows.find(r => r.id === b.dataset.id), b)))
    at('#cc-n', () => openRecord(FORM, null, { rows, reload: load }))
    at('#cc-w', () => navigate('/marketing/ai-content'))
    at('#cc-m', () => { more += 20; render() })
    at('.cc-e', c => openRecord(FORM, c, { rows, reload: load }))
    at('.cc-ai', c => navigate('/marketing/ai-content?plan=' + encodeURIComponent(c.id)))
    at('.cc-go', c => { sendToPost({ text: text(c), from: c.id }); navigate('/marketing/channels?tab=post') })
    at('.cc-ok', async (c, b) => {
      b.disabled = true
      try { await updateDocData('content_calendar', c.id, { status: 'published', publishDate: today }); Object.assign(c, { status: 'published', publishDate: today }); render(); showToast('✅ บันทึกว่าลงแล้ว', 'success') } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    at('#cc-old', async (_, b) => {
      b.disabled = true; let n = 0
      for (const p of old) try { const id = await createDoc('content_calendar', oldToPlan(p)); await updateDocData('social_posts', p.id, { movedTo: id }); n++ } catch { break }
      showToast(n === old.length ? `ย้ายแล้ว ${n} โพสต์` : `ย้ายได้ ${n} จาก ${old.length} กดอีกครั้งเพื่อย้ายที่เหลือ`, n === old.length ? 'success' : 'warning'); load()
    })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
