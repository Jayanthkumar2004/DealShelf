import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Copy, Upload, X, Check } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify, isValidHttpsUrl, getProductPrimaryImage } from '../../lib/utils';
import Modal from '../../components/common/Modal';
import { TableSkeleton } from '../../components/common/Skeletons';

const PAGE_SIZE = 15;

const EMPTY_FORM = {
  title: '',
  slug: '',
  short_description: '',
  description: '',
  category_id: '',
  brand_id: '',
  primary_store_id: '',
  affiliate_url: '',
  current_price: '',
  original_price: '',
  currency: 'INR',
  availability: 'in_stock',
  price_verified: false,
  badge_text: '',
  tags_text: '',
  specs_text: '',
  status: 'draft',
  scheduled_at: '',
  is_featured: false,
  is_trending: false,
  is_best_deal: false,
};

export default function AdminProductsPage() {
  const { user } = useAuth();
  const { formatPrice, settings } = useSettings();
  const { showToast } = useToast();

  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategory, setBulkCategory] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState([]); // [{ id?, image_url, is_primary }]
  const [extraLinks, setExtraLinks] = useState([]); // multi-store comparison links
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadFacets = useCallback(async () => {
    const [c, b, s] = await Promise.all([
      supabase.from('categories').select('id, name').order('display_order'),
      supabase.from('brands').select('id, name').order('name'),
      supabase.from('affiliate_stores').select('id, name').order('display_order'),
    ]);
    setCategories(c.data || []);
    setBrands(b.data || []);
    setStores(s.data || []);
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('products')
        .select(
          '*, categories(name), brands(name), affiliate_stores(name), product_images(id, image_url, is_primary, display_order)',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false });

      if (search.trim()) {
        const safe = search.trim().replace(/[%_,]/g, '');
        query = query.ilike('title', `%${safe}%`);
      }
      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      if (categoryFilter) query = query.eq('category_id', categoryFilter);

      const from = (page - 1) * PAGE_SIZE;
      const { data, count, error } = await query.range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      setProducts(data || []);
      setTotalCount(count || 0);
    } catch (err) {
      showToast(err.message || 'Failed to load products.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter, page, showToast]);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, currency: settings.currency_code || 'INR' });
    setImages([]);
    setExtraLinks([]);
    setModalOpen(true);
  };

  const openEdit = async (prod) => {
    setEditingId(prod.id);
    const specsText = prod.specifications
      ? Object.entries(prod.specifications)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n')
      : '';
    setForm({
      title: prod.title || '',
      slug: prod.slug || '',
      short_description: prod.short_description || '',
      description: prod.description || '',
      category_id: prod.category_id || '',
      brand_id: prod.brand_id || '',
      primary_store_id: prod.primary_store_id || '',
      affiliate_url: prod.affiliate_url || '',
      current_price: prod.current_price ?? '',
      original_price: prod.original_price ?? '',
      currency: prod.currency || 'INR',
      availability: prod.availability || 'in_stock',
      price_verified: Boolean(prod.price_verified),
      badge_text: prod.badge_text || '',
      tags_text: (prod.tags || []).join(', '),
      specs_text: specsText,
      status: prod.status || 'draft',
      scheduled_at: prod.scheduled_at ? prod.scheduled_at.slice(0, 16) : '',
      is_featured: Boolean(prod.is_featured),
      is_trending: Boolean(prod.is_trending),
      is_best_deal: Boolean(prod.is_best_deal),
    });
    const sortedImgs = [...(prod.product_images || [])].sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    setImages(sortedImgs);

    const { data: linkRows } = await supabase
      .from('affiliate_links')
      .select('id, store_id, affiliate_url, price, original_price, price_verified')
      .eq('product_id', prod.id);
    setExtraLinks(linkRows || []);
    setModalOpen(true);
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const url = await uploadImageAsset('products', file, 'items');
        uploaded.push({ image_url: url, is_primary: images.length === 0 && uploaded.length === 0 });
      }
      setImages((prev) => [...prev, ...uploaded]);
      showToast(`Uploaded ${uploaded.length} image(s).`, 'success', 2000);
    } catch (err) {
      showToast(err.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const addImageUrl = () => {
    const clean = imageUrlInput.trim();
    if (!isValidHttpsUrl(clean)) {
      showToast('Enter a valid https:// image URL.', 'warning');
      return;
    }
    setImages((prev) => [...prev, { image_url: clean, is_primary: prev.length === 0 }]);
    setImageUrlInput('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return showToast('Product title is required.', 'warning');
    if (!isValidHttpsUrl(form.affiliate_url)) return showToast('Enter a valid https:// affiliate URL.', 'warning');
    if (form.current_price === '' || Number(form.current_price) < 0) return showToast('Enter a valid current price.', 'warning');

    setSaving(true);
    try {
      const specsObj = {};
      form.specs_text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .forEach((line) => {
          const idx = line.indexOf(':');
          if (idx > 0) {
            specsObj[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
          }
        });

      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        category_id: form.category_id || null,
        brand_id: form.brand_id || null,
        primary_store_id: form.primary_store_id || null,
        affiliate_url: form.affiliate_url.trim(),
        current_price: Number(form.current_price),
        original_price: form.original_price !== '' ? Number(form.original_price) : null,
        currency: form.currency || 'INR',
        availability: form.availability,
        price_verified: form.price_verified,
        last_price_verified_at: form.price_verified ? new Date().toISOString() : null,
        badge_text: form.badge_text.trim() || null,
        tags: form.tags_text
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        specifications: specsObj,
        status: form.status,
        scheduled_at: form.status === 'scheduled' && form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        is_featured: form.is_featured,
        is_trending: form.is_trending,
        is_best_deal: form.is_best_deal,
        ...(editingId ? {} : { created_by: user?.id }),
      };

      let productId = editingId;
      if (editingId) {
        const { error } = await supabase.from('products').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('products').insert(payload).select('id').single();
        if (error) throw error;
        productId = data.id;
      }

      // Replace product_images cleanly
      await supabase.from('product_images').delete().eq('product_id', productId);
      if (images.length > 0) {
        const imgRows = images.map((img, i) => ({
          product_id: productId,
          image_url: img.image_url,
          display_order: i,
          is_primary: img.is_primary || i === 0,
        }));
        await supabase.from('product_images').insert(imgRows);
      }

      // Replace multi-store affiliate_links cleanly
      await supabase.from('affiliate_links').delete().eq('product_id', productId);
      const validLinks = extraLinks.filter((l) => l.store_id && isValidHttpsUrl(l.affiliate_url) && l.price !== '');
      if (validLinks.length > 0) {
        await supabase.from('affiliate_links').insert(
          validLinks.map((l) => ({
            product_id: productId,
            store_id: l.store_id,
            affiliate_url: l.affiliate_url.trim(),
            price: Number(l.price),
            original_price: l.original_price ? Number(l.original_price) : null,
            price_verified: Boolean(l.price_verified),
            last_checked_at: l.price_verified ? new Date().toISOString() : null,
            is_active: true,
          }))
        );
      }

      await logAdminActivity({
        adminId: user?.id,
        action: editingId ? 'product.updated' : 'product.created',
        entityType: 'product',
        entityId: productId,
        entityLabel: payload.title,
      });

      showToast(editingId ? 'Product updated.' : 'Product created.', 'success');
      setModalOpen(false);
      loadProducts();
    } catch (err) {
      showToast(err.message || 'Could not save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (prod) => {
    try {
      const { id, created_at, updated_at, click_count, view_count, rating_avg, review_count, categories: _c, brands: _b, affiliate_stores: _s, product_images: imgs, ...copy } = prod;
      const newSlug = `${slugify(prod.slug || prod.title)}-copy-${Date.now().toString(36).slice(-4)}`;
      const { data, error } = await supabase
        .from('products')
        .insert({ ...copy, title: `${prod.title} (Copy)`, slug: newSlug, status: 'draft', created_by: user?.id })
        .select('id')
        .single();
      if (error) throw error;
      if (imgs?.length) {
        await supabase.from('product_images').insert(
          imgs.map((img, i) => ({ product_id: data.id, image_url: img.image_url, display_order: i, is_primary: img.is_primary }))
        );
      }
      await logAdminActivity({ adminId: user?.id, action: 'product.duplicated', entityType: 'product', entityId: data.id, entityLabel: prod.title });
      showToast('Product duplicated as draft.', 'success');
      loadProducts();
    } catch (err) {
      showToast(err.message || 'Duplicate failed.', 'error');
    }
  };

  const handleDelete = async (prod) => {
    if (!window.confirm(`Delete "${prod.title}" permanently?`)) return;
    try {
      const { error } = await supabase.from('products').delete().eq('id', prod.id);
      if (error) throw error;
      await logAdminActivity({ adminId: user?.id, action: 'product.deleted', entityType: 'product', entityId: prod.id, entityLabel: prod.title });
      showToast('Product deleted.', 'success');
      setSelectedIds((prev) => prev.filter((id) => id !== prod.id));
      loadProducts();
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    }
  };

  const handleBulkAction = async (action) => {
    if (!selectedIds.length) return;
    try {
      if (action === 'delete') {
        if (!window.confirm(`Delete ${selectedIds.length} selected products permanently?`)) return;
        const { error } = await supabase.from('products').delete().in('id', selectedIds);
        if (error) throw error;
      } else if (action === 'publish' || action === 'draft') {
        const { error } = await supabase
          .from('products')
          .update({ status: action === 'publish' ? 'published' : 'draft' })
          .in('id', selectedIds);
        if (error) throw error;
      } else if (action === 'assign_category' && bulkCategory) {
        const { error } = await supabase
          .from('products')
          .update({ category_id: bulkCategory })
          .in('id', selectedIds);
        if (error) throw error;
      }
      await logAdminActivity({ adminId: user?.id, action: `product.bulk_${action}`, entityType: 'product', entityLabel: `${selectedIds.length} products` });
      showToast('Bulk action completed.', 'success');
      setSelectedIds([]);
      loadProducts();
    } catch (err) {
      showToast(err.message || 'Bulk action failed.', 'error');
    }
  };

  const toggleSelectAll = () => {
    setSelectedIds(selectedIds.length === products.length ? [] : products.map((p) => p.id));
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Products ({totalCount})</h1>
          <p>Manage catalog listings, pricing, multi-store affiliate links, and images.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} /> Add Product
        </button>
      </div>

      <div className="admin-card">
        <div className="admin-toolbar">
          <input
            type="search"
            className="input"
            placeholder="Search products..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{ maxWidth: 260 }}
          />
          <select className="select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={{ width: 'auto' }}>
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="archived">Archived</option>
          </select>
          <select className="select" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} style={{ width: 'auto' }}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="bulk-bar">
            <strong>{selectedIds.length} selected</strong>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleBulkAction('publish')}>Publish</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleBulkAction('draft')}>Unpublish</button>
            <select className="select" value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} style={{ width: 'auto', padding: '5px 8px' }}>
              <option value="">Move to category...</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {bulkCategory && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleBulkAction('assign_category')}>Apply</button>
            )}
            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleBulkAction('delete')} style={{ marginLeft: 'auto' }}>
              Delete Selected
            </button>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>
                    <input type="checkbox" checked={products.length > 0 && selectedIds.length === products.length} onChange={toggleSelectAll} />
                  </th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Store</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Clicks</th>
                  <th style={{ width: 120 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>No products found.</td></tr>
                ) : (
                  products.map((p) => {
                    const img = getProductPrimaryImage(p);
                    return (
                      <tr key={p.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() =>
                              setSelectedIds((prev) => (prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]))
                            }
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {img ? <img src={img} alt="" className="table-thumb" /> : <span className="table-thumb" />}
                            <div style={{ minWidth: 160 }}>
                              <div style={{ fontWeight: 500 }}>{p.title}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {p.brands?.name || '—'} {p.is_featured && '· Featured'} {p.is_trending && '· Trending'} {p.is_best_deal && '· Best Deal'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{p.categories?.name || '—'}</td>
                        <td>{p.affiliate_stores?.name || '—'}</td>
                        <td className="tabular">
                          <strong>{formatPrice(p.current_price, p.currency)}</strong>
                          {p.discount_percent > 0 && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--success)' }}>-{Math.round(p.discount_percent)}%</div>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${p.status === 'published' ? 'badge-success' : p.status === 'scheduled' ? 'badge-brand' : 'badge-neutral'}`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="tabular">{p.click_count || 0}</td>
                        <td>
                          <div className="table-actions">
                            <button type="button" className="btn-icon" title="Edit" onClick={() => openEdit(p)}><Pencil size={14} /></button>
                            <button type="button" className="btn-icon" title="Duplicate" onClick={() => handleDuplicate(p)}><Copy size={14} /></button>
                            <button type="button" className="btn-icon" title="Delete" onClick={() => handleDelete(p)}><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid var(--border-light)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Page {page} of {totalPages}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        size="lg"
        title={editingId ? 'Edit Product' : 'Add New Product'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="product-form" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="form-grid">
          <div className="form-grid form-grid-2">
            <div className="field">
              <label>Product Title *</label>
              <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) })} />
            </div>
            <div className="field">
              <label>URL Slug</label>
              <input className="input" value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} />
            </div>
          </div>

          <div className="form-grid form-grid-3">
            <div className="field">
              <label>Category</label>
              <select className="select" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Brand</label>
              <select className="select" value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })}>
                <option value="">Select brand</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Primary Affiliate Store</label>
              <select className="select" value={form.primary_store_id} onChange={(e) => setForm({ ...form, primary_store_id: e.target.value })}>
                <option value="">Select store</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Primary Affiliate URL (https://) *</label>
            <input className="input" required type="url" placeholder="https://www.amazon.in/dp/..." value={form.affiliate_url} onChange={(e) => setForm({ ...form, affiliate_url: e.target.value })} />
            <span className="field-hint">Validated against the store's approved domains on click tracking.</span>
          </div>

          <div className="form-grid form-grid-3">
            <div className="field">
              <label>Current Price *</label>
              <input className="input" type="number" step="0.01" min="0" required value={form.current_price} onChange={(e) => setForm({ ...form, current_price: e.target.value })} />
            </div>
            <div className="field">
              <label>Original Price (MRP)</label>
              <input className="input" type="number" step="0.01" min="0" value={form.original_price} onChange={(e) => setForm({ ...form, original_price: e.target.value })} />
            </div>
            <div className="field">
              <label>Availability</label>
              <select className="select" value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })}>
                <option value="in_stock">In Stock</option>
                <option value="limited">Limited Stock</option>
                <option value="out_of_stock">Out of Stock</option>
                <option value="unknown">Check Store</option>
              </select>
            </div>
          </div>

          <div className="form-grid form-grid-3">
            <div className="field">
              <label>Status</label>
              <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="scheduled">Scheduled</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            {form.status === 'scheduled' && (
              <div className="field">
                <label>Publish At</label>
                <input className="input" type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
              </div>
            )}
            <div className="field">
              <label>Deal Badge (optional)</label>
              <input className="input" placeholder="e.g. Flash Sale" value={form.badge_text} onChange={(e) => setForm({ ...form, badge_text: e.target.value })} />
            </div>
            <div className="field">
              <label>Tags (comma separated)</label>
              <input className="input" placeholder="wireless, audio, headphones" value={form.tags_text} onChange={(e) => setForm({ ...form, tags_text: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            <label className="checkbox-row"><input type="checkbox" checked={form.price_verified} onChange={(e) => setForm({ ...form, price_verified: e.target.checked })} /> Price Verified (logs price history)</label>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Featured</label>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_trending} onChange={(e) => setForm({ ...form, is_trending: e.target.checked })} /> Trending</label>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_best_deal} onChange={(e) => setForm({ ...form, is_best_deal: e.target.checked })} /> Best Deal</label>
          </div>

          <div className="field">
            <label>Short Description</label>
            <input className="input" value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} />
          </div>

          <div className="field">
            <label>Full Description</label>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="field">
            <label>Specifications (one per line as "Key: Value")</label>
            <textarea className="textarea" placeholder={"Battery: 30 hours\nWarranty: 1 year\nConnectivity: Bluetooth 5.3"} value={form.specs_text} onChange={(e) => setForm({ ...form, specs_text: e.target.value })} />
          </div>

          <div className="field">
            <label>Product Images</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload Images'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={handleFileUpload} />
              </label>
              <input
                className="input"
                placeholder="Or paste https:// image URL"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                style={{ flex: 1, minWidth: 200 }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={addImageUrl}>Add URL</button>
            </div>
            {images.length > 0 && (
              <div className="image-upload-grid">
                {images.map((img, i) => (
                  <div key={i} className="image-preview-tile">
                    <img src={img.image_url} alt="" />
                    <button
                      type="button"
                      className="image-preview-remove"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label="Remove image"
                    >
                      <X size={12} />
                    </button>
                    {img.is_primary && (
                      <span className="badge badge-brand" style={{ position: 'absolute', bottom: 4, left: 4, fontSize: '0.62rem' }}>
                        <Check size={10} /> Main
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Additional Store Comparison Links</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setExtraLinks((prev) => [...prev, { store_id: '', affiliate_url: '', price: '', original_price: '', price_verified: false }])}
              >
                + Add Store Offer
              </button>
            </div>
            {extraLinks.map((lnk, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr 0.7fr auto', gap: 6, marginTop: 6, alignItems: 'center' }}>
                <select className="select" value={lnk.store_id} onChange={(e) => setExtraLinks((p) => p.map((r, i) => (i === idx ? { ...r, store_id: e.target.value } : r)))}>
                  <option value="">Store</option>
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input className="input" placeholder="https://..." value={lnk.affiliate_url} onChange={(e) => setExtraLinks((p) => p.map((r, i) => (i === idx ? { ...r, affiliate_url: e.target.value } : r)))} />
                <input className="input" type="number" placeholder="Price" value={lnk.price} onChange={(e) => setExtraLinks((p) => p.map((r, i) => (i === idx ? { ...r, price: e.target.value } : r)))} />
                <button type="button" className="btn-icon" onClick={() => setExtraLinks((p) => p.filter((_, i) => i !== idx))}><X size={14} /></button>
              </div>
            ))}
          </div>
        </form>
      </Modal>
    </div>
  );
}
