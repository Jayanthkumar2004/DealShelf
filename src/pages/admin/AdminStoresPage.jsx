import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify } from '../../lib/utils';
import Modal from '../../components/common/Modal';

const EMPTY = {
  name: '',
  slug: '',
  logo_url: '',
  website_url: '',
  allowed_domains_text: '',
  tracking_param_template: '',
  description: '',
  partnership_status: 'unverified',
  display_order: 0,
  is_featured: false,
  is_active: true,
};

export default function AdminStoresPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('affiliate_stores').select('*').order('display_order');
    setRows(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageAsset('stores', file, 'logos', true);
      setForm((f) => ({ ...f, logo_url: url }));
      showToast('Logo uploaded.', 'success', 2000);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: form.name.trim(),
        slug: slugify(form.slug || form.name),
        logo_url: form.logo_url.trim() || null,
        website_url: form.website_url.trim(),
        allowed_domains: form.allowed_domains_text
          .split(',')
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
        tracking_param_template: form.tracking_param_template.trim() || null,
        description: form.description.trim() || null,
        partnership_status: form.partnership_status,
        display_order: Number(form.display_order || 0),
        is_featured: form.is_featured,
        is_active: form.is_active,
      };
      if (editingId) {
        const { error } = await supabase.from('affiliate_stores').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('affiliate_stores').insert(payload);
        if (error) throw error;
      }
      await logAdminActivity({ adminId: user?.id, action: editingId ? 'store.updated' : 'store.created', entityType: 'store', entityLabel: payload.name });
      showToast('Store saved.', 'success');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Delete store "${row.name}"?`)) return;
    const { error } = await supabase.from('affiliate_stores').delete().eq('id', row.id);
    if (error) return showToast(error.message, 'error');
    await logAdminActivity({ adminId: user?.id, action: 'store.deleted', entityType: 'store', entityId: row.id, entityLabel: row.name });
    showToast('Store deleted.', 'success');
    load();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Affiliate Stores</h1>
          <p>Configure approved redirect domains, tracking parameters, and real partnership status.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditingId(null); setForm({ ...EMPTY, display_order: rows.length + 1 }); setModalOpen(true); }}>
          <Plus size={15} /> Add Store
        </button>
      </div>

      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Store</th>
                <th>Approved Domains</th>
                <th>Partnership</th>
                <th>Status</th>
                <th style={{ width: 96 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No stores configured.</td></tr>
              ) : (
                rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {s.logo_url && <img src={s.logo_url} alt="" className="table-thumb" />}
                        <div>
                          <strong>{s.name}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{s.website_url}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{(s.allowed_domains || []).join(', ') || 'Any HTTPS (add domains to lock)'}</td>
                    <td>
                      <span className={`badge ${s.partnership_status === 'active' ? 'badge-success' : s.partnership_status === 'pending' ? 'badge-warning' : 'badge-neutral'}`}>
                        {s.partnership_status}
                      </span>
                    </td>
                    <td><span className={`badge ${s.is_active ? 'badge-success' : 'badge-neutral'}`}>{s.is_active ? 'Active' : 'Disabled'}</span></td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn-icon" onClick={() => {
                          setEditingId(s.id);
                          setForm({
                            name: s.name,
                            slug: s.slug,
                            logo_url: s.logo_url || '',
                            website_url: s.website_url || '',
                            allowed_domains_text: (s.allowed_domains || []).join(', '),
                            tracking_param_template: s.tracking_param_template || '',
                            description: s.description || '',
                            partnership_status: s.partnership_status || 'unverified',
                            display_order: s.display_order || 0,
                            is_featured: s.is_featured,
                            is_active: s.is_active,
                          });
                          setModalOpen(true);
                        }}><Pencil size={14} /></button>
                        <button type="button" className="btn-icon" onClick={() => handleDelete(s)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editingId ? 'Edit Affiliate Store' : 'Add Affiliate Store'} onClose={() => setModalOpen(false)} footer={
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="store-form" className="btn btn-primary btn-sm">Save Store</button>
        </>
      }>
        <form id="store-form" onSubmit={handleSave} className="form-grid">
          <div className="form-grid form-grid-2">
            <div className="field"><label>Store Name *</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) })} /></div>
            <div className="field"><label>Slug *</label><input className="input" required value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} /></div>
          </div>
          <div className="field"><label>Store Website URL *</label><input className="input" type="url" required placeholder="https://www.amazon.in" value={form.website_url} onChange={(e) => setForm({ ...form, website_url: e.target.value })} /></div>
          <div className="field">
            <label>Allowed Redirect Domains (comma separated)</label>
            <input className="input" placeholder="amazon.in, amzn.to" value={form.allowed_domains_text} onChange={(e) => setForm({ ...form, allowed_domains_text: e.target.value })} />
            <span className="field-hint">Prevents open-redirect attacks by validating destination URLs.</span>
          </div>
          <div className="field">
            <label>Affiliate Tracking Parameter Template (optional)</label>
            <input className="input" placeholder="tag=yourtag-21" value={form.tracking_param_template} onChange={(e) => setForm({ ...form, tracking_param_template: e.target.value })} />
          </div>
          <div className="field">
            <label>Store Logo</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={form.logo_url} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} />
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Upload size={14} /> Upload<input type="file" accept="image/*" hidden onChange={handleUpload} /></label>
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label>Partnership Status</label>
              <select className="select" value={form.partnership_status} onChange={(e) => setForm({ ...form, partnership_status: e.target.value })}>
                <option value="unverified">Unverified (Listing Only)</option>
                <option value="pending">Approval Pending</option>
                <option value="active">Active Partner</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field"><label>Display Order</label><input className="input" type="number" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} /></div>
          </div>
          <div className="field"><label>Description</label><textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 16 }}>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
            <label className="checkbox-row"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Featured</label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
