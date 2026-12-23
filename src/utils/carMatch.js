// (v1.0.2948) "หารถให้วิภา" / "วิภามีรถพร้อมส่งไหม" → รถว่างที่ตรงกับรุ่นและสีของลูกค้าคนนั้น (LINE + LAMI)
import { orderNeeds, stockForModel } from './orderNeeds.js'

const col = s => String(s || '').replace(/^สี/, '').replace(/\s+/g, '').toLowerCase()
const same = (a, b) => { const x = col(a), y = col(b); return !!x && !!y && (x.includes(y) || y.includes(x)) }
const part = r => [r.free && `พร้อมส่ง ${r.free} คัน`, r.coming && `กำลังมา ${r.coming} คัน`].filter(Boolean).join(' · ')

/** c = ลูกค้า · b = ใบจองล่าสุด · data = { bookings, vehicles, orders } */
export function carMatchLine({ c = {}, b = null, data = {} } = {}) {
  const open = b && !b.deleted && !['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว'].includes(b.status) ? b : null
  if (open && String(open.vin || '').trim()) return `✅ จับคู่รถให้แล้ว เลขตัวถัง ${String(open.vin).trim()}`
  const model = String((open?.model) || c.interestedModel || '').replace(/\(?\b20\d{2}\b\)?/g, '').trim()
  if (!model) return '🚗 ยังไม่รู้ว่าลูกค้าสนใจรุ่นไหน — พิมพ์บอกได้ เช่น "วิภาสนใจ S07 สีขาว"'
  const want = String((open ? open.colorOut || open.color : '') || c.interestedColor || '').trim()
  const list = stockForModel(orderNeeds(data), { brand: open?.brand || '', model })
  if (!list.length) return `⚠️ ${model} ยังไม่มีรถว่างหรือรถที่กำลังมา — ต้องสั่งเพิ่ม`
  const hit = want ? list.filter(r => same(r.color, want)) : [], rest = list.filter(r => !hit.includes(r))
  const lines = []
  if (hit.length) lines.push(`🚗 ${model} สี${want.replace(/^สี/, '')}: ${hit.map(part).join(' · ')}`)
  else if (want) lines.push(`⚠️ ${model} สี${want.replace(/^สี/, '')} ยังไม่มีรถว่าง`)
  if (rest.length) lines.push(`${want ? '🎨 สีอื่นที่มี' : `🚗 ${model}`}: ${rest.slice(0, 6).map(r => `${r.color} ${part(r)}`).join(' / ')}`)
  return lines.join('\n') + '\nℹ️ หักคันที่มีลูกค้าจองรอแล้ว'
}
