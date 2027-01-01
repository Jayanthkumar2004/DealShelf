import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Upload } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../contexts/SettingsContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify } from '../../lib/utils';
import Modal from '../../components/common/Modal';

const EMPTY = { name: '', slug: '', description: '', image_url: '', icon_name: 'LayoutGrid', display_order: 0, is_featured: false, is_active: true };

export default function AdminCategoriesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshSettings } = useSettings();

  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignId, setReassignId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [catRes, prodRes] = await Promise.all([
      supabase.from('categories').select('*').order('display_order', { ascending: true }),
      supabase.from('products').select('category_id'),
    ]);
    const countMap = {};
    (prodRes.data || []).forEach((p) => {
      if (p.category_id) countMap[p.category_id] = (countMap[p.category_id] || 0) + 1;
    });
    setRows(catRes.data || []);
    setCounts(countMap);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageAsset('categories', file, 'cats');
      setForm((f) => ({ ...f, image_url: url }));
      showToast('Category image uploaded.', 'success', 2000);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        slug: slugify(form.slug || form.name),
        display_order: Number(form.display_order || 0),
      };
      if (editingId) {
        const { error } = await supabase.from('categories').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('categories').insert(payload);
        if (error) throw error;
      }
      await logAdminActivity({ adminId: user?.id, action: editingId ? 'category.updated' : 'category.created', entityType: 'category', entityLabel: payload.name });
      showToast('Category saved.', 'success');
      setModalOpen(false);
      await load();
      refreshSettings();
    } catch (err) {
      showToast(err.message || 'Save failed.', 'error');
    }
  };

  const moveOrder = async (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= rows.length) return;
    const a = rows[idx];
    const b = rows[targetIdx];
    await Promise.all([
      supabase.from('categories').update({ display_order: b.display_order }).eq('id', a.id),
      supabase.from('categories').update({ display_order: a.display_order }).eq('id', b.id),
    ]);
    await load();
    refreshSettings();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const depCount = counts[deleteTarget.id] || 0;
    try {
      if (depCount > 0) {
        if (!reassignId) {
          showToast('Select a category to reassign dependent products first.', 'warning');
          return;
        }
        const { error: moveErr } = await supabase
          .from('products')
          .update({ category_id: reassignId })
          .eq('category_id', deleteTarget.id);
        if (moveErr) throw moveErr;
      }
      const { error } = await supabase.from('categories').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      await logAdminActivity({ adminId: user?.id, action: 'category.deleted', entityType: 'category', entityLabel: deleteTarget.name });
      showToast('Category deleted safely.', 'success');
      setDeleteTarget(null);
      setReassignId('');
      await load();
      refreshSettings();
    } catch (err) {
      showToast(err.message || 'Could not delete category.', 'error');
    }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Categories</h1>
          <p>Add, reorder, publish, and safely delete product categories.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditingId(null); setForm({ ...EMPTY, display_order: rows.length + 1 }); setModalOpen(true); }}>
          <Plus size={15} /> Add Category
        </button>
      </div>

      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Category</th>
                <th>Slug</th>
                <th>Products</th>
                <th>Status</th>
                <th style={{ width: 140 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No categories yet.</td></tr>
              ) : (
                rows.map((cat, idx) => (
                  <tr key={cat.id}>
                    <td className="tabular">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button type="button" className="btn-icon" onClick={() => moveOrder(idx, -1)} disabled={idx === 0}><ArrowUp size={13} /></button>
                        <button type="button" className="btn-icon" onClick={() => moveOrder(idx, 1)} disabled={idx === rows.length - 1}><ArrowDown size={13} /></button>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {cat.image_url && <img src={cat.image_url} alt="" className="table-thumb" />}
                        <strong>{cat.name}</strong>
                        {cat.is_featured && <span className="badge badge-brand">Featured</span>}
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{cat.slug}</td>
                    <td className="tabular">{counts[cat.id] || 0}</td>
                    <td><span className={`badge ${cat.is_active ? 'badge-success' : 'badge-neutral'}`}>{cat.is_active ? 'Active' : 'Disabled'}</span></td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn-icon" onClick={() => { setEditingId(cat.id); setForm({ name: cat.name, slug: cat.slug, description: cat.description || '', image_url: cat.image_url || '', icon_name: cat.icon_name || 'LayoutGrid', display_order: cat.display_order || 0, is_featured: cat.is_featured, is_active: cat.is_active }); setModalOpen(true); }}><Pencil size={14} /></button>
                        <button type="button" className="btn-icon" onClick={() => { setDeleteTarget(cat); setReassignId(''); }}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editingId ? 'Edit Category' : 'Add Category'} onClose={() => setModalOpen(false)} footer={
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="cat-form" className="btn btn-primary btn-sm">Save Category</button>
        </>
      }>
        <form id="cat-form" onSubmit={handleSave} className="form-grid">
          <div className="form-grid form-grid-2">
            <div className="field">
              <label>Name *</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) })} />
            </div>
            <div className="field">
              <label>Slug *</label>
              <input className="input" required value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label>Icon Name (Lucide)</label>
              <input className="input" value={form.icon_name} onChange={(e) => setForm({ ...form, icon_name: e.target.value })} placeholder="Cpu, Smartphone, Shirt..." />
            </div>
            <div className="field">
              <label>Display Order</label>
              <input className="input" type="number" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>Category Image</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." />
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> {uploading ? '...' : 'Upload'}
                <input type="file" accept="image/*" hidden onChange={handleUpload} />
              </label>
            </div>
          </div>
          <div className="field">
            <label>Description</label>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Featured</label>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deleteTarget)} size="sm" title="Delete Category" onClose={() => setDeleteTarget(null)} footer={
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button type="button" className="btn btn-danger btn-sm" onClick={confirmDelete}>Delete Category</button>
        </>
      }>
        {deleteTarget && (
          <div className="form-grid">
            <p style={{ fontSize: '0.9rem' }}>
              Delete <strong>{deleteTarget.name}</strong>?
            </p>
            {(counts[deleteTarget.id] || 0) > 0 && (
              <div className="field">
                <div className="alert alert-warning" style={{ marginBottom: 8 }}>
                  {counts[deleteTarget.id]} product(s) belong to this category. Reassign them before deleting.
                </div>
                <label>Reassign Products To</label>
                <select className="select" value={reassignId} onChange={(e) => setReassignId(e.target.value)}>
                  <option value="">Select target category...</option>
                  {rows.filter((r) => r.id !== deleteTarget.id).map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
