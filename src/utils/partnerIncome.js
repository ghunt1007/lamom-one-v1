// (v1.0.3370) เงินที่ไฟแนนซ์ บริษัทประกัน และค่ายจ่ายให้ร้านแล้ว · เดิมกดรับเงินแล้วไม่เข้ากระแสเงินสดและกำไรขาดทุน กำไรจึงต่ำกว่าจริง
// นับวันที่เงินเข้า รวมเป็นก้อนตามบริษัทและวันที่ จะได้ตรงกับยอดที่เห็นในบัญชีธนาคาร · ไฟล์ล้วน
const n = v => Number(v) || 0
const r2 = v => Math.round(v * 100) / 100
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')

function group(items) {
  const by = {}
  for (const i of items) {
    if (!i.date || !(i.amt > 0)) continue
    const g = by[`${i.kind}|${i.who}|${i.date}`] ||= { id: `${i.kind}-${i.date}-${i.who}`, date: i.date, month: i.date.slice(0, 7), who: i.who, what: i.what, unit: i.unit, k: 0, amt: 0, tax: 0 }
    g.k++; g.amt += i.amt; g.tax += i.tax || 0
  }
  return Object.values(by).map(({ what, unit, k, ...g }) => ({ ...g, amt: r2(g.amt), tax: r2(g.tax), net: r2(g.amt - g.tax), desc: `${what} ${g.who} (${k} ${unit})` })).sort((a, b) => a.date.localeCompare(b.date))
}

/** ค่าคอมที่กดรับแล้ว · amt = ก่อนหักภาษี (รายได้) · net = เงินที่เข้าบัญชีจริง · bookings เป็นใบจองหรือแถวยอดขายก็ได้ */
export const commIncome = (bookings = [], policies = []) => group([
  ...(bookings || []).filter(b => b && !b.deleted).map(b => ({ kind: 'fin', who: String(b.financeCo || '').trim() || 'ไฟแนนซ์', what: 'ค่าคอมไฟแนนซ์', unit: 'คัน', date: day(b.commPaidDate), amt: n(b.commPaidAmount), tax: n(b.commWht) })),
  ...(policies || []).filter(p => p && !p.deleted).map(p => ({ kind: 'ins', who: String(p.insurer || p.company || '').trim() || 'บริษัทประกัน', what: 'ค่าคอมประกัน', unit: 'กรมธรรม์', date: day(p.commPaidDate), amt: n(p.commPaidAmount), tax: n(p.commWht) })),
])

/** เงินจากค่ายที่เข้าแล้ว: เคลมรับประกัน และเงินคืนแคมเปญ · ใช้ในกระแสเงินสดเท่านั้น
 *  ไม่เข้ากำไร เพราะร้านอาจใส่ต้นทุนรถที่หักเงินแคมเปญไว้แล้ว และรายได้งานซ่อมยังไม่รวมในกำไรสุทธิ */
export const brandCash = (warranty = [], programs = []) => group([
  ...(warranty || []).filter(c => c && !c.deleted && c.status === 'reimbursed').map(c => ({ kind: 'war', who: 'ค่าย', what: 'เงินเคลมรับประกันจาก', unit: 'เรื่อง', date: day(c.reimbursedAt), amt: n(c.reimbursedAmount) })),
  ...(programs || []).filter(p => p && !p.deleted && n(p.claimPer) > 0).flatMap(p => Object.values(p.claimed || {}).map(d => ({ kind: 'pro', who: p.name || p.title || 'แคมเปญ', what: 'เงินคืนแคมเปญ', unit: 'คัน', date: day(d), amt: n(p.claimPer) }))),
])

/** รายการที่คนกรอกเองไว้แล้วซ้ำกับก้อนค่าคอมนี้: พูดถึงค่าคอม ยอดเท่ากัน ห่างไม่เกิน 7 วัน */
export const sameAsComm = (m, comms = []) => /คอม/.test(m.desc || '') && comms.some(c => (c.amt === n(m.amt) || c.net === n(m.amt)) && Math.abs(Date.parse(c.date) - Date.parse(m.date)) <= 7 * 864e5)
