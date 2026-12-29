import { describe, it, expect } from 'vitest'
import { readReferrer } from './leadIntake.js'

const env = { FIREBASE_PROJECT_ID: 'p' }
const reply = fields => async () => ({ ok: true, json: async () => [{ document: { fields } }] })

describe('v1.0.3425 รหัสฟรีแลนซ์ที่พักไว้', () => {
  it('อ่านสถานะพักไว้ · รออนุมัติไม่นับ', async () => {
    const r = await readReferrer(env, 't', 'FAAAAA', reply({ name: { stringValue: 'เอ' }, kind: { stringValue: 'freelance' }, status: { stringValue: 'paused' } }))
    expect(r).toMatchObject({ name: 'เอ', freelance: true, paused: true })
    expect((await readReferrer(env, 't', 'FAAAAA', reply({ name: { stringValue: 'เอ' }, kind: { stringValue: 'freelance' }, status: { stringValue: 'active' } }))).paused).toBe(false)
    expect(await readReferrer(env, 't', 'FAAAAA', reply({ name: { stringValue: 'เอ' }, kind: { stringValue: 'freelance' }, status: { stringValue: 'pending' } }))).toBe(null)
  })
})
