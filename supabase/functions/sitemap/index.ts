// Supabase Edge Function: Dynamic XML Sitemap Generator
// Deploy with: supabase functions deploy sitemap

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabase = createClient(supabaseUrl, anonKey);

  const { data: settings } = await supabase
    .from('website_settings')
    .select('canonical_base_url')
    .eq('id', 1)
    .maybeSingle();

  const baseUrl = (settings?.canonical_base_url || Deno.env.get('SITE_URL') || 'https://dealshelf.example.com').replace(/\/$/, '');

  const [{ data: products }, { data: categories }, { data: stores }] = await Promise.all([
    supabase.from('products').select('slug, updated_at').eq('status', 'published').limit(5000),
    supabase.from('categories').select('slug, updated_at').eq('is_active', true),
    supabase.from('affiliate_stores').select('slug, updated_at').eq('is_active', true),
  ]);

  const staticPaths = ['/', '/products', '/deals', '/coupons', '/stores', '/about', '/contact', '/affiliate-disclosure', '/privacy-policy', '/terms'];

  const urls: string[] = [
    ...staticPaths.map((p) => `<url><loc>${escapeXml(baseUrl + p)}</loc><changefreq>daily</changefreq></url>`),
    ...(categories || []).map(
      (c) => `<url><loc>${escapeXml(`${baseUrl}/category/${c.slug}`)}</loc><lastmod>${c.updated_at?.slice(0, 10) || ''}</lastmod><changefreq>weekly</changefreq></url>`
    ),
    ...(stores || []).map(
      (s) => `<url><loc>${escapeXml(`${baseUrl}/store/${s.slug}`)}</loc><lastmod>${s.updated_at?.slice(0, 10) || ''}</lastmod><changefreq>weekly</changefreq></url>`
    ),
    ...(products || []).map(
      (p) => `<url><loc>${escapeXml(`${baseUrl}/product/${p.slug}`)}</loc><lastmod>${p.updated_at?.slice(0, 10) || ''}</lastmod><changefreq>daily</changefreq></url>`
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});
