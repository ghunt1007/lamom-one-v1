// (v1.0.3383) เตือนว่ากรอกไม่ครบ = พาไปที่ช่องนั้นเลย ขอบแดงและเลื่อนให้เห็น ไม่ต้องไล่หาเอง ใช้กับทุกฟอร์มโดยไม่ต้องแก้ทีละหน้า
const clean = s => String(s || '').replace(/\([^)]*\)/g, ' ').replace(/[^\u0E00-\u0E7Fa-z0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
const ASK = /กรุณา|กรอก|ใส่|ระบุ|เลือก|ไม่ถูกต้อง|ไม่ครบ|ต้องมี|อย่างน้อย/
const ALL = /ให้ครบ|ที่จำเป็น|ไม่ครบ/

/** fields = [{ label, empty }] → ลำดับช่องที่ข้อความพูดถึง (ว่าง = ไม่แน่ใจ ไม่ต้องชี้) */
export function pickFields(msg, fields) {
  if (!ASK.test(msg || '')) return []
  const bad = /ไม่ถูกต้อง|มากกว่า|ไม่เกิน/.test(msg), ok = f => bad || f.empty
  const text = clean(msg).replace(/กรุณา|กรอก|ใส่|ระบุ|เลือก|ไม่ถูกต้อง|ให้ครบ|ให้ถูกต้อง|อย่างน้อย|ข้อมูลที่จำเป็น|ข้อมูล|จำนวน/g, ' ').replace(/(^|\s)ก่อน|ก่อน(\s|$)/g, ' ')
  const parts = text.split(/\s+|และ|หรือ|กับ/).map(p => p.trim()).filter(p => p.length >= 3), hit = []
  for (const p of parts) {
    const score = fields.map((f, i) => { const l = clean(f.label).replace(/ /g, ''); return { i, s: !ok(f) || l.length < 2 ? 0 : l === p ? 3 : l.includes(p) ? 2 : p.includes(l) ? 1 + l.length / 100 : 0 } }).filter(x => x.s).sort((a, b) => b.s - a.s || a.i - b.i)
    if (score[0] && !hit.includes(score[0].i)) hit.push(score[0].i)
  }
  if (hit.length) return hit.sort((a, b) => a - b)
  return ALL.test(msg) ? fields.map((f, i) => /\*\s*$/.test(f.label) && f.empty ? i : -1).filter(i => i >= 0) : []
}

const labelOf = e => (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`) || e.closest('label') || e.closest('.input-group, .form-group')?.querySelector('label, .input-label') || e.parentElement?.querySelector(':scope > label') || e.parentElement?.parentElement?.querySelector(':scope > label'))?.textContent.trim() || e.getAttribute('aria-label') || e.placeholder || ''

export function hintFields(msg) {
  const box = [...document.querySelectorAll('.modal-overlay')].at(-1) || document.querySelector('#main-content')
  if (!box) return
  const els = [...box.querySelectorAll('input, select, textarea')].filter(e => e.offsetHeight && !e.disabled && !/^(checkbox|radio|file|search|hidden|range)$/.test(e.type))
  const hit = pickFields(String(msg || ''), els.map(e => ({ label: labelOf(e), empty: !e.value.trim() || (e.type === 'number' && !(Number(e.value) > 0)) }))).map(i => els[i])
  if (!hit.length) return
  for (const e of hit) {
    e.setAttribute('aria-invalid', 'true')
    const off = () => { e.removeAttribute('aria-invalid'); e.removeEventListener('input', off); e.removeEventListener('change', off) }
    e.addEventListener('input', off); e.addEventListener('change', off)
  }
  hit[0].focus({ preventScroll: true }); hit[0].scrollIntoView({ block: 'center', behavior: 'smooth' })
}
