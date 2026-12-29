// (v1.0.3415) ฟรีแลนซ์สมัครเองผ่านลิงก์ — POST /agent/join (public/join.html เรียก)
// สร้าง referrers kind:'freelance' status:'pending' — ยังไม่ได้รหัสใช้งานจนกว่าร้านกด ✅ อนุมัติ ที่หน้า 🧑‍💼 ฟรีแลนซ์
// ไม่รับข้อมูลบัญชีธนาคารจากหน้าสาธารณะ (ร้านเก็บเองตอนอนุมัติ)
// deps: findByPhone(phone) → rows, codeTaken(code) → bool, create(data) → id|'' , today, now(ms)
import { newShareToken } from '../src/utils/quoteShare.js'
import { newFreelanceCode, FREELANCE } from '../src/utils/freelance.js'
import { referralUrl } from '../src/utils/publicLinks.js'
import { rateOk } from './quoteShare.js'

const clean = (v, n) => String(v || '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)

/** ตรวจข้อมูลใบสมัคร → { ok, error?, data? } */
export function joinForm(b = {}) {
  const name = clean(b.name, 60)
  const phone = String(b.phone || '').replace(/\D/g, '')
  if (b.hp) return { ok: false, error: 'bot' }
  if (name.replace(/\s/g, '').length < 2) return { ok: false, error: 'กรอกชื่อ-นามสกุล' }
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false, error: 'เบอร์โทรไม่ถูกต้อง (เช่น 0812345678)' }
  if (b.consent !== true) return { ok: false, error: 'กรุณากดยินยอมให้ร้านเก็บข้อมูลเพื่อติดต่อกลับ' }
  const c = String(b.c || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)
  return { ok: true, data: { name, phone, lineId: clean(b.line, 60), area: clean(b.area, 80), how: clean(b.how, 300), companyId: c } }
}

export async function handleAgentJoin(request, deps = {}, ip = '') {
  const nowMs = deps.now || Date.now()
  let b = {}
  try { b = await request.json() } catch { return { status: 400, body: { ok: false, error: 'ข้อมูลไม่ถูกต้อง' } } }
  const f = joinForm(b)
  if (!f.ok) return f.error === 'bot' ? { status: 200, body: { ok: true } } : { status: 400, body: { ok: false, error: f.error } }
  if (!rateOk('aj:' + ip, nowMs, 5)) return { status: 429, body: { ok: false, error: 'ส่งถี่เกินไป ลองใหม่อีกสักครู่' } }
  const d = f.data
  const dup = ((await (deps.findByPhone ? deps.findByPhone(d.phone).catch(() => []) : [])) || []).filter(r => r && !r.deleted)
  if (dup.length) return { status: 200, body: { ok: true, dup: true } }
  let code = ''
  for (let i = 0; i < 4 && !code; i++) { const c = newFreelanceCode(); if (!(deps.codeTaken && await deps.codeTaken(c).catch(() => true))) code = c }
  if (!code) return { status: 503, body: { ok: false, error: 'ระบบไม่ว่าง ลองใหม่อีกครั้ง' } }
  const id = await (deps.create ? deps.create({
    name: d.name, phone: d.phone, lineId: d.lineId, area: d.area,
    note: d.how ? `สมัครเองผ่านลิงก์: ${d.how}` : 'สมัครเองผ่านลิงก์',
    kind: FREELANCE, status: 'pending', selfJoin: true, joinedAt: deps.today || '',
    code, portalToken: newShareToken(), qrUrl: referralUrl(code),
    leads: 0, sales: 0, commission: 0, paid: 0, ...(d.companyId ? { companyId: d.companyId } : {}),
  }).catch(() => '') : '')
  if (!id) return { status: 503, body: { ok: false, error: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง' } }
  return { status: 200, body: { ok: true } }
}
