/** มูลค่าคงเหลือหลังหักค่าเสื่อม: sl = เท่ากันทุกปี · db = ตัด 2/อายุ ของมูลค่าที่เหลือทุกปี */
export function bookValue(a, today) {
  const cost = Number(a?.cost) || 0, life = Number(a?.usefulLife) || 0, from = Date.parse(String(a?.purchaseDate || '').slice(0, 10))
  if (!cost || !life || Number.isNaN(from)) return cost
  const years = Math.max(0, (Date.parse(today) - from) / (365.25 * 864e5))
  const v = a.depMethod === 'db' ? cost * Math.pow(1 - Math.min(2 / life, 1), Math.min(years, life)) : cost - Math.min(cost / life * years, cost)
  return Math.round(Math.max(v, 0))
}
