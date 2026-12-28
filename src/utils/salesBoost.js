// (v1.0.2119) คะแนนโอกาสปิดเพิ่มจากงานขายที่เกิดขึ้นจริงกับลูกค้าคนนี้ — ไฟแนนซ์/ใบเสนอราคา/ทดลองขับ/รถเทิร์น
// เดิม heuristicScore ดูแค่ช่องในเอกสารลูกค้า ลูกค้าที่ไฟแนนซ์อนุมัติแล้ว + ตกลงใบเสนอแล้ว จึงได้คะแนนเท่าลีดทั่วไป
// ไฟล์ pure (worker import ได้) · ctx = { finApps, quotes, tradeIns, testDrives } ไม่ส่งมา = ไม่ปรับ
import { pickFinApp } from './finDocList.js'
import { tradeInForCustomer } from './tradeInQuote.js'

const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const norm = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || ''

// รายการของลูกค้าคนนี้: customerId → เบอร์ 9 หลัก → ชื่อเต็ม
function rowsOf(rows, c, nameField) {
  const live = (rows || []).filter(r => r && !r.deleted)
  const byId = live.filter(r => r.customerId && r.customerId === c.id)
  if (byId.length) return byId
  const ph = p9(c.phone)
  const byPhone = ph.length === 9 ? live.filter(r => !r.customerId && p9(r.phone) === ph) : []
  if (byPhone.length) return byPhone
  const nm = norm(fullName(c))
  return nm.length >= 2 ? live.filter(r => !r.customerId && norm(r[nameField]) === nm) : []
}

export function salesSignals(c, ctx = {}) {
  const out = { adj: 0, signals: [] }
  if (!c || !ctx) return out
  const add = (n, s) => { out.adj += n; out.signals.push(s) }
  if (ctx.finApps) {
    const a = pickFinApp(ctx.finApps, c, { withRejected: true })
    if (a?.status === 'approved') add(20, `🏦 ไฟแนนซ์อนุมัติแล้ว${a.bank ? ` (${a.bank})` : ''}`)
    else if (a?.status === 'rejected') add(-15, '🏦 ไฟแนนซ์ไม่ผ่าน')
    else if (a && ['submitted', 'pending'].includes(a.status)) add(10, '🏦 ยื่นไฟแนนซ์แล้ว รอผล')
    else if (a?.status === 'draft') add(5, '🏦 เตรียมยื่นไฟแนนซ์')
  }
  if (ctx.quotes) {
    const qs = rowsOf(ctx.quotes, c, 'customerName').filter(q => q.status !== 'cancelled')
    if (qs.some(q => q.status === 'accepted')) add(15, '📄 ตกลงใบเสนอราคาแล้ว')
    else if (qs.some(q => q.status === 'sent' || q.status === 'draft')) add(5, '📄 ได้ใบเสนอราคาแล้ว')
    else if (qs.length && qs.every(q => q.status === 'rejected')) add(-10, '📄 ปฏิเสธใบเสนอราคา')
  }
  if (ctx.testDrives) {
    const td = rowsOf(ctx.testDrives, c, 'customerName')
    if (td.some(t => ['done', 'completed'].includes(t.status))) add(10, '🚗 ทดลองขับแล้ว')
    else if (td.some(t => ['scheduled', 'confirmed'].includes(t.status))) add(5, '🚗 นัดทดลองขับไว้')
  }
  if (ctx.tradeIns) {
    const ti = tradeInForCustomer(ctx.tradeIns, { customerId: c.id, name: fullName(c) })
    if (['accepted', 'received'].includes(ti?.status)) add(10, '🚘 ตกลงราคารถเทิร์นแล้ว')
    else if (ti) add(5, '🚘 ประเมินรถเทิร์นแล้ว')
  }
  return out
}

