import { readFileSync, writeFileSync } from 'node:fs'
import { migrations } from './migrations.mjs'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const file = 'lib/release-info.json'
const args = process.argv.slice(2)
if (!['--check', '--development', '--stable'].includes(args[0]) || args.length !== 1)
  throw Error('Choose --check, --development or --stable.')
const stable =
  args[0] === '--check' ? JSON.parse(readFileSync(file, 'utf8')).stable : args[0] === '--stable'
if (typeof stable !== 'boolean' || !/^\d+\.\d+\.\d+$/.test(version))
  throw Error('Check the version and release channel.')
const info = {
  version,
  stable,
  migrations: migrations().map(({ name, checksum }) => ({ name, checksum })),
}
if (args[0] === '--check') {
  if (JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))) !== JSON.stringify(info))
    throw Error('Refresh release information after changing migrations or version.')
} else writeFileSync(file, JSON.stringify(info, null, 2) + '\n')
