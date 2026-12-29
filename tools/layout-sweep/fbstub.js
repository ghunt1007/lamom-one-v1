// Firebase stub for layout sweep — collection fixtures from window.__FIX
const FIX = () => (globalThis.__FIX || {})
const ref = (path, extra = {}) => ({ __path: path, path, id: String(path).split('/').pop(), ...extra })
export const initializeApp = () => ({}); export const getApps = () => []; export const deleteApp = async () => {}
export const initializeAppCheck = () => ({}); export class ReCaptchaV3Provider { constructor() {} }
export const getAuth = () => ({ currentUser: { uid: 'u1', email: 'owner@example.com', getIdToken: async () => 'stub-token' } }); export const connectAuthEmulator = () => {}
export const getFirestore = () => ({}); export const connectFirestoreEmulator = () => {}
export const signInWithEmailAndPassword = async () => ({}); export const signOut = async () => {}
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb({ uid: 'u1', email: 'owner@example.com' }), 0); return () => {} }
export const createUserWithEmailAndPassword = async () => ({ user: { uid: 'x' } }); export const sendPasswordResetEmail = async () => {}
export const reauthenticateWithCredential = async () => {}; export const updatePassword = async () => {}; export const verifyBeforeUpdateEmail = async () => {}
export const EmailAuthProvider = { credential: () => ({}) }
export const collection = (db, ...p) => ref(p.join('/'))
export const doc = (a, ...p) => ref(a && a.__path && !p.length ? a.__path + '/auto' : [a && a.__path, ...p].filter(Boolean).join('/'))
export const query = (r) => r; export const where = () => ({}); export const orderBy = () => ({}); export const limit = () => ({}); export const startAfter = () => ({}); export const documentId = () => '__id'
const snapOf = d => ({ id: d.id, ref: ref('x/' + d.id), exists: () => true, data: () => ({ ...d }), get: k => d[k] })
const docsFor = r => { const col = String(r.__path || '').split('/').filter((_, i) => i % 2 === 0).pop(); return (FIX()[col] || []) }
const rdeny = r => { const c = String(r.__path).split('/')[0]; if (globalThis.__DENY?.('read', c)) { (globalThis.__RDENIED ||= []).push(c); throw Object.assign(new Error('Missing or insufficient permissions.'), { code: globalThis.__DENYCODE || 'permission-denied' }) } }
export const getDocs = async r => { rdeny(r); const docs = docsFor(r).map(snapOf); return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f) } }
export const getDoc = async r => { if (!String(r.__path).startsWith('users/')) rdeny(r); const parts = String(r.__path).split('/'); const d = (FIX()[parts[0]] || []).find(x => x.id === parts[1]); return d ? snapOf(d) : { id: parts[1], exists: () => false, data: () => undefined } }
export const onSnapshot = (r, cb, err) => { (async () => { let v; try { v = String(r.__path).split('/').length % 2 === 0 ? await getDoc(r) : await getDocs(r) } catch (e) { if (typeof err === 'function') return err(e); throw e } cb(v) })(); return () => {} }
export const getCountFromServer = async r => (rdeny(r), { data: () => ({ count: docsFor(r).length }) })
// __DENY(op, collection, data) → true = เหมือนกฎความปลอดภัยไม่ให้เขียน (ลองเป็นเซลส์) · __PERSIST = เขียนแล้วจำไว้ใน fixture · __WRITES = บันทึกการเขียนไว้ตรวจ
let seq = 0
const write = async (op, r, data) => {
  if (globalThis.__HANG) await globalThis.__HANG // __HANG = Promise → เหมือนสัญญาณอ่อน เขียนค้างจนกว่าจะ resolve
  const [col, id] = String(r.__path).split('/')
  if (globalThis.__DENY?.(op, col, data)) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })
  globalThis.__WRITES?.push({ op, col, id, data })
  if (!globalThis.__PERSIST) return
  const rows = FIX()[col] ||= [], row = rows.find(x => x.id === id)
  if (op === 'delete') FIX()[col] = rows.filter(x => x.id !== id)
  else if (row) Object.assign(row, data); else rows.unshift({ id, ...data })
}
export const addDoc = async (r, data) => { const id = globalThis.__PERSIST ? 'new' + ++seq : 'new'; const d = ref(r.__path + '/' + id); await write('create', d, data); return d }
export const setDoc = async (r, data) => write('set', r, data); export const updateDoc = async (r, data) => write('update', r, data); export const deleteDoc = async r => write('delete', r)
export const serverTimestamp = () => new Date().toISOString(); export const increment = n => n; export const deleteField = () => null; export const arrayUnion = (...a) => a
export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} })
export class Timestamp { constructor(s) { this.seconds = s } toDate() { return new Date(this.seconds * 1000) } static now() { return new Timestamp(Date.now() / 1000) } static fromDate(d) { return new Timestamp(d.getTime() / 1000) } }
