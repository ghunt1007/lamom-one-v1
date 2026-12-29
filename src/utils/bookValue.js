/** มูลค่าคงเหลือหลังหักค่าเสื่อม: sl = เท่ากันทุกปี · db = ตัด 2/อายุ ของมูลค่าที่เหลือทุกปี */
export function bookValue(a, today) {
  const cost = Number(a?.cost) || 0, life = Number(a?.usefulLife) || 0, from = Date.parse(String(a?.purchaseDate || '').slice(0, 10))
  if (!cost || !life || Number.isNaN(from)) return cost
  const years = Math.max(0, (Date.parse(today) - from) / (365.25 * 864e5))
  const v = a.depMethod === 'db' ? cost * Math.pow(1 - Math.min(2 / life, 1), Math.min(years, life)) : cost - Math.min(cost / life * years, cost)
  return Math.round(Math.max(v, 0))
}

/** (v1.0.3333) ค่าเสื่อมของเดือน ym ทีละชิ้น = มูลค่าต้นเดือน ลบ มูลค่าสิ้นเดือน (คิดตามวัน) · ชิ้นที่หมดอายุแล้วไม่ขึ้น */
export function depreciationOf(assets = [], ym) {
  const next = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 1)).toISOString().slice(0, 10)
  return assets.filter(a => a && !a.deleted && Number(a.usefulLife) > 0)
    .map(a => { const from = String(a.purchaseDate || '').slice(0, 10), left = bookValue(a, next); return { a, amt: from && from < next ? bookValue(a, from > ym + '-01' ? from : ym + '-01') - left : 0, left } })
    .filter(x => x.amt > 0)
}
