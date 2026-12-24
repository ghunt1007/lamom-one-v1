// (v1.0.2971) แคปแชต/เสียงคุยกับลูกค้า → ข้อกังวลแต่ละข้อ ทำอะไรต่อได้ทันที (ตัวเลขมาจากสเปคจริงของรุ่นที่ลูกค้าสนใจเท่านั้น)
import { storyTip } from './storyTips.js'
import { worryLines } from './modelQuestions.js'

const CAR = /แบต|ชาร์จ|คอนโด|หอพัก|อพาร์|ไกล|ไม่ถึง|กิโล|กม|ค่าไฟ|น้ำมัน/

/** chat = ผลอ่านแชต · name = ชื่อลูกค้าในแฟ้ม (ไม่มี = '') → รายการบรรทัดแนะนำ ไม่เกิน max เรื่อง */
export function chatWorryLines(chat, { name = '', model = '', vehicles = [], max = 3 } = {}) {
  if (!chat) return []
  const first = String(name || '').trim().split(/\s+/)[0] || 'ลูกค้า', car = chat.model || model || '', out = []
  for (const x of [...(chat.objections || []), ...(chat.questions || [])]) {
    if (out.length >= max) break
    const text = String(x || ''), tip = (CAR.test(text) && car ? worryLines(text, car, vehicles).split('\n').slice(1).join('\n') : '') || storyTip(text, { first, model: car })
    // ยังไม่มีชื่อในแฟ้ม → ไม่แนะนำคำสั่งที่ต้องมีชื่อลูกค้า
    if (tip && !out.includes(tip) && !(first === 'ลูกค้า' && /ลูกค้า(?:ขอ|มี|ที่อยู่|ดาวน์|เปลี่ยน)|(?:นัด|เอกสารไฟแนนซ์|ออกใบเสนอ|แจ้ง\S+|ยื่นไฟแนนซ์|หารถให้)\s*ลูกค้า/.test(tip))) out.push(tip)
  }
  return out
}
