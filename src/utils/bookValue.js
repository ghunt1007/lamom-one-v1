const DAY = 864e5, ymd = v => String(v || '').slice(0, 10)

/** มูลค่าคงเหลือหลังหักค่าเสื่อม: sl = เท่ากันทุกปี · db = ตัด 2/อายุ ของมูลค่าที่เหลือทุกปี ปีสุดท้ายตัดส่วนที่เหลือ
 *  (v1.0.3350) เหลือ 1 บาทไว้จนกว่าจะขายหรือเลิกใช้ เพราะกฎหมายไม่ให้หักจนหมดมูลค่าต้นทุน · ขายแล้วหยุดคิดวันนั้น */
export function bookValue(a, today) {
  const cost = Number(a?.cost) || 0, life = Number(a?.usefulLife) || 0, from = Date.parse(ymd(a?.purchaseDate)), out = ymd(a?.disposeDate)
  if (!cost || !life || Number.isNaN(from)) return cost
  const years = Math.max(0, (Date.parse(out && out < today ? out : today) - from) / (365.25 * DAY)), last = Math.max(0, life - 1), db = y => cost * Math.pow(1 - Math.min(2 / life, 1), y)
  const v = a.depMethod === 'db' ? (years <= last ? db(years) : db(last) * Math.max(0, life - years) / (life - last)) : cost - Math.min(cost / life * years, cost)
  return Math.round(Math.max(v, Math.min(1, cost)))
}

/** (v1.0.3333) ค่าเสื่อมของเดือน ym ทีละชิ้น = มูลค่าต้นเดือน ลบ มูลค่าสิ้นเดือน (คิดตามวัน) · ชิ้นที่ยังไม่ใส่อายุใช้งานไม่นับ */
export function depreciationOf(assets = [], ym) {
  const next = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 1)).toISOString().slice(0, 10)
  return assets.filter(a => a && !a.deleted && Number(a.usefulLife) > 0)
    .map(a => { const from = ymd(a.purchaseDate), left = bookValue(a, next); return { a, amt: from && from < next ? bookValue(a, from > ym + '-01' ? from : ym + '-01') - left : 0, left } })
    .filter(x => x.amt > 0)
}

/** (v1.0.3396) ชิ้นที่เคยลงเป็นค่าใช้จ่ายเต็มจำนวนไปแล้ว ไม่คิดค่าเสื่อมเข้ากำไรซ้ำ */
export const inProfit = a => !!a && !a.deleted && a.expensed !== 'yes'
export const ASSET_LABEL = '🏢 ค่าเสื่อมสินทรัพย์'
/** ค่าเสื่อมรายเดือนย้อนหลังไม่เกิน 5 ปี ถึงเดือนนี้ รูปแบบเดียวกับ opexEntries */
export function assetCosts(assets = [], today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)) {
  const list = (assets || []).filter(inProfit), first = list.map(a => ymd(a.purchaseDate).slice(0, 7)).filter(Boolean).sort()[0], out = []
  for (let i = 0, y = +today.slice(0, 4), m = +today.slice(5, 7); first && i < 60; i++, m--) {
    if (!m) { m = 12; y-- }
    const ym = `${y}-${String(m).padStart(2, '0')}`
    if (ym < first) break
    const amt = depreciationOf(list, ym).reduce((a, x) => a + x.amt, 0)
    if (amt) out.push({ month: ym, date: ym === today.slice(0, 7) ? today : new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), cat: 'dep', label: ASSET_LABEL, amt, who: '' })
  }
  return out
}

/** พ.ร.ฎ. ฉบับที่ 145: อาคารไม่เกิน 5% ต่อปี คอมพิวเตอร์ 3 ปี อย่างอื่นไม่เกิน 20% · รถยนต์นั่งไม่เกิน 10 ที่นั่ง คิดจากทุนไม่เกิน 1 ล้านบาท */
export const CAR_TAX_CAP = 1e6
export const minLife = a => a?.cat === 'building' ? 20 : a?.cat === 'it' ? 3 : 5
/** ส่วนของค่าเสื่อมที่หักภาษีไม่ได้เพราะทุนรถเกินเพดาน */
export const overCap = (a, amt) => { const c = Number(a?.cost) || 0; return a?.cat === 'car' && c > CAR_TAX_CAP ? Math.round(amt * (1 - CAR_TAX_CAP / c) * 100) / 100 : 0 }
export const taxNote = a => [
  a?.cat === 'car' && Number(a.cost) > CAR_TAX_CAP && 'หักภาษีได้จากทุนไม่เกิน 1 ล้านบาท',
  a?.cat === 'vehicle' && Number(a.cost) > CAR_TAX_CAP && 'ถ้าเป็นรถยนต์นั่งไม่เกิน 10 ที่นั่ง ให้เปลี่ยนประเภท เพราะหักภาษีได้จากทุนไม่เกิน 1 ล้านบาท',
  a?.cat === 'car' && a.depMethod === 'db' && 'รถยนต์นั่งใช้วิธีปีแรกมากกว่าทางภาษีไม่ได้',
  Number(a?.usefulLife) > 0 && Number(a.usefulLife) < minLife(a) && `อายุสั้นกว่าที่หักภาษีได้ (อย่างน้อย ${minLife(a)} ปี)`,
].filter(Boolean).join(' · ')

export const isGone = a => !!ymd(a?.disposeDate)
/** กำไร (ขาดทุนติดลบ) จากการขายหรือเลิกใช้ = เงินที่ได้ ลบ มูลค่าคงเหลือวันนั้น */
export const disposeGain = a => (Number(a?.disposePrice) || 0) - bookValue(a, ymd(a?.disposeDate))

/** ขายหรือเลิกใช้แล้ว: ส่วนต่างจากมูลค่าคงเหลือเข้ากำไรเดือนนั้น (ชิ้นที่ลงค่าใช้จ่ายเต็มไปแล้ว นับทั้งราคาขาย) */
export const assetGains = (assets = []) => (assets || []).filter(a => a && !a.deleted && isGone(a)).map(a => ({ id: a.id, date: ymd(a.disposeDate), month: ymd(a.disposeDate).slice(0, 7), amt: inProfit(a) ? disposeGain(a) : Number(a.disposePrice) || 0, desc: `${a.disposeHow === 'sold' ? 'ขาย' : 'เลิกใช้'}สินทรัพย์ ${a.name || ''}`.trim(), kind: 'asset' })).filter(e => e.amt)
