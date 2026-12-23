// (v1.0.2051) เจ้าของย้ายลูกค้าให้เซลส์คนอื่นจาก LINE:
// "โอนวิภาให้บี" / "ย้ายลูกค้าวิภาไปให้บี" / "เปลี่ยนเซลส์วิภาเป็นบี" / "ให้บีดูแลวิภา"
const BAD_Q = /^(?:เงิน|จอง|มัดจำ|รถ|ใบ|งาน|เคส|นัด|ลีดทั้งหมด|ทั้งหมด|ทุกคน|ลูกค้าทั้งหมด|สาย|เบอร์|ไฟแนนซ์|ค่า|ยอด)/
export function parseReassign(t = '') {
  const s = String(t).trim().replace(/\s*(?:ครับ|ค่ะ|คะ|(?<!มา|ถา|[ชธฒต])นะ|ด้วย)+$/, '')
  if (!s || s.length > 80 || /ไหม|มั้ย|ใคร|กี่|บ้าง|[?？]/.test(s)) return null
  let m = s.match(/^(?:โอน|ย้าย)(?:ลูกค้า|ลีด)?\s*(?:คุณ\s*)?(\S.{0,29}?)\s*(?:ไป)?\s*(?:ให้|เป็นของ|ไปที่|ไปหา)\s*(?:เซลส์|คุณ)?\s*([^\s\d]{1,20})$/)
  if (!m) m = s.match(/^เปลี่ยน(?:เซลส์|เซล|คนดูแล|ผู้ดูแล)(?:ของ)?(?:ลูกค้า)?\s*(?:คุณ\s*)?(\S.{0,29}?)\s*(?:เป็น|ให้)\s*(?:เซลส์|คุณ)?\s*([^\s\d]{1,20})$/)
  if (m) { const q = m[1].trim(); return q.length >= 2 && !BAD_Q.test(q) ? { q, to: m[2] } : null }
  const g = s.match(/^ให้(?:เซลส์)?\s*([^\s\d]{1,20}?)\s*(?:เป็นคน)?ดูแล(?:ลูกค้า)?\s*(?:คุณ\s*)?(\S.{1,29})$/)
  if (g && !BAD_Q.test(g[2].trim()) && !/^(?:ลูกค้า|ลีด|ทุก|ทีม)/.test(g[1])) return { q: g[2].trim(), to: g[1] }
  return null
}
// ชื่อเซลส์ที่รู้จัก (ผู้ดูแลลูกค้าเดิม + ลงทะเบียน LINE) — ตรงทั้งคำก่อน แล้วค่อยขึ้นต้น
export function pickSeller(names, to, norm) {
  const want = norm(to)
  const uniq = [...new Map((names || []).filter(Boolean).map(n => [norm(n), String(n).trim()])).entries()].filter(([k]) => k)
  const exact = uniq.filter(([k]) => k === want)
  if (exact.length === 1) return exact[0][1]
  const pre = uniq.filter(([k]) => k.startsWith(want) || want.startsWith(k))
  return pre.length === 1 ? pre[0][1] : ''
}
