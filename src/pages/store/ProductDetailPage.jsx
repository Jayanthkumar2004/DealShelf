import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ExternalLink,
  Heart,
  Share2,
  ShieldCheck,
  Clock,
  Star,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, setPageSeo } from '../../lib/utils';
import { recordRecentlyViewed, trackAndResolveAffiliateClick } from '../../lib/tracking';
import ProductCard from '../../components/store/ProductCard';
import EmptyState from '../../components/common/EmptyState';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const { settings, formatPrice } = useSettings();
  const { user, profile } = useAuth();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [product, setProduct] = useState(null);
  const [images, setImages] = useState([]);
  const [activeImage, setActiveImage] = useState('');
  const [storeLinks, setStoreLinks] = useState([]);
  const [priceHistory, setPriceHistory] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [clickingKey, setClickingKey] = useState(null);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !slug) {
      setLoading(false);
      return;
    }

    let mounted = true;
    async function loadProduct() {
      setLoading(true);
      try {
        const { data: prod, error } = await supabase
          .from('products')
          .select(`
            *,
            categories(id, name, slug),
            brands(id, name, slug),
            affiliate_stores(id, name, slug, website_url, partnership_status),
            product_images(id, image_url, alt_text, display_order, is_primary)
          `)
          .eq('slug', slug)
          .eq('status', 'published')
          .maybeSingle();

        if (error) throw error;
        if (!prod) {
          if (mounted) setProduct(null);
          return;
        }

        const sortedImgs = [...(prod.product_images || [])].sort(
          (a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || (a.display_order || 0) - (b.display_order || 0)
        );

        const [linksRes, histRes, revRes, simRes] = await Promise.all([
          supabase
            .from('affiliate_links')
            .select('*, affiliate_stores(id, name, slug, partnership_status)')
            .eq('product_id', prod.id)
            .eq('is_active', true)
            .order('price', { ascending: true }),
          supabase
            .from('product_price_history')
            .select('price, original_price, recorded_at, is_verified')
            .eq('product_id', prod.id)
            .eq('is_verified', true)
            .order('recorded_at', { ascending: true })
            .limit(60),
          supabase
            .from('reviews')
            .select('*')
            .eq('product_id', prod.id)
            .eq('status', 'approved')
            .order('created_at', { ascending: false })
            .limit(20),
          prod.category_id
            ? supabase
                .from('products')
                .select(`
                  id, title, slug, current_price, original_price, discount_percent, currency,
                  availability, price_verified, badge_text, is_featured, is_trending, is_best_deal,
                  click_count, primary_store_id,
                  product_images(image_url, is_primary, display_order),
                  affiliate_stores(name, slug),
                  brands(name, slug)
                `)
                .eq('status', 'published')
                .eq('category_id', prod.category_id)
                .neq('id', prod.id)
                .limit(4)
            : Promise.resolve({ data: [] }),
        ]);

        if (!mounted) return;
        setProduct(prod);
        setImages(sortedImgs);
        setActiveImage(sortedImgs[0]?.image_url || '');
        setStoreLinks(linksRes.data || []);
        setPriceHistory(histRes.data || []);
        setReviews(revRes.data || []);
        setSimilar(simRes.data || []);

        setPageSeo({
          title: prod.meta_title || `${prod.title} — ${settings.site_name}`,
          description: prod.meta_description || prod.short_description || settings.default_meta_description,
          canonicalUrl: prod.canonical_url || undefined,
          ogImage: prod.og_image_url || sortedImgs[0]?.image_url || undefined,
        });

        recordRecentlyViewed(prod.id, user?.id);
        supabase.rpc('increment_product_view', { p_product_id: prod.id }).then(() => {});
      } catch (err) {
        if (mounted) showToast(err.message || 'Could not load product.', 'error');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadProduct();
    return () => {
      mounted = false;
    };
  }, [slug, settings, user?.id, showToast]);

  const handleDealClick = async ({ storeId = null, affiliateLinkId = null, key = 'primary' } = {}) => {
    if (!product || clickingKey) return;
    setClickingKey(key);
    try {
      const res = await trackAndResolveAffiliateClick({
        productId: product.id,
        storeId: storeId || product.primary_store_id || null,
        affiliateLinkId,
        sourcePage: `/product/${product.slug}`,
      });
      window.open(res.redirect_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err.message || 'Could not validate affiliate link.', 'error');
    } finally {
      setClickingKey(null);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product?.title, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Product link copied to clipboard', 'success', 2200);
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user || !supabase || !product) return;
    if (!reviewComment.trim()) {
      showToast('Please write a brief review comment.', 'warning');
      return;
    }
    setSubmittingReview(true);
    try {
      const { error } = await supabase.from('reviews').insert({
        product_id: product.id,
        user_id: user.id,
        reviewer_name: profile?.full_name || user.email?.split('@')[0] || 'Customer',
        rating: Number(reviewRating),
        title: reviewTitle.trim() || null,
        comment: reviewComment.trim(),
        status: 'pending',
      });
      if (error) throw error;
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      showToast('Review submitted and pending moderation.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="container page-loader">
        <div className="spinner" /> Loading product details...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <EmptyState
          title="Product not found"
          description="This product may have been removed or is no longer published."
          action={
            <Link to="/products" className="btn btn-primary btn-sm">
              Browse Products
            </Link>
          }
        />
      </div>
    );
  }

  const wishlisted = isWishlisted(product.id);
  const discount = Math.round(Number(product.discount_percent || 0));
  const specs = product.specifications && typeof product.specifications === 'object' ? Object.entries(product.specifications) : [];

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.short_description || product.description || undefined,
    image: images.map((i) => i.image_url),
    brand: product.brands?.name ? { '@type': 'Brand', name: product.brands.name } : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: product.currency || settings.currency_code,
      price: Number(product.current_price),
      availability:
        product.availability === 'out_of_stock'
          ? 'https://schema.org/OutOfStock'
          : product.availability === 'in_stock'
          ? 'https://schema.org/InStock'
          : undefined,
    },
  };

  return (
    <div className="container">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />

      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        {product.categories && (
          <>
            <Link to={`/category/${product.categories.slug}`}>{product.categories.name}</Link>
            <span>/</span>
          </>
        )}
        <span style={{ color: 'var(--text-primary)' }}>{product.title}</span>
      </nav>

      <div className="pdp-grid">
        <div>
          <div className="pdp-main-image">
            {activeImage ? (
              <img src={activeImage} alt={product.title} />
            ) : (
              <ImageIcon size={48} color="#cbd5e1" />
            )}
          </div>
          {images.length > 1 && (
            <div className="pdp-thumbs">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  className={`pdp-thumb ${activeImage === img.image_url ? 'active' : ''}`}
                  onClick={() => setActiveImage(img.image_url)}
                  aria-label="Preview product image"
                >
                  <img src={img.image_url} alt={img.alt_text || product.title} loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            {product.brands?.name && (
              <Link to={`/brand/${product.brands.slug}`} className="badge badge-neutral">
                {product.brands.name}
              </Link>
            )}
            {product.badge_text && <span className="badge badge-deal">{product.badge_text}</span>}
            {product.is_best_deal && !product.badge_text && <span className="badge badge-deal">Best Deal</span>}
            {product.price_verified ? (
              <span className="badge badge-success">
                <CheckCircle2 size={12} /> Price Verified
              </span>
            ) : (
              <span className="badge badge-warning">
                <AlertCircle size={12} /> Confirm final price at store
              </span>
            )}
          </div>

          <h1 className="pdp-title">{product.title}</h1>

          {product.review_count > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', marginBottom: 6 }}>
              <span className="badge badge-success" style={{ fontSize: '0.78rem' }}>
                {Number(product.rating_avg).toFixed(1)} <Star size={11} fill="currentColor" />
              </span>
              <span style={{ color: 'var(--text-muted)' }}>({product.review_count} approved reviews)</span>
            </div>
          )}

          {product.short_description && (
            <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginTop: 6 }}>{product.short_description}</p>
          )}

          <div className="pdp-price-panel">
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
              <span className="pdp-price-current">{formatPrice(product.current_price, product.currency)}</span>
              {product.original_price && Number(product.original_price) > Number(product.current_price) && (
                <span className="price-original" style={{ fontSize: '1rem' }}>
                  {formatPrice(product.original_price, product.currency)}
                </span>
              )}
              {discount > 0 && <span className="badge badge-success tabular">{discount}% off</span>}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <span>
                Availability:{' '}
                <strong style={{ color: product.availability === 'out_of_stock' ? 'var(--danger)' : 'var(--text-primary)' }}>
                  {product.availability === 'in_stock'
                    ? 'In Stock'
                    : product.availability === 'limited'
                    ? 'Limited Stock'
                    : product.availability === 'out_of_stock'
                    ? 'Out of Stock'
                    : 'Check Store'}
                </strong>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={12} /> Updated {formatDate(product.last_price_verified_at || product.updated_at)}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ flex: 1, minWidth: 200 }}
              disabled={clickingKey !== null || product.availability === 'out_of_stock'}
              onClick={() => handleDealClick({ key: 'primary' })}
            >
              {clickingKey === 'primary'
                ? 'Validating link...'
                : product.availability === 'out_of_stock'
                ? 'Currently Out of Stock'
                : `View Deal${product.affiliate_stores?.name ? ` on ${product.affiliate_stores.name}` : ''}`}
              {product.availability !== 'out_of_stock' && <ExternalLink size={16} />}
            </button>
            <button
              type="button"
              className={`btn btn-secondary btn-lg ${wishlisted ? 'active' : ''}`}
              onClick={() => toggleWishlist(product.id)}
              aria-label="Toggle wishlist"
            >
              <Heart size={17} fill={wishlisted ? 'var(--danger)' : 'none'} color={wishlisted ? 'var(--danger)' : 'currentColor'} />
              {wishlisted ? 'Saved' : 'Wishlist'}
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={handleShare} aria-label="Share product">
              <Share2 size={17} />
            </button>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} />
            Redirects via verified affiliate tracking. We may earn a commission at no extra cost to you.
          </div>
        </div>
      </div>

      {storeLinks.length > 0 && (
        <section className="panel-card">
          <h2>Available Stores & Price Comparison</h2>
          <div className="table-scroll">
            <table className="pdp-store-table">
              <thead>
                <tr>
                  <th>Store</th>
                  <th>Listed Price</th>
                  <th>Status</th>
                  <th>Last Checked</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {storeLinks.map((link) => (
                  <tr key={link.id}>
                    <td>
                      <strong>{link.affiliate_stores?.name || 'Store'}</strong>
                    </td>
                    <td className="tabular">
                      <strong>{formatPrice(link.price, link.currency)}</strong>
                      {link.original_price && Number(link.original_price) > Number(link.price) && (
                        <span className="price-original" style={{ marginLeft: 6 }}>
                          {formatPrice(link.original_price, link.currency)}
                        </span>
                      )}
                    </td>
                    <td>
                      {link.price_verified ? (
                        <span className="badge badge-success">Verified</span>
                      ) : (
                        <span className="badge badge-neutral">Unverified</span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDate(link.last_checked_at || link.updated_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={clickingKey !== null}
                        onClick={() =>
                          handleDealClick({
                            storeId: link.store_id,
                            affiliateLinkId: link.id,
                            key: link.id,
                          })
                        }
                      >
                        Go to Store <ExternalLink size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {priceHistory.length >= 2 && (
        <section className="panel-card">
          <h2>Verified Price History</h2>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={priceHistory.map((h) => ({ date: formatDate(h.recorded_at), price: Number(h.price) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" fontSize={12} stroke="#6b7280" />
                <YAxis fontSize={12} stroke="#6b7280" />
                <Tooltip formatter={(val) => formatPrice(val, product.currency)} />
                <Line type="monotone" dataKey="price" stroke="#0f4c81" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {(product.description || specs.length > 0) && (
        <div className="admin-grid-2" style={{ marginTop: 20 }}>
          {product.description && (
            <section className="panel-card" style={{ marginTop: 0 }}>
              <h2>Description</h2>
              <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', whiteSpace: 'pre-line', lineHeight: 1.65 }}>
                {product.description}
              </p>
            </section>
          )}
          {specs.length > 0 && (
            <section className="panel-card" style={{ marginTop: 0 }}>
              <h2>Key Specifications</h2>
              <table className="spec-table">
                <tbody>
                  {specs.map(([k, v]) => (
                    <tr key={k}>
                      <th>{k}</th>
                      <td>{String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}

      <section className="panel-card">
        <h2>Customer Reviews ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: 16 }}>
            No approved reviews yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
            {reviews.map((r) => (
              <div key={r.id} style={{ paddingBottom: 12, borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span className="badge badge-success">{r.rating} ★</span>
                  <strong style={{ fontSize: '0.875rem' }}>{r.title || r.reviewer_name}</strong>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                    {r.reviewer_name} · {formatDate(r.created_at)}
                  </span>
                </div>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{r.comment}</p>
              </div>
            ))}
          </div>
        )}

        {user ? (
          <form onSubmit={handleReviewSubmit} className="form-grid" style={{ maxWidth: 520, paddingTop: 8 }}>
            <strong style={{ fontSize: '0.9rem' }}>Write a review</strong>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="review-rating">Rating</label>
                <select
                  id="review-rating"
                  className="select"
                  value={reviewRating}
                  onChange={(e) => setReviewRating(e.target.value)}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} Stars</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="review-title">Title (optional)</label>
                <input
                  id="review-title"
                  className="input"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Summary headline"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="review-comment">Your review</label>
              <textarea
                id="review-comment"
                className="textarea"
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share helpful details about this product..."
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        ) : (
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <Link to="/login" style={{ color: 'var(--brand-primary)', fontWeight: 500 }}>Sign in</Link> to submit a review.
          </p>
        )}
      </section>

      {similar.length > 0 && (
        <section className="store-section">
          <div className="section-header">
            <h2 className="section-title">Similar Products</h2>
          </div>
          <div className="product-grid">
            {similar.map((item) => (
              <ProductCard key={item.id} product={item} sourcePage={`/product/${product.slug}:similar`} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
