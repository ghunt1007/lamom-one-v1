// (v1.0.3310) ฟอร์มที่ส่งลิงก์ให้ลูกค้ากรอกได้จริง — ใช้ร่วมกันทั้งหน้าในแอป และตัวรับข้อมูล (workers/publicForm.js) · ไฟล์ล้วน
import { formatDate } from './format.js'
export const FIELD_TYPES = {
  text: ['✏️', 'ข้อความสั้น'], textarea: ['📝', 'ข้อความยาว'], phone: ['📞', 'เบอร์มือถือ'], email: ['📧', 'อีเมล'], number: ['🔢', 'ตัวเลข'], date: ['📅', 'วันที่'],
  radio: ['⚪', 'เลือกข้อเดียว'], checkbox: ['☑️', 'เลือกได้หลายข้อ'], select: ['📋', 'เลือกจากรายการ'], rating: ['⭐', 'ให้คะแนน 1–5'],
}
export const CHOICE = ['radio', 'checkbox', 'select']
const txt = (v, n) => String(v ?? '').replace(/[<>\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, n)

/** ช่องที่ใช้ได้จริง · ฟอร์มเก่าเก็บเป็นชื่อช่องเฉยๆ ก็อ่านได้ · แนบไฟล์รับจากคนนอกไม่ได้ จึงตัดออก */
export function cleanFields(fields) {
  return (Array.isArray(fields) ? fields : []).slice(0, 40).map((f, i) => typeof f === 'string' ? { id: 'fx' + (i + 1), type: 'text', label: f, required: i < 2 } : f).filter(f => f && FIELD_TYPES[f.type] && txt(f.label, 200)).map((f, i) => {
    const o = { id: String(f.id || 'fx' + (i + 1)).slice(0, 40), type: f.type, label: txt(f.label, 200), required: !!f.required }
    if (CHOICE.includes(f.type)) o.options = [...new Set((f.options || []).map(x => txt(x, 100)).filter(Boolean))].slice(0, 30)
    return o
  }).filter(f => !CHOICE.includes(f.type) || f.options.length)
}
export const mobile = v => { let d = String(v || '').replace(/[^\d+]/g, ''); if (d.startsWith('+66')) d = '0' + d.slice(3); d = d.replace(/\D/g, ''); return /^0[689]\d{8}$/.test(d) ? d : '' }

/** ตรวจคำตอบ → { rows: [{ id, label, type, value }], error } · value ของเลือกหลายข้อเป็นรายการ */
export function checkAnswers(fields, answers = {}) {
  const rows = []
  for (const f of fields) {
    const raw = answers?.[f.id]
    let v = f.type === 'checkbox' ? (Array.isArray(raw) ? raw : raw ? [raw] : []).map(x => txt(x, 100)).filter(x => f.options.includes(x)) : txt(raw, f.type === 'textarea' ? 1000 : 200)
    const empty = Array.isArray(v) ? !v.length : v === ''
    if (empty) { if (f.required) return { rows: [], error: `กรุณาตอบ "${f.label}"`, field: f.id }; continue }
    const bad = m => ({ rows: [], error: m, field: f.id })
    if (f.type === 'phone' && !(v = mobile(v))) return bad('กรุณาใส่เบอร์มือถือ 10 หลัก')
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return bad('อีเมลไม่ถูกต้อง')
    if (f.type === 'number' && !Number.isFinite(Number(v))) return bad(`"${f.label}" ต้องเป็นตัวเลข`)
    if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return bad(`"${f.label}" ไม่ใช่วันที่`)
    if (f.type === 'rating' && !/^[1-5]$/.test(v)) return bad('ให้คะแนน 1 ถึง 5')
    if ((f.type === 'radio' || f.type === 'select') && !f.options.includes(v)) return bad(`กรุณาเลือก "${f.label}" ใหม่`)
    rows.push({ id: f.id, label: f.label, type: f.type, value: v })
  }
  return rows.length ? { rows, error: '' } : { rows, error: 'ยังไม่ได้ตอบอะไรเลย' }
}
const showDate = formatDate
export const answerText = r => Array.isArray(r?.value) ? r.value.join(', ') : r?.type === 'date' ? showDate(String(r.value)) : r?.type === 'rating' ? `${r.value}/5` : String(r?.value ?? '')
/** ชื่อและเบอร์ของคนตอบ (ใช้เข้ารายชื่อลูกค้า) */
export function contactOf(rows) {
  const phone = rows.find(r => r.type === 'phone')?.value || '', name = rows.find(r => r.type === 'text' && /ชื่อ|name/i.test(r.label) && !/บริษัท|รุ่น|ร้าน/.test(r.label))?.value || ''
  return { name, phone, email: rows.find(r => r.type === 'email')?.value || '' }
}
/** ฟอร์มนี้ส่งเข้ารายชื่อลูกค้าได้ไหม (ต้องมีช่องชื่อและเบอร์ที่บังคับตอบ) */
export const canLead = fields => fields.some(f => f.type === 'phone' && f.required) && fields.some(f => f.type === 'text' && f.required && /ชื่อ|name/i.test(f.label) && !/บริษัท|รุ่น|ร้าน/.test(f.label))

/** สรุปคำตอบรายข้อ */
export function formSummary(fields, responses) {
  return fields.map(f => {
    const vals = responses.map(r => (r.answers || []).find(a => a.id === f.id)).filter(Boolean)
    if (f.type === 'rating') { const n = vals.map(v => Number(v.value)).filter(Boolean); return { ...f, n: n.length, avg: n.length ? Math.round(n.reduce((a, x) => a + x, 0) / n.length * 10) / 10 : null } }
    if (!CHOICE.includes(f.type)) return { ...f, n: vals.length }
    const all = vals.flatMap(v => [].concat(v.value)), opts = [...new Set([...f.options, ...all])]
    return { ...f, n: vals.length, counts: opts.map(o => ({ label: o, n: all.filter(x => x === o).length })) }
  })
}
/** ตารางส่งออก · ช่องที่ถูกลบจากฟอร์มแล้วแต่เคยมีคนตอบ ยังอยู่ */
export function formTable(fields, responses, when) {
  const cols = [...fields.map(f => [f.id, f.label])]
  for (const r of responses) for (const a of r.answers || []) if (!cols.some(c => c[0] === a.id)) cols.push([a.id, a.label])
  return [['วันที่ตอบ', ...cols.map(c => c[1])], ...responses.map(r => [when(r.createdAt), ...cols.map(c => { const a = (r.answers || []).find(x => x.id === c[0]); return a ? answerText(a) : '' })])]
}
/** กันสูตรแฝงเวลาเปิดใน Excel */
export const toCsv = rows => '\ufeff' + rows.map(r => r.map(v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"` }).join(',')).join('\r\n')

export const TEMPLATES = [
  { icon: '🙋', name: 'ลงทะเบียนร่วมงาน', desc: 'กรอกครั้งเดียว ไม่ต้องต่อคิวหน้างาน', asLead: true, fields: [['text', 'ชื่อ-นามสกุล', 1], ['phone', 'เบอร์มือถือ', 1], ['radio', 'มากี่คน', 1, ['1 คน', '2 คน', '3 คนขึ้นไป']], ['radio', 'สนใจทดลองขับไหม', 0, ['สนใจ', 'ยังไม่แน่ใจ', 'ไม่']]] },
  { icon: '⭐', name: 'แบบสอบถามหลังรับบริการ', desc: 'ใช้เวลาไม่ถึง 1 นาที', asLead: false, fields: [['rating', 'พอใจการบริการแค่ไหน', 1], ['checkbox', 'ชอบเรื่องไหน', 0, ['พนักงานสุภาพ', 'รวดเร็ว', 'อธิบายชัดเจน', 'สถานที่สะอาด']], ['textarea', 'อยากให้ปรับปรุงเรื่องไหน', 0]] },
  { icon: '🔁', name: 'ขอประเมินราคารถเก่า', desc: 'ทีมงานจะติดต่อกลับเพื่อนัดดูรถ', asLead: true, fields: [['text', 'ชื่อ', 1], ['phone', 'เบอร์มือถือ', 1], ['text', 'ยี่ห้อและรุ่นรถ', 1], ['number', 'ปีรถ', 0], ['number', 'เลขไมล์', 0], ['radio', 'ยังผ่อนอยู่ไหม', 0, ['ผ่อนหมดแล้ว', 'ยังผ่อนอยู่']]] },
].map(t => ({ ...t, fields: t.fields.map(([type, label, req, options], i) => ({ id: 'fx' + (i + 1), type, label, required: !!req, ...(options ? { options } : {}) })) }))
