// Supabase Edge Function: Public Product Metadata Extractor (Free, No Paid AI APIs)
// Deploy with: supabase functions deploy fetch-product-meta
// Fetches publicly accessible OG tags, <title>, and JSON-LD Product schema only.
// Does NOT bypass anti-bot/CAPTCHA challenges and enforces strict SSRF protection.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 6000;

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h === '::1' ||
    h === '0.0.0.0' ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^\[::1\]/.test(h)
  ) {
    return true;
  }
  return false;
}

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeta(html: string, keys: string[]): string {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
    const m = html.match(re1) || html.match(re2);
    if (m?.[1]) return decodeHtml(m[1]);
  }
  return '';
}

function findProductJsonLd(obj: unknown): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object') return null;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findProductJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  const rec = obj as Record<string, unknown>;
  const typeVal = rec['@type'];
  if (typeVal === 'Product' || (Array.isArray(typeVal) && typeVal.includes('Product'))) {
    return rec;
  }
  if (rec['@graph']) return findProductJsonLd(rec['@graph']);
  return null;
}

function mapAvailability(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('outofstock') || s.includes('out_of_stock') || s.includes('soldout')) return 'out_of_stock';
  if (s.includes('limitedavailability') || s.includes('limited')) return 'limited';
  if (s.includes('instock') || s.includes('in_stock')) return 'in_stock';
  return '';
}

function toSafeNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const cleaned = String(val).replace(/[^\d.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const rawUrl = String(body.url || '').trim();
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid URL' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    if (parsed.protocol !== 'https:') {
      return new Response(JSON.stringify({ ok: false, error: 'Only HTTPS URLs are supported' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }
    if (isPrivateOrLocalHost(parsed.hostname)) {
      return new Response(JSON.stringify({ ok: false, error: 'Destination host is not allowed' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DealShelfMetadataBot/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: `Retailer responded with HTTP ${res.status}` }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const rawHtml = (await res.text()).slice(0, MAX_BYTES);
    // Do not try to bypass anti-bot/CAPTCHA pages
    if (/captcha|cf-browser-verification|robot check|verify you are human/i.test(rawHtml) && rawHtml.length < 40_000) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Site blocks automated metadata access (anti-bot gate).' }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const titleTag = rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
    const ogTitle = extractMeta(rawHtml, ['og:title', 'twitter:title']);
    const ogDesc = extractMeta(rawHtml, ['og:description', 'description', 'twitter:description']);
    const ogImage = extractMeta(rawHtml, ['og:image', 'og:image:secure_url', 'twitter:image']);
    const ogBrand = extractMeta(rawHtml, ['product:brand', 'og:brand']);
    const ogPrice = toSafeNumber(extractMeta(rawHtml, ['product:price:amount', 'og:price:amount']));
    const ogCurrency = extractMeta(rawHtml, ['product:price:currency', 'og:price:currency']);

    // Extract JSON-LD Product schema if present
    let ldProduct: Record<string, unknown> | null = null;
    const scriptMatches = rawHtml.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of scriptMatches) {
      try {
        const json = JSON.parse(m[1].trim());
        const found = findProductJsonLd(json);
        if (found) {
          ldProduct = found;
          break;
        }
      } catch {
        // ignore malformed JSON-LD blocks
      }
    }

    const images: string[] = [];
    const pushImg = (u: unknown) => {
      if (typeof u === 'string' && u.startsWith('https://') && !images.includes(u)) images.push(u);
    };
    if (ldProduct?.image) {
      if (Array.isArray(ldProduct.image)) ldProduct.image.forEach(pushImg);
      else pushImg(ldProduct.image);
    }
    pushImg(ogImage);

    let brandName = ogBrand;
    if (ldProduct?.brand) {
      if (typeof ldProduct.brand === 'string') brandName = ldProduct.brand;
      else if (typeof ldProduct.brand === 'object' && ldProduct.brand !== null) {
        brandName = String((ldProduct.brand as Record<string, unknown>).name || brandName || '');
      }
    }

    let currentPrice = ogPrice;
    let originalPrice: number | null = null;
    let availability = '';
    if (ldProduct?.offers) {
      const offer = Array.isArray(ldProduct.offers) ? ldProduct.offers[0] : ldProduct.offers;
      if (offer && typeof offer === 'object') {
        const o = offer as Record<string, unknown>;
        currentPrice = toSafeNumber(o.price ?? o.lowPrice) ?? currentPrice;
        originalPrice = toSafeNumber(o.highPrice);
        if (originalPrice && currentPrice && originalPrice <= currentPrice) originalPrice = null;
        if (typeof o.availability === 'string') availability = mapAvailability(o.availability);
      }
    }

    const specs: Record<string, string> = {};
    if (Array.isArray(ldProduct?.additionalProperty)) {
      for (const prop of ldProduct.additionalProperty.slice(0, 12)) {
        if (prop && typeof prop === 'object') {
          const p = prop as Record<string, unknown>;
          if (p.name && p.value) specs[String(p.name)] = String(p.value);
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        meta: {
          title: decodeHtml(String(ldProduct?.name || ogTitle || titleTag || '')),
          description: decodeHtml(String(ldProduct?.description || ogDesc || '')),
          brand: decodeHtml(brandName || ''),
          images: images.slice(0, 6),
          currentPrice,
          originalPrice,
          currency: ogCurrency || '',
          availability,
          specs,
          priceSource: currentPrice ? 'jsonld_or_og' : '',
        },
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.name === 'AbortError' ? 'Request timed out' : String(err?.message || err) }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
});
