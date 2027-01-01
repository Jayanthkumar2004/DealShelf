import { supabase, isSupabaseConfigured } from './supabase';
import { detectDeviceType, getAnonymousSessionId } from './utils';

const RECENT_SEARCHES_KEY = 'ds_recent_searches';
const GUEST_RECENT_VIEWED_KEY = 'ds_recently_viewed';

/**
 * Tracks an affiliate click securely and returns the verified redirect URL.
 * Prefers the server-side `track-click` Edge Function when configured,
 * otherwise falls back to the SECURITY DEFINER `record_product_click` RPC.
 */
export async function trackAndResolveAffiliateClick({
  productId,
  storeId = null,
  affiliateLinkId = null,
  campaignId = null,
  sourcePage = '',
}) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not connected yet. Configure .env to enable tracked affiliate redirects.');
  }

  const sessionId = getAnonymousSessionId();
  const referrer = typeof document !== 'undefined' ? document.referrer || '' : '';
  const deviceType = detectDeviceType();
  const page = sourcePage || (typeof window !== 'undefined' ? window.location.pathname : '/');

  // Option 1: Explicit Edge Function endpoint (recommended for production rate-limiting & bot filtering)
  const edgeUrl = (import.meta.env.VITE_CLICK_TRACK_URL || '').trim();
  if (edgeUrl) {
    const session = await supabase.auth.getSession();
    const token = session?.data?.session?.access_token;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(edgeUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        product_id: productId,
        affiliate_link_id: affiliateLinkId,
        campaign_id: campaignId,
        source_page: page,
        session_id: sessionId,
        mode: 'json',
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.redirect_url) {
      throw new Error(data?.error || 'Could not validate affiliate destination.');
    }
    return data;
  }

  // Option 2: Database RPC with domain allowlist check & internal staff exclusion
  const { data, error } = await supabase.rpc('record_product_click', {
    p_product_id: productId,
    p_store_id: storeId,
    p_affiliate_link_id: affiliateLinkId,
    p_campaign_id: campaignId,
    p_session_hash: sessionId,
    p_source_page: page,
    p_referrer: referrer,
    p_device_type: deviceType,
  });

  if (error) throw error;
  if (!data?.ok || !data?.redirect_url) {
    throw new Error(data?.error || 'Affiliate destination is unavailable or not approved.');
  }
  return data;
}

/**
 * Records an anonymous page view for Traffic Analytics (no PII or raw IP stored).
 */
export async function recordPageView(path, campaignId = null) {
  if (!isSupabaseConfigured || !supabase) return;
  if (!path || path.startsWith('/admin')) return;
  try {
    await supabase.from('traffic_events').insert({
      session_hash: getAnonymousSessionId(),
      path: String(path).slice(0, 256),
      referrer: (typeof document !== 'undefined' ? document.referrer : '').slice(0, 512) || null,
      device_type: detectDeviceType(),
      campaign_id: campaignId,
    });
  } catch {
    // Non-blocking analytics
  }
}

export function saveRecentSearch(query) {
  const clean = String(query || '').trim();
  if (!clean || clean.length < 2) return;
  try {
    const existing = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
    const updated = [clean, ...existing.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function getRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearRecentSearches() {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // ignore
  }
}

export async function recordRecentlyViewed(productId, userId = null) {
  if (!productId) return;
  try {
    const existing = JSON.parse(localStorage.getItem(GUEST_RECENT_VIEWED_KEY) || '[]');
    const updated = [productId, ...existing.filter((id) => id !== productId)].slice(0, 12);
    localStorage.setItem(GUEST_RECENT_VIEWED_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }

  if (userId && isSupabaseConfigured && supabase) {
    try {
      await supabase.from('recently_viewed').upsert(
        { user_id: userId, product_id: productId, viewed_at: new Date().toISOString() },
        { onConflict: 'user_id,product_id' }
      );
    } catch {
      // non-blocking
    }
  }
}

export function getLocalRecentlyViewedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_RECENT_VIEWED_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
