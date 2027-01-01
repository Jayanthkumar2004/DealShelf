import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Copy, Check, ShieldCheck } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { setPageSeo, formatDate } from '../../lib/utils';
import ProductCard from '../../components/store/ProductCard';
import CategoryIcon from '../../components/common/CategoryIcon';
import EmptyState from '../../components/common/EmptyState';
import { ProductGridSkeleton } from '../../components/common/Skeletons';

const PRODUCT_SELECT = `
  id, title, slug, current_price, original_price, discount_percent, currency,
  availability, price_verified, badge_text, is_featured, is_trending, is_best_deal,
  click_count, primary_store_id, category_id, brand_id, created_at,
  product_images(image_url, is_primary, display_order),
  affiliate_stores(name, slug),
  brands(name, slug),
  categories(name, slug)
`;

export default function HomePage() {
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [sections, setSections] = useState([]);
  const [banners, setBanners] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    setPageSeo({
      title: settings.default_meta_title || settings.site_name,
      description: settings.default_meta_description || settings.site_description,
      ogImage: settings.default_og_image,
    });
  }, [settings]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    async function loadHomepage() {
      setLoading(true);
      try {
        const [secRes, banRes, catRes, storeRes, prodRes, coupRes] = await Promise.all([
          supabase.from('homepage_sections').select('*').eq('is_visible', true).order('display_order'),
          supabase.from('banners').select('*').eq('is_active', true).eq('placement', 'hero').order('display_order'),
          supabase.from('categories').select('*').eq('is_active', true).order('display_order').limit(12),
          supabase.from('affiliate_stores').select('*').eq('is_active', true).order('display_order').limit(10),
          supabase.from('products').select(PRODUCT_SELECT).eq('status', 'published').order('created_at', { ascending: false }).limit(40),
          supabase.from('coupons').select('*, affiliate_stores(name, slug)').eq('is_active', true).order('created_at', { ascending: false }).limit(6),
        ]);

        if (!mounted) return;
        setSections(secRes.data || []);
        setBanners(banRes.data || []);
        setCategories(catRes.data || []);
        setStores(storeRes.data || []);
        setProducts(prodRes.data || []);
        setCoupons(coupRes.data || []);
      } catch (err) {
        if (mounted) showToast(err.message || 'Failed to load homepage data.', 'error');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadHomepage();
    return () => {
      mounted = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const handleCopyCoupon = async (coupon) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      showToast(`Copied code ${coupon.code}`, 'success', 2000);
      setTimeout(() => setCopiedId(null), 2000);
      if (supabase) {
        await supabase.rpc('increment_coupon_copy', { p_coupon_id: coupon.id });
      }
    } catch {
      showToast('Could not copy coupon code.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 20 }}>
        <div className="skeleton" style={{ height: 280, borderRadius: 6, marginBottom: 24 }} />
        <ProductGridSkeleton count={8} />
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <EmptyState
          icon={ShieldCheck}
          title="Connect Supabase to Launch Your Storefront"
          description="Copy .env.example to .env, add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, and run the SQL migration scripts in supabase/migrations/."
          action={
            <Link to="/admin" className="btn btn-primary btn-sm">
              Setup Guide
            </Link>
          }
        />
      </div>
    );
  }

  const pickProducts = (type, limit = 8, shownIds = new Set()) => {
    const available = products.filter((p) => !shownIds.has(p.id));
    if (available.length === 0) return [];

    let picked = [];
    switch (type) {
      case 'best_deals': {
        const flagged = available.filter((p) => p.is_best_deal);
        picked = (flagged.length
          ? flagged
          : [...available].sort((a, b) => Number(b.discount_percent) - Number(a.discount_percent))
        ).slice(0, limit);
        break;
      }
      case 'trending': {
        const flagged = available.filter((p) => p.is_trending);
        picked = (flagged.length
          ? flagged
          : [...available].sort((a, b) => (b.click_count || 0) - (a.click_count || 0))
        ).slice(0, limit);
        break;
      }
      case 'featured':
        picked = available.filter((p) => p.is_featured).slice(0, limit);
        break;
      case 'recommended':
        picked = [...available].sort((a, b) => (b.click_count || 0) - (a.click_count || 0)).slice(0, limit);
        break;
      case 'latest':
      case 'recently_added':
      default:
        picked = available.slice(0, limit);
    }

    picked.forEach((p) => shownIds.add(p.id));
    return picked;
  };

  const shownProductIds = new Set();

  const renderSection = (sec) => {
    const limit = sec.item_limit || 8;

    if (sec.section_type === 'hero') {
      if (banners.length === 0) return null;
      const active = banners[heroIndex % banners.length];
      return (
        <section key={sec.id} className="container hero-wrap">
          <div className="hero-banner">
            <img src={active.image_url} alt={active.title} className="hero-banner-img" />
            <div className="hero-banner-scrim">
              <div className="hero-banner-content">
                <h1>{active.title}</h1>
                {active.subtitle && <p>{active.subtitle}</p>}
                <Link to={active.cta_url || '/products'} className="btn btn-primary">
                  {active.cta_text || 'Explore Deals'}
                  <ChevronRight size={16} />
                </Link>
              </div>
            </div>
            {banners.length > 1 && (
              <div className="hero-dots" role="tablist" aria-label="Banner slides">
                {banners.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    className={`hero-dot ${idx === heroIndex ? 'active' : ''}`}
                    onClick={() => setHeroIndex(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }

    if (sec.section_type === 'categories') {
      if (categories.length === 0) return null;
      return (
        <section key={sec.id} className="container store-section">
          <div className="section-header">
            <div>
              <h2 className="section-title">{sec.title}</h2>
              {sec.subtitle && <p className="section-subtitle">{sec.subtitle}</p>}
            </div>
            <Link to="/products" className="section-view-all">
              All categories <ChevronRight size={14} />
            </Link>
          </div>
          <div className="category-grid">
            {categories.slice(0, limit).map((cat) => (
              <Link key={cat.id} to={`/category/${cat.slug}`} className="category-tile">
                <div className="category-tile-media">
                  {cat.image_url ? (
                    <img src={cat.image_url} alt={cat.name} loading="lazy" />
                  ) : (
                    <CategoryIcon name={cat.icon_name} size={22} />
                  )}
                </div>
                <span className="category-tile-name">{cat.name}</span>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (sec.section_type === 'stores') {
      if (stores.length === 0) return null;
      return (
        <section key={sec.id} className="container store-section">
          <div className="section-header">
            <div>
              <h2 className="section-title">{sec.title}</h2>
              {sec.subtitle && <p className="section-subtitle">{sec.subtitle}</p>}
            </div>
            <Link to="/stores" className="section-view-all">
              View all <ChevronRight size={14} />
            </Link>
          </div>
          <div className="store-grid">
            {stores.slice(0, limit).map((st) => (
              <Link key={st.id} to={`/store/${st.slug}`} className="store-card">
                <div className="store-logo-box">
                  {st.logo_url ? <img src={st.logo_url} alt={st.name} loading="lazy" /> : st.name}
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Browse listings</span>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (sec.section_type === 'coupons') {
      if (coupons.length === 0) return null;
      return (
        <section key={sec.id} className="container store-section">
          <div className="section-header">
            <div>
              <h2 className="section-title">{sec.title}</h2>
              {sec.subtitle && <p className="section-subtitle">{sec.subtitle}</p>}
            </div>
            <Link to="/coupons" className="section-view-all">
              All coupons <ChevronRight size={14} />
            </Link>
          </div>
          <div className="coupon-grid">
            {coupons.slice(0, limit).map((c) => (
              <div key={c.id} className="coupon-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-neutral">{c.affiliate_stores?.name || 'Store Offer'}</span>
                  {c.discount_label && <span className="badge badge-success">{c.discount_label}</span>}
                </div>
                <strong style={{ fontSize: '0.92rem' }}>{c.title}</strong>
                {c.expiry_date && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Expires {formatDate(c.expiry_date)}
                  </span>
                )}
                <div className="coupon-code-box">
                  <span className="coupon-code">{c.code}</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleCopyCoupon(c)}>
                    {copiedId === c.id ? <Check size={13} /> : <Copy size={13} />}
                    {copiedId === c.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    const list = pickProducts(sec.section_type, limit, shownProductIds);
    if (list.length === 0) return null;

    const viewAllLink =
      sec.section_type === 'best_deals'
        ? '/deals'
        : sec.section_type === 'trending'
        ? '/products?sort=popular'
        : '/products';

    return (
      <section key={sec.id} className="container store-section">
        <div className="section-header">
          <div>
            <h2 className="section-title">{sec.title}</h2>
            {sec.subtitle && <p className="section-subtitle">{sec.subtitle}</p>}
          </div>
          <Link to={viewAllLink} className="section-view-all">
            View all <ChevronRight size={14} />
          </Link>
        </div>
        <div className="product-grid">
          {list.map((product) => (
            <ProductCard key={product.id} product={product} sourcePage={`home:${sec.section_key}`} />
          ))}
        </div>
      </section>
    );
  };

  if (sections.length === 0 && products.length === 0) {
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <EmptyState
          title="Your catalog is ready to populate"
          description="Add categories, affiliate stores, and published products from the Admin Panel to display them here."
          action={
            <Link to="/admin" className="btn btn-primary btn-sm">
              Open Admin Panel
            </Link>
          }
        />
      </div>
    );
  }

  return <>{sections.map(renderSection)}</>;
}
