import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { randomBytes, createHash } from 'node:crypto'
import { spawn } from 'node:child_process'

import { restore } from './recover.mjs'
import { withDatabase } from './hosting.mjs'
import { verifyDatabase } from './verify-restore.mjs'
import { root } from './snapshot.mjs'

// On Windows a background postgres can inherit pg_ctl's output handles.
// Wait for the utility itself to exit, without pipes tied to server lifetime.
async function exec(file, args) {
  const child = spawn(file, args, { stdio: 'ignore', windowsHide: true })
  const [code] = await once(child, 'exit')
  if (code !== 0) throw Error('Temporary PostgreSQL command failed.')
}

// Never accept an operator URL as a rehearsal destination.
export async function scratchDatabase(run) {
  const platform = process.platform === 'win32' ? 'windows' : process.platform
  const { initdb, pg_ctl } = await import('@embedded-postgres/' + platform + '-' + process.arch)
  const dir = await mkdtemp(join(tmpdir(), 'librebarber-restore-'))
  const data = join(dir, 'cluster'),
    file = join(dir, 'password')
  const password = randomBytes(32).toString('hex')
  let started = false
  try {
    await writeFile(file, password, { mode: 0o600 })
    await exec(initdb, [
      '-D',
      data,
      '-U',
      'postgres',
      '-A',
      'scram-sha-256',
      '--pwfile=' + file,
      '--locale=C',
      '-E',
      'UTF8',
    ])
    const socket = createServer()
    socket.listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const { port } = socket.address()
    await new Promise((resolve, reject) => socket.close((e) => (e ? reject(e) : resolve())))
    await exec(pg_ctl, [
      '-D',
      data,
      '-l',
      join(dir, 'server.log'),
      '-o',
      '-h 127.0.0.1 -p ' + port + ' -c log_min_error_statement=panic',
      'start',
      '-w',
    ])
    started = true
    return await withDatabase(
      'postgresql://postgres:' + password + '@127.0.0.1:' + port + '/postgres',
      run,
    )
  } finally {
    if (started) await exec(pg_ctl, ['-D', data, 'stop', '-m', 'fast', '-w'])
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}
export async function rehearse(id) {
  return scratchDatabase(async (db) => {
    await restore(db, id, 'postgres')
    const { result, manifest } = await verifyDatabase(db, id, 'postgres')
    for (const name of result.names) {
      if (!/^[\w-]{43}\.png$/.test(name)) throw Error('Unexpected image name')
      const file = await readFile(join(root, id, name))
      if (createHash('sha256').update(file).digest('hex') !== manifest.images[name])
        throw Error('Damaged private image')
    }
    return { tables: result.tables, images: result.names.length }
  })
}
