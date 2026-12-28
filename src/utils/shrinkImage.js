// (v1.0.3309) ย่อรูปจากกล้องก่อนอัปโหลด (รูปมือถือ 5–12 MB → ไม่ถึง 1 MB) ให้เก็บและเปิดไว · ย่อไม่ได้ส่งไฟล์เดิม
export async function shrinkImage(file, max = 1920) {
  try {
    if (!/^image\//.test(file.type) || file.size < 700e3) return file
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86))
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}
