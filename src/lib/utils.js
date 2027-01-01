/**
 * Shared utility helpers (formatting, validation, sanitization, CSV export).
 */

export function formatCurrency(amount, symbol = '₹', currencyCode = 'INR') {
  const num = Number(amount);
  if (!Number.isFinite(num)) return `${symbol}0`;
  try {
    return new Intl.NumberFormat(currencyCode === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: currencyCode || 'INR',
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num);
  } catch {
    return `${symbol}${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
}

export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function computeDiscount(currentPrice, originalPrice) {
  const cur = Number(currentPrice);
  const orig = Number(originalPrice);
  if (!Number.isFinite(cur) || !Number.isFinite(orig) || orig <= cur || orig <= 0) return 0;
  return Math.round(((orig - cur) / orig) * 100);
}

export function isValidHttpsUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeRedirectUrl(value, allowedDomains = []) {
  if (!value || typeof value !== 'string') return false;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:') return false;
    if (!allowedDomains || allowedDomains.length === 0) return true;
    const host = u.hostname.toLowerCase();
    return allowedDomains.some((d) => {
      const clean = String(d).toLowerCase().trim();
      return clean && (host === clean || host.endsWith('.' + clean));
    });
  } catch {
    return false;
  }
}

export function formatDate(value, withTime = false) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function formatRelativeTime(value) {
  if (!value) return '';
  const d = new Date(value);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatDate(value);
}

export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function exportToCsv(filename, rows, columns) {
  if (!rows?.length) return;
  const escape = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const header = columns.map((c) => escape(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => escape(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(','));
  const csv = [header, ...body].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getAnonymousSessionId() {
  const key = 'ds_anon_sid';
  try {
    let sid = localStorage.getItem(key);
    if (!sid) {
      sid = `ds_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return `ds_mem_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function detectDeviceType() {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  if (/ipad|tablet|playbook|silk/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone|ipod/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function getProductPrimaryImage(product) {
  if (!product) return null;
  const images = product.product_images;
  if (Array.isArray(images) && images.length > 0) {
    const primary = images.find((i) => i.is_primary) || [...images].sort((a, b) => (a.display_order || 0) - (b.display_order || 0))[0];
    return primary?.image_url || null;
  }
  return product.image_url || null;
}

export function isExpired(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr).getTime() < Date.now();
}

export function setPageSeo({ title, description, canonicalUrl, ogImage }) {
  if (title) document.title = title;

  const setMeta = (selector, attr, name, content) => {
    if (!content) return;
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', description);
  setMeta('meta[property="og:image"]', 'property', 'og:image', ogImage);

  if (canonicalUrl) {
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', canonicalUrl);
  }
}

export function getLocalList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setLocalList(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}
