// (v1.0.3386) ปิดปี: งานที่ต้องทำก่อนหรือหลัง 31 ธ.ค. ระบบติ๊กให้จากข้อมูลจริง · แนวเดียวกับเช็กลิสต์สิ้นปีของโชว์รูมต่างประเทศ
// ชุดไหนอ่านไม่ได้ (null) = ไม่ขึ้นข้อนั้น ไม่เดาว่าทำแล้ว · ไฟล์ล้วน
import { lastCount, idleParts } from './partsPlan.js'
import { openDebts, debtRows } from './debtRows.js'
import { splitFloorPlanDocs } from './floorPlan.js'
import { staffGaps } from './staffGaps.js'
import { taxDocsWaiting } from './commOwed.js'

const n = v => Number(v) || 0
const day = v => String(v || '').slice(0, 10)
const baht = v => `฿${Math.round(v).toLocaleString('en-US')}`
export const OLD_DEBT = 180

export function yearEndChecks({ year, today, audits = null, parts = null, sales = null, debts = null, floor = null, bank = null, staff = null, policies = null } = {}) {
  const out = [], live = l => (l || []).filter(x => x && !x.deleted), from = `${year}-12-01`, end = `${year}-12-31`
  const add = (key, label, link, ok, detail) => out.push({ key, label, link, ok, detail })
  // นับช้าได้ถึงกลาง ม.ค. แล้วไล่กลับไปวันสิ้นปี
  const inWindow = d => day(d) >= from && day(d) <= `${year + 1}-01-15`
  if (audits) {
    const l = live(audits).filter(a => inWindow(a.date)), last = l.map(a => day(a.date)).sort().at(-1)
    add('cars', 'นับรถในสต็อกจริง', '/dms/stock-audit', !!last, last ? `นับแล้ว ${last.split('-').reverse().slice(0, 2).join('/')}` : 'ยังไม่มีผลนับช่วงสิ้นปี สำนักงานบัญชีต้องใช้')
  }
  if (parts) {
    const has = live(parts).filter(p => n(p.qty) > 0), done = has.filter(p => inWindow(lastCount(p))).length
    const idle = idleParts(has, today), tied = idle.reduce((a, p) => a + p.tied, 0)
    if (has.length) add('parts', 'นับอะไหล่ในคลัง', '/service/parts', done === has.length, `นับแล้ว ${done} จาก ${has.length} รายการ${idle.length ? ` · ไม่ขยับเกิน 6 เดือน ${idle.length} รายการ${tied ? ` เงินจม ${baht(tied)}` : ''} ถามสำนักงานบัญชีว่าลดมูลค่าได้ไหม` : ''}`)
  }
  if (sales) {
    const sold = live(sales).filter(s => s.delivered && day(s.date).startsWith(String(year))), miss = sold.filter(s => !(n(s.cost) > 0)).length
    if (sold.length) add('cost', 'ใส่ต้นทุนรถที่ขายทั้งปี', '/finance/margin', !miss, miss ? `ยังขาด ${miss} จาก ${sold.length} คัน กำไรทั้งปียังไม่จริง` : `ครบ ${sold.length} คัน`)
  }
  if (debts) {
    const old = openDebts(debtRows(debts, today)).filter(d => d.days > OLD_DEBT), sum = old.reduce((a, d) => a + n(d.amount), 0)
    add('debts', 'หนี้เก่าเกิน 6 เดือน', '/finance/debt', !old.length, old.length ? `${old.length} ราย ${baht(sum)} ตัดสินใจก่อนสิ้นปีว่าจะตามต่อหรือตัดหนี้สูญ` : 'ไม่มี')
    // (v1.0.3404) ผู้สอบบัญชีขอหนังสือยืนยันยอด
    const open = openDebts(debtRows(debts, today)), sent = open.filter(d => day(d.confirmPrinted) >= `${year}-12-25`).length
    if (open.length) add('confirm', 'พิมพ์หนังสือยืนยันยอดลูกหนี้', '/finance/debt', sent === open.length, sent === open.length ? 'พิมพ์แล้ว' : 'ผู้สอบบัญชีใช้ยืนยันยอด ณ 31 ธ.ค. ให้ลูกค้าเซ็นตอบกลับ')
  }
  if (floor) {
    const { cfg, units } = splitFloorPlanDocs(floor)
    if (units.some(u => u.status === 'active')) { const ok = day(cfg?.bankDate) >= end; add('floor', 'เทียบยอดสินเชื่อสต็อกกับแบงก์ ณ 31 ธ.ค.', '/dms/floorplan', ok, ok ? 'เทียบแล้ว' : 'ขอยอดเงินต้นคงเหลือ ณ 31 ธ.ค. จากแบงก์ แล้วใส่ในระบบ') }
  }
  if (bank) {
    const l = live(bank).map(t => day(t.date)).filter(d => d.startsWith(String(year))).sort().at(-1)
    if (l || today > end) { const ok = !!l && l >= `${year}-12-30`; add('bank', 'นำเข้ารายการธนาคารถึงสิ้นปี', '/finance/bank-recon', ok, l ? `มีถึง ${l.split('-').reverse().slice(0, 2).join('/')}` : 'ยังไม่มีรายการของปีนี้') }
  }
  // (v1.0.3392) ภาษีที่ไฟแนนซ์และบริษัทประกันหักร้านไว้ทั้งปี ใช้ลดภาษีสิ้นปีได้เฉพาะยอดที่มีใบ 50 ทวิ
  if (sales && policies) {
    const mine = l => live(l).filter(r => n(r.commWht) > 0 && day(r.commPaidDate).startsWith(String(year)))
    const all = [...mine(sales), ...mine(policies)].reduce((a, r) => a + n(r.commWht), 0)
    const wait = taxDocsWaiting({ bookings: mine(sales), policies: mine(policies) })
    if (all) add('credit', 'ใบ 50 ทวิ ที่ร้านถูกหักภาษีไว้', '/finance', !wait.length, `ถูกหักทั้งปี ${baht(all)}${wait.length ? ` ยังไม่ได้ใบ ${wait.length} ใบ ${baht(wait.reduce((a, w) => a + w.tax, 0))}` : ' ได้ใบครบ'}`)
  }
  if (staff) {
    const g = staffGaps(staff, true).counts['เลขบัตร'] || 0
    add('ids', 'เลขบัตรพนักงานครบ สำหรับ ภ.ง.ด.1ก และใบ 50 ทวิ', '/hr/staff', !g, g ? `ขาด ${g} คน ใบ 50 ทวิ ต้องแจกภายใน 15 ก.พ.` : 'ครบ')
  }
  return out
}
