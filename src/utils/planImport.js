// (v1.0.3313) ถ่ายรูปหรือวางตารางเช็กระยะจากคู่มือ → AI แยกเป็นระยะและรายการให้คนตรวจก่อนบันทึก
import { planItems, stepLabel } from './servicePlan.js'
const num = v => { const x = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(x) && x > 0 ? x : 0 }
const key = s => String(s || '').toLowerCase().replace(/\s+/g, '')

export const planPrompt = (car = '') => `อ่านตารางเช็กระยะ/บำรุงรักษารถยนต์${car ? ' รุ่น ' + car : ''} จากเอกสารนี้ แล้วตอบเป็น JSON เท่านั้น:
{"steps":[{"km":10000,"months":6,"items":[{"name":"เปลี่ยนน้ำมันเครื่อง","part":0,"labor":0}]}]}
กติกา:
- หนึ่งแถวต่อหนึ่งระยะ เรียงจากน้อยไปมาก · km เป็นกิโลเมตร (ถ้าตารางเขียน "x1,000 กม." ให้คูณให้แล้ว) · months เป็นเดือนนับจากออกรถ (ปี × 12)
- items ใส่ทุกรายการที่ต้องทำในระยะนั้น ขึ้นต้นด้วย "ตรวจ" หรือ "เปลี่ยน" ตามสัญลักษณ์ในตาราง
- part = ราคาอะไหล่ labor = ค่าแรง เป็นบาท เฉพาะที่เอกสารเขียนไว้ ไม่มีให้ใส่ 0
- ห้ามเดาหรือเติมจากความรู้ทั่วไป อ่านไม่ออกให้ข้าม ถ้าไม่ใช่ตารางเช็กระยะตอบ {"steps":[]}`

/** ข้อความจาก AI → [{ intervalKm, intervalMonths, items }] · ระยะซ้ำรวมกัน แถวที่ไม่มีระยะหรือไม่มีรายการทิ้ง */
export function parsePlan(raw) {
  let j
  try { j = typeof raw === 'string' ? JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) : raw } catch { return [] }
  const by = new Map()
  for (const s of Array.isArray(j?.steps) ? j.steps : []) {
    const km = Math.round(num(s?.km)), mo = Math.round(num(s?.months))
    if ((!km && !mo) || km > 1000000 || mo > 600) continue
    const k = km ? 'k' + km : 'm' + mo, cur = by.get(k) || { intervalKm: km, intervalMonths: mo, items: [] }
    if (!cur.intervalMonths) cur.intervalMonths = mo
    for (const it of Array.isArray(s.items) ? s.items : []) {
      const name = String(typeof it === 'string' ? it : it?.name || '').trim().slice(0, 120)
      if (name && !cur.items.some(x => key(x.name) === key(name))) cur.items.push({ name, partPrice: num(it?.part), laborPrice: num(it?.labor) })
    }
    by.set(k, cur)
  }
  return [...by.values()].filter(s => s.items.length).sort((a, b) => a.intervalKm - b.intervalKm || a.intervalMonths - b.intervalMonths)
}

/** เทียบกับที่ร้านมีอยู่ (รุ่นเดียวกัน ระยะเดียวกัน) · ราคาที่ร้านกรอกไว้ไม่หาย และรายการเดิมที่เอกสารไม่มียังอยู่ */
export function mergePlan(steps = [], own = []) {
  return steps.map(s => {
    const old = own.find(o => s.intervalKm ? Number(o.intervalKm) === s.intervalKm : !Number(o.intervalKm) && Number(o.intervalMonths) === s.intervalMonths)
    if (!old) return { ...s, label: stepLabel(s), added: s.items.length }
    const had = planItems(old), find = n => had.find(x => key(x.name) === key(n))
    const items = [...had.map(h => { const x = s.items.find(i => key(i.name) === key(h.name)); return { name: h.name, partPrice: h.partPrice || x?.partPrice || 0, laborPrice: h.laborPrice || x?.laborPrice || 0 } }), ...s.items.filter(i => !find(i.name))]
    return { ...s, intervalMonths: Number(old.intervalMonths) || s.intervalMonths, items, id: old.id, label: stepLabel(s), added: items.length - had.length }
  })
}
