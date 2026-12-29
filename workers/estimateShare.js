// (v1.0.3332) GET /est/view?t= · POST /est/reply { t, act } — หน้า public/estimate.html · deps เหมือน quoteShare.js + findEst, patchEst
import { validShareToken } from '../src/utils/quoteShare.js'
import { publicEstimate, estCanReply, estReplyText, EST_ACTS } from '../src/utils/estimateShare.js'
import { rateOk, mapLink } from './quoteShare.js'

const bad = (status, error, tel) => ({ status, body: { ok: false, error, ...(tel ? { tel } : {}) } })

export async function handleEstView(url, deps = {}, ip = '') {
  const t = url.searchParams.get('t') || '', nowMs = deps.now || Date.now()
  if (!validShareToken(t)) return bad(404, 'ลิงก์ไม่ถูกต้อง')
  if (!rateOk('e:' + ip, nowMs)) return bad(429, 'เปิดถี่เกินไป ลองใหม่อีกสักครู่')
  const e = await deps.findEst(t).catch(() => null), shop = await (deps.shop ? deps.shop().catch(() => ({})) : {})
  if (!e || e.shareToken !== t || e.deleted) return bad(404, 'ไม่พบใบประเมินนี้ สอบถามศูนย์บริการได้เลย', shop?.phone)
  const map = mapLink(shop)
  if (url.searchParams.get('p') !== '1') { try { await deps.patchEst(e.id, { shareViews: (Number(e.shareViews) || 0) + 1, shareLastViewAt: new Date(nowMs).toISOString() }) } catch { /* นับไม่ได้ก็ยังเปิดดูได้ */ } }
  return { status: 200, body: { ok: true, ...(map ? { map } : {}), e: publicEstimate(e, { shop, nowMs }) } }
}

export async function handleEstReply(request, deps = {}, ip = '') {
  const nowMs = deps.now || Date.now(), raw = await request.text()
  if (raw.length > 300) return { status: 413, body: { ok: false } }
  let b = {}
  try { b = JSON.parse(raw) || {} } catch { return { status: 400, body: { ok: false } } }
  const t = String(b.t || ''), act = String(b.act || '')
  if (!validShareToken(t) || !Object.hasOwn(EST_ACTS, act)) return bad(400, 'ส่งข้อมูลไม่ถูกต้อง')
  if (!rateOk('er:' + ip, nowMs, 10)) return bad(429, 'กดถี่เกินไป ลองใหม่อีกสักครู่')
  const e = await deps.findEst(t).catch(() => null)
  if (!e || e.shareToken !== t || e.deleted) return bad(404, 'ไม่พบใบประเมินนี้')
  if (!estCanReply(e, nowMs)) return bad(400, e.jobNo || e.jobId ? 'เปิดงานซ่อมให้แล้ว สอบถามศูนย์บริการได้เลย' : 'ใบประเมินนี้เกิน 30 วันแล้ว ราคาอาจเปลี่ยน ขอใบใหม่จากศูนย์บริการได้เลย')
  if (e.custReply?.act === act && nowMs - Date.parse(e.custReply.at || '') < 3600e3) return { status: 200, body: { ok: true } }
  // เก็บยอดที่ลูกค้าเห็นตอนกดไว้ด้วย เผื่อมีการแก้ภายหลัง
  const ok = await deps.patchEst(e.id, { custReply: { act, at: new Date(nowMs).toISOString(), grand: Number(e.grand) || 0 } }).catch(() => false)
  if (!ok) return bad(503, 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง')
  const text = estReplyText(e, act)
  if (deps.notifySeller) { try { await deps.notifySeller(e.by || '', text) } catch { /* ignore */ } }
  if (deps.notifyApp) { try { await deps.notifyApp(e.by, `🔧 ${e.customer || 'ลูกค้า'} กด "${EST_ACTS[act]}" ในใบประเมินซ่อม`, text, '/service/estimate') } catch { /* ignore */ } }
  return { status: 200, body: { ok: true } }
}
