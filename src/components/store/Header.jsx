import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Heart,
  User,
  Menu,
  X,
  ShieldCheck,
  Tag,
  TicketPercent,
  Store,
  Clock,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { debounce, getProductPrimaryImage } from '../../lib/utils';
import { clearRecentSearches, getRecentSearches, saveRecentSearch } from '../../lib/tracking';

export default function Header() {
  const { settings, categories, notifications, formatPrice } = useSettings();
  const { user, isStaff, signOut } = useAuth();
  const { wishlistCount } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const searchWrapRef = useRef(null);

  const activeAnnouncement = notifications[0];

  useEffect(() => {
    setDrawerOpen(false);
    setSearchFocused(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const fetchSuggestions = useMemo(
    () =>
      debounce(async (term) => {
        const clean = term.trim();
        if (!clean || clean.length < 2 || !isSupabaseConfigured || !supabase) {
          setSuggestions([]);
          return;
        }
        try {
          const safe = clean.replace(/[%_,()]/g, '').trim();
          const safeTag = safe.toLowerCase().replace(/[^a-z0-9-]/g, '');
          const filter = safeTag
            ? `title.ilike.%${safe}%,tags.cs.{${safeTag}}`
            : `title.ilike.%${safe}%`;
          const { data } = await supabase
            .from('products')
            .select('id, title, slug, current_price, product_images(image_url, is_primary, display_order), brands(name)')
            .eq('status', 'published')
            .or(filter)
            .order('click_count', { ascending: false })
            .limit(6);
          setSuggestions(data || []);
        } catch {
          setSuggestions([]);
        }
      }, 240),
    []
  );

  const handleQueryChange = (val) => {
    setQuery(val);
    fetchSuggestions(val);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const clean = query.trim();
    if (!clean) {
      navigate('/products');
      return;
    }
    saveRecentSearch(clean);
    setRecentSearches(getRecentSearches());
    setSearchFocused(false);
    navigate(`/products?q=${encodeURIComponent(clean)}`);
  };

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  const renderDropdown = () => {
    if (!searchFocused) return null;
    const showSuggestions = query.trim().length >= 2 && suggestions.length > 0;
    const showRecent = !query.trim() && recentSearches.length > 0;
    if (!showSuggestions && !showRecent) return null;

    return (
      <div className="search-dropdown">
        {showSuggestions && (
          <>
            <div className="search-dropdown-heading">Matching Products</div>
            {suggestions.map((item) => {
              const img = getProductPrimaryImage(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="search-suggestion-item"
                  onClick={() => {
                    saveRecentSearch(query.trim());
                    setSearchFocused(false);
                    navigate(`/product/${item.slug}`);
                  }}
                >
                  {img ? (
                    <img src={img} alt={item.title} className="search-suggestion-thumb" loading="lazy" />
                  ) : (
                    <span className="search-suggestion-thumb" />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {item.brands?.name ? `${item.brands.name} · ` : ''}
                      <span className="tabular">{formatPrice(item.current_price)}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </>
        )}
        {showRecent && (
          <>
            <div className="search-dropdown-heading">
              <span>Recent Searches</span>
              <button
                type="button"
                onClick={handleClearRecent}
                style={{ background: 'transparent', border: 0, color: 'var(--brand-primary)', fontSize: '0.72rem', fontWeight: 500 }}
              >
                Clear
              </button>
            </div>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                className="search-suggestion-item"
                onClick={() => {
                  setQuery(term);
                  setSearchFocused(false);
                  navigate(`/products?q=${encodeURIComponent(term)}`);
                }}
              >
                <Clock size={14} color="#6b7280" />
                <span>{term}</span>
              </button>
            ))}
          </>
        )}
      </div>
    );
  };

  return (
    <>
      {!isSupabaseConfigured && (
        <div className="setup-bar" role="note">
          <div className="container setup-bar-inner">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} />
              <strong>Setup needed:</strong> Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>{' '}
              in <code>.env</code> and run SQL migrations from <code>supabase/migrations/</code>.
            </span>
          </div>
        </div>
      )}

      {activeAnnouncement && (
        <div className="announcement-bar">
          <div className="container announcement-bar-inner">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong style={{ color: '#fff', marginRight: 6 }}>{activeAnnouncement.title}:</strong>
              {activeAnnouncement.message}
            </span>
            {activeAnnouncement.link_url && (
              <Link to={activeAnnouncement.link_url} className="announcement-link" style={{ flexShrink: 0 }}>
                Learn more
              </Link>
            )}
          </div>
        </div>
      )}

      <header className="site-header">
        <div className="container">
          <div className="header-main">
            <button
              type="button"
              className="btn-icon mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} />
            </button>

            <Link to="/" className="brand-logo" aria-label={settings.site_name}>
              {settings.logo_url ? (
                <img src={settings.logo_url} alt={settings.site_name} />
              ) : (
                <span className="brand-logo-mark" aria-hidden="true">
                  <Tag size={16} strokeWidth={2.2} />
                </span>
              )}
              <span>{settings.site_name}</span>
            </Link>

            <div className="header-search" ref={searchWrapRef}>
              <form className="search-form" onSubmit={handleSearchSubmit} role="search">
                <input
                  type="search"
                  placeholder="Search products, brands, or categories..."
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  aria-label="Search products"
                />
                <button type="submit" className="search-submit-btn" aria-label="Search">
                  <Search size={17} />
                </button>
              </form>
              {renderDropdown()}
            </div>

            <nav className="header-actions" aria-label="Primary actions">
              <Link to="/deals" className="header-action-link">
                <Tag size={17} />
                <span className="header-action-label">Deals</span>
              </Link>
              <Link to="/coupons" className="header-action-link">
                <TicketPercent size={17} />
                <span className="header-action-label">Coupons</span>
              </Link>
              <Link to="/wishlist" className="header-action-link" aria-label="Wishlist">
                <Heart size={17} />
                <span className="header-action-label">Wishlist</span>
                {wishlistCount > 0 && <span className="count-pill tabular">{wishlistCount}</span>}
              </Link>
              {isStaff && (
                <Link to="/admin" className="header-action-link">
                  <ShieldCheck size={17} />
                  <span className="header-action-label">Admin</span>
                </Link>
              )}
              {user ? (
                <Link to="/account" className="header-action-link">
                  <User size={17} />
                  <span className="header-action-label">Account</span>
                </Link>
              ) : (
                <Link to="/login" className="btn btn-primary btn-sm">
                  Sign in
                </Link>
              )}
            </nav>
          </div>

          <div className="mobile-search-bar">
            <form className="search-form" onSubmit={handleSearchSubmit} role="search">
              <input
                type="search"
                placeholder="Search products, brands..."
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                aria-label="Search products mobile"
              />
              <button type="submit" className="search-submit-btn" aria-label="Search">
                <Search size={16} />
              </button>
            </form>
          </div>
        </div>

        <nav className="category-nav" aria-label="Categories">
          <div className="container">
            <div className="category-nav-list">
              <Link
                to="/products"
                className={`category-nav-link ${location.pathname === '/products' ? 'active' : ''}`}
              >
                All Products
              </Link>
              <Link
                to="/stores"
                className={`category-nav-link ${location.pathname === '/stores' ? 'active' : ''}`}
              >
                Stores
              </Link>
              {categories.slice(0, 12).map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className={`category-nav-link ${location.pathname === `/category/${cat.slug}` ? 'active' : ''}`}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        </nav>
      </header>

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="drawer-panel" aria-label="Mobile menu">
            <div className="drawer-header">
              <strong style={{ fontSize: '1rem' }}>{settings.site_name}</strong>
              <button type="button" className="btn-icon" onClick={() => setDrawerOpen(false)} aria-label="Close menu">
                <X size={16} />
              </button>
            </div>
            <div className="drawer-nav-group">
              <div className="drawer-nav-title">Explore</div>
              <Link to="/" className="drawer-link">Home</Link>
              <Link to="/products" className="drawer-link">All Products</Link>
              <Link to="/deals" className="drawer-link"><Tag size={16} /> Deals & Offers</Link>
              <Link to="/coupons" className="drawer-link"><TicketPercent size={16} /> Coupons</Link>
              <Link to="/stores" className="drawer-link"><Store size={16} /> Affiliate Stores</Link>
              <Link to="/wishlist" className="drawer-link"><Heart size={16} /> Wishlist ({wishlistCount})</Link>
            </div>
            {categories.length > 0 && (
              <div className="drawer-nav-group">
                <div className="drawer-nav-title">Categories</div>
                {categories.map((cat) => (
                  <Link key={cat.id} to={`/category/${cat.slug}`} className="drawer-link">
                    {cat.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="drawer-nav-group">
              <div className="drawer-nav-title">Account</div>
              {user ? (
                <>
                  <Link to="/account" className="drawer-link"><User size={16} /> My Account</Link>
                  {isStaff && <Link to="/admin" className="drawer-link"><ShieldCheck size={16} /> Admin Panel</Link>}
                  <button
                    type="button"
                    className="drawer-link"
                    style={{ width: '100%', background: 'transparent', border: 0, textAlign: 'left' }}
                    onClick={async () => {
                      await signOut();
                      setDrawerOpen(false);
                      navigate('/');
                    }}
                  >
                    <LogOut size={16} /> Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="drawer-link">Sign in</Link>
                  <Link to="/register" className="drawer-link">Create account</Link>
                </>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
