import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams, Link, useLocation } from 'react-router-dom';
import { SlidersHorizontal, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { setPageSeo } from '../../lib/utils';
import ProductCard from '../../components/store/ProductCard';
import EmptyState from '../../components/common/EmptyState';
import { ProductGridSkeleton } from '../../components/common/Skeletons';

const PAGE_SIZE = 16;

const LIST_SELECT = `
  id, title, slug, current_price, original_price, discount_percent, currency,
  availability, price_verified, badge_text, is_featured, is_trending, is_best_deal,
  click_count, primary_store_id, category_id, brand_id, created_at,
  product_images(image_url, is_primary, display_order),
  affiliate_stores(name, slug),
  brands(name, slug),
  categories(name, slug)
`;

export default function ProductListPage() {
  const { slug: routeSlug } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();

  const path = location.pathname;
  const routeMode = path.startsWith('/category/')
    ? 'category'
    : path.startsWith('/store/')
    ? 'store'
    : path.startsWith('/brand/')
    ? 'brand'
    : 'all';

  const q = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'newest';
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minDiscount = searchParams.get('minDiscount') || '';
  const selectedCategory = searchParams.get('category') || '';
  const selectedBrand = searchParams.get('brand') || '';
  const selectedStore = searchParams.get('store') || '';

  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState('');
  const [facets, setFacets] = useState({ categories: [], brands: [], stores: [] });
  const [heading, setHeading] = useState('All Products');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const updateParam = useCallback(
    (key, value) => {
      const next = new URLSearchParams(searchParams);
      if (value === '' || value === null || value === undefined) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
      if (key !== 'page') next.delete('page');
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const clearFilters = () => setSearchParams(q ? { q } : {});

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    Promise.all([
      supabase.from('categories').select('id, name, slug').eq('is_active', true).order('display_order'),
      supabase.from('brands').select('id, name, slug').eq('is_active', true).order('name'),
      supabase.from('affiliate_stores').select('id, name, slug').eq('is_active', true).order('display_order'),
    ]).then(([c, b, s]) => {
      setFacets({ categories: c.data || [], brands: b.data || [], stores: s.data || [] });
    });
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    async function loadProducts() {
      setLoading(true);
      setError('');
      try {
        let resolvedTitle = q ? `Search results for "${q}"` : 'All Products';
        let catId = null;
        let storeId = null;
        let brandId = null;

        if (routeMode === 'category' && routeSlug) {
          const { data } = await supabase.from('categories').select('id, name, meta_title, meta_description').eq('slug', routeSlug).maybeSingle();
          if (data) {
            catId = data.id;
            resolvedTitle = data.name;
            setPageSeo({
              title: data.meta_title || `${data.name} — ${settings.site_name}`,
              description: data.meta_description || settings.default_meta_description,
            });
          }
        } else if (selectedCategory) {
          const match = facets.categories.find((c) => c.slug === selectedCategory);
          catId = match?.id || null;
        }

        if (routeMode === 'store' && routeSlug) {
          const { data } = await supabase.from('affiliate_stores').select('id, name, description').eq('slug', routeSlug).maybeSingle();
          if (data) {
            storeId = data.id;
            resolvedTitle = `${data.name} Deals & Products`;
            setPageSeo({ title: `${data.name} — ${settings.site_name}`, description: data.description });
          }
        } else if (selectedStore) {
          const match = facets.stores.find((s) => s.slug === selectedStore);
          storeId = match?.id || null;
        }

        if (routeMode === 'brand' && routeSlug) {
          const { data } = await supabase.from('brands').select('id, name, meta_title, meta_description').eq('slug', routeSlug).maybeSingle();
          if (data) {
            brandId = data.id;
            resolvedTitle = data.name;
            setPageSeo({ title: data.meta_title || `${data.name} — ${settings.site_name}`, description: data.meta_description });
          }
        } else if (selectedBrand) {
          const match = facets.brands.find((b) => b.slug === selectedBrand);
          brandId = match?.id || null;
        }

        if (routeMode === 'all') {
          setPageSeo({
            title: `${resolvedTitle} — ${settings.site_name}`,
            description: settings.default_meta_description,
          });
        }

        let query = supabase.from('products').select(LIST_SELECT, { count: 'exact' }).eq('status', 'published');

        if (q.trim()) {
          const safe = q.trim().replace(/[%_,]/g, '');
          query = query.or(`title.ilike.%${safe}%,short_description.ilike.%${safe}%`);
        }
        if (catId) query = query.eq('category_id', catId);
        if (storeId) query = query.eq('primary_store_id', storeId);
        if (brandId) query = query.eq('brand_id', brandId);
        if (minPrice !== '' && Number.isFinite(Number(minPrice))) query = query.gte('current_price', Number(minPrice));
        if (maxPrice !== '' && Number.isFinite(Number(maxPrice))) query = query.lte('current_price', Number(maxPrice));
        if (minDiscount !== '' && Number.isFinite(Number(minDiscount))) query = query.gte('discount_percent', Number(minDiscount));

        switch (sort) {
          case 'price_asc':
            query = query.order('current_price', { ascending: true });
            break;
          case 'price_desc':
            query = query.order('current_price', { ascending: false });
            break;
          case 'popular':
            query = query.order('click_count', { ascending: false });
            break;
          case 'discount':
            query = query.order('discount_percent', { ascending: false });
            break;
          case 'newest':
          default:
            query = query.order('created_at', { ascending: false });
        }

        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, count, error: fetchErr } = await query.range(from, to);

        if (fetchErr) throw fetchErr;
        if (!mounted) return;
        setHeading(resolvedTitle);
        setProducts(data || []);
        setTotalCount(count || 0);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load products.');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadProducts();
    return () => {
      mounted = false;
    };
  }, [
    routeMode,
    routeSlug,
    q,
    sort,
    page,
    minPrice,
    maxPrice,
    minDiscount,
    selectedCategory,
    selectedBrand,
    selectedStore,
    facets,
    settings,
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const FilterControls = () => (
    <>
      <div className="filter-group">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: '0.88rem' }}>Filters</strong>
          <button
            type="button"
            onClick={clearFilters}
            style={{ background: 'transparent', border: 0, color: 'var(--brand-primary)', fontSize: '0.78rem' }}
          >
            Clear all
          </button>
        </div>
      </div>

      {routeMode !== 'category' && facets.categories.length > 0 && (
        <div className="filter-group">
          <div className="filter-group-title">Category</div>
          <div className="filter-list">
            {facets.categories.map((cat) => (
              <label key={cat.id} className="checkbox-row" style={{ fontSize: '0.82rem' }}>
                <input
                  type="radio"
                  name="filter-cat"
                  checked={selectedCategory === cat.slug}
                  onChange={() => updateParam('category', selectedCategory === cat.slug ? '' : cat.slug)}
                />
                <span>{cat.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="filter-group">
        <div className="filter-group-title">Price Range ({settings.currency_symbol})</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <input
            type="number"
            min="0"
            className="input"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => updateParam('minPrice', e.target.value)}
            style={{ padding: '6px 8px', fontSize: '0.82rem' }}
          />
          <input
            type="number"
            min="0"
            className="input"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            style={{ padding: '6px 8px', fontSize: '0.82rem' }}
          />
        </div>
      </div>

      <div className="filter-group">
        <div className="filter-group-title">Minimum Discount</div>
        <div className="filter-list">
          {[10, 20, 30, 50].map((pct) => (
            <label key={pct} className="checkbox-row" style={{ fontSize: '0.82rem' }}>
              <input
                type="radio"
                name="filter-discount"
                checked={Number(minDiscount) === pct}
                onChange={() => updateParam('minDiscount', Number(minDiscount) === pct ? '' : pct)}
              />
              <span>{pct}% or more</span>
            </label>
          ))}
        </div>
      </div>

      {routeMode !== 'brand' && facets.brands.length > 0 && (
        <div className="filter-group">
          <div className="filter-group-title">Brand</div>
          <div className="filter-list">
            {facets.brands.map((brand) => (
              <label key={brand.id} className="checkbox-row" style={{ fontSize: '0.82rem' }}>
                <input
                  type="radio"
                  name="filter-brand"
                  checked={selectedBrand === brand.slug}
                  onChange={() => updateParam('brand', selectedBrand === brand.slug ? '' : brand.slug)}
                />
                <span>{brand.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {routeMode !== 'store' && facets.stores.length > 0 && (
        <div className="filter-group">
          <div className="filter-group-title">Store</div>
          <div className="filter-list">
            {facets.stores.map((store) => (
              <label key={store.id} className="checkbox-row" style={{ fontSize: '0.82rem' }}>
                <input
                  type="radio"
                  name="filter-store"
                  checked={selectedStore === store.slug}
                  onChange={() => updateParam('store', selectedStore === store.slug ? '' : store.slug)}
                />
                <span>{store.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>{heading}</span>
      </nav>

      <div className="listing-layout" style={{ paddingTop: 0 }}>
        <aside className="filter-sidebar" aria-label="Product filters">
          <FilterControls />
        </aside>

        <section>
          <div className="listing-toolbar">
            <div>
              <h1 style={{ fontSize: '1.15rem', fontWeight: 650 }}>{heading}</h1>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {loading ? 'Loading...' : `${totalCount} item${totalCount === 1 ? '' : 's'} found`}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm mobile-filter-trigger"
                onClick={() => setMobileFilterOpen(true)}
              >
                <SlidersHorizontal size={14} /> Filters
              </button>
              <select
                className="select"
                aria-label="Sort products"
                value={sort}
                onChange={(e) => updateParam('sort', e.target.value)}
                style={{ width: 'auto', minWidth: 160, padding: '6px 10px', fontSize: '0.82rem' }}
              >
                <option value="newest">Sort: Newest</option>
                <option value="popular">Sort: Popularity</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="discount">Highest Discount</option>
              </select>
            </div>
          </div>

          {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

          {loading ? (
            <ProductGridSkeleton count={12} />
          ) : products.length === 0 ? (
            <EmptyState
              title="No matching products"
              description="Try clearing a filter or broadening your search term."
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Reset filters
                </button>
              }
            />
          ) : (
            <>
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} sourcePage={path} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="pagination" role="navigation" aria-label="Pagination">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={page <= 1}
                    onClick={() => updateParam('page', page - 1)}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  {Array.from({ length: Math.min(7, totalPages) }).map((_, i) => {
                    const p = i + 1;
                    return (
                      <button
                        key={p}
                        type="button"
                        className={`page-btn ${p === page ? 'active' : ''}`}
                        onClick={() => updateParam('page', p)}
                      >
                        {p}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="page-btn"
                    disabled={page >= totalPages}
                    onClick={() => updateParam('page', page + 1)}
                    aria-label="Next page"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {mobileFilterOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setMobileFilterOpen(false)} />
          <aside className="drawer-panel" style={{ padding: 16 }}>
            <div className="drawer-header" style={{ margin: '-16px -16px 12px' }}>
              <strong>Filters</strong>
              <button type="button" className="btn-icon" onClick={() => setMobileFilterOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <FilterControls />
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 16 }}
              onClick={() => setMobileFilterOpen(false)}
            >
              Show Results
            </button>
          </aside>
        </>
      )}
    </div>
  );
}
