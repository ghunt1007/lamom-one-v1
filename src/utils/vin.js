// (v1.0.2922) เลขตัวถัง 17 หลัก: ไม่มีตัว I O Q (มาตรฐาน ISO 3779) — AI อ่าน 1/0 เป็น I/O/Q บ่อย แก้ให้ก่อนเทียบ · ฟังก์ชันล้วน
export function vinK(v) {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length === 17 ? s.replace(/I/g, '1').replace(/[OQ]/g, '0') : s
}

const W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]
const val = c => /\d/.test(c) ? +c : { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }[c]
/** หลักที่ 9 ตรงกับสูตรตรวจสอบไหม */
export function vinCheck(v) {
  const s = vinK(v)
  if (s.length !== 17) return false
  const r = [...s].reduce((t, c, i) => t + val(c) * W[i], 0) % 11
  return s[8] === (r === 10 ? 'X' : String(r))
}

/**
 * น่าจะอ่านเพี้ยน: รถโรงงานเดียวกัน (3 ตัวแรก) ในร้านอย่างน้อย 5 คันผ่านสูตรเกือบทั้งหมด แต่เลขนี้ไม่ผ่าน
 * (บางโรงงานไม่ใช้หลักตรวจสอบ จึงดูจากรถจริงในร้านก่อน ไม่เตือนมั่ว)
 */
export function vinOdd(v, known = []) {
  const s = vinK(v)
  if (s.length !== 17 || vinCheck(s)) return false
  const sib = [...new Set(known.map(vinK))].filter(x => x.length === 17 && x !== s && x.slice(0, 3) === s.slice(0, 3))
  return sib.length >= 5 && sib.filter(vinCheck).length / sib.length >= 0.9
}

/** เลข 17 หลักสองเลขที่ต่างกันตัวเดียว = น่าจะคันเดียวกัน อ่านเพี้ยน */
export function vinNear(a, b) {
  a = vinK(a); b = vinK(b)
  return a.length === 17 && b.length === 17 && a !== b && [...a].filter((c, i) => c !== b[i]).length === 1
}
export const VIN_ODD_TEXT = 'เลขถังอาจอ่านเพี้ยน เทียบกับเอกสารก่อนใส่เอง'
