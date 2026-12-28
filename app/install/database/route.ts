import { freshShop } from '@/scripts/fresh-shop.mjs'
export const dynamic = 'force-static'
export function GET() {
  return new Response(freshShop(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="librebarber.sql"',
    },
  })
}
