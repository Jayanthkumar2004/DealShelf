import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useWishlist } from '../../contexts/WishlistContext';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { setPageSeo } from '../../lib/utils';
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

export default function WishlistPage() {
  const { wishlistIds } = useWishlist();
  const { user } = useAuth();
  const { settings } = useSettings();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPageSeo({ title: `Saved Wishlist — ${settings.site_name}` });
    if (!wishlistIds.length || !isSupabaseConfigured || !supabase) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .in('id', wishlistIds)
      .eq('status', 'published')
      .then(({ data }) => {
        setProducts(data || []);
        setLoading(false);
      });
  }, [wishlistIds, settings.site_name]);

  return (
    <div className="container">
      <nav className="breadcrumbs">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Wishlist</span>
      </nav>

      <div className="section-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Saved Wishlist ({wishlistIds.length})</h1>
          {!user && wishlistIds.length > 0 && (
            <p className="section-subtitle">
              Saved on this device. <Link to="/login" style={{ color: 'var(--brand-primary)' }}>Sign in</Link> to sync
              across devices.
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <ProductGridSkeleton count={4} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Your wishlist is empty"
          description="Save products you want to compare or check back on later."
          action={
            <Link to="/products" className="btn btn-primary btn-sm">
              Explore Products
            </Link>
          }
        />
      ) : (
        <div className="product-grid">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} sourcePage="/wishlist" />
          ))}
        </div>
      )}
    </div>
  );
}
