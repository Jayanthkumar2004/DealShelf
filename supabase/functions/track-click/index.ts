// Supabase Edge Function: Server-Side Affiliate Click Tracking & Safe Redirect
// Deploy with: supabase functions deploy track-click
// Never expose SUPABASE_SERVICE_ROLE_KEY to the frontend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const BOT_PATTERN =
  /bot|crawler|spider|slurp|facebookexternalhit|bingpreview|headlesschrome|lighthouse|wget|curl|python-requests/i;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function detectDevice(ua: string): 'mobile' | 'tablet' | 'desktop' | 'unknown' {
  if (!ua) return 'unknown';
  if (/ipad|tablet|playbook|silk/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone|ipod/i.test(ua)) return 'mobile';
  if (/windows|macintosh|linux|cros/i.test(ua)) return 'desktop';
  return 'unknown';
}

async function hashSession(raw: string): Promise<string> {
  const data = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isApprovedDomain(rawUrl: string, allowedDomains: string[] | null): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (!allowedDomains || allowedDomains.length === 0) return true;
  const host = parsed.hostname.toLowerCase();
  return allowedDomains.some((d) => {
    const clean = d.toLowerCase().trim();
    return host === clean || host.endsWith('.' + clean);
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server configuration missing' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const url = new URL(req.url);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const productId = (body.product_id || url.searchParams.get('product_id') || '').trim();
    const linkId = (body.affiliate_link_id || url.searchParams.get('link_id') || '').trim() || null;
    const campaignId = (body.campaign_id || url.searchParams.get('campaign_id') || '').trim() || null;
    const sourcePage = String(body.source_page || url.searchParams.get('source') || '').slice(0, 256);
    const rawSession = String(body.session_id || url.searchParams.get('sid') || '');
    const respondJson = body.mode === 'json' || url.searchParams.get('mode') === 'json';

    if (!productId) {
      return new Response(JSON.stringify({ error: 'Missing product_id' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const ua = req.headers.get('user-agent') || '';
    const isBot = BOT_PATTERN.test(ua);
    const referrer = (req.headers.get('referer') || '').slice(0, 512);
    const ipHint = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
    const sessionHash = await hashSession(`${rawSession}:${ipHint}:${new Date().toISOString().slice(0, 10)}`);

    // Check if authenticated caller is internal staff/admin
    let userId: string | null = null;
    let isInternal = false;
    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const { data: userData } = await supabase.auth.getUser(token);
      if (userData?.user?.id) {
        userId = userData.user.id;
        const { data: roleRow } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .maybeSingle();
        isInternal = roleRow?.role === 'admin' || roleRow?.role === 'editor';
      }
    }

    // Resolve destination URL securely from database (never trust client destination URL)
    let destUrl: string | null = null;
    let storeId: string | null = null;
    let allowedDomains: string[] | null = null;

    if (linkId) {
      const { data: linkRow } = await supabase
        .from('affiliate_links')
        .select('affiliate_url, store_id, affiliate_stores(allowed_domains, is_active)')
        .eq('id', linkId)
        .eq('product_id', productId)
        .eq('is_active', true)
        .maybeSingle();

      if (linkRow?.affiliate_url && linkRow.affiliate_stores?.is_active !== false) {
        destUrl = linkRow.affiliate_url;
        storeId = linkRow.store_id;
        allowedDomains = linkRow.affiliate_stores?.allowed_domains || null;
      }
    }

    if (!destUrl) {
      const { data: productRow } = await supabase
        .from('products')
        .select('affiliate_url, primary_store_id, status, affiliate_stores(allowed_domains)')
        .eq('id', productId)
        .eq('status', 'published')
        .maybeSingle();

      if (productRow?.affiliate_url) {
        destUrl = productRow.affiliate_url;
        storeId = productRow.primary_store_id;
        allowedDomains = productRow.affiliate_stores?.allowed_domains || null;
      }
    }

    if (!destUrl || !isApprovedDomain(destUrl, allowedDomains)) {
      return new Response(
        JSON.stringify({ error: 'Affiliate destination is unavailable or not on an approved domain.' }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    // Basic rate limit: max 20 clicks per minute per session hash
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const { count: recentCount } = await supabase
      .from('click_events')
      .select('id', { count: 'exact', head: true })
      .eq('session_hash', sessionHash)
      .gte('clicked_at', oneMinAgo);

    const eventId = crypto.randomUUID();
    const skipIncrement = isBot || isInternal || (recentCount ?? 0) >= 20;

    if ((recentCount ?? 0) < 30) {
      await supabase.from('click_events').insert({
        event_id: eventId,
        product_id: productId,
        store_id: storeId,
        affiliate_link_id: linkId,
        campaign_id: campaignId,
        user_id: userId,
        session_hash: sessionHash,
        source_page: sourcePage,
        referrer,
        device_type: detectDevice(ua),
        is_bot: isBot,
        is_internal: isInternal,
      });
    }

    if (!skipIncrement) {
      const { data: currentProduct } = await supabase
        .from('products')
        .select('click_count')
        .eq('id', productId)
        .single();
      if (currentProduct) {
        await supabase
          .from('products')
          .update({ click_count: (currentProduct.click_count || 0) + 1 })
          .eq('id', productId);
      }
    }

    if (respondJson) {
      return new Response(
        JSON.stringify({
          ok: true,
          event_id: eventId,
          redirect_url: destUrl,
          store_id: storeId,
        }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(null, {
      status: 302,
      headers: {
        ...CORS_HEADERS,
        Location: destUrl,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err?.message || err) }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
