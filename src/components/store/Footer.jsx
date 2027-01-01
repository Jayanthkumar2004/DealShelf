import { Link } from 'react-router-dom';
import { Tag } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';

export default function Footer() {
  const { settings, categories } = useSettings();
  const socials = settings.social_links || {};

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link to="/" className="brand-logo" style={{ marginBottom: 10 }}>
              {settings.logo_url ? (
                <img src={settings.logo_url} alt={settings.site_name} />
              ) : (
                <span className="brand-logo-mark">
                  <Tag size={15} />
                </span>
              )}
              <span>{settings.site_name}</span>
            </Link>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: 320, lineHeight: 1.55 }}>
              {settings.site_description}
            </p>
            {settings.contact_email && (
              <p style={{ fontSize: '0.81rem', color: 'var(--text-muted)', marginTop: 10 }}>
                Contact:{' '}
                <a href={`mailto:${settings.contact_email}`} style={{ color: 'var(--brand-primary)' }}>
                  {settings.contact_email}
                </a>
              </p>
            )}
          </div>

          <div>
            <div className="footer-heading">Shop</div>
            <div className="footer-links">
              <Link to="/products">All Products</Link>
              <Link to="/deals">Deals & Offers</Link>
              <Link to="/coupons">Coupons</Link>
              <Link to="/stores">Affiliate Stores</Link>
              <Link to="/wishlist">Saved Wishlist</Link>
            </div>
          </div>

          <div>
            <div className="footer-heading">Popular Categories</div>
            <div className="footer-links">
              {categories.slice(0, 6).map((cat) => (
                <Link key={cat.id} to={`/category/${cat.slug}`}>
                  {cat.name}
                </Link>
              ))}
              {categories.length === 0 && <Link to="/products">Browse Catalog</Link>}
            </div>
          </div>

          <div>
            <div className="footer-heading">Company & Policies</div>
            <div className="footer-links">
              <Link to="/about">About</Link>
              <Link to="/contact">Contact</Link>
              <Link to="/affiliate-disclosure">Affiliate Disclosure</Link>
              <Link to="/privacy-policy">Privacy Policy</Link>
              <Link to="/terms">Terms & Conditions</Link>
            </div>
          </div>
        </div>

        <div className="footer-disclosure">
          <div style={{ maxWidth: 720 }}>
            <strong>Affiliate Disclosure:</strong> {settings.affiliate_disclosure}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, flexShrink: 0 }}>
            <span>{settings.footer_text}</span>
            <div style={{ display: 'flex', gap: 12 }}>
              {socials.twitter && <a href={socials.twitter} target="_blank" rel="noopener noreferrer">Twitter</a>}
              {socials.instagram && <a href={socials.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
              {socials.youtube && <a href={socials.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}
              {socials.telegram && <a href={socials.telegram} target="_blank" rel="noopener noreferrer">Telegram</a>}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
