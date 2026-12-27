import { db, uuid } from '@/lib/db'
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuid.safeParse(id).success) return new Response(null, { status: 404 })
  const [image] = await db`select content from uc.shop_images where id=${id} and
 (kind in ('hero','logo') or exists(select from uc.services s where s.visible and kind='service:'||s.id) or exists(select from uc.staff s where s.active and s.barber and kind='portrait:'||s.id::text))`
  return image
    ? new Response(new Uint8Array(image.content), {
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, no-cache' },
      })
    : new Response(null, { status: 404 })
}
