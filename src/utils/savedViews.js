// (v1.0.3335) ⭐ จำตัวกรองที่ใช้บ่อย แตะครั้งเดียวกลับมาเหมือนเดิม · เก็บกับบัญชีผู้ใช้ (user_settings.views) ใช้ได้ทุกเครื่อง
import { escHtml } from './escape.js'
import { getState, showToast } from '../core/store.js'

export const MAX_VIEWS = 6
/** ตัดค่าว่าง เรียงชื่อช่อง ให้เทียบกันได้ */
export const cleanView = v => Object.fromEntries(Object.entries(v || {}).filter(([, x]) => x !== '' && x != null && x !== false).sort(([a], [b]) => a.localeCompare(b)))
export const sameView = (a, b) => JSON.stringify(cleanView(a)) === JSON.stringify(cleanView(b))
/** เพิ่มมุมมอง (ซ้ำ = ไม่เพิ่ม เกินจำนวน = ตัดอันเก่าสุด) */
export const addView = (list, name, f) => list.some(v => sameView(v.f, f)) ? list : [...list, { name: String(name).slice(0, 60), f: cleanView(f) }].slice(-MAX_VIEWS)

let cache = null // { uid, id, views }
async function load() {
  const uid = getState('user')?.uid
  if (!uid) return null
  if (cache?.uid === uid) return cache
  const { listDocs } = await import('../core/db.js'), r = (await listDocs('user_settings', [['uid', '==', uid]], 'updatedAt', 'desc', 1))[0]
  return cache = { uid, id: r?.id || '', views: r?.views && typeof r.views === 'object' ? r.views : {} }
}
async function save(page, list) {
  const c = await load(), { createDoc, updateDocData } = await import('../core/db.js'), views = { ...c.views, [page]: list }
  if (c.id) await updateDocData('user_settings', c.id, { views }); else c.id = await createDoc('user_settings', { uid: c.uid, views })
  c.views = views
}

/** host = กล่องเปล่า · read() = ตัวกรองตอนนี้ · label(f) = ชื่อที่คนอ่านรู้เรื่อง · apply(f) = ตั้งตัวกรองตามนั้น ({} = ล้าง) → refresh() */
export function mountViews(host, page, { read, label, apply }) {
  let list = null, busy = false
  const draw = () => {
    if (!list || !host.isConnected) return
    const now = cleanView(read()), any = Object.keys(now).length > 0, on = list.findIndex(v => sameView(v.f, now))
    host.innerHTML = list.map((v, i) => `<span style="display:inline-flex;flex:none"><button type="button" class="btn btn-sm ${i === on ? 'btn-primary' : 'btn-secondary'}" data-sv="${i}" aria-pressed="${i === on}">⭐ ${escHtml(v.name)}</button>${i === on ? `<button type="button" class="btn btn-sm btn-ghost" data-svx="${i}" aria-label="เลิกจำ ${escHtml(v.name)}" title="เลิกจำตัวกรองนี้">✕</button>` : ''}</span>`).join('')
      + (any && on < 0 ? '<button type="button" class="btn btn-sm btn-ghost" data-svadd style="flex:none">☆ จำตัวกรองนี้</button>' : '')
    host.style.cssText = host.innerHTML ? 'display:flex;gap:6px;overflow-x:auto;margin:-4px 0 10px;padding-bottom:2px' : 'display:none'
  }
  const keep = async (next, msg) => {
    if (busy) return
    busy = true
    try { await save(page, next); list = next; showToast(msg, 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    busy = false; draw()
  }
  host.onclick = e => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.sv) { const v = list[+b.dataset.sv]; apply(sameView(v.f, read()) ? {} : v.f); draw() }
    else if (b.dataset.svx) keep(list.filter((_, i) => i !== +b.dataset.svx), 'เลิกจำแล้ว')
    else if ('svadd' in b.dataset) { const f = cleanView(read()); keep(addView(list, label(f), f), '⭐ จำไว้แล้ว แตะที่ชื่อเพื่อใช้ครั้งหน้า') }
  }
  load().then(c => { if (c) { list = Array.isArray(c.views[page]) ? c.views[page] : []; draw() } }).catch(() => {})
  return draw
}
