// (v1.0.2890) อ่านไฟล์ข้อความ/CSV ให้ภาษาไทยไม่เพี้ยน — Excel ไทยบันทึก "CSV" เป็น Windows-874 และ "Unicode Text" เป็น UTF-16
const TIS = b => (b >= 0xa1 && b <= 0xda) || (b >= 0xdf && b <= 0xfb) ? String.fromCharCode(b + 0xd60) : b === 0x85 ? '…' : b === 0x93 || b === 0x94 ? '"' : b === 0x91 || b === 0x92 ? "'" : b === 0x96 || b === 0x97 ? '-' : b === 0xa0 ? ' ' : b < 0x80 ? String.fromCharCode(b) : ''

function utf16(u8, big) {
  if (big) { const x = new Uint8Array(u8.length - u8.length % 2); for (let i = 0; i < x.length; i += 2) { x[i] = u8[i + 1]; x[i + 1] = u8[i] } u8 = x }
  return new TextDecoder('utf-16le').decode(u8).replace(/^\uFEFF/, '')
}

/** ไบต์ → ข้อความ: BOM ก่อน → UTF-16 ไม่มี BOM → UTF-8 → Windows-874/TIS-620 */
export function decodeText(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (u8[0] === 0xff && u8[1] === 0xfe) return utf16(u8, false)
  if (u8[0] === 0xfe && u8[1] === 0xff) return utf16(u8, true)
  // UTF-16 ไม่มี BOM: ไบต์คู่/คี่เป็น 0x00 (อังกฤษ) หรือ 0x0E (ไทย) เกือบทั้งหมด
  const n = Math.min(u8.length - u8.length % 2, 2000)
  if (n >= 8) {
    let lo = 0, hi = 0
    for (let i = 0; i < n; i += 2) { if (u8[i] === 0 || u8[i] === 0x0e) hi++; if (u8[i + 1] === 0 || u8[i + 1] === 0x0e) lo++ }
    if (lo > n * 0.45 && hi < n * 0.1) return utf16(u8, false)
    if (hi > n * 0.45 && lo < n * 0.1) return utf16(u8, true)
  }
  const t = new TextDecoder('utf-8').decode(u8)
  const bad = (t.match(/\uFFFD/g) || []).length
  if (!bad) return t
  // UTF-8 ที่ถูกตัดกลางตัวอักษรเพี้ยนแค่ 1-2 ตัว แต่ยังมีภาษาไทยอ่านออก = ยังเป็น UTF-8
  if ((t.match(/[\u0E01-\u0E5B]/g) || []).length > bad * 2) return t
  let s = ''
  for (const b of u8) s += TIS(b)
  return s
}
