import { open, notFound } from '@/lib/http.ts';
import { readImage, readSmall } from '@/lib/images.ts';

export const GET = open<{ name: string }>(async ({ params, query }) => {
  const image = await readSmall(params.name, Number(query.get('w'))) ?? await readImage(params.name);
  if (!image) throw notFound();
  return new Response(new Uint8Array(image.bytes), { headers: { 'Content-Type': image.type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
});
