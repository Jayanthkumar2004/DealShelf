import { slugify, computeDiscount, isValidHttpsUrl, isSafeRedirectUrl } from './utils.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'buy', 'online', 'india',
  'best', 'price', 'lowest', 'deal', 'sale', 'offer', 'shop', 'order', 'free', 'shipping',
  'delivery', 'pack', 'set', 'new', 'original', 'official', 'store', 'at', 'on', 'in', 'of',
  'to', 'by', 'or', 'an', 'a', 'is', 'are', 'was', 'now', 'mrp', 'off', 'discount', 'rs', 'inr',
  'check', 'link', 'url', 'http', 'https', 'www', 'com', 'html', 'htm', 'ref', 'dp', 'gp', 'buy-now',
  'coupon', 'first', 'purchase', 'cashback', 'bank', 'card', 'extra', 'code', 'apply', 'effective',
]);

const STORE_SUFFIX_RE =
  /\s*([|\-–—:]\s*(amazon(\.in|\.com)?|flipkart(\.com)?|myntra(\.com)?|ajio(\.com)?|croma(\.com)?|meesho|nykaa|tatacliq|reliance\s*digital|buy\s+online.*|online\s+at\s+.*|best\s+price.*))+$/i;

const KNOWN_HOST_TO_STORE = [
  { match: /(^|\.)amazon\.(in|com)$|^amzn\.to$/i, name: 'amazon' },
  { match: /(^|\.)flipkart\.com$|^fkrt\.it$/i, name: 'flipkart' },
  { match: /(^|\.)myntra\.com$/i, name: 'myntra' },
  { match: /(^|\.)ajio\.com$/i, name: 'ajio' },
  { match: /(^|\.)croma\.com$/i, name: 'croma' },
];

// Conditional discount lines that MUST NEVER override the regular product current price
const CONDITIONAL_PRICE_RE =
  /\b(coupon|promo\s*code|first[\s-]*(?:purchase|order|time|user)|new[\s-]*user|bank\s*offer|credit\s*card|debit\s*card|hdfc|icici|sbi|axis|kotak|upi|paytm|cashback|emi|no[\s-]*cost|effective\s*price|after\s*(?:coupon|discount|offer|cashback)|extra\s*(?:₹|rs\.?|inr|\d+%)|get\s*it\s*for|best\s*price\s*[:\-]?\s*(?:₹|rs\.?|inr)|with\s*(?:offer|coupon|code|bank))\b/i;

const CATEGORY_KEYWORDS = [
  { keys: ['smartphone', 'mobile', 'iphone', 'galaxy s', 'galaxy m', 'galaxy a', 'redmi', 'oneplus', 'realme', 'pixel ', 'vivo ', 'oppo ', 'poco ', 'iqoo ', '5g phone', 'charger', 'power bank'], target: ['mobiles', 'mobile', 'smartphones'] },
  { keys: ['laptop', 'macbook', 'notebook', 'chromebook', 'ultrabook', 'thinkpad', 'vivobook', 'ideapad', 'pavilion', 'inspiron', 'gaming laptop'], target: ['laptops', 'laptop'] },
  { keys: ['shoe', 'shoes', 'sneaker', 'sneakers', 'running shoe', 'loafer', 'sandal', 'slipper', 'boot', 'boots', 'footwear', 'flip-flop', 'heel', 'heels', 'sports shoe'], target: ['shoes', 'footwear'] },
  { keys: ['smartwatch', 'smart watch', 'fitness band', 'smart band', 'earbud', 'earbuds', 'airpods', 'tws', 'smart bulb', 'smart plug', 'smart home', 'echo dot', 'fire tv', 'tracker'], target: ['smart-gadgets', 'smart gadgets', 'gadgets'] },
  { keys: ['headphone', 'headphones', 'speaker', 'soundbar', 'camera', 'dslr', 'mirrorless', 'television', 'smart tv', 'monitor', 'keyboard', 'mouse', 'tablet', 'ipad', 'router', 'microphone', 'tripod', 'hard drive', 'ssd', 'pendrive', 'bluetooth'], target: ['electronics'] },
  { keys: ['kurti', 'kurta set women', 'saree', 'sari', 'lehenga', 'salwar', 'dupatta', 'gown', 'women dress', "women's", 'womens ', ' women ', 'for women', 'ladies', 'crop top', 'blouse', 'skirt', 'bra', 'leggings', 'handbag'], target: ['womens-fashion', "women's fashion", 'women'] },
  { keys: ['men shirt', 'men t-shirt', 'men casual', 'men formal', "men's", 'mens ', ' men ', 'for men', 'chino', 'mens jeans', 'boxer', 'kurta men', 'mens jacket', 'polo t-shirt', 'men polo', 'menswear'], target: ['mens-fashion', "men's fashion", 'men'] },
  { keys: ['shirt', 't-shirt', 'tshirt', 'jeans', 'trouser', 'hoodie', 'jacket', 'sweater', 'dress', 'apparel', 'cotton', 'denim', 'kurta', 'slim fit', 'regular fit', 'oversized'], target: ['fashion'] },
  { keys: ['serum', 'moisturizer', 'sunscreen', 'shampoo', 'conditioner', 'face wash', 'lipstick', 'foundation', 'perfume', 'deodorant', 'skincare', 'trimmer', 'grooming', 'hair dryer', 'straightener', 'makeup', 'lotion', 'cream'], target: ['beauty'] },
  { keys: ['mixer', 'grinder', 'air fryer', 'kettle', 'cookware', 'pan', 'pressure cooker', 'bottle', 'flask', 'bedsheet', 'pillow', 'curtain', 'lamp', 'kitchen', 'vacuum', 'iron', 'toaster', 'blender', 'microwave', 'refrigerator', 'washing machine', 'ac ', 'fan'], target: ['home-kitchen', 'home & kitchen', 'home'] },
  { keys: ['watch', 'wristwatch', 'analog watch', 'wallet', 'belt', 'sunglass', 'sunglasses', 'backpack', 'bag', 'luggage', 'cap', 'eyewear', 'jewellery', 'bracelet', 'necklace', 'ring', 'earring'], target: ['accessories'] },
];

