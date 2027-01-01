import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Copy, Upload, X, Check, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify, isValidHttpsUrl, getProductPrimaryImage, computeDiscount } from '../../lib/utils';
import { parseProductInput, dedupeImages } from '../../lib/productParser';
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

  // Smart Product Assistant (free custom Mini AI Parser — no paid APIs)
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantUrl, setAssistantUrl] = useState('');
  const [assistantRunning, setAssistantRunning] = useState(false);
  const [assistantReport, setAssistantReport] = useState(null);
  const [metaNotice, setMetaNotice] = useState('');
  const [customBrandName, setCustomBrandName] = useState('');

  const loadFacets = useCallback(async () => {
    const [c, b, s] = await Promise.all([
      supabase.from('categories').select('id, name, slug').order('display_order'),
      supabase.from('brands').select('id, name, slug').order('name'),
      supabase.from('affiliate_stores').select('id, name, slug, allowed_domains').order('display_order'),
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
    setAssistantPrompt('');
    setAssistantUrl('');
    setAssistantReport(null);
    setMetaNotice('');
    setCustomBrandName('');
    setAssistantOpen(true);
    setModalOpen(true);
  };

  const openEdit = async (prod) => {
    setEditingId(prod.id);
    setAssistantReport(null);
    setMetaNotice('');
    setCustomBrandName('');
    setAssistantOpen(false);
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
        uploaded.push({ image_url: url, is_primary: false });
      }
      setImages((prev) => dedupeImages([...prev, ...uploaded]));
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
    setImages((prev) => {
      const next = dedupeImages([...prev, { image_url: clean, is_primary: false }]);
      if (next.length === prev.length) {
        showToast('Duplicate image URL skipped.', 'warning', 2200);
      }
      return next;
    });
    setImageUrlInput('');
  };

  const setPrimaryImage = (idx) => {
    setImages((prev) => prev.map((img, i) => ({ ...img, is_primary: i === idx })));
  };

  const removeImageAt = (idx) => {
    setImages((prev) => dedupeImages(prev.filter((_, i) => i !== idx)));
  };

  const handleGenerateFromAssistant = async () => {
    const cleanUrl = assistantUrl.trim();
    if (!assistantPrompt.trim() && !cleanUrl && images.length === 0) {
      showToast('Enter a product prompt, paste a product URL, or upload images first.', 'warning');
      return;
    }

    setAssistantRunning(true);
    setMetaNotice('');
    let fetchedMeta = null;

    const liveMetaEnabled = import.meta.env.VITE_ENABLE_META_FETCH === 'true';

    if (cleanUrl && isValidHttpsUrl(cleanUrl)) {
      if (liveMetaEnabled) {
        try {
          const { data, error } = await supabase.functions.invoke('fetch-product-meta', {
            body: { url: cleanUrl },
          });
          if (!error && data?.ok && data?.meta) {
            fetchedMeta = data.meta;
            setMetaNotice('Live metadata fetched from product URL (OG / JSON-LD).');
          } else if (error?.context?.status === 404 || /404|not found/i.test(error?.message || '')) {
            setMetaNotice(
              'URL metadata Edge Function is not deployed yet on Supabase (HTTP 404). Parsed URL structure & prompt only.'
            );
          } else {
            setMetaNotice(
              data?.error
                ? `Retailer blocked/failed metadata fetch (${data.error}). Preserved prompt & URL-structure parsing.`
                : 'Live metadata fetch unavailable. Parsed URL structure & prompt only.'
            );
          }
        } catch {
          setMetaNotice(
            'URL metadata Edge Function could not be reached. Parsed URL structure & prompt only — manual details preserved.'
          );
        }
      } else {
        setMetaNotice(
          'Parsed URL structure & prompt locally (live URL fetch disabled until fetch-product-meta is deployed and VITE_ENABLE_META_FETCH=true is set).'
        );
      }
    }

    const pendingImageUrls = imageUrlInput.trim() && isValidHttpsUrl(imageUrlInput.trim())
      ? [imageUrlInput.trim()]
      : [];

    const result = parseProductInput({
      prompt: assistantPrompt,
      productUrl: cleanUrl,
      fetchedMeta,
      imageUrls: pendingImageUrls,
      uploadedImages: images,
      categories,
      brands,
      stores,
      currencySymbol: settings.currency_symbol || '₹',
    });

    if (result.brandIsNew && result.values.custom_brand_name) {
      setCustomBrandName(result.values.custom_brand_name);
    }

    setForm((prev) => ({
      ...prev,
      title: result.values.title || prev.title,
      slug: result.values.slug || prev.slug,
      category_id: result.values.category_id || prev.category_id,
      brand_id: result.values.brand_id || prev.brand_id,
      primary_store_id: result.values.primary_store_id || prev.primary_store_id,
      affiliate_url: result.values.affiliate_url || prev.affiliate_url,
      current_price: result.values.current_price !== '' ? result.values.current_price : prev.current_price,
      original_price: result.values.original_price !== '' ? result.values.original_price : prev.original_price,
      availability: result.statuses.availability.status === 'extracted' ? result.values.availability : (prev.availability || result.values.availability),
      status: editingId ? prev.status : 'draft',
      badge_text: result.values.badge_text || prev.badge_text,
      tags_text: result.values.tags_text || prev.tags_text,
      price_verified: result.values.price_verified || prev.price_verified,
      is_featured: result.values.is_featured || prev.is_featured,
      is_trending: result.values.is_trending || prev.is_trending,
      is_best_deal: result.values.is_best_deal || prev.is_best_deal,
      short_description: result.values.short_description || prev.short_description,
      description: result.values.description || prev.description,
      specs_text: result.values.specs_text || prev.specs_text,
    }));

    if (result.images.length > 0) {
      setImages(dedupeImages(result.images));
      if (pendingImageUrls.length > 0) setImageUrlInput('');
    }
    if (result.extraLinks.length > 0) {
      setExtraLinks((prev) => {
        const existingUrls = new Set(prev.map((l) => l.affiliate_url));
        const fresh = result.extraLinks.filter((l) => !existingUrls.has(l.affiliate_url));
        return [...prev, ...fresh];
      });
    }

    setAssistantReport(result);
    setAssistantRunning(false);
    showToast(
      result.missingMandatory.length === 0
        ? 'Product details generated. Review and save.'
        : `Details populated. Please fill: ${result.missingMandatory.join(', ').replace(/_/g, ' ')}.`,
      result.missingMandatory.length === 0 ? 'success' : 'info',
      3500
    );
  };

  const handleSave = async (e, overrideStatus = null) => {
    if (e?.preventDefault) e.preventDefault();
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

      // Resolve optional custom brand ("Other / Add New Brand") cleanly into public.brands
      let resolvedBrandId = form.brand_id || null;
      if (form.brand_id === '__new__') {
        const cleanBrand = customBrandName.trim();
        if (!cleanBrand) {
          resolvedBrandId = null;
        } else {
          const brandSlug = slugify(cleanBrand);
          const safeBrandName = cleanBrand.replace(/[,()%_]/g, '');
          const { data: existingBrand } = await supabase
            .from('brands')
            .select('id, name, slug')
            .or(`slug.eq.${brandSlug},name.ilike.${safeBrandName}`)
            .maybeSingle();

          if (existingBrand?.id) {
            resolvedBrandId = existingBrand.id;
          } else {
            const { data: createdBrand, error: brandErr } = await supabase
              .from('brands')
              .insert({ name: cleanBrand, slug: brandSlug, is_active: true })
              .select('id, name, slug')
              .single();
            if (brandErr) throw brandErr;
            resolvedBrandId = createdBrand.id;
            setBrands((prev) => [...prev, createdBrand].sort((a, b) => a.name.localeCompare(b.name)));
            await logAdminActivity({
              adminId: user?.id,
              action: 'brand.created',
              entityType: 'brand',
              entityId: createdBrand.id,
              entityLabel: createdBrand.name,
            });
          }
        }
      }

      const finalStatus = overrideStatus || form.status;
      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        category_id: form.category_id || null,
        brand_id: resolvedBrandId,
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
        status: finalStatus,
        scheduled_at: finalStatus === 'scheduled' && form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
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
        const hasPrimary = images.some((img) => img.is_primary);
        const imgRows = images.map((img, i) => ({
          product_id: productId,
          image_url: img.image_url,
          display_order: i,
          is_primary: hasPrimary ? Boolean(img.is_primary) : i === 0,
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
            {!editingId && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => handleSave(null, 'draft')}>
                Save as Draft
              </button>
            )}
            <button type="submit" form="product-form" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="form-grid">
          <div className="assistant-panel">
            <div className="assistant-header">
              <span className="assistant-title">
                <Sparkles size={15} /> Smart Product Assistant
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAssistantOpen((o) => !o)}
              >
                {assistantOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {assistantOpen ? 'Hide' : 'Expand'}
              </button>
            </div>
            {assistantOpen && (
              <div className="assistant-body">
                <div className="field">
                  <label htmlFor="ai-prompt">Product Prompt / Details (optional)</label>
                  <textarea
                    id="ai-prompt"
                    className="textarea"
                    style={{ minHeight: 70 }}
                    placeholder="Paste product name, price, MRP, store, specs (Key: Value), or comparison store URLs..."
                    value={assistantPrompt}
                    onChange={(e) => setAssistantPrompt(e.target.value)}
                  />
                </div>
                <div className="form-grid form-grid-2">
                  <div className="field">
                    <label htmlFor="ai-url">Product URL (optional)</label>
                    <input
                      id="ai-url"
                      type="url"
                      className="input"
                      placeholder="https://www.myntra.com/..."
                      value={assistantUrl}
                      onChange={(e) => setAssistantUrl(e.target.value)}
                    />
                  </div>
                  <div className="field" style={{ justifyContent: 'flex-end' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                        <Upload size={13} /> {uploading ? 'Uploading...' : 'Attach Images'}
                        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={handleFileUpload} />
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={assistantRunning}
                        onClick={handleGenerateFromAssistant}
                      >
                        <Sparkles size={13} /> {assistantRunning ? 'Extracting...' : 'Generate Product Details'}
                      </button>
                    </div>
                  </div>
                </div>
                {metaNotice && <div className="field-hint">{metaNotice}</div>}
                {assistantReport && (
                  <div className="assistant-status-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>Field Extraction Status</strong>
                      {assistantReport.discountPercent > 0 && (
                        <span className="badge badge-success tabular">Auto discount: {assistantReport.discountPercent}%</span>
                      )}
                    </div>
                    <div className="assistant-status-grid">
                      {Object.entries(assistantReport.statuses).map(([key, info]) => (
                        <span key={key} className={`assistant-chip ${info.status}`}>
                          {info.label}: {info.status.replace('_', ' ')}
                        </span>
                      ))}
                    </div>
                    {assistantReport.suggestions.length > 0 && (
                      <ul style={{ marginTop: 8, paddingLeft: 16, listStyle: 'disc', color: 'var(--text-secondary)' }}>
                        {assistantReport.suggestions.slice(0, 4).map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="form-grid form-grid-2">
            <div className={`field ${assistantReport && !form.title.trim() ? 'field-missing' : ''}`}>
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
              <select
                className="select"
                value={form.brand_id}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm({ ...form, brand_id: val });
                  if (val !== '__new__') setCustomBrandName('');
                }}
              >
                <option value="">Select brand</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                <option value="__new__">+ Other / Add New Brand</option>
              </select>
              {form.brand_id === '__new__' && (
                <input
                  className="input"
                  style={{ marginTop: 6 }}
                  placeholder="Enter new brand name (e.g. HIGHLANDER)"
                  value={customBrandName}
                  onChange={(e) => setCustomBrandName(e.target.value)}
                />
              )}
            </div>
            <div className="field">
              <label>Primary Affiliate Store</label>
              <select className="select" value={form.primary_store_id} onChange={(e) => setForm({ ...form, primary_store_id: e.target.value })}>
                <option value="">Select store</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className={`field ${assistantReport && (!isValidHttpsUrl(form.affiliate_url) || assistantReport.domainApproved === false) ? 'field-missing' : ''}`}>
            <label>Primary Affiliate URL (https://) *</label>
            <input className="input" required type="url" placeholder="https://www.amazon.in/dp/..." value={form.affiliate_url} onChange={(e) => setForm({ ...form, affiliate_url: e.target.value })} />
            <span className="field-hint" style={assistantReport?.domainApproved === false ? { color: 'var(--danger)' } : undefined}>
              {assistantReport?.domainApproved === false
                ? 'Warning: URL domain is not in the selected store\'s approved domains list.'
                : 'Validated against the store\'s approved domains on click tracking.'}
            </span>
          </div>

          <div className="form-grid form-grid-3">
            <div className={`field ${assistantReport && form.current_price === '' ? 'field-missing' : ''}`}>
              <label>Current Price *</label>
              <input className="input" type="number" step="0.01" min="0" required value={form.current_price} onChange={(e) => setForm({ ...form, current_price: e.target.value })} />
            </div>
            <div className="field">
              <label>Original Price (MRP)</label>
              <input className="input" type="number" step="0.01" min="0" value={form.original_price} onChange={(e) => setForm({ ...form, original_price: e.target.value })} />
              {computeDiscount(form.current_price, form.original_price) > 0 && (
                <span className="field-hint" style={{ color: 'var(--success)' }}>
                  Calculated discount: {computeDiscount(form.current_price, form.original_price)}%
                </span>
              )}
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
                  <div
                    key={img.image_url || i}
                    className={`image-preview-tile ${img.is_primary ? 'is-primary' : ''}`}
                    style={{ cursor: 'pointer' }}
                    title={img.is_primary ? 'Primary image' : 'Click to set as primary'}
                    onClick={() => setPrimaryImage(i)}
                  >
                    <img src={img.image_url} alt="" />
                    <button
                      type="button"
                      className="image-preview-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeImageAt(i);
                      }}
                      aria-label="Remove image"
                    >
                      <X size={12} />
                    </button>
                    {img.is_primary ? (
                      <span className="badge badge-brand" style={{ position: 'absolute', bottom: 4, left: 4, fontSize: '0.62rem' }}>
                        <Check size={10} /> Main
                      </span>
                    ) : (
                      <span className="badge badge-neutral" style={{ position: 'absolute', bottom: 4, left: 4, fontSize: '0.6rem', opacity: 0.9 }}>
                        Set Main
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
