import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { migrations } from './migrations.mjs'
import { freshShop } from './fresh-shop.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const files = new Set(git('ls-files', '-z').split('\0'))
const problems = []
const start = 'https://libresuitex.github.io/LibreBarber-Docs/#online/1'
const readme = readFileSync('README.md', 'utf8')
if (
  !readme.includes('[![Set up my barbershop](docs/media/start.svg)](' + start + ')') ||
  !readme.includes('[Open Step 1 of 9](' + start + ')')
)
  problems.push('The shop setup button and text link must open the first online guide step.')
for (const file of files) {
  if (
    file !== '.env.example' &&
    /(^|\/)(\.env($|\.)|\.local\/|\.netlify\/|\.next\/|node_modules\/|\.pgpass$)|\.(pem|p12|key|dump|sqlite|sql\.gz)$/i.test(
      file,
    )
  )
    problems.push('Private or generated file in source package · ' + file)
}
for (const name of [
  'LICENSE',
  'README.md',
  'CHANGELOG.md',
  'SECURITY.md',
  'CONTRIBUTING.md',
  'docs/release.md',
  'package-lock.json',
  '.env.example',
]) {
  if (!files.has(name)) {
    problems.push('Missing ' + name)
    continue
  }
  if (!name.endsWith('.md')) continue
  const text = readFileSync(name, 'utf8')
  for (const match of text.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)) {
    const link = (match[1] || match[2]).split(/[?#]/)[0]
    if (!link || /^(?:\w+:|\/)/.test(link)) continue
    const target = posix.join(posix.dirname(name), decodeURIComponent(link))
    if (!files.has(target) && ![...files].some((x) => x.startsWith(target.replace(/\/$/, '') + '/')))
      problems.push(name + ' missing link · ' + link)
  }
}
const sql = freshShop()
const list = migrations()
if (
  !list.length ||
  list.some((m) => !sql.includes(m.checksum) || !files.has('supabase/migrations/' + m.name))
)
  problems.push('Check the installation migration list.')
if (problems.length) throw Error(problems.join('\n'))
console.log(
  'Source checks passed at ' +
    git('rev-parse', '--short', 'HEAD') +
    ' · ' +
    list.length +
    ' migrations. Review trial evidence separately.',
)