const SUBCATEGORY_PATTERNS = [
  'printed casual shirt', 'slim fit casual shirt', 'casual shirt', 'formal shirt', 'polo t-shirt',
  'graphic t-shirt', 'oversized t-shirt', 't-shirt', 'running shoes', 'sports shoes', 'sneakers',
  'wireless headphones', 'noise cancelling headphones', 'headphones', 'earbuds', 'smartwatch',
  'gaming laptop', 'laptop', 'smartphone', 'kurta set', 'kurti', 'saree', 'hoodie', 'jacket',
  'jeans', 'trousers', 'backpack', 'wrist watch', 'air fryer', 'mixer grinder', 'trimmer',
];

const KNOWN_BRAND_TOKENS = [
  'HIGHLANDER', 'Mast & Harbour', 'Roadster', 'HRX', 'WROGN', 'SNITCH', 'Dennis Lingo',
  'The Souled Store', 'Bewakoof', 'U.S. Polo Assn.', 'Allen Solly', 'Van Heusen',
  'Peter England', 'Louis Philippe', 'Jack & Jones', 'Tommy Hilfiger', "Levi's", 'Levis',
  'Puma', 'Nike', 'Adidas', 'Reebok', 'Skechers', 'Campus', 'Woodland', 'Bata', 'Red Tape',
  'H&M', 'ZARA', 'Mango', 'Libas', 'Biba', 'W for Woman', 'Aurelia', 'Tokyo Talkies',
  'Sony', 'Apple', 'Samsung', 'OnePlus', 'Redmi', 'Xiaomi', 'Realme', 'Motorola', 'Vivo',
  'Oppo', 'Google', 'Nothing', 'iQOO', 'POCO', 'boAt', 'Noise', 'JBL', 'Bose', 'Sennheiser',
  'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'MSI', 'Logitech', 'Philips', 'Bosch', 'LG',
  'Whirlpool', 'Prestige', 'Bajaj', 'Havells', 'Crompton', 'Minimalist', 'Lakme', "L'Oreal",
  'Nivea', 'Mamaearth', 'Fastrack', 'Titan', 'Casio', 'Fossil', 'Timex', 'American Tourister',
];

const SPEC_KEY_PATTERNS = [
  'brand', 'model', 'color', 'colour', 'size', 'fit', 'fabric', 'material', 'pattern',
  'sleeve', 'collar', 'neck', 'occasion', 'length', 'weight', 'dimensions', 'capacity',
  'ram', 'memory', 'storage', 'ssd', 'hdd', 'processor', 'cpu', 'gpu', 'display', 'screen',
  'resolution', 'refresh rate', 'battery', 'charging', 'camera', 'connectivity', 'bluetooth',
  'wifi', 'ports', 'os', 'operating system', 'warranty', 'country of origin', 'power',
  'voltage', 'wattage', 'noise cancellation', 'water resistance', 'driver', 'frequency',
  'style', 'heel height', 'sole', 'closure', 'wash care', 'gender', 'print', 'weave',
];

const KNOWN_IMAGE_CDN_RE =
  /(assets\.myntassets\.com|m\.media-amazon\.com\/images|images-na\.ssl-images-amazon\.com|images-eu\.ssl-images-amazon\.com|rukminim\d*\.flixcart\.com\/image|assets\.ajio\.com\/medias|ajio\.com\/medias|images\.unsplash\.com|res\.cloudinary\.com|cdn\.shopify\.com|i\.imgur\.com|lh\d+\.googleusercontent\.com|media\.croma\.com\/image)/i;

export function isLikelyImageUrl(rawUrl) {
  if (!isValidHttpsUrl(rawUrl)) return false;
  try {
    const u = new URL(rawUrl.trim());
    const full = u.toString();
    if (/\.(jpe?g|png|webp|avif|gif|bmp)(\?.*)?$/i.test(u.pathname + u.search)) return true;
    if (KNOWN_IMAGE_CDN_RE.test(full)) return true;
    if (/\/(images?|media|photos?|pics?|assets\/images)\//i.test(u.pathname) && !/\.(html?|php|aspx)$/i.test(u.pathname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const u = new URL(url.trim());
    u.hash = '';
    return u.toString();
  } catch {
    return url.trim();
  }
}

export function dedupeImages(list = []) {
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item?.image_url;
    const clean = normalizeImageUrl(raw);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push({
      ...(typeof item === 'object' && item !== null ? item : {}),
      image_url: clean,
      is_primary: Boolean(typeof item === 'object' && item?.is_primary),
    });
  }
  if (result.length > 0 && !result.some((img) => img.is_primary)) {
    result[0].is_primary = true;
  }
  return result;
}

function cleanTitle(raw) {
  if (!raw) return '';
  let t = String(raw)
    .replace(/\s+/g, ' ')
    .replace(STORE_SUFFIX_RE, '')
    .replace(/^(buy|shop|order)\s+/i, '')
    .replace(/^[|\-–—:]+\s*|\s*[|\-–—:]+$/g, '')
    .trim();
  t = t.replace(/\s+,/g, ',').replace(/,\s*$/g, '').trim();
  return t.slice(0, 160);
}

