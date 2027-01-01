import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Heart, Image as ImageIcon } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { useToast } from '../../contexts/ToastContext';
import { getProductPrimaryImage } from '../../lib/utils';
import { trackAndResolveAffiliateClick } from '../../lib/tracking';

export default function ProductCard({ product, sourcePage = '/' }) {
  const { formatPrice } = useSettings();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();
  const [clicking, setClicking] = useState(false);

  const imageUrl = getProductPrimaryImage(product);
  const wishlisted = isWishlisted(product.id);
  const discount = Math.round(Number(product.discount_percent || 0));
  const storeName = product.affiliate_stores?.name || '';
  const brandName = product.brands?.name || '';

  const handleViewDeal = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (clicking) return;
    setClicking(true);
    try {
      const result = await trackAndResolveAffiliateClick({
        productId: product.id,
        storeId: product.primary_store_id || null,
        sourcePage,
      });
      window.open(result.redirect_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err.message || 'Could not open affiliate link.', 'error');
    } finally {
      setClicking(false);
    }
  };

  return (
    <article className="product-card">
      <div className="product-card-badges">
        {product.badge_text && <span className="badge badge-deal">{product.badge_text}</span>}
        {!product.badge_text && product.is_best_deal && <span className="badge badge-deal">Best Deal</span>}
        {!product.badge_text && !product.is_best_deal && product.is_trending && (
          <span className="badge badge-brand">Trending</span>
        )}
        {discount >= 15 && !/%\s*off|\boff\b|%/i.test(product.badge_text || '') && (
          <span className="badge badge-success tabular">{discount}% off</span>
        )}
      </div>

      <button
        type="button"
        className={`product-wishlist-btn ${wishlisted ? 'active' : ''}`}
        aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        onClick={() => toggleWishlist(product.id)}
      >
        <Heart size={15} fill={wishlisted ? 'currentColor' : 'none'} />
      </button>

      <Link to={`/product/${product.slug}`} className="product-card-media">
        {imageUrl ? (
          <img src={imageUrl} alt={product.title} loading="lazy" />
        ) : (
          <ImageIcon size={32} color="#cbd5e1" />
        )}
      </Link>

      <div className="product-card-body">
        <div className="product-card-meta">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {brandName || product.categories?.name || 'Product'}
          </span>
          {storeName && (
            <span className="badge badge-neutral" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
              {storeName}
            </span>
          )}
        </div>

        <Link to={`/product/${product.slug}`} className="product-card-title">
          {product.title}
        </Link>

        <div className="product-price-row">
          <span className="price-current">{formatPrice(product.current_price, product.currency)}</span>
          {product.original_price && Number(product.original_price) > Number(product.current_price) && (
            <span className="price-original">{formatPrice(product.original_price, product.currency)}</span>
          )}
          {discount > 0 && <span className="price-discount">-{discount}%</span>}
        </div>

        <div className="product-card-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flex: 1 }}
            disabled={clicking || product.availability === 'out_of_stock'}
            onClick={handleViewDeal}
          >
            {product.availability === 'out_of_stock' ? 'Out of stock' : clicking ? 'Opening...' : 'View Deal'}
            {product.availability !== 'out_of_stock' && <ExternalLink size={13} />}
          </button>
        </div>
      </div>
    </article>
  );
}
