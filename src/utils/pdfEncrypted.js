// แยกไฟล์ไว้ให้ worker ของ LINE ใช้ได้โดยไม่ลาก pdf.js ไปด้วย
// มี /Encrypt ใน trailer = ไฟล์ถูกเข้ารหัส (เทียบเป็นตัวอักษร latin1 ทั้งไฟล์ หาเร็วกว่าแกะโครงสร้าง)
export function isEncryptedPdf(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  const pat = [47, 69, 110, 99, 114, 121, 112, 116] // /Encrypt
  for (let i = u8.length - 9; i >= 0; i--) {
    if (u8[i] !== 47 || u8[i + 1] !== 69) continue
    let k = 2
    while (k < 8 && u8[i + k] === pat[k]) k++
    // ไม่ใช่ /EncryptMetadata
    if (k === 8 && !(u8[i + 8] >= 65 && u8[i + 8] <= 122)) return true
  }
  return false
}