function toTitleCase(str) {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length <= 2 && /^(of|in|at|by|to|on|or|a|an)$/i.test(word)) return word.toLowerCase();
      if (/^[A-Z0-9]{2,12}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function titleFromUrlSlug(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const segments = u.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    const candidate = segments
      .filter(
        (seg) =>
          !/^(dp|gp|product|products|p|item|buy|shop|ref|s|pd)$/i.test(seg) &&
          !/^[A-Z0-9]{8,12}$/.test(seg) &&
          !/^\d+$/.test(seg) &&
          !/^itm[a-z0-9]+$/i.test(seg) &&
          seg.length >= 6
      )
      .sort((a, b) => b.split(/[-_]/).length - a.split(/[-_]/).length)[0];

    if (!candidate) return '';
    const words = decodeURIComponent(candidate)
      .replace(/\.(html?|php|aspx)$/i, '')
      .replace(/[-_+]+/g, ' ')
      .replace(/\band\b/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();

    if (words.length < 4) return '';
    return cleanTitle(toTitleCase(words));
  } catch {
    return '';
  }
}

function extractBrandFromUrlPath(rawUrl) {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const segments = u.pathname.split('/').map((s) => s.trim()).filter(Boolean);
    if (host.includes('myntra.com') && segments.length >= 4 && segments[segments.length - 1] === 'buy') {
      const b = decodeURIComponent(segments[1]).replace(/[-_]+/g, ' ').replace(/\band\b/gi, '&').trim();
      if (b && b.length >= 2) return b;
    }
    return '';
  } catch {
    return '';
  }
}

function extractUrls(text) {
  if (!text) return [];
  // Allow commas inside URLs (Myntra/Cloudinary transforms like /h_720,q_90,w_540/)
  const matches = text.match(/https?:\/\/[^\s;"'<>)\]]+/gi) || [];
  const unique = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?]+$/g, '');
    if (isValidHttpsUrl(cleaned) && !unique.includes(cleaned)) unique.push(cleaned);
  }
  return unique;
}

function extractImageUrlsFromText(text) {
  if (!text) return [];
  const allUrls = extractUrls(text);
  const imgLines = text.split('\n').filter((l) => /^\s*(?:image|img|photo|thumbnail|pic)(?:\s*urls?|\s*\d*)?\s*[:=\-]/i.test(l));
  const urlsOnImgLines = new Set(imgLines.flatMap((l) => extractUrls(l)));
  return allUrls.filter((u) => isLikelyImageUrl(u) || urlsOnImgLines.has(u));
}

function matchStoreFromUrl(rawUrl, stores = []) {
  if (!rawUrl || !stores.length) return null;
  let host = '';
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }

  for (const s of stores) {
    const domains = Array.isArray(s.allowed_domains) ? s.allowed_domains : [];
    if (
      domains.some((d) => {
        const clean = String(d || '').toLowerCase().trim();
        return clean && (host === clean || host.endsWith('.' + clean));
      })
    ) {
      return s;
    }
  }

  for (const entry of KNOWN_HOST_TO_STORE) {
    if (entry.match.test(host)) {
      const hit = stores.find(
        (s) => s.slug?.toLowerCase().includes(entry.name) || s.name?.toLowerCase().includes(entry.name)
      );
      if (hit) return hit;
    }
  }

  const hostBase = host.replace(/^www\./, '').split('.')[0];
  return (
    stores.find((s) => s.slug?.toLowerCase() === hostBase || s.name?.toLowerCase().replace(/\s+/g, '') === hostBase) ||
    null
  );
}

/**
 * Finds existing database brand match OR detected custom brand name (e.g. HIGHLANDER).
 */
