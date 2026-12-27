import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Secret, TOTP } from 'otpauth'
import { check, db, digest, randomToken, rate, secret, transaction, type Input } from './db'
import { currentSession } from './sessions'

function key(uid: string) {
  return Buffer.from(secret('authenticator:' + uid), 'base64url')
}
function seal(uid: string, value: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(uid), iv)
  return Buffer.concat([iv, c.update(value), c.final(), c.getAuthTag()]).toString('base64url')
}
function open(uid: string, value: string) {
  const bytes = Buffer.from(value, 'base64url')
  const c = createDecipheriv('aes-256-gcm', key(uid), bytes.subarray(0, 12))
  c.setAuthTag(bytes.subarray(-16))
  return Buffer.concat([c.update(bytes.subarray(12, -16)), c.final()]).toString()
}
function verify(seed: string, code: string, previous = -1) {
  const otp = new TOTP({ secret: seed }),
    timestamp = Date.now()
  const delta = otp.validate({ token: code, window: 1, timestamp, afterCounter: previous })
  check(delta !== null, 'Enter a fresh code from your authenticator.', 401)
  return otp.counter({ timestamp }) + delta
}
export async function factor(uid: string | null, b: Input) {
  const session = await currentSession()
  check(session, 'Please sign in again.', 401)
  const pending = b.mode === 'verify'
  const [row] =
    await db`select user_id from uc.sessions where digest=${session} and pending=${pending} and expires>now()`
  check(row && (pending || row.user_id === uid), 'Sign in again to continue.', 401)
  const id: string = row.user_id
  if (b.mode === 'status')
    return { enabled: !!(await db`select from uc.authenticators where user_id=${id}`).length }
  await rate(db, 'factor:' + id, 8, 300)
  if (b.mode === 'start') {
    const seed = new Secret({ size: 20 }).base32,
      expires = Date.now() + 600000
    return { seed, expires, proof: secret(['setup', session, seed, expires].join('.')) }
  }
  const code = typeof b.code === 'string' ? b.code.trim() : ''
  return transaction(async (t) => {
    check(
      (
        await t`select from sessions where digest=${session} and user_id=${id} and pending=${pending} and expires>now() for update`
      ).length,
    )
    const [f] = await t`select * from authenticators where user_id=${id}`
    if (b.mode === 'enable') {
      check(
        !f &&
          typeof b.seed === 'string' &&
          typeof b.expires === 'number' &&
          b.expires > Date.now() &&
          b.proof === secret(['setup', session, b.seed, b.expires].join('.')),
        'Start authenticator setup again.',
      )
      const recovery = randomToken()
      await t`insert into authenticators values(${id},${seal(id, b.seed)},${verify(b.seed, code)},${digest(recovery)})`
      await t`delete from sessions where user_id=${id} and digest<>${session}`
      return { recovery }
    }
    check(f && (pending || b.mode === 'disable'))
    const recovered = digest(code) === f.recovery
    if (!recovered) {
      const counter = verify(open(id, f.sealed), code, Number(f.counter))
      await t`update authenticators set counter=${counter} where user_id=${id}`
    }
    if (recovered || !pending) {
      await t`delete from authenticators where user_id=${id}`
      await t`delete from sessions where user_id=${id} and digest<>${session}`
    }
    if (pending)
      await t`update sessions set pending=false,expires=now()+interval '30 days' where digest=${session}`
    return { recovered }
  })
}
