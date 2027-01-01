import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { formatDate, slugify } from '../../lib/utils';
import Modal from '../../components/common/Modal';

const EMPTY = { title: '', slug: '', description: '', discount_label: '', discount_percent: '', store_id: '', start_date: '', expiry_date: '', status: 'published', is_featured: false };

export default function AdminDealsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [deals, setDeals] = useState([]);
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [attachedIds, setAttachedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = useCallback(async () => {
    setLoading(true);
    const [d, s, p] = await Promise.all([
      supabase.from('deals').select('*, affiliate_stores(name)').order('created_at', { ascending: false }),
      supabase.from('affiliate_stores').select('id, name').order('name'),
      supabase.from('products').select('id, title').order('title').limit(200),
    ]);
    setDeals(d.data || []);
    setStores(s.data || []);
    setProducts(p.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRunExpiry = async () => {
    const { data, error } = await supabase.rpc('expire_deals');
    if (error) return showToast(error.message, 'error');
    showToast(`Marked ${data || 0} deal(s) as expired.`, 'success');
    load();
  };

  const openEdit = async (d) => {
    setEditingId(d.id);
    setForm({
      title: d.title,
      slug: d.slug,
      description: d.description || '',
      discount_label: d.discount_label || '',
      discount_percent: d.discount_percent ?? '',
      store_id: d.store_id || '',
      start_date: d.start_date ? d.start_date.slice(0, 16) : '',
      expiry_date: d.expiry_date ? d.expiry_date.slice(0, 16) : '',
      status: d.status,
      is_featured: Boolean(d.is_featured),
    });
    const { data: links } = await supabase.from('deal_products').select('product_id').eq('deal_id', d.id);
    setAttachedIds((links || []).map((l) => l.product_id));
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        description: form.description.trim() || null,
        discount_label: form.discount_label.trim() || null,
        discount_percent: form.discount_percent !== '' ? Number(form.discount_percent) : null,
        store_id: form.store_id || null,
        start_date: form.start_date ? new Date(form.start_date).toISOString() : new Date().toISOString(),
        expiry_date: form.expiry_date ? new Date(form.expiry_date).toISOString() : null,
        status: form.status,
        is_featured: form.is_featured,
      };
      let dealId = editingId;
      if (editingId) {
        const { error } = await supabase.from('deals').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('deals').insert(payload).select('id').single();
        if (error) throw error;
        dealId = data.id;
      }

      await supabase.from('deal_products').delete().eq('deal_id', dealId);
      if (attachedIds.length) {
        await supabase.from('deal_products').insert(attachedIds.map((pid, idx) => ({ deal_id: dealId, product_id: pid, display_order: idx })));
      }
      await logAdminActivity({ adminId: user?.id, action: editingId ? 'deal.updated' : 'deal.created', entityType: 'deal', entityId: dealId, entityLabel: payload.title });
      showToast('Deal saved.', 'success');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (d) => {
    if (!window.confirm(`Delete deal "${d.title}"?`)) return;
    await supabase.from('deals').delete().eq('id', d.id);
    showToast('Deal deleted.', 'success');
    load();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Deals & Offers</h1>
          <p>Schedule time-limited promotions and attach products.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleRunExpiry}>
            <RefreshCw size={14} /> Expire Past-Due
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditingId(null); setForm(EMPTY); setAttachedIds([]); setModalOpen(true); }}>
            <Plus size={15} /> Create Deal
          </button>
        </div>
      </div>

      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Deal</th>
                <th>Store</th>
                <th>Discount</th>
                <th>Expiry</th>
                <th>Status</th>
                <th style={{ width: 96 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : deals.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No deals created yet.</td></tr>
              ) : (
                deals.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.title}</strong></td>
                    <td>{d.affiliate_stores?.name || 'Multiple'}</td>
                    <td>{d.discount_label || (d.discount_percent ? `${d.discount_percent}%` : '—')}</td>
                    <td style={{ fontSize: '0.82rem' }}>{formatDate(d.expiry_date, true)}</td>
                    <td><span className={`badge ${d.status === 'published' ? 'badge-success' : d.status === 'expired' ? 'badge-danger' : 'badge-neutral'}`}>{d.status}</span></td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn-icon" onClick={() => openEdit(d)}><Pencil size={14} /></button>
                        <button type="button" className="btn-icon" onClick={() => handleDelete(d)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editingId ? 'Edit Deal' : 'Create Deal'} onClose={() => setModalOpen(false)} footer={
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="deal-form" className="btn btn-primary btn-sm">Save Deal</button>
        </>
      }>
        <form id="deal-form" onSubmit={handleSave} className="form-grid">
          <div className="form-grid form-grid-2">
            <div className="field"><label>Title *</label><input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) })} /></div>
            <div className="field"><label>Slug *</label><input className="input" required value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} /></div>
          </div>
          <div className="form-grid form-grid-3">
            <div className="field"><label>Discount Label</label><input className="input" placeholder="Up to 40% Off" value={form.discount_label} onChange={(e) => setForm({ ...form, discount_label: e.target.value })} /></div>
            <div className="field"><label>Discount %</label><input className="input" type="number" min="0" max="100" value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: e.target.value })} /></div>
            <div className="field"><label>Store</label><select className="select" value={form.store_id} onChange={(e) => setForm({ ...form, store_id: e.target.value })}><option value="">Any store</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          </div>
          <div className="form-grid form-grid-3">
            <div className="field"><label>Start Date</label><input className="input" type="datetime-local" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
            <div className="field"><label>Expiry Date</label><input className="input" type="datetime-local" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></div>
            <div className="field"><label>Status</label><select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="expired">Expired</option><option value="archived">Archived</option></select></div>
          </div>
          <div className="field"><label>Description</label><textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <label className="checkbox-row"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Feature this deal</label>
          <div className="field">
            <label>Attach Products ({attachedIds.length} selected)</label>
            <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--border-light)', borderRadius: 4, padding: 8, display: 'grid', gap: 6 }}>
              {products.map((p) => (
                <label key={p.id} className="checkbox-row" style={{ fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={attachedIds.includes(p.id)}
                    onChange={() => setAttachedIds((prev) => (prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]))}
                  />
                  <span>{p.title}</span>
                </label>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