function resolveBrand({ corpus, title, prompt, primaryUrl, brands = [], explicitMetaBrand = '' }) {
  const promptBrandMatch = (prompt || '').match(/^\s*brand\s*[:=\-]\s*([^\n,|]+)$/im);
  const candidateExplicit = (promptBrandMatch?.[1] || explicitMetaBrand || '').trim();

  const findInDb = (name) => {
    if (!name || !brands.length) return null;
    const lcName = name.toLowerCase().trim();
    return brands.find((b) => b.name.toLowerCase() === lcName || b.slug?.toLowerCase() === slugify(lcName)) || null;
  };

  if (candidateExplicit) {
    const dbHit = findInDb(candidateExplicit);
    if (dbHit) return { brand: dbHit, detectedName: dbHit.name, isCustom: false, source: 'extracted' };
    return { brand: null, detectedName: candidateExplicit, isCustom: true, source: 'extracted' };
  }

  const lcCorpus = ` ${corpus.toLowerCase()} `;
  const sortedDb = [...brands].sort((a, b) => b.name.length - a.name.length);
  for (const b of sortedDb) {
    const name = b.name.trim().toLowerCase();
    if (!name) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(lcCorpus)) {
      return { brand: b, detectedName: b.name, isCustom: false, source: 'extracted' };
    }
  }

  const sortedKnown = [...KNOWN_BRAND_TOKENS].sort((a, b) => b.length - a.length);
  for (const kb of sortedKnown) {
    const escaped = kb.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(lcCorpus)) {
      const dbHit = findInDb(kb);
      if (dbHit) return { brand: dbHit, detectedName: dbHit.name, isCustom: false, source: 'extracted' };
      return { brand: null, detectedName: kb, isCustom: true, source: 'extracted' };
    }
  }

  const urlBrandRaw = extractBrandFromUrlPath(primaryUrl);
  if (urlBrandRaw) {
    const dbHit = findInDb(urlBrandRaw);
    if (dbHit) return { brand: dbHit, detectedName: dbHit.name, isCustom: false, source: 'derived' };
    return { brand: null, detectedName: toTitleCase(urlBrandRaw), isCustom: true, source: 'derived' };
  }

  const capsMatch = (title || '').match(/^([A-Z][A-Z0-9&'.-]{2,18})\s+(?:Men|Women|Boys|Girls|Unisex|Kids|\w+)/);
  if (capsMatch?.[1] && !/^(NEW|BUY|GET|HOT|TOP|SALE|FREE|BEST|MRP|OFF|USB|LED|HD|LCD|TWS|PRO)$/.test(capsMatch[1])) {
    const dbHit = findInDb(capsMatch[1]);
    if (dbHit) return { brand: dbHit, detectedName: dbHit.name, isCustom: false, source: 'extracted' };
    return { brand: null, detectedName: capsMatch[1], isCustom: true, source: 'needs_review' };
  }

  return { brand: null, detectedName: '', isCustom: false, source: 'missing' };
}

function matchCategory(corpus, categories = []) {
  if (!categories.length) return { category: null, subcategory: '' };
  const lc = ` ${corpus.toLowerCase()} `;

  const subcategory = SUBCATEGORY_PATTERNS.find((p) => lc.includes(p)) || '';

  const byExact = [...categories]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => {
      const n = c.name.toLowerCase();
      if (n === 'other') return false;
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i').test(lc);
    });
  if (byExact) return { category: byExact, subcategory: subcategory ? toTitleCase(subcategory) : '' };

  let bestMatch = null;
  let bestScore = 0;
  for (const rule of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const kw of rule.keys) {
      if (lc.includes(kw)) score += kw.length >= 8 ? 2 : 1;
    }
    // Prefer specific gender categories (Men's / Women's Fashion) over generic Fashion when gender is explicit
    if (score > 0 && (rule.target.includes('mens-fashion') || rule.target.includes('womens-fashion'))) {
      score += 4;
    }
    if (score > bestScore) {
      const cat = categories.find((c) =>
        rule.target.some((t) => c.slug?.toLowerCase() === t || c.name.toLowerCase() === t)
      );
      if (cat) {
        bestScore = score;
        bestMatch = cat;
      }
    }
  }
  return { category: bestMatch, subcategory: subcategory ? toTitleCase(subcategory) : '' };
}

function parsePriceNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const num = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(num) && num > 0 && num < 10_000_000 ? num : null;
}

/**
 * Separates regular product prices from conditional coupon / first-purchase / bank offer prices.
 * Never lets a conditional coupon price (e.g. ₹255) overwrite the real current price (₹405).
 */
