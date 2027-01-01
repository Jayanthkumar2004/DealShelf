import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tag, Clock } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { formatDate, setPageSeo } from '../../lib/utils';
import ProductCard from '../../components/store/ProductCard';
import EmptyState from '../../components/common/EmptyState';
import { ProductGridSkeleton } from '../../components/common/Skeletons';

const PRODUCT_SELECT = `
  id, title, slug, current_price, original_price, discount_percent, currency,
  availability, price_verified, badge_text, is_featured, is_trending, is_best_deal,
  click_count, primary_store_id,
  product_images(image_url, is_primary, display_order),
  affiliate_stores(name, slug),
  brands(name, slug)
`;

export default function DealsPage() {
  const { settings } = useSettings();
  const [deals, setDeals] = useState([]);
  const [dealProducts, setDealProducts] = useState([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    setPageSeo({
      title: `Deals & Offers — ${settings.site_name}`,
      description: 'Browse active time-limited deals and high-discount listings.',
    });
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    async function load() {
      setLoading(true);
      const [dealsRes, prodRes] = await Promise.all([
        supabase
          .from('deals')
          .select('*, affiliate_stores(name, slug)')
          .eq('status', 'published')
          .order('is_featured', { ascending: false })
          .order('expiry_date', { ascending: true }),
        supabase
          .from('products')
          .select(PRODUCT_SELECT)
          .eq('status', 'published')
          .order('discount_percent', { ascending: false })
          .limit(24),
      ]);
      const now = Date.now();
      setDeals((dealsRes.data || []).filter((d) => !d.expiry_date || new Date(d.expiry_date).getTime() >= now));
      setDealProducts(prodRes.data || []);
      setLoading(false);
    }
    load();
  }, [settings.site_name]);

  return (
    <div className="container">
      <nav className="breadcrumbs">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Deals & Offers</span>
      </nav>

      <div className="section-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Active Deals & Offers</h1>
          <p className="section-subtitle">Expired promotions are automatically hidden.</p>
        </div>
      </div>

      {loading ? (
        <ProductGridSkeleton count={8} />
      ) : (
        <>
          {deals.length > 0 && (
            <div className="coupon-grid" style={{ marginBottom: 24 }}>
              {deals.map((deal) => (
                <div key={deal.id} className="coupon-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span className="badge badge-deal">
                      <Tag size={11} /> {deal.discount_label || (deal.discount_percent ? `Up to ${deal.discount_percent}% off` : 'Featured Deal')}
                    </span>
                    {deal.affiliate_stores?.name && <span className="badge badge-neutral">{deal.affiliate_stores.name}</span>}
                  </div>
                  <strong style={{ fontSize: '1rem' }}>{deal.title}</strong>
                  {deal.description && <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{deal.description}</p>}
                  {deal.expiry_date && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} /> Valid until {formatDate(deal.expiry_date)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {dealProducts.length > 0 ? (
            <>
              <h2 className="section-title" style={{ marginBottom: 14 }}>Top Discounted Products</h2>
              <div className="product-grid">
                {dealProducts.map((p) => (
                  <ProductCard key={p.id} product={p} sourcePage="/deals" />
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              icon={Tag}
              title="No active deals right now"
              description="Check back soon or manage active deals from the Admin Panel."
            />
          )}
        </>
      )}
    </div>
  );
}
