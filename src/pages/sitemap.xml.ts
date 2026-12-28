import type { APIContext } from 'astro';
import { loadWeek } from '../lib/week.ts';

export async function GET({ site }: APIContext) {
  const { details, checkedAt } = await loadWeek();
  const paths = ['/', '/deposits/', '/ai/', ...details.map(({ path }) => path)];
  const day = checkedAt.toISOString().slice(0, 10);
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc><lastmod>${day}</lastmod></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml' },
  });
}
