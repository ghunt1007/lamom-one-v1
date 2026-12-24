// (v1.0.2916) ❓ คำตอบของร้านใน LINE: สอน / ถามที่ยังไม่มีคำตอบ / ตอบคำถามที่ร้านสอนไว้ตรงๆ (ไม่ผ่าน AI)
import { faqNear, parseTeach, faqRow, faqMatch, faqReply, isShopQuestion, isFaqListAsk, faqOpen, faqOpenText, faqUnanswered, faqUnansweredText } from '../src/utils/shopFaq.js'
import { salesAlias } from '../src/utils/salesPhrase.js'
import { fsCreate, fsPatch, indexKb } from './lineDoc.js'

const FIELDS = ['title', 'cat', 'content', 'excerpt', 'validTo', 'deleted']
let cache = { at: 0, key: '', rows: null } // คำตอบเปลี่ยนไม่บ่อย → จำไว้ 2 นาที ไม่อ่านซ้ำทุกข้อความ
export const clearFaqCache = () => { cache = { at: 0, key: '', rows: null } }
async function articles(env, token, runQuery) {
  if (cache.rows && cache.key === env.FIREBASE_PROJECT_ID && Date.now() - cache.at < 120000) return cache.rows
  const rows = (await runQuery(env, token, 'kb_articles', null, null, 1000, FIELDS)) || []
  cache = { at: Date.now(), key: env.FIREBASE_PROJECT_ID, rows }
  return rows
}

/** ข้อความนี้เกี่ยวกับคำตอบของร้านไหม (ยังไม่อ่านฐานข้อมูล) */
export const faqKind = text => parseTeach(text) ? 'teach' : isFaqListAsk(text) ? 'list' : isShopQuestion(text) || faqUnanswered(salesAlias(text)) ? 'ask' : ''

export async function lineFaq(env, token, text, { isOwner = false, name = '', runQuery, today = '', now = new Date().toISOString() }) {
  const kind = faqKind(text)
  if (!kind || (!isOwner && !name)) return ''
  if (kind === 'ask') {
    const rows = await articles(env, token, runQuery).catch(() => null), hit = faqMatch(rows || [], text, { today }) || faqMatch(rows || [], salesAlias(text), { today })
    if (hit) return faqReply(hit)
    const miss = rows && (faqUnanswered(text) || faqUnanswered(salesAlias(text))) // อ่านคำตอบไม่ได้ (เน็ต) ≠ ยังไม่มีคำตอบ
    return miss ? faqUnansweredText(miss, isOwner) : ''
  }
  if (!isOwner) return kind === 'teach' ? 'ℹ️ คำตอบของร้านให้เจ้าของหรือผู้จัดการเป็นคนใส่ครับ (LINE ของเจ้าของ หรือหน้า Knowledge Base ในแอป)' : ''
  clearFaqCache()
  if (kind === 'list') {
    const [rows, asked] = await Promise.all([articles(env, token, runQuery), askedList(env, token)])
    return faqOpenText(faqOpen(rows, asked))
  }
  const { q, a } = parseTeach(text)
  const rows = await articles(env, token, runQuery).catch(() => null)
  if (!rows) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  clearFaqCache()
  const old = faqMatch(rows, q, { min: 0.9 }), row = faqRow(q, a, name || 'เจ้าของ', now)
  if (old) {
    if (!(await fsPatch(env, token, 'kb_articles', old.id, { content: row.content, excerpt: row.excerpt, updated: now }, now).catch(() => false))) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
    await indexKb(env, token, old.id, old.title, row.content, now).catch(() => {})
    return `🧠 แก้คำตอบแล้ว: ${old.title}\n➡️ ${row.content.slice(0, 300)}\n(เดิม: ${String(old.content || old.excerpt || '').slice(0, 200)})`
  }
  const id = await fsCreate(env, token, 'kb_articles', row, now).catch(() => '')
  if (!id) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  await indexKb(env, token, id, row.title, row.content, now).catch(() => {})
  const next = faqOpen([...rows, row], await askedList(env, token).catch(() => []))
  return `🧠 จำแล้ว: ${row.title}\n➡️ ${row.content.slice(0, 300)}\n\nทีมถามคำถามนี้ใน LINE หรือ LAMI จะได้คำตอบนี้ทันที${next.length ? `\n\n❓ ข้อต่อไปที่ยังไม่มีคำตอบ:\nสอน: ${next[0].q} = <คำตอบ>` : ''}`
}

async function askedList(env, token) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/system_integrations/line_unknown_questions`, { headers: { Authorization: `Bearer ${token}` } }).then(x => (x.ok ? x.json() : {})).catch(() => ({}))
  try { return JSON.parse(r.fields?.items?.stringValue || '[]') } catch { return [] }
}

/** ต่อท้ายคำตอบ "ยังตอบเองไม่ได้" เมื่อเป็นคำถามเงื่อนไขร้าน */
export const faqHint = (text, isOwner) => !isShopQuestion(text) ? '' : isOwner
  ? `\n\n✍️ สอนครั้งเดียว ทั้งทีมถามได้ พิมพ์:\nสอน: ${String(text).trim()} = <คำตอบ>`
  : '\n\n📝 จดคำถามนี้ให้เจ้าของใส่คำตอบของร้านแล้ว'

/** คำตอบของร้านสำหรับร่างข้อความลูกค้า → [{ q, a }] */
export const faqForDraft = async (env, token, text, runQuery, today) => faqNear(await articles(env, token, runQuery).catch(() => []), text, { today })
