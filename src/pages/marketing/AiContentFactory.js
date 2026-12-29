/**
 * เขียนโพสต์ด้วย AI — ใช้ราคาในระบบและแคมเปญที่ใช้ได้ในวันที่จะลงเท่านั้น แล้วส่งไปโพสต์หรือเก็บเข้าปฏิทิน
 * Route: /marketing/ai-content (?plan=<id> = เขียนให้รายการในปฏิทิน)
 */
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { generateSocialContent, aiErrorText } from '../../utils/ai.js'
import { postWarnings, warningsHtml } from './channelsPostSched.js'
import './channels.css'
import { todayBangkok, formatDateTime } from '../../utils/format.js'
import { escHtml as esc } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { myName } from '../../utils/myName.js'
import { openModal } from '../../utils/modal.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { KINDS, PLATS, postFacts, sendToPost } from '../../utils/postPlan.js'

export default async function AiContentFactoryPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), planId = new URLSearchParams(location.search || '').get('plan') || ''
  const vehicles = getVehicles(), cars = [...new Set(vehicles.filter(v => v.brand && v.model).map(v => v.brand + '|' + v.model))].sort()
  let programs = [], history = [], plan = null, kind = 'promo', car = '', date = today, extra = '', plats = ['facebook'], out = '', busy = false, progOk = true
  const $ = q => container.querySelector(q)
  const [p, h, c] = await Promise.all([listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => { progOk = false; return [] }), listLive('content_history', [], 'createdAt', 'desc', 100).catch(() => []), planId ? listLive('content_calendar', [], 'publishDate', 'desc', 1000).catch(() => []) : []])
  if (container.__routerGen !== myGen) return
  programs = p; history = h; plan = c.find(x => x.id === planId) || null
  if (plan) { extra = plan.title || ''; if (plan.publishDate >= today) date = plan.publishDate; plats = (plan.platforms || []).filter(x => PLATS[x]); const hit = cars.find(k => extra.toLowerCase().includes(k.split('|')[1].toLowerCase())); if (hit) car = hit; else kind = 'tip' }
  const facts = () => { if (!KINDS[kind].car || !car) return []; const [brand, model] = car.split('|'); return postFacts({ brand, model, vehicles, programs, date }) }
  const read = () => { extra = $('#aw-x')?.value ?? extra; out = $('#aw-o')?.value ?? out; date = $('#aw-d')?.value || date }
  async function check() {
    const box = $('#aw-w'); if (!box || !out) return
    const list = await postWarnings(out, date); if (box.isConnected) box.innerHTML = warningsHtml(list)
  }
  function render() {
    const f = facts(), k = KINDS[kind], chip = (on, cls, val, t) => `<button type="button" class="btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'} ${cls}" data-v="${esc(val)}" aria-pressed="${on}">${t}</button>`
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">✨ เขียนโพสต์ด้วย AI</div><div class="page-subtitle">${plan ? `เขียนให้ "${esc(plan.title || '')}"` : 'ใช้ราคาและโปรที่ใช้อยู่จริงในวันที่จะลง'}</div></div>${history.length ? '<div class="page-actions"><button class="btn btn-secondary" id="aw-h">🕘 ที่เคยเขียน</button></div>' : ''}</div></section>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;align-items:start">
        <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:14px">
          <div><div class="input-label">เรื่องอะไร</div><div style="display:flex;gap:6px;flex-wrap:wrap">${Object.entries(KINDS).map(([v, x]) => chip(v === kind, 'aw-k', v, `${x.icon} ${x.name}`)).join('')}</div></div>
          ${k.car ? `<div class="input-group" style="margin:0"><label class="input-label" for="aw-c">รุ่นรถ</label><select class="input" id="aw-c"><option value="">เลือกรุ่น</option>${cars.map(v => `<option value="${esc(v)}" ${v === car ? 'selected' : ''}>${esc(v.replace('|', ' '))}</option>`).join('')}</select></div>` : ''}
          <div class="input-group" style="margin:0"><label class="input-label" for="aw-d">วันที่จะลง</label><input class="input" type="date" id="aw-d" min="${today}" value="${date}"></div>
          <div class="input-group" style="margin:0"><label class="input-label" for="aw-x">อยากบอกอะไรเพิ่ม</label><textarea class="input" id="aw-x" rows="3" placeholder="เช่น เน้นนั่งสบาย ชวนมาลองขับเสาร์อาทิตย์นี้">${esc(extra)}</textarea>${k.note ? `<small style="color:var(--text-muted)">${k.note}</small>` : ''}</div>
          <div><div class="input-label">ลงที่ไหน</div><div style="display:flex;gap:6px;flex-wrap:wrap">${Object.entries(PLATS).filter(([v]) => v !== 'website' && v !== 'twitter').map(([v, x]) => chip(plats.includes(v), 'aw-p', v, `${x.icon} ${x.label}`)).join('')}</div></div>
          ${k.car && car ? `<div style="background:var(--surface-2);border-radius:var(--radius-md);padding:10px 12px;font-size:0.84rem;overflow-wrap:anywhere"><b>ข้อมูลที่ AI จะใช้</b>${f.length ? f.map(x => `<div style="margin-top:4px">• ${esc(x)}</div>`).join('') : '<div style="margin-top:4px;color:var(--text-muted)">ยังไม่มีราคาหรือโปรของรุ่นนี้ในระบบ AI จะไม่พูดถึงตัวเลข</div>'}${progOk ? '' : '<div style="margin-top:4px;color:var(--danger)">โหลดแคมเปญไม่ได้ ตรวจโปรเองก่อนลง</div>'}</div>` : ''}
          <button class="btn btn-primary" id="aw-g" ${busy ? 'disabled' : ''}>${busy ? '⏳ กำลังเขียน...' : out ? '🔄 เขียนใหม่' : '✨ เขียนให้เลย'}</button>
        </div>
        <div class="card" style="padding:16px">${out ? `
          <label class="input-label" for="aw-o">ข้อความโพสต์ แก้ได้เลย</label><textarea class="input" id="aw-o" rows="13" style="line-height:1.6">${esc(out)}</textarea>
          <div id="aw-w" style="margin:10px 0"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="aw-go">📣 ไปโพสต์หรือตั้งเวลา</button><button class="btn btn-secondary" id="aw-s">🗓 ${plan ? 'บันทึกลงแผน' : 'เก็บเข้าปฏิทิน'}</button><button class="btn btn-secondary" id="aw-cp">📋 คัดลอก</button></div>`
          : '<div class="empty-state" style="padding:34px 10px"><div class="empty-icon">✍️</div><div class="empty-title">ข้อความโพสต์จะขึ้นตรงนี้</div><div class="empty-desc">ตรวจราคาและโปรให้อัตโนมัติก่อนลง</div></div>'}</div>
      </div></div>`
    const on = (q, ev, fn) => container.querySelectorAll(q).forEach(b => b.addEventListener(ev, () => fn(b.dataset.v, b)))
    on('.aw-k', 'click', v => { read(); kind = v; render() })
    on('.aw-p', 'click', v => { read(); plats = plats.includes(v) ? plats.filter(x => x !== v) : [...plats, v]; render() })
    on('#aw-c', 'change', (_, b) => { read(); car = b.value; render() })
    on('#aw-d', 'change', () => { read(); render() })
    on('#aw-o', 'change', () => { read(); check() })
    on('#aw-g', 'click', write)
    on('#aw-h', 'click', openHistory)
    on('#aw-cp', 'click', () => { read(); copyText(out, '📋 คัดลอกแล้ว') })
    on('#aw-go', 'click', async (_, b) => { read(); b.disabled = true; if (plan) await updateDocData('content_calendar', plan.id, { caption: out }).catch(() => {}); sendToPost({ text: out, from: plan?.id || '' }); navigate('/marketing/channels?tab=post') })
    on('#aw-s', 'click', async (_, b) => {
      read(); b.disabled = true
      try {
        if (plan) await updateDocData('content_calendar', plan.id, { caption: out, publishDate: date, platforms: plats, status: 'scheduled' })
        else await createDoc('content_calendar', { title: out.split('\n').find(x => x.trim())?.trim().slice(0, 80) || KINDS[kind].name, caption: out, publishDate: date, platforms: plats, type: 'post', status: 'scheduled', author: myName() })
        showToast('🗓 เก็บเข้าปฏิทินแล้ว', 'success'); navigate('/marketing/content')
      } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    check()
  }
  async function write() {
    read()
    if (KINDS[kind].car && !car) return showToast('เลือกรุ่นรถก่อน', 'warning')
    if (!KINDS[kind].car && !extra.trim()) return showToast('บอก AI ว่าอยากลงเรื่องอะไร', 'warning')
    busy = true; render()
    const f = facts()
    try {
      const r = await generateSocialContent(KINDS[kind].name, {
        รุ่นรถ: KINDS[kind].car ? car.replace('|', ' ') : '', อยากบอก: extra,
        'ราคาและโปรที่ใช้ได้จริง': KINDS[kind].car ? f.join('\n') || 'ไม่มีในระบบ ห้ามใส่ราคา ค่างวด ดอกเบี้ย หรือส่วนลดเอง' : 'ห้ามใส่ราคา ค่างวด ดอกเบี้ย หรือส่วนลดที่ไม่ได้บอกไว้',
        ข้อห้าม: 'ห้ามแต่งสเปก ระยะทางวิ่ง ราคา หรือของแถมที่ไม่ได้ให้มา ถ้ามีวันหมดเขตให้ใส่ด้วย',
      }, plats.map(x => PLATS[x].label))
      if (r.demo) showToast('ต้องล็อกอินด้วยบัญชีจริงก่อน AI จึงจะเขียนให้ได้', 'warning')
      else if (!r.caption) showToast('AI ตอบไม่ครบ กดเขียนใหม่อีกครั้ง', 'warning')
      else { out = [r.caption, r.hashtags].filter(Boolean).join('\n\n'); createDoc('content_history', { template: KINDS[kind].name, icon: KINDS[kind].icon, platforms: [...plats], content: { caption: r.caption, hashtags: r.hashtags, alt: r.alt } }).catch(() => {}) }
    } catch (e) { showToast(aiErrorText(e), 'error') }
    busy = false
    if (container.__routerGen === myGen) render()
  }
  function openHistory() {
    const { el, close } = openModal({ title: '🕘 ที่เคยเขียน', size: 'md', footer: '', body: `<div style="display:flex;flex-direction:column;gap:8px">${history.slice(0, 40).map((x, i) => `<button type="button" class="card aw-u" data-i="${i}" style="padding:12px 14px;text-align:left;color:inherit;cursor:pointer;width:100%"><div style="display:flex;justify-content:space-between;gap:8px;font-size:0.8rem;color:var(--text-muted)"><span>${esc([x.icon, x.template].filter(Boolean).join(' '))}</span><span>${x.createdAt ? formatDateTime(x.createdAt) : ''}</span></div><div style="margin-top:4px;font-size:0.88rem;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(x.content?.caption || '')}</div></button>`).join('')}</div>` })
    el.querySelectorAll('.aw-u').forEach(b => b.addEventListener('click', () => { read(); const x = history[b.dataset.i].content || {}; out = [x.caption, x.hashtags].filter(Boolean).join('\n\n'); close(); render() }))
  }
  render()
}
