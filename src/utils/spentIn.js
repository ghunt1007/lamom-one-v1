const day = v => String(v || '').slice(0, 10)
/** ยอดใช้ที่ตกในช่วงที่ดู: เฉลี่ยตามจำนวนวันที่แคมเปญวิ่ง (จบแล้วหรือถึงวันนี้) · ไม่ใส่วันจบ = นับทั้งยอดในวันเริ่ม */
export function spentIn(c, { from = '', to = '' } = {}, today = '') {
  const s = Number(c.spent) || 0, a = day(c.startDate)
  if (!s || !a || (!from && !to)) return s
  const n = (x, y) => Math.round((Date.parse(y) - Date.parse(x)) / 864e5) + 1
  let b = day(c.endDate) || a
  if (today && b > today) b = today
  if (b < a) b = a
  const lo = from && from > a ? from : a, hi = to && to < b ? to : b
  return hi < lo ? 0 : Math.round(s * n(lo, hi) / n(a, b))
}
