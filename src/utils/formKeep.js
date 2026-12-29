// (v1.0.3353) เผลอปิดฟอร์ม หรือแอปรีเฟรชตอนกรอกค้าง → เปิดฟอร์มเดิมอีกครั้ง กดเอาที่พิมพ์ไว้กลับมาได้
// เก็บเฉพาะในแท็บนี้ (sessionStorage) 2 ชั่วโมง แยกตามบัญชี · ไม่เก็บรหัสผ่านและเลขบัตรประชาชน
// กันใส่ผิดคน: ฟอร์มแก้ไขชื่อเหมือนกันแต่คนละรายการ จะมีค่าตอนเปิดไม่เหมือนกัน จึงไม่ขึ้นให้
import { writeMark } from '../core/writeError.js'
import { getState } from '../core/store.js'

const KEY = 'lamom_form_keep', LIFE = 2 * 3600e3, MAX = 5
const SECRET = /pass|pwd|bank|-acc$|otp|token|secret|nid|id-?card|idno|national|apikey|api-key/i
const TICK = ['checkbox', 'radio']

export const keepable = e => !['password', 'file', 'hidden', 'button', 'submit'].includes(e.type) && !e.readOnly && !e.disabled && !SECRET.test(`${e.id} ${e.name || ''} ${e.autocomplete || ''}`)
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36) + s.length }
const valOf = e => TICK.includes(e.type) ? (e.checked ? '1' : '') : String(e.value ?? '')
const nameOf = (e, i) => e.id && !/\d{6,}/.test(e.id) ? '#' + e.id : `${i}:${e.tagName}:${e.type}`
export const snap = fields => Object.fromEntries(fields.map((e, i) => [nameOf(e, i), valOf(e)]))

/** ค่าที่ต่างจากตอนเปิด · น้อยเกินไป (แตะช่องเดียวสั้นๆ) = ไม่ต้องเก็บ */
export function changed(base, now) {
  const d = Object.fromEntries(Object.entries(now).filter(([k, v]) => k in base && base[k] !== v))
  const v = Object.values(d)
  return v.length > 1 || v.some(x => x.trim().length > 3) ? d : null
}
/** บันทึกแล้วหรือยัง: มีการเขียนข้อมูลหลังพิมพ์ครั้งสุดท้าย และครั้งนั้นไม่พัง */
export const wasSaved = (mark, lastInput) => mark.start >= lastInput && !(mark.fail >= mark.start)

export function pick(list, key, now) { return (list || []).find(x => x.key === key && now - x.at < LIFE) || null }
export function put(list, row, now) { return [row, ...(list || []).filter(x => x.key !== row.key && now - x.at < LIFE)].slice(0, MAX) }

const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') } catch { return [] } }
const write = l => { try { l.length ? sessionStorage.setItem(KEY, JSON.stringify(l)) : sessionStorage.removeItem(KEY) } catch { /* เต็มหรือปิดไว้ */ } }

export function keepForm(root, title) {
  const body = root.querySelector('.modal-body')
  if (!body) return
  const fields = () => [...body.querySelectorAll('input, textarea, select')].filter(keepable)
  let base = null, key = '', last = 0, timer = null
  const open = () => {
    if (base || !root.isConnected) return
    const f = fields()
    if (f.filter(e => !TICK.includes(e.type)).length < 2) return
    base = snap(f)
    key = [getState('user')?.uid || '', location.pathname, String(title).replace(/<[^>]*>/g, ''), hash(JSON.stringify(base))].join('|')
    const old = pick(read(), key, Date.now())
    if (old) offer(old)
  }
  const offer = old => {
    const box = document.createElement('div')
    box.className = 'form-keep'
    const mins = Math.max(1, Math.round((Date.now() - old.at) / 60e3))
    box.innerHTML = `<span>↩️ มีที่พิมพ์ค้างไว้เมื่อ ${mins < 60 ? `${mins} นาที` : 'ชั่วโมง'}ก่อน</span><button type="button" class="btn btn-sm btn-primary">เอากลับมา</button><button type="button" class="btn btn-sm btn-ghost">ไม่เอา</button>`
    const [yes, no] = box.querySelectorAll('button')
    yes.addEventListener('click', () => {
      fields().forEach((e, i) => {
        const v = old.vals[nameOf(e, i)]
        if (v === undefined) return
        if (TICK.includes(e.type)) e.checked = v === '1'; else e.value = v
        e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }))
      })
      box.remove()
    })
    no.addEventListener('click', () => { write(read().filter(x => x.key !== key)); box.remove() })
    body.prepend(box)
  }
  const store = () => {
    clearTimeout(timer); timer = null
    const d = base && last && changed(base, snap(fields()))
    if (d) write(put(read(), { key, at: Date.now(), vals: d }, Date.now()))
  }
  // ฟอร์มที่เติมค่าเองหลังเปิดนิดหน่อย รอให้นิ่งก่อน แต่ถ้าคนแตะก่อนก็จำค่าตอนนั้นเลย
  setTimeout(open, 350)
  root.addEventListener('pointerdown', open, true)
  root.addEventListener('keydown', open, true)
  body.addEventListener('input', () => { last = Date.now(); clearTimeout(timer); timer = setTimeout(store, 600) })
  return function closed() {
    if (!base || !last) return
    if (wasSaved(writeMark(), last)) { clearTimeout(timer); write(read().filter(x => x.key !== key)) } else store()
  }
}
