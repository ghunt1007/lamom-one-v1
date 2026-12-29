// (v1.0.3332) ลิงก์ใบประเมินราคาซ่อม: ลูกค้าดูรายการแล้วกด "ซ่อมเลย" / "ยังไม่ทำตอนนี้" / "ให้โทรกลับ" ในมือถือ
// ฟังก์ชันล้วน ใช้ทั้งแอปและ worker (workers/estimateShare.js) · ส่งออกเฉพาะที่ลูกค้าควรเห็น ไม่มีเบอร์ นามสกุล หรือต้นทุนอะไหล่
import { greetFirst } from '../../workers/greetName.js'
import { PUBLIC_ORIGIN } from './publicLinks.js'

const n = v => Math.round((Number(v) || 0) * 100) / 100
const clean = (s, k = 80) => String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, k)
export const EST_DAYS = 30
export const EST_ACTS = { ok: 'ซ่อมเลย', later: 'ยังไม่ทำตอนนี้', call: 'ให้โทรกลับ' }
export const estShareUrl = (token, origin = PUBLIC_ORIGIN) => `${origin}/estimate.html?t=${encodeURIComponent(token)}`

const iso = v => { const t = v?.toDate ? v.toDate() : v?.seconds ? new Date(v.seconds * 1000) : new Date(v || ''); return Number.isNaN(+t) ? '' : t.toISOString() }
/** ตอบได้เมื่อยังไม่เปิดใบงาน และไม่เกิน 30 วันหลังส่ง (ราคาอะไหล่เปลี่ยนได้) */
export function estCanReply(e, nowMs = Date.now()) {
  if (!e || e.deleted || e.jobNo || e.jobId) return false
  const at = Date.parse(iso(e.shareAt || e.createdAt))
  return Number.isFinite(at) && nowMs - at <= EST_DAYS * 864e5
}

export function publicEstimate(e = {}, { shop = {}, nowMs = Date.now() } = {}) {
  const tel = String(shop.phone || shop.tel || '')
  return {
    first: clean(greetFirst(e.customer || ''), 30), car: clean([e.model, e.plate].filter(Boolean).join(' '), 60), desc: clean(e.desc, 200),
    items: (Array.isArray(e.items) ? e.items : []).filter(Boolean).map(i => ({ name: clean(i.name, 80) || 'อะไหล่', qty: n(i.qty) || 1, unit: clean(i.unit, 12), total: n(n(i.price) * (n(i.qty) || 1)) })),
    labor: n(e.laborTotal), discount: n(e.discountAmt), vat: n(e.vat), grand: n(e.grand),
    open: estCanReply(e, nowMs), started: !!(e.jobNo || e.jobId), ...(e.custReply && EST_ACTS[e.custReply.act] ? { replied: e.custReply.act } : {}),
    shop: { name: clean(shop.name, 80), tel: /^0\d{8,9}$/.test(tel) ? tel : '' },
  }
}

const baht = v => n(v).toLocaleString('en-US')
/** ข้อความแจ้งพนักงานเมื่อลูกค้าตอบ */
export function estReplyText(e = {}, act) {
  const head = `🔧 ${clean(e.customer, 60) || 'ลูกค้า'}${e.plate ? ` ${clean(e.plate, 20)}` : ''} ใบประเมินซ่อม ${baht(e.grand)} บาท`
  const tel = e.phone ? `\n📞 ${clean(e.phone, 20)}` : ''
  return act === 'ok' ? `${head}\n✅ ลูกค้ากด "ซ่อมเลย" เปิดใบงานได้เลย${tel}` : act === 'later' ? `${head}\n⏰ ลูกค้ายังไม่ทำตอนนี้ ตั้งวันตามไว้ได้ที่หน้าใบประเมิน${tel}` : `${head}\n📞 ลูกค้าขอให้โทรกลับ${tel}`
}

/** ป้ายในหน้าใบประเมิน · [ข้อความ, สี] หรือ null */
export function estBadge(e = {}) {
  const a = e.custReply?.act
  if (a === 'ok') return ['✅ ลูกค้าให้ซ่อมเลย', 'success']
  if (a === 'later') return ['⏰ ลูกค้ายังไม่ทำ', 'warning']
  if (a === 'call') return ['📞 ลูกค้าขอให้โทร', 'warning']
  return e.shareLastViewAt ? ['👀 ลูกค้าเปิดดูแล้ว', 'primary'] : null
}

export const estMessage = (e = {}, url = '') => `ใบประเมินราคาซ่อม${e.plate ? `รถทะเบียน ${clean(e.plate, 20)}` : ''} รวม ${baht(e.grand)} บาท${Number(e.vat) > 0 ? ' (รวมภาษีมูลค่าเพิ่ม)' : ''}\nดูรายการและกดตอบได้ที่ลิงก์นี้ ${url}`
