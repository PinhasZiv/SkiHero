import { describe, expect, it } from 'vitest'
import { readSnoozeToken, signSnoozeToken } from './snoozeToken'

const SECRET = 'cron-secret-for-tests'
const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

describe('snooze tokens', () => {
  it('read back the person and the day they were signed for', async () => {
    const token = await signSnoozeToken(SECRET, USER, '2026-12-14')
    expect(await readSnoozeToken(SECRET, token)).toEqual({ userId: USER, localDate: '2026-12-14' })
  })

  it('are refused when signed with another key', async () => {
    const token = await signSnoozeToken('another-secret', USER, '2026-12-14')
    expect(await readSnoozeToken(SECRET, token)).toBeNull()
  })

  it('cannot be moved to another person or another day', async () => {
    const token = await signSnoozeToken(SECRET, USER, '2026-12-14')
    const signature = token.split('.')[2]
    expect(await readSnoozeToken(SECRET, `${OTHER}.2026-12-14.${signature}`)).toBeNull()
    expect(await readSnoozeToken(SECRET, `${USER}.2026-12-15.${signature}`)).toBeNull()
  })

  it('refuse anything that is not a token', async () => {
    for (const value of [undefined, null, 42, '', 'a.b', `${USER}.2026-12-14`, `not-a-user.2026-12-14.sig`, 'x'.repeat(500)]) {
      expect(await readSnoozeToken(SECRET, value), String(value)).toBeNull()
    }
  })
})
