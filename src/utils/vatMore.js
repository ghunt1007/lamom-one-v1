// (v1.0.3375) ภาษีขายของรายได้ที่ไม่ใช่รถใหม่: งานซ่อม ของแต่ง รถมือสอง ค่าคอม
// เดิมรายงานภาษีไม่นับเลย เพราะไม่รู้ว่าราคาในระบบรวมภาษีแล้วหรือยัง · ให้ร้านบอกครั้งเดียวต่อประเภท แล้วนับให้ทุกเดือน · ไฟล์ล้วน
import { extractVat } from './taxFigures.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { jobTotal } from './partsFlow.js'
import { commIncome } from './partnerIncome.js'
import { ymdBangkok } from './format.js'

const n = v => Number(v) || 0
const r2 = v => Math.round(v * 100) / 100
export const VAT_KINDS = { service: ['งานซ่อม', 'ลูกค้างานซ่อม'], shop: ['ของแต่งที่ขายแยก', 'ลูกค้าของแต่ง'], used: ['รถมือสอง', 'ผู้ซื้อรถมือสอง'], comm: ['ค่าคอมไฟแนนซ์และประกัน', 'คู่ค้า'] }
export const VAT_MODES = { in: 'ราคารวมภาษีแล้ว', out: 'ยังไม่รวมภาษี บวกเพิ่ม 7%', no: 'ไม่ต้องคิดภาษีขาย' }

/** รายได้ทุกแถว ยังไม่คิดภาษี → [{ kind, id, date, who, sum }] */
export function moreIncome({ jobs = [], shop = [], used = [], sales = [], policies = [] } = {}) {
  const out = [], add = (kind, id, date, who, sum) => { if (date && n(sum) > 0) out.push({ kind, id, date, who: String(who || '').trim() || VAT_KINDS[kind][1], sum: n(sum) }) }
  for (const j of jobs || []) if (isClosedJob(j)) add('service', j.jobNo || j.id, closedDay(j), j.customer || j.custName || j.customerName, jobTotal(j))
  for (const s of shop || []) if (s && !s.deleted && !s.cancelled) add('shop', 'AC-' + s.id, ymdBangkok(s.date || s.createdAt), s.customerName, s.total)
  for (const c of used || []) if (c && !c.deleted && c.status === 'sold') add('used', 'UC-' + c.id, ymdBangkok(c.soldDate), c.buyer || c.buyerName, c.sold)
  for (const c of commIncome(sales, policies)) add('comm', 'CM-' + c.id, c.date, c.who, c.amt)
  return out
}
/** แถวภาษีขาย เฉพาะประเภทที่ร้านบอกแล้ว รูปเดียวกับ vatRows().out */
export const moreVat = (income, cfg = {}) => (income || []).filter(i => ['in', 'out'].includes(cfg?.[i.kind])).map(i => {
  const v = cfg[i.kind] === 'in' ? extractVat(i.sum) : { amount: i.sum, vat: r2(i.sum * 0.07) }
  return { id: i.id, date: i.date, who: i.who, ...v, category: VAT_KINDS[i.kind][0] }
})
/** ยอดของเดือนแยกตามประเภท → [{ kind, label, sum, mode }] เฉพาะที่มีเงิน */
export const moreOf = (income, cfg = {}, ym) => Object.entries(VAT_KINDS).map(([kind, [label]]) => ({ kind, label, mode: cfg?.[kind] || '', sum: r2((income || []).filter(i => i.kind === kind && i.date.startsWith(ym)).reduce((a, i) => a + i.sum, 0)) })).filter(x => x.sum > 0)