function extractPrices(text) {
  if (!text) {
    return {
      currentPrice: null,
      originalPrice: null,
      statedDiscount: null,
      couponNote: '',
      conflictNote: '',
    };
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const regularLines = [];
  const conditionalLines = [];

  for (const line of lines) {
    const splitIdx = line.search(
      /(?:[.,;|]\s*|\s+(?:or|plus|extra|get\s+it|apply)\s+)(?=[^.\n]*\b(?:coupon|first[\s-]*(?:purchase|order|time)|new[\s-]*user|bank\s*offer|cashback|effective\s*price|after\s*coupon))/i
    );
    if (splitIdx > 0) {
      regularLines.push(line.slice(0, splitIdx).trim());
      conditionalLines.push(line.slice(splitIdx).replace(/^[.,;|\s]+/, '').trim());
    } else if (CONDITIONAL_PRICE_RE.test(line) && !/\b(mrp|current\s*price|selling\s*price|regular\s*price)\b/i.test(line)) {
      conditionalLines.push(line);
    } else {
      regularLines.push(line);
    }
  }

  const regularText = regularLines.join('\n');
  const couponNote = conditionalLines.length > 0 ? conditionalLines.join(' | ').slice(0, 180) : '';

  let currentPrice = null;
  let originalPrice = null;
  let statedDiscount = null;
  let conflictNote = '';

  const discMatch = regularText.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  if (discMatch) {
    const pct = Number(discMatch[1]);
    if (pct > 0 && pct < 100) statedDiscount = pct;
  }

  const mrpRe = /(?:mrp|original\s*price|list\s*price|was|actual\s*price|m\.r\.p\.?)\s*[:=\-]?\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i;
  const mrpHit = regularText.match(mrpRe) || text.match(mrpRe);
  if (mrpHit) originalPrice = parsePriceNumber(mrpHit[1]);

  const curRe = /(?:current\s*price|selling\s*price|regular\s*price|offer\s*price|deal\s*price|sale\s*price|price|now|at|only|for)\s*[:=\-]?\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i;
  const curHit = regularText.match(curRe);
  if (curHit) {
    const parsed = parsePriceNumber(curHit[1]);
    const matchStart = curHit.index ?? 0;
    const prefix = regularText.slice(Math.max(0, matchStart - 12), matchStart).toLowerCase();
    if (!/(original|list|actual)\s*$/.test(prefix)) {
      currentPrice = parsed;
    }
  }

  const currencyMatches = [...regularText.matchAll(/(?:₹|rs\.?|inr|\$)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*\/-/gi)]
    .map((m) => parsePriceNumber(m[1] || m[2]))
    .filter((n) => n !== null);

  const uniqueRegularPrices = [...new Set(currencyMatches)].sort((a, b) => a - b);

  if (uniqueRegularPrices.length >= 2) {
    if (currentPrice === null) currentPrice = uniqueRegularPrices[0];
    if (originalPrice === null) originalPrice = uniqueRegularPrices[uniqueRegularPrices.length - 1];
    if (uniqueRegularPrices.length >= 3) {
      conflictNote = `Multiple prices detected (${uniqueRegularPrices.join(', ')}). Confirm regular selling price vs MRP.`;
    }
  } else if (uniqueRegularPrices.length === 1 && currentPrice === null) {
    if (originalPrice === null || uniqueRegularPrices[0] !== originalPrice) {
      currentPrice = uniqueRegularPrices[0];
    }
  }

  if (currentPrice !== null && originalPrice !== null && originalPrice < currentPrice) {
    const maxP = Math.max(currentPrice, originalPrice);
    const minP = Math.min(currentPrice, originalPrice);
    currentPrice = minP;
    originalPrice = maxP;
    conflictNote = conflictNote || 'Current price and MRP appeared inverted — swapped to lower/higher. Please verify.';
  } else if (currentPrice !== null && originalPrice !== null && originalPrice === currentPrice) {
    originalPrice = null;
  }

  return { currentPrice, originalPrice, statedDiscount, couponNote, conflictNote };
}

function extractAvailability(text) {
  if (!text) return '';
  const lc = text.toLowerCase();
  if (/(out\s*of\s*stock|sold\s*out|currently\s*unavailable|unavailable)/.test(lc)) return 'out_of_stock';
  if (/(limited\s*stock|few\s*left|only\s+\d+\s+left|hurry)/.test(lc)) return 'limited';
  if (/(in\s*stock|available\s*now)/.test(lc)) return 'in_stock';
  return '';
}

function extractTitleFromPrompt(prompt, primaryUrl) {
  if (!prompt) return '';
  const lines = prompt
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const m = line.match(/^(?:product\s*title|title|product\s*name|product|item)\s*[:\-]\s*(.+)$/i);
    if (m?.[1]) return cleanTitle(m[1]);
  }

  const firstCandidate = lines.find((line) => {
    if (/^https?:\/\//i.test(line)) return false;
    if (/^[a-z\s]{2,22}:\s*.+$/i.test(line) && !/^(title|product)/i.test(line)) return false;
    if (CONDITIONAL_PRICE_RE.test(line) && line.split(/\s+/).length <= 12) return false;
    return true;
  });
  if (!firstCandidate) return '';

  let cleaned = firstCandidate
    .replace(primaryUrl || '', '')
    .replace(/https?:\/\/[^\s]+/gi, '')
    .replace(/\b(?:deal\s*price|offer\s*price|sale\s*price|current\s*price|selling\s*price|price|mrp|original\s*price|was|now|only|at)\s*[:=\-]?\s*(?:₹|rs\.?|inr|\$)?\s*[\d,]+(?:\.\d{1,2})?/gi, '')
    .replace(/(?:₹|rs\.?|inr|\$)\s*[\d,]+(?:\.\d{1,2})?/gi, '')
    .replace(/\d{1,2}\s*%\s*(?:off|discount)/gi, '')
    .replace(/\b(in stock|out of stock|sold out|limited stock|price verified|featured|trending|best deal|draft|published)\b/gi, '')
    .replace(/[()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  cleaned = cleaned.replace(/^[,.\-–—:|]+|[,.\-–—:|]+$/g, '').trim();
  if (cleaned.split(/\s+/).length >= 2) return cleanTitle(cleaned);
  return '';
}

function extractSpecs(prompt, metaSpecs = {}, subcategory = '') {
  const specs = {};
  if (metaSpecs && typeof metaSpecs === 'object') {
    Object.entries(metaSpecs).forEach(([k, v]) => {
      if (k && v) specs[k.trim()] = String(v).trim();
    });
  }

  if (prompt) {
    const lines = prompt.split('\n');
    const skipKeys = new Set([
      'title', 'product', 'product title', 'product name', 'slug', 'url', 'link',
      'affiliate url', 'price', 'mrp', 'current price', 'original price', 'selling price',
      'best price', 'coupon', 'coupon price', 'store', 'category', 'availability', 'status',
      'badge', 'deal badge', 'tags', 'image', 'images', 'image url', 'image urls',
      'short description', 'description', 'full description',
    ]);

    for (const rawLine of lines) {
      const line = rawLine.replace(/^[-*•]\s*/, '').trim();
      if (!line || /^https?:\/\//i.test(line)) continue;
      if (CONDITIONAL_PRICE_RE.test(line)) continue;
      const match = line.match(/^([A-Za-z][A-Za-z0-9\s/&()]{1,28})\s*[:=]\s*(.+)$/);
      if (!match) continue;
      const key = match[1].trim();
      const val = match[2].trim();
      if (skipKeys.has(key.toLowerCase()) || /^https?:\/\//i.test(val) || !val) continue;
      if (val.length <= 120) {
        specs[toTitleCase(key)] = val;
      }
    }

    const inlinePatterns = [
      { key: 'RAM', re: /\b(\d{1,2}\s*GB)\s*RAM\b/i },
      { key: 'Storage', re: /\b(\d{2,4}\s*(?:GB|TB))\s*(?:SSD|HDD|ROM|Storage|Internal)\b/i },
      { key: 'Battery', re: /\b(\d{1,2}(?:\.\d+)?\s*(?:hours?|hrs?))\s*(?:battery|playback|backup)\b/i },
      { key: 'Warranty', re: /\b(\d+\s*(?:year|yr|month|mo)s?)\s*warranty\b/i },
      { key: 'Connectivity', re: /\b(Bluetooth\s*\d(?:\.\d)?)\b/i },
      { key: 'Display', re: /\b(\d(?:\.\d{1,2})?\s*(?:-|\s)?(?:inch|in|"))\s*(?:AMOLED|OLED|LCD|IPS|FHD\+?|HD|Display|Screen)\b/i },
      { key: 'Fit', re: /\b((?:Slim|Regular|Relaxed|Oversized|Tailored|Skinny)\s+Fit)\b/i },
      { key: 'Material', re: /\b(100%\s*Cotton|Pure\s*Cotton|Cotton\s*Blend|Polyester|Linen|Denim|Leather|Stainless\s*Steel|Silicone)\b/i },
    ];
    for (const p of inlinePatterns) {
      if (specs[p.key]) continue;
      const m = prompt.match(p.re);
      if (m?.[1]) specs[p.key] = m[1].trim();
    }

    for (const rawLine of lines) {
      const m = rawLine.trim().match(/^([A-Za-z][A-Za-z\s]{1,22})\s+[-–]\s+(.+)$/);
      if (!m) continue;
      const k = m[1].trim().toLowerCase();
      if (SPEC_KEY_PATTERNS.includes(k) && !specs[toTitleCase(k)]) {
        specs[toTitleCase(k)] = m[2].trim().slice(0, 120);
      }
    }
  }

  if (subcategory && !specs['Type']) {
    specs['Type'] = subcategory;
  }

  return Object.entries(specs)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

function buildTags({ title, brandName, categoryName, subcategory, storeName, prompt }) {
  const tags = [];
  const add = (t) => {
    const clean = String(t || '').toLowerCase().replace(/[^a-z0-9\s&-]/g, '').trim();
    if (clean.length < 2 || STOP_WORDS.has(clean) || tags.includes(clean)) return;
    tags.push(clean);
  };

  if (brandName) add(brandName);
  if (categoryName) add(categoryName);
  if (subcategory) add(subcategory);
  if (storeName) add(storeName);

  const tokens = `${title} ${prompt || ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

  for (const w of tokens) {
    add(w);
    if (tags.length >= 10) break;
  }
  return tags.slice(0, 10).join(', ');
}

function buildDescriptions({
  title,
  brandName,
  categoryName,
  storeName,
  currentPrice,
  originalPrice,
  discountPercent,
  couponNote,
  specsText,
  metaDescription,
  currencySymbol = '₹',
}) {
  if (!title) return { shortDesc: '', fullDesc: '' };

  const bits = [];
  if (brandName) bits.push(brandName);
  if (categoryName) bits.push(categoryName.toLowerCase());
  const subject = bits.length ? `${title} (${bits.join(' · ')})` : title;

  let shortDesc = '';
  if (metaDescription && metaDescription.length >= 25 && metaDescription.length <= 180) {
    shortDesc = cleanTitle(metaDescription);
  } else {
    const priceNote =
      currentPrice !== null && originalPrice !== null && discountPercent > 0
        ? ` Listed at ${currencySymbol}${currentPrice.toLocaleString('en-IN')} (${discountPercent}% off MRP ${currencySymbol}${originalPrice.toLocaleString('en-IN')}).`
        : currentPrice !== null
        ? ` Listed at ${currencySymbol}${currentPrice.toLocaleString('en-IN')}.`
        : '';
    shortDesc = `${subject}${storeName ? ` available via ${storeName}` : ''}.${priceNote}`.trim().slice(0, 180);
  }

  const lines = [];
  lines.push(metaDescription && metaDescription.length > 40 ? cleanTitle(metaDescription) : `Explore ${subject}${storeName ? ` on ${storeName}` : ''}.`);
  if (currentPrice !== null) {
    if (originalPrice !== null && discountPercent > 0) {
      lines.push(
        `Current regular listed price is ${currencySymbol}${currentPrice.toLocaleString('en-IN')} against an MRP of ${currencySymbol}${originalPrice.toLocaleString('en-IN')} (${discountPercent}% off). Please confirm final price and availability on the retailer page before ordering.`
      );
    } else {
      lines.push(
        `Current regular listed price is ${currencySymbol}${currentPrice.toLocaleString('en-IN')}. Please confirm final price and availability on the retailer page before ordering.`
      );
    }
  }
  if (couponNote) {
    lines.push(`Separate conditional offer noted (not included in regular discount): ${couponNote}`);
  }
  const specLines = specsText ? specsText.split('\n').filter(Boolean) : [];
  if (specLines.length > 0) {
    lines.push('Key Details:\n' + specLines.slice(0, 8).map((s) => `• ${s}`).join('\n'));
  }

  return { shortDesc, fullDesc: lines.join('\n\n').trim() };
}

function extractExtraStoreLinks({ prompt, primaryUrl, imageUrlSet, stores, primaryStoreId }) {
  const urls = extractUrls(prompt).filter(
    (u) => normalizeImageUrl(u) !== normalizeImageUrl(primaryUrl) && !imageUrlSet.has(normalizeImageUrl(u))
  );
  if (!urls.length) return [];

  const links = [];
  const promptLines = (prompt || '').split('\n');
  for (const url of urls) {
    if (isLikelyImageUrl(url)) continue;
    const matchedStore = matchStoreFromUrl(url, stores);
    if (matchedStore && matchedStore.id === primaryStoreId && links.length === 0) continue;

    const hostLine = promptLines.find((l) => l.includes(url)) || '';
    const linePrices = extractPrices(hostLine);

    links.push({
      store_id: matchedStore?.id || '',
      affiliate_url: url,
      price: linePrices.currentPrice !== null ? String(linePrices.currentPrice) : '',
      original_price: linePrices.originalPrice !== null ? String(linePrices.originalPrice) : '',
      price_verified: false,
    });
  }
  return links;
}

/**
 * Custom zero-cost Mini AI Product Parser.
 * Accurate status taxonomy: extracted | derived | needs_review | missing | required_missing
 */
export function parseProductInput({
  prompt = '',
  productUrl = '',
  fetchedMeta = null,
  imageUrls = [],
  uploadedImages = [],
  categories = [],
  brands = [],
  stores = [],
  currencySymbol = '₹',
}) {
  const imageUrlsFromPrompt = extractImageUrlsFromText(prompt);
  const imageUrlSet = new Set(imageUrlsFromPrompt.map(normalizeImageUrl));

  const promptProductUrls = extractUrls(prompt).filter(
    (u) => !imageUrlSet.has(normalizeImageUrl(u)) && !isLikelyImageUrl(u)
  );
  const primaryUrl = isValidHttpsUrl(productUrl.trim())
    ? productUrl.trim()
    : promptProductUrls[0] || '';

  // 1. Title
  const metaTitle = cleanTitle(fetchedMeta?.title || '');
  const promptTitle = extractTitleFromPrompt(prompt, primaryUrl);
  const urlTitle = primaryUrl ? titleFromUrlSlug(primaryUrl) : '';
  const title = promptTitle || metaTitle || urlTitle || '';
  const titleStatus = promptTitle || metaTitle ? 'extracted' : urlTitle ? 'derived' : 'required_missing';

  // 2. Slug
  const slug = title ? slugify(title) : '';

  // 3. Affiliate Store & Approved Domain Validation
  const matchedStore =
    matchStoreFromUrl(primaryUrl, stores) ||
    stores.find((s) => prompt.toLowerCase().includes(s.name.toLowerCase())) ||
    null;

  const domainApproved =
    primaryUrl && matchedStore?.allowed_domains?.length > 0
      ? isSafeRedirectUrl(primaryUrl, matchedStore.allowed_domains)
      : true;

  // 4. Corpus for Brand & Category
  const corpus = [title, fetchedMeta?.description || '', prompt, primaryUrl].filter(Boolean).join(' ');

  const brandResult = resolveBrand({
    corpus,
    title,
    prompt,
    primaryUrl,
    brands,
    explicitMetaBrand: fetchedMeta?.brand || '',
  });
  const { category: matchedCategory, subcategory } = matchCategory(corpus, categories);

  // 5. Regular Prices (strictly excluding conditional coupon/first-purchase prices!)
  const promptPrices = extractPrices(prompt);
  const currentPrice =
    promptPrices.currentPrice !== null
      ? promptPrices.currentPrice
      : fetchedMeta?.currentPrice ?? null;

  let originalPrice =
    promptPrices.originalPrice !== null
      ? promptPrices.originalPrice
      : fetchedMeta?.originalPrice ?? null;

  if (currentPrice !== null && originalPrice !== null && originalPrice <= currentPrice) {
    originalPrice = null;
  }

  // CRITICAL: Always compute regular Discount % strictly from ((Original - Current) / Original) * 100
  const calculatedDiscount =
    currentPrice !== null && originalPrice !== null && originalPrice > currentPrice
      ? computeDiscount(currentPrice, originalPrice)
      : 0;

  const discountConflict =
    calculatedDiscount > 0 &&
    promptPrices.statedDiscount !== null &&
    Math.abs(calculatedDiscount - promptPrices.statedDiscount) > 2;

  const discountPercent = calculatedDiscount > 0 ? calculatedDiscount : 0;

  // 6. Availability (only when reliably available)
  const extractedAvail = extractAvailability(prompt) || fetchedMeta?.availability || '';
  const availability = extractedAvail || 'unknown';

  // 7. Deal Badge (only from verified regular discount formula or explicit badge line)
  const explicitBadgeMatch = prompt.match(/(?:deal\s*badge|badge)\s*[:\-]\s*([^\n,]+)/i);
  const badgeText = explicitBadgeMatch?.[1]?.trim()
    ? explicitBadgeMatch[1].trim().slice(0, 32)
    : discountPercent >= 10
    ? `${discountPercent}% OFF`
    : '';

  // 8. Specifications (never invented from images)
  const specsText = extractSpecs(prompt, fetchedMeta?.specs || {}, subcategory);

  // 9. Tags
  const tagsText = buildTags({
    title,
    brandName: brandResult.detectedName || '',
    categoryName: matchedCategory?.name || '',
    subcategory,
    storeName: matchedStore?.name || '',
    prompt,
  });

  // 10. Descriptions
  const { shortDesc, fullDesc } = buildDescriptions({
    title,
    brandName: brandResult.detectedName || '',
    categoryName: matchedCategory?.name || '',
    storeName: matchedStore?.name || '',
    currentPrice,
    originalPrice,
    discountPercent,
    couponNote: promptPrices.couponNote,
    specsText,
    metaDescription: fetchedMeta?.description || '',
    currencySymbol,
  });

  // 11. Images (uploaded + fetched + pasted + ALL valid image URLs in prompt, deduplicated)
  const combinedImages = dedupeImages([
    ...uploadedImages,
    ...(fetchedMeta?.images || []).map((url) => ({ image_url: url, is_primary: false })),
    ...imageUrls.map((url) => ({ image_url: url, is_primary: false })),
    ...imageUrlsFromPrompt.map((url) => ({ image_url: url, is_primary: false })),
  ]);

  // 12. Extra Store Comparison Links (excluding image URLs)
  const extraLinks = extractExtraStoreLinks({
    prompt,
    primaryUrl,
    imageUrlSet,
    stores,
    primaryStoreId: matchedStore?.id || '',
  });

  // 13. Conservative boolean flags (NEVER auto-enable without explicit evidence)
  const lcPrompt = prompt.toLowerCase();
  const priceVerified = /\b(price\s*verified|verified\s*price)\b/i.test(lcPrompt);
  const isFeatured = /\bfeatured\b/i.test(lcPrompt);
  const isTrending = /\btrending\b/i.test(lcPrompt);
  const isBestDeal = /\bbest\s*deal\b/i.test(lcPrompt);

  // Accurate 4-state status taxonomy: extracted | derived | needs_review | missing (plus required_missing)
  const priceHasConflict = Boolean(promptPrices.conflictNote || promptPrices.couponNote || discountConflict);
  const statuses = {
    title: { label: 'Product Title', status: titleStatus },
    slug: { label: 'URL Slug', status: slug ? 'derived' : 'missing' },
    category_id: { label: 'Category', status: matchedCategory ? 'derived' : 'missing' },
    brand_id: {
      label: 'Brand',
      status: brandResult.brand
        ? brandResult.source
        : brandResult.isCustom
        ? 'needs_review'
        : 'missing',
    },
    primary_store_id: {
      label: 'Affiliate Store',
      status: matchedStore ? (domainApproved ? 'extracted' : 'needs_review') : 'missing',
    },
    affiliate_url: {
      label: 'Affiliate URL',
      status: !primaryUrl ? 'required_missing' : domainApproved ? 'extracted' : 'needs_review',
    },
    current_price: {
      label: 'Current Price',
      status: currentPrice === null ? 'required_missing' : priceHasConflict ? 'needs_review' : 'extracted',
    },
    original_price: {
      label: 'Original Price (MRP)',
      status: originalPrice !== null ? 'extracted' : 'missing',
    },
    availability: {
      label: 'Availability',
      status: extractedAvail ? 'extracted' : 'needs_review',
    },
    status: { label: 'Status (Draft)', status: 'derived' },
    badge_text: {
      label: 'Deal Badge',
      status: badgeText ? (explicitBadgeMatch ? 'extracted' : 'derived') : 'missing',
    },
    tags_text: { label: 'Tags', status: tagsText ? 'derived' : 'missing' },
    price_verified: { label: 'Price Verified', status: priceVerified ? 'extracted' : 'missing' },
    is_featured: { label: 'Featured', status: isFeatured ? 'extracted' : 'missing' },
    is_trending: { label: 'Trending', status: isTrending ? 'extracted' : 'missing' },
    is_best_deal: { label: 'Best Deal', status: isBestDeal ? 'extracted' : 'missing' },
    short_description: { label: 'Short Description', status: shortDesc ? 'derived' : 'missing' },
    description: { label: 'Full Description', status: fullDesc ? 'derived' : 'missing' },
    specs_text: { label: 'Specifications', status: specsText ? 'extracted' : 'missing' },
    images: { label: 'Product Images', status: combinedImages.length > 0 ? 'extracted' : 'missing' },
    extraLinks: { label: 'Comparison Links', status: extraLinks.length > 0 ? 'extracted' : 'missing' },
  };

  const missingMandatory = [];
  if (!title) missingMandatory.push('title');
  if (!primaryUrl) missingMandatory.push('affiliate_url');
  if (currentPrice === null) missingMandatory.push('current_price');

  const suggestions = [];
  if (promptPrices.couponNote) {
    suggestions.push(`Conditional coupon offer kept separate from regular price/discount: "${promptPrices.couponNote}".`);
  }
  if (promptPrices.conflictNote) suggestions.push(promptPrices.conflictNote);
  if (discountConflict) {
    suggestions.push(
      `Stated discount (${promptPrices.statedDiscount}%) differs from calculated regular discount (${calculatedDiscount}%). Using calculated value from MRP and current price.`
    );
  }
  if (brandResult.isCustom && brandResult.detectedName) {
    suggestions.push(`Detected brand "${brandResult.detectedName}" is not in the dropdown — pre-filled under "Other / Add New Brand".`);
  }
  if (primaryUrl && !domainApproved && matchedStore) {
    suggestions.push(`URL domain does not match ${matchedStore.name}'s approved domains (${matchedStore.allowed_domains.join(', ')}).`);
  }
  if (subcategory) suggestions.push(`Subcategory detected: ${subcategory}.`);
  if (!title) suggestions.push('Add a product name or paste a URL with a descriptive slug.');
  if (!primaryUrl) suggestions.push('Paste a valid https:// affiliate product URL.');
  if (currentPrice === null) suggestions.push('Include the regular selling price (e.g., "Price: ₹405").');
  if (originalPrice === null) suggestions.push('Add MRP if available so regular discount percentage calculates automatically.');
  if (!extractedAvail) suggestions.push('Availability was not specified — set to "Check Store" (please verify).');
  if (combinedImages.length === 0) suggestions.push('Upload product images or paste valid https:// image URLs.');

  return {
    values: {
      title,
      slug,
      category_id: matchedCategory?.id || '',
      brand_id: brandResult.brand?.id || (brandResult.isCustom ? '__new__' : ''),
      custom_brand_name: brandResult.isCustom ? brandResult.detectedName : '',
      primary_store_id: matchedStore?.id || '',
      affiliate_url: primaryUrl,
      current_price: currentPrice !== null ? String(currentPrice) : '',
      original_price: originalPrice !== null ? String(originalPrice) : '',
      availability,
      status: 'draft',
      badge_text: badgeText,
      tags_text: tagsText,
      price_verified: priceVerified,
      is_featured: isFeatured,
      is_trending: isTrending,
      is_best_deal: isBestDeal,
      short_description: shortDesc,
      description: fullDesc,
      specs_text: specsText,
    },
    brandDetected: brandResult.detectedName || '',
    brandIsNew: Boolean(brandResult.isCustom && brandResult.detectedName),
    subcategory,
    couponNote: promptPrices.couponNote,
    domainApproved,
    images: combinedImages,
    extraLinks,
    discountPercent,
    statuses,
    missingMandatory,
    suggestions,
  };
}
