// (v1.0.2740) 🎬 วิดีโอ → ภาพนิ่งเรียงตามเวลา (ให้ AI ดูแทนวิดีโอทั้งไฟล์)
// ใช้กับวิดีโอรถรอบคัน (รถเทิร์น) / วิดีโอเอกสาร / คลิปหน้าจอแชต — ไม่ต้องส่งวิดีโอขึ้นที่ไหน ดึงภาพในเครื่องเลย
// แก้จำนวนภาพ: VIDEO_FRAMES · ความกว้างสูงสุดต่อภาพ: VIDEO_FRAME_MAX
export const VIDEO_FRAMES = 6
export const VIDEO_FRAME_MAX = 1280

// เวลาที่จะจับภาพ (วินาที) — กระจายเท่าๆ กัน ข้ามช่วงต้น/ท้าย 5% (มักเป็นภาพมืด/สั่น) · คลิปสั้นได้ภาพน้อยลง (ราว 1 ภาพต่อ 2 วินาที)
export function frameTimes(duration, n = VIDEO_FRAMES) {
  if (!(duration > 0) || !Number.isFinite(duration)) return [0]
  const k = Math.max(1, Math.min(n, Math.ceil(duration / 2)))
  if (k === 1) return [+(duration / 2).toFixed(2)]
  const a = duration * 0.05, b = duration * 0.95
  return Array.from({ length: k }, (_, i) => +(a + (b - a) * i / (k - 1)).toFixed(2))
}

const wait = (el, ev, ms) => new Promise((ok, bad) => {
  const t = setTimeout(() => { el.removeEventListener(ev, on); bad(new Error('timeout')) }, ms)
  const on = () => { clearTimeout(t); el.removeEventListener(ev, on); ok() }
  el.addEventListener(ev, on)
})

export async function videoFrames(file, { n = VIDEO_FRAMES, max = VIDEO_FRAME_MAX, quality = 0.8 } = {}) {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.muted = true; v.playsInline = true; v.preload = 'auto'
  try {
    const meta = wait(v, 'loadeddata', 20000)
    const fail = new Promise((_, bad) => { v.onerror = () => bad(new Error('เปิดวิดีโอนี้ในเบราว์เซอร์ไม่ได้ (รูปแบบไฟล์ไม่รองรับ) — ลองถ่ายภาพนิ่งแทน หรือเปิดใน Chrome')) })
    v.src = url
    await Promise.race([meta, fail]).catch(e => { throw e?.message === 'timeout' ? new Error('เปิดวิดีโอนานเกินไป — ลองคลิปที่สั้นลง') : e })
    const w0 = v.videoWidth, h0 = v.videoHeight
    if (!w0 || !h0) throw new Error('วิดีโอนี้ไม่มีภาพ (อาจเป็นไฟล์เสียง)')
    const s = Math.min(1, max / Math.max(w0, h0))
    const c = document.createElement('canvas')
    c.width = Math.round(w0 * s); c.height = Math.round(h0 * s)
    const ctx = c.getContext('2d')
    const frames = []
    for (const t of frameTimes(v.duration, n)) {
      if (Math.abs(v.currentTime - t) > 0.05) { const sk = wait(v, 'seeked', 8000); v.currentTime = t; await sk.catch(() => {}) }
      ctx.drawImage(v, 0, 0, c.width, c.height)
      frames.push({ mimeType: 'image/jpeg', data: c.toDataURL('image/jpeg', quality).split(',')[1], t })
    }
    return { frames, duration: Number.isFinite(v.duration) ? v.duration : 0 }
  } finally {
    v.removeAttribute('src'); try { v.load() } catch {}
    URL.revokeObjectURL(url)
  }
}
