// (v1.0.3280) ส่วนหน้าจอของ smartForm: ฟังการพิมพ์ทั้งแอป → รายชื่อลูกค้าเดิมใต้ช่อง + รายชื่อรุ่นรถ
import { customerFullName } from './customerPick.js'
import { escHtml } from './escape.js'
import { fieldKind, findPeople, bookingOf, fillFor } from './smartForm.js'

const labelOf = el => {
  const own = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
  const box = own ? null : el.closest('.input-group') || el.parentElement
  const lab = own || box?.querySelector('label, .input-label')
  return lab && !lab.contains(el) ? lab.textContent.trim() : ''
}
const kindOf = el => el.tagName === 'INPUT' ? fieldKind({ id: el.id, label: labelOf(el), placeholder: el.placeholder, type: el.type }) : null
// ขอบเขตของฟอร์ม: หน้าต่าง → การ์ด
const formOf = el => el.closest('.modal, .modal-overlay, form') || el.closest('.card') || el.parentElement

let cache = null, at = 0
async function people() {
  if (cache && Date.now() - at < 120000) return cache
  const [{ listLive }, { companyScopeFilters }, { mineRows }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./sellerView.js')])
  const f = companyScopeFilters()
  // เซลส์เห็นเฉพาะลูกค้าตัวเอง (mineRows) เหมือนหน้าอื่น
  const [custs, books] = await Promise.all([mineRows(listLive('customers', f, 'createdAt', 'desc', 5000), 'assignedTo').catch(() => []), listLive('bookings', f, 'createdAt', 'desc', 3000).catch(() => [])])
  at = Date.now()
  return (cache = { custs, books })
}

let filling = false
function fill(root, from, c, b) {
  const fields = [...root.querySelectorAll('input')].map(el => [el, kindOf(el)]), brandSel = [...root.querySelectorAll('select')].find(s => /^(?:ยี่ห้อ|แบรนด์)/.test(labelOf(s)))
  const v = fillFor(c, b, !!brandSel || fields.some(([, k]) => k === 'brand')), done = []
  filling = true
  const own = v[kindOf(from)]
  if (own) { from.value = own; from.dispatchEvent(new Event('input', { bubbles: true })) }
  if (brandSel && !brandSel.value && v.brand) { const o = [...brandSel.options].find(x => x.value.toLowerCase() === v.brand.toLowerCase()); if (o) { brandSel.value = o.value; brandSel.dispatchEvent(new Event('change', { bubbles: true })) } }
  for (const [el, k] of fields) {
    if (!k || el === from || !v[k] || el.value.trim() || el.readOnly || el.disabled) continue
    el.value = v[k]; done.push(k)
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  filling = false
  return done
}

let tm = null, box = null
const hide = () => { box?.remove(); box = null }
async function suggest(el) {
  const txt = el.value.trim(), kind = kindOf(el)
  const { custs, books } = await people()
  if (!el.isConnected || el.value.trim() !== txt) return
  const rows = findPeople(kind, txt, custs)
  hide()
  if (!rows.length || (rows.length === 1 && el.dataset.cpDone === rows[0].id)) return
  box = document.createElement('div')
  box.className = 'cp-box'; box.dataset.for = el.id
  box.innerHTML = '<div class="cp-h">👤 ลูกค้าเดิม กดเพื่อเติมข้อมูลให้</div>' + rows.map(c => { const b = bookingOf(c, books), v = fillFor(c, b); return `<button type="button" class="cp-i" data-cid="${escHtml(c.id)}">${escHtml(customerFullName(c))}${[v.phone, v.model].filter(Boolean).map(x => ' · ' + escHtml(x)).join('')}</button>` }).join('')
  el.insertAdjacentElement('afterend', box)
  box.addEventListener('mousedown', e => e.preventDefault())
  box.querySelectorAll('[data-cid]').forEach(btn => btn.addEventListener('click', () => {
    const c = rows.find(x => x.id === btn.dataset.cid), root = formOf(el)
    el.dataset.cpDone = c.id
    fill(root, el, c, bookingOf(c, books)); hide()
  }))
}

async function modelList(el) {
  const root = formOf(el), brandEl = [...root.querySelectorAll('input, select')].find(x => x !== el && /^(?:ยี่ห้อ|แบรนด์)(?:รถ)?\s*\*?$/.test(labelOf(x)))
  const [{ getVehicles }, { shopModels }] = await Promise.all([import('../data/vehicleDatabase.js'), import('./shopModels.js')])
  const want = brandEl?.value.trim().toLowerCase(), clean = m => m.replace(/\s*\(20\d\d\)$/, '')
  const names = [...new Set(shopModels(getVehicles()).filter(m => !want || m.brand.toLowerCase() === want).map(m => brandEl ? clean(m.model) : `${m.brand} ${clean(m.model)}`))]
  let dl = document.getElementById('sf-models')
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'sf-models'; document.body.appendChild(dl) }
  dl.innerHTML = names.map(n => `<option value="${escHtml(n)}"></option>`).join('')
  el.setAttribute('list', 'sf-models')
}

let on = false
export function initSmartForm() {
  if (on) return
  on = true
  document.addEventListener('input', e => {
    const el = e.target
    if (filling || !e.isTrusted || el?.tagName !== 'INPUT' || el.dataset.cp || el.hasAttribute('list')) return
    const kind = kindOf(el)
    // ทะเบียน/เบอร์: ขึ้นเฉพาะฟอร์มที่มีช่องชื่อลูกค้า และยังไม่ได้ใส่ชื่อ
    if (kind === 'plate' || kind === 'phone') { const name = [...formOf(el).querySelectorAll('input')].find(x => kindOf(x) === 'cust'); if (!name || name.dataset.cp || name.value.trim()) return }
    else if (kind !== 'cust') return
    // พิมพ์ชื่อใหม่เอง = ไม่ใช่คนที่เลือกไว้แล้ว
    if (kind === 'cust') formOf(el).querySelectorAll('[data-cp-done]').forEach(x => { delete x.dataset.cpDone })
    clearTimeout(tm); tm = setTimeout(() => suggest(el).catch(() => {}), 220)
  })
  document.addEventListener('focusin', e => {
    const el = e.target
    if (el?.tagName !== 'INPUT') return
    if (box && box.dataset.for !== el.id) hide()
    if ((!el.hasAttribute('list') || el.getAttribute('list') === 'sf-models') && !el.dataset.cp && kindOf(el) === 'model') modelList(el).catch(() => {})
  })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && box) { e.stopPropagation(); hide() } }, true)
}
