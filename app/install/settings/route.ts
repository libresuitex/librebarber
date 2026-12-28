import { readFileSync } from 'node:fs'
import { join } from 'node:path'
export const dynamic = 'force-static'
export function GET() {
  return new Response(readFileSync(join(process.cwd(), 'docs', 'settings.html'), 'utf8'), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="librebarber-settings.html"',
    },
  })
}