// (v1.0.2161) เส้นทางการขายของลูกค้า 1 คน: ติดต่อ → ลองขับ → ใบเสนอ → ไฟแนนซ์ → จอง → ส่งมอบ
// คืน { steps: [{ key, icon, label, done, note }], next } · next = ขั้นแรกที่ยังไม่ทำ (ไม่นับไฟแนนซ์ถ้าลูกค้าซื้อเงินสด)
// ใช้ข้อมูลจริงเท่านั้น (ใบเสนอ/ลองขับ/ไฟแนนซ์ จับคู่ด้วย customerId → เบอร์ → ชื่อ เหมือน salesSignals)
export function salesSteps(c, ctx = {}) {
  if (!c) return { steps: [], next: null }
  const stage = c.stage || 'lead'
  const booked = stage === 'booking' || stage === 'delivered' || !!c.bookingId
  const delivered = stage === 'delivered'
  const td = rowsOf(ctx.testDrives, c, 'customerName')
  const qs = rowsOf(ctx.quotes, c, 'customerName').filter(q => q.status !== 'cancelled')
  const fin = ctx.finApps ? pickFinApp(ctx.finApps, c, { withRejected: true }) : null
  // (v1.0.2828) ใบเสนอล่าสุดติ๊กซื้อเงินสด = ข้ามขั้นไฟแนนซ์ ไม่ชวนยื่นไฟแนนซ์
  const last = [...qs].filter(q => q.status !== 'rejected').sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))[0]
  const cash = /สด|cash/i.test(String(c.paymentType || c.payment || '')) || last?.payType === 'cash' || qs.some(q => q.status === 'accepted' && /สด|cash/i.test(String(q.paymentType || q.financeCo || '')))
  const tdDone = td.some(t => ['done', 'completed'].includes(t.status))
  const tdSet = td.some(t => ['scheduled', 'confirmed'].includes(t.status))
  const qAcc = qs.some(q => q.status === 'accepted')
  // (v1.0.3254) จองแล้ว = ผ่านขั้นก่อนหน้ามาแล้ว (ไม่ชวนย้อนทำ) แต่ถ้าไม่มีบันทึกจริง ต้องไม่ติ๊กว่าทำแล้ว → skipped
  // ไฟแนนซ์ดูจากใบจองด้วย (ctx.booking.finStatus จาก Sheet) เพราะส่วนใหญ่ไม่ได้ยื่นผ่านแอป
  const bf = String(ctx.booking?.finStatus || '').trim()
  const isCash = cash || bf === 'ซื้อสด'
  const finOk = fin?.status === 'approved' || bf === 'ผ่าน'
  const pass = (ok, known = true) => ({ done: ok || booked, ...(booked && !ok ? { skipped: true, ...(known ? {} : { unknown: true }) } : {}) }) // unknown = ข้อมูลยังโหลดไม่เสร็จ ห้ามบอกว่าไม่มีบันทึก
  const FIN_TH = { draft: 'เตรียมยื่น', submitted: 'ยื่นแล้ว รอผล', pending: 'รอผล', approved: 'อนุมัติแล้ว', rejected: 'ไม่ผ่าน' }
  const steps = [
    { key: 'contact', icon: '📞', label: 'ติดต่อ', done: !!c.lastContactAt || stage !== 'lead' || booked },
    { key: 'td', icon: '🚙', label: 'ลองขับ', ...pass(tdDone, !!ctx.testDrives), note: tdSet && !tdDone ? 'นัดไว้แล้ว' : '' },
    { key: 'quote', icon: '📄', label: 'ใบเสนอ', ...pass(qs.length > 0, !!ctx.quotes), note: qAcc ? 'ตกลงแล้ว' : qs.length ? 'ส่งแล้ว' : '' },
    { key: 'fin', icon: '🏦', label: isCash ? 'เงินสด' : 'ไฟแนนซ์', ...pass(isCash || finOk, !!ctx.finApps && !!ctx.booking), note: isCash ? '' : bf || (fin ? FIN_TH[fin.status] || '' : '') },
    { key: 'book', icon: '📝', label: 'จอง', done: booked },
    { key: 'deliver', icon: '🎉', label: 'ส่งมอบ', done: delivered },
  ]
  const next = c.isLost ? null : steps.find(s => !s.done && !(s.key === 'td' && tdSet)) || null
  return { steps, next }
}

// (v1.0.3254) – = จองไปแล้วโดยไม่มีบันทึกขั้นนั้นในระบบ
// (v1.0.2162) "🧭 ✓ติดต่อ → ✓ลองขับ → ○ใบเสนอ → …" (ขั้นต่อไปตัวหนาด้วย ▶)
export function journeyText(c, ctx) {
  const j = salesSteps(c, ctx)
  return '🧭 ' + j.steps.map(s => (s.skipped ? '–' : s.done ? '✓' : j.next?.key === s.key ? '▶' : '○') + s.label).join(' → ')
}
