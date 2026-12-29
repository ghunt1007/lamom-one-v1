// แปลงใบจองเป็นแถวยอดขาย — แหล่งกลางของหน้าการเงิน/แดชบอร์ด (ย้ายมาจาก core/db.js v1.0.1664)
import { toDateStr } from './format.js'
import { stripTitle } from '../../workers/greetName.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { withCostRatio } from './saleCost.js'

const vinKey = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const needsCost = b => !!b && !b.deleted && !(Number(b.cost) > 0) && Number(b.price) > 0 && vinKey(b.vin).length >= 11
/** (v1.0.2936) ใบจองที่ยังไม่กรอกต้นทุน แต่รถในสต็อก (เลขถังเดียวกัน) มีต้นทุนจริงแล้ว → ใช้ตัวนั้น แทนการประมาณ */
export function withStockCost(bookings = [], vehicles = []) {
  const cost = new Map((vehicles || []).filter(v => v && !v.deleted && Number(v.cost) > 0 && vinKey(v.vin).length >= 11).map(v => [vinKey(v.vin), Number(v.cost)]))
  return cost.size ? (bookings || []).map(b => needsCost(b) && cost.has(vinKey(b.vin)) ? { ...b, cost: cost.get(vinKey(b.vin)) } : b) : bookings
}

export function salesRowsFromBookings(bookings = []) {
  return withCostRatio((bookings || [])
    // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — ถ้าไม่กรองออกตรงนี้ ใบจองที่ "ลบ" ไปแล้วจะยัง
    // ปนอยู่ใน Dashboard/คอมมิชชั่น/รายงานการเงินทุกหน้าที่เรียกใช้ฟังก์ชันกลางนี้
    // (v1.0.1159) ใช้นิยามกลางจาก bookingStatus.js — เดิมกรองแค่ 'ถอนจอง' (หลุด 'ยกเลิก' ข้อมูลเก่า)
    .filter(b => !b.deleted && !isCancelled(b))
    .map(b => ({
      id: b.id, bookingNo: b.bookingNo,
      // b.createdAt คือ Firestore serverTimestamp() object เสมอ (ไม่ใช่ string) — .slice() ตรงๆ จะพัง
      // ถ้าเคสไหนไปถึง fallback สุดท้ายนี้จริง (ปกติไม่ถึงเพราะ bookingDate มีเสมอ) ต้อง .toDate() ก่อน
      date: b.actualDeliveryDate || b.cutDate || b.bookingDate || toDateStr(b.createdAt || 0),
      // บางหน้าเรียก s.bookingDate / s.deliveryDate / s.custPhone — เดิมไม่มีใน object นี้ ทำให้หน้าพวกนั้น
      // (สรุปผู้บริหาร, ภาษี, ลูกค้าเสี่ยงหาย, วันครบรอบ ฯลฯ) ได้ค่าว่างตลอด ใส่ให้ครบที่นี่ที่เดียว
      bookingDate: b.bookingDate || '',
      deliveryDate: b.actualDeliveryDate || (b.status === 'ส่งมอบแล้ว' ? (b.deliveryDate || '') : ''),
      customerId: b.customerId || '', custPhone: b.phone || '', custEmail: b.email || '',
      custName: b.custName, phone: b.phone || '', brand: b.brand, model: ((b.model || '') + ' ' + (b.variant || '')).trim(), plate: b.vin || '',
      salePrice: b.price || 0, cost: b.cost || 0, financeAmount: b.financeAmount || 0,
      finance: b.comFinance || 0, insurance: b.insuranceAmount || 0, accessory: b.accessoryAmount || 0, discount: 0,
      margin: b.margin || 0, marginLeft: b.marginLeft || 0, totalIncome: b.totalIncome || 0,
      com70: b.com70 || 0, comFinance: b.comFinance || 0, budgetUsed: b.budgetUsed || 0,
      bookingDeposit: b.bookingDeposit || 0, finPaidAmount: b.finPaidAmount || 0, finPaidDate: b.finPaidDate || '', finStatus: b.finStatus || '', // (v1.0.3371) ใช้บอกว่าเงินเข้าวันไหนจริง
      ...(b.commPaidDate ? { commPaidDate: b.commPaidDate, commPaidAmount: b.commPaidAmount || 0, commWht: b.commWht || 0, commWhtDoc: !!b.commWhtDoc } : {}), // (v1.0.3370) ค่าคอมไฟแนนซ์ที่ได้รับแล้ว
      ...(b.sale?.redPlateDeposit ? { redDep: Number(b.sale.redPlateDeposit) || 0, redDepBack: b.redDepositBackDate || '' } : {}), // (v1.0.3388) มัดจำป้ายแดง
      financeCo: b.financeCo || '', salesName: b.salesName || '', status: b.status || '',
      // (v1.0.945) ช่องทางที่ลูกค้ามา — เดิมไม่ได้ส่งต่อ หน้า ROI การตลาด / ภาพรวมการตลาด / ข้อมูลเชิงลึกลูกค้า
      // เลยเห็นทุกใบเป็น "อื่นๆ" หรือ "ยังไม่มีข้อมูลช่องทาง" ทั้งที่ฟอร์มจองมีช่องให้กรอก
      source: b.source || b.leadSource || b.channel || '',
      // (v1.0.1159) "ขายแล้ว" = ส่งมอบแล้ว หรือ ตัดตัวเลขรอส่งมอบ — นิยามเดียวกับรายงาน LINE 18:00 และหน้ารายได้/ค่าคอม
      // เดิมนับแค่ 'ส่งมอบแล้ว' ทำให้แดชบอร์ด/KPI/จอทีวี/คอมมิชชั่นกลาง นับคันที่ตัดตัวเลขแล้วน้อยกว่ารายงาน
      companyId: b.companyId || '',
      delivered: isDelivered(b),
      // (v1.0.3248) วันที่ "ขายได้" ของคันที่ส่งมอบ/ตัดตัวเลขแล้ว = วันตัดตัวเลขก่อน (นิยามเดียวกับแดชบอร์ด รายงาน LINE
      // และหน้ารายได้เซลส์ deliveredMonth) — date ด้านบนเอาวันรับรถจริงก่อน ใช้กับงานบัญชี/ภาษีได้ แต่ถ้าใช้นับยอดขาย/ค่าคอม
      // รถที่ตัดตัวเลขเดือนหนึ่งแล้วรับรถอีกเดือนจะไปโผล่คนละเดือนกับหน้าอื่น · คันที่ยังไม่ขาย = ''
      soldDate: isDelivered(b) ? String(b.cutDate || b.actualDeliveryDate || '').slice(0, 10) : '',
      createdAt: b.createdAt, createdByUid: b.createdByUid || '',
    })))
}

