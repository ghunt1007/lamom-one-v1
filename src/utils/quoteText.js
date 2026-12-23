import { quoteValidThru } from './quoteQuestions.js'
// (v1.0.1072) ข้อความใบเสนอราคาสำหรับส่งลูกค้าทาง LINE — มีแต่ตัวเลขที่ลูกค้าควรเห็น (ไม่มีชื่อเซลส์ภายใน/โน้ต/ไอดีระบบ)
// q = เอกสาร quotations · accessories = รายการที่ normalize แล้ว [{ name, price, free }] · ฟังก์ชันล้วน ทดสอบได้
import { carLabel } from './carLabel.js'
import { formatDate } from './format.js'
import { greetFirst } from '../../workers/greetName.js'

const baht = n => Math.round(Number(n) || 0).toLocaleString('en-US') + ' บาท'

export function quoteText(q = {}, accessories = []) {
  // (v1.0.1985) ชื่อที่ขึ้นต้นด้วย "คุณ" เคยออกมาเป็น "เรียนคุณคุณวิภา" · ราคารถ 0 (ไม่ได้กรอก) ไม่ต้องโชว์ "0 บาท"
  const first = greetFirst(q.customerName)
  const car = carLabel(q.brand, String(q.model || '').replace(/\s*\(\d{4}\)\s*$/, ''), q.variant) || q.vehicleLabel || 'รถยนต์'
  const paid = accessories.filter(a => a && !a.free && Number(a.price) > 0)
  const free = accessories.filter(a => a && a.free)
  const lines = [
    `${first ? `เรียนคุณ${first}` : 'เรียนลูกค้า'} ใบเสนอราคา ${car}${q.color ? ` สี${q.color}` : ''}`,
    ...(Number(q.basePrice) > 0 ? [`• ราคารถ ${baht(q.basePrice)}`] : []),
  ]
  if (q.regFee) lines.push(`• ค่าจดทะเบียน ${baht(q.regFee)}`)
  paid.forEach(a => lines.push(`• ${a.name} ${baht(a.price)}`))
  if (q.discount) lines.push(`• ส่วนลด -${baht(q.discount)}`)
  if (q.tradeIn) lines.push(`• รถเทิร์น -${baht(q.tradeIn)}`)
  // (v1.0.2387) ราคาสุทธิไม่ตรงกับรายการ (ลดผ่าน LINE/LAMI โดยไม่แยกช่องส่วนลด) → บอกส่วนต่าง ลูกค้าจะได้ไม่งงว่าหายไปไหน
  if (Number(q.basePrice) > 0 && Number(q.finalPrice) > 0) {
    const gap = Math.round(Number(q.basePrice) + (Number(q.regFee) || 0) + paid.reduce((t, a) => t + (Number(a.price) || 0), 0) - (Number(q.discount) || 0) - (Number(q.tradeIn) || 0) - Number(q.finalPrice))
    if (gap >= 1) lines.push(`• ส่วนลดเพิ่มเติม -${baht(gap)}`)
    else if (gap <= -1) lines.push(`• ค่าใช้จ่ายอื่น ${baht(-gap)}`)
  }
  lines.push(`รวมสุทธิ ${baht(q.finalPrice)}`)
  if (free.length) lines.push(`🎁 แถม: ${free.map(a => a.name).join(', ')}`)
  if (q.monthlyPayment > 0 && q.term) {
    lines.push(`💳 ${Number(q.downPayment) > 0 ? `ดาวน์ ${baht(q.downPayment)}` : 'ไม่ใช้เงินดาวน์'} · ผ่อน ${baht(q.monthlyPayment)}/เดือน × ${q.term} งวด${q.rate != null ? ` (ดอกเบี้ย ${q.rate}% ต่อปี${q.financeCo ? ` ${q.financeCo}` : ''})` : ''}`)
  }
  const cash = q.payType === 'cash'
  if (cash) lines.push('💵 ชำระเงินสด')
  { const vt = quoteValidThru(q); if (vt.date) lines.push(`ราคานี้ใช้ได้ถึง ${formatDate(vt.date)}${vt.promo ? ' (ตามแคมเปญ — จองก่อนวันนี้ได้ราคาโปร)' : ''}`) }
  lines.push((cash ? '' : 'ค่างวดเป็นการประมาณ ขึ้นกับการอนุมัติของไฟแนนซ์ · ') + 'สนใจจองหรือนัดดูรถ ทักกลับได้เลยค่ะ/ครับ')
  return lines.join('\n')
}
