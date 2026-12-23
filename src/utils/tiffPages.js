// (v1.0.2889) ไฟล์สแกน .tif/.tiff (เครื่องสแกน/แฟกซ์ มักมีหลายหน้า) → JPEG ทีละหน้า · เบราว์เซอร์เปิด TIFF เองไม่ได้
// แปลงในเครื่องทั้งหมด ไม่ส่งไฟล์ไปที่อื่น
export const TIFF_MAX_PAGES = 10

/** ย่อให้ด้านยาวไม่เกิน max */
export const fitSize = (w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))] }

/** buf → { pages:[{mimeType,data}], total } · maxBytes = รวมทุกหน้าไม่เกินที่ AI รับได้ */
export async function tiffPages(buf, maxBytes = Infinity) {
  const mod = await import('utif2'), UTIF = mod.default || mod
  let ifds = []
  try { ifds = UTIF.decode(buf).filter(p => p.t256 && p.t257) } catch { /* ข้อความเดียวกันด้านล่าง */ }
  if (!ifds.length) throw new Error('ไฟล์สแกน (.tiff) นี้เสียหรือดาวน์โหลดไม่ครบ — สแกนเป็น PDF แล้วโยนใหม่')
  // รูปย่อที่แนบมากับหน้า (NewSubfileType = 1) ไม่ใช่หน้าเอกสาร
  const real = ifds.filter(p => !(p.t254 && (p.t254[0] & 1)))
  const list = real.length ? real : ifds
  const pages = []
  let used = 0
  for (const p of list.slice(0, TIFF_MAX_PAGES)) {
    try { UTIF.decodeImage(buf, p) } catch { continue }
    if (!p.width || !p.height || !p.data?.length) continue
    const src = document.createElement('canvas')
    src.width = p.width; src.height = p.height
    src.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(p)), p.width, p.height), 0, 0)
    const [w, h] = fitSize(p.width, p.height, list.length > 3 ? 1600 : 2000)
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h)
    const data = c.toDataURL('image/jpeg', 0.82).split(',')[1]
    if (used + data.length * 0.75 > maxBytes) break
    used += data.length * 0.75
    pages.push({ mimeType: 'image/jpeg', data })
  }
  if (!pages.length) throw new Error('เปิดไฟล์สแกน (.tiff) นี้ไม่ได้ — สแกนเป็น PDF หรือถ่ายรูปแล้วโยนใหม่')
  return { pages, total: list.length }
}