/** (v1.0.3257) เฉพาะคันที่ขายแล้ว (ส่งมอบ/ตัดตัวเลข) โดย date = วันที่ขายได้ — ใช้กับทุกหน้าที่เขียนว่า "ยอดขาย/รายได้"
 *  แถวจาก salesRowsFromBookings มีใบจองที่ยังไม่ส่งมอบปนอยู่ (หน้ามาร์จิ้น/กรวยการขายต้องใช้) นับตรงๆ แล้วยอดขายจะเกินจริง */
export const soldRows = (rows = []) => sameBuyerName((rows || []).filter(r => r && r.delivered).map(r => ({ ...r, date: r.soldDate || r.date })))

/** (v1.0.3261) ลูกค้าคนเดียวซื้อหลายคันแต่พิมพ์ชื่อไม่เหมือนกัน ("คุณสมชาย ใจดี" / "สมชาย  ใจดี") → ใช้ชื่อของคันล่าสุด
 *  หน้า VIP/สะสมแต้ม/มูลค่าลูกค้า/ลูกค้าเสี่ยงหาย รวมยอดตามชื่อ เดิมจึงแตกเป็นคนละคน
 *  รวมเฉพาะเมื่อชื่อต้นตรงกัน และเบอร์เดียวกัน — เบอร์เดียวแต่คนละชื่อ เช่น สามีภรรยา ไม่รวม */
export function sameBuyerName(rows) {
  const clean = n => stripTitle(String(n || '').trim()).replace(/\s+/g, ' ').trim()
  const tel = r => { const t = String(r.phone || r.custPhone || '').replace(/\D/g, ''); return t.length >= 9 ? t.slice(-9) : '' }
  const best = {}
  for (const r of [...rows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))) {
    const n = clean(r.custName); if (!n) continue
    const t = tel(r)
    if (t) best[t + '|' + n.split(' ')[0]] ||= r.custName
  }
  return rows.map(r => {
    const n = clean(r.custName), t = tel(r), to = n && t && best[t + '|' + n.split(' ')[0]]
    return to && to !== r.custName ? { ...r, custName: to, custNameRaw: r.custName } : r
  })
}

// จำนวนรถที่เซลส์ส่งมอบในงวดประเมิน ("Q4/2026" หรือ "ประจำปี 2026") · ไม่ใช่เซลส์/ไม่มียอด = 0
export function soldInReviewPeriod(sold, name, period) {
  const q = /^Q([1-4])\/(\d{4})$/.exec(period || ''), y = /(\d{4})$/.exec(period || '')?.[1]
  if (!y || !name) return 0
  return sold.filter(s => s.salesName === name && String(s.date || '').startsWith(y) &&
    (!q || Math.ceil(Number(String(s.date).slice(5, 7)) / 3) === Number(q[1]))).length
}

/** สมุดบันทึกเดิม (แต้ม/ดูแล VIP) ที่จดไว้ใต้ชื่อแบบเก่าของลูกค้าคนเดียวกัน → ใช้ชื่อปัจจุบัน ไม่ให้ประวัติหาย */
export function renameBuyers(entries, rows) {
  const now = new Set((rows || []).map(r => r.custName)), to = new Map((rows || []).filter(r => r.custNameRaw && !now.has(r.custNameRaw)).map(r => [r.custNameRaw, r.custName]))
  return to.size ? (entries || []).map(e => to.has(e.custName) ? { ...e, custName: to.get(e.custName) } : e) : entries || []
}
