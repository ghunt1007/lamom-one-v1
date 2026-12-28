/**
 * (v1.0.3262) รวมกรมธรรม์ทุกแหล่งเป็นชุดเดียว — เดิม 3 หน้าเก็บคนละที่ (insurance_renewals / insurance_policies / policy_renewals)
 * กรมธรรม์ที่เพิ่มหน้า "ภาพรวมประกันภัย" จึงไม่เคยขึ้นเตือนต่ออายุ ไม่เข้าคิวโทร ไม่อยู่ในรายงานเช้า
 * ไม่ย้ายข้อมูล: อ่านรวม แล้วเขียนกลับที่เดิมของแต่ละรายการ (insuranceWrite) · แต่ละแถวมีชื่อช่องครบทั้งสองแบบ ใช้กับโค้ดเดิมได้ทุกหน้า
 */
export const INS_COLS = ['insurance_renewals', 'insurance_policies', 'policy_renewals']

const KEY_OF = { 'ชั้น 1': 'class1', 'ชั้น 2': 'class2', 'ชั้น 2+': 'class2plus', 'ชั้น 3': 'class3', 'ชั้น 3+': 'class3plus', 'พ.ร.บ.': 'compulsory' }
const TH_OF = Object.fromEntries(Object.entries(KEY_OF).map(([k, v]) => [v, k]))
const sq = x => String(x || '').replace(/[\s-]/g, '').toLowerCase()
const day = v => String(v || '').slice(0, 10)

export function unifyRow(p, col) {
  const typeKey = KEY_OF[p.type] || p.type || ''
  const name = p.customerName || p.custName || p.customer || '', plate = p.vehiclePlate || p.plate || ''
  const car = p.vehicleModel || [p.brand, p.model].filter(Boolean).join(' '), end = day(p.expiryDate || p.endDate)
  return {
    ...p, _col: col, type: typeKey, typeTh: TH_OF[typeKey] || p.type || '',
    customerName: name, custName: name, vehiclePlate: plate, plate, vehicleModel: car, model: p.model || car, expiryDate: end, endDate: end,
    coverAmount: Number(p.coverAmount || p.sum) || 0, salesperson: p.salesperson || p.salesName || '', salesName: p.salesName || p.salesperson || '',
  }
}

/** d = { insurance_renewals, insurance_policies, policy_renewals } → แถวรวม ไม่ซ้ำ
 *  เล่มเก่าของคันเดิมที่มีเล่มใหม่กว่าแล้ว = superseded (ต่อแล้ว ไม่ต้องตาม) · พ.ร.บ. แยกจากประกันภาคสมัครใจ */
export function unifyInsurance(d = {}, { withOld = false } = {}) {
  const rows = INS_COLS.flatMap(col => (d[col] || []).filter(p => p && !p.deleted).map(p => unifyRow(p, col)))
  const kind = p => p.type === 'compulsory' ? 'c' : 'v', live = p => p.status !== 'cancelled'
  const seen = new Set(), uniq = []
  for (const p of [...rows.filter(live), ...rows.filter(p => !live(p))]) {
    const k = [p.policyNo && 'n' + sq(p.policyNo) + p.expiryDate, p.plate && p.expiryDate && `p${sq(p.plate)}|${p.expiryDate}|${kind(p)}`].filter(Boolean)
    if (live(p) && k.some(x => seen.has(x))) continue
    if (live(p)) k.forEach(x => seen.add(x))
    uniq.push(p)
  }
  const newest = {}
  for (const p of uniq) if (live(p) && p.plate && p.expiryDate) { const k = sq(p.plate) + kind(p); if (!newest[k] || p.expiryDate > newest[k]) newest[k] = p.expiryDate }
  const out = uniq.map(p => live(p) && (p.renewedTo || (p.plate && p.expiryDate && p.expiryDate < newest[sq(p.plate) + kind(p)])) ? { ...p, superseded: true } : p)
  return withOld ? out : out.filter(p => !p.superseded)
}

/** patch ในชื่อช่องมาตรฐาน (customerName, vehiclePlate, vehicleModel, expiryDate, type เป็น class1…) → [collection, id, patch ในชื่อช่องของที่เก็บเดิม] */
const MAPS = {
  insurance_policies: { expiryDate: 'endDate', vehiclePlate: 'plate', customerName: 'custName', salesperson: 'salesName' },
  policy_renewals: { expiryDate: 'endDate', vehiclePlate: 'plate', customerName: 'customer', salesperson: 'salesName', coverAmount: 'sum', vehicleModel: 'model' },
}
export function insuranceWrite(row, patch) {
  const col = row._col || 'insurance_renewals', map = MAPS[col]
  const p = { ...patch }
  if (p.status && p.status !== 'cancelled') p.status = map ? 'active' : 'renewed' // ใกล้หมด/หมดแล้ว คิดจากวันหมดอายุตอนแสดงเสมอ
  if (!map) return [col, row.id, p]
  if (col === 'policy_renewals') { delete p.brand; delete p.model } else if ('model' in p) delete p.vehicleModel
  if (p.type) p.type = TH_OF[p.type] || p.type
  return [col, row.id, Object.fromEntries(Object.entries(p).map(([k, v]) => [map[k] || k, v]))]
}
