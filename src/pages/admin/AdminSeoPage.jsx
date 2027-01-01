import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify } from '../../lib/utils';

export default function AdminSeoPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    supabase
      .from('products')
      .select('id, title, slug, meta_title, meta_description, canonical_url')
      .order('updated_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setProducts(data || []));
  }, []);

  const updateRow = (id, key, val) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, [key]: val } : p)));
  };

  const saveRow = async (p) => {
    setSavingId(p.id);
    const { error } = await supabase
      .from('products')
      .update({
        slug: slugify(p.slug || p.title),
        meta_title: p.meta_title || null,
        meta_description: p.meta_description || null,
        canonical_url: p.canonical_url || null,
      })
      .eq('id', p.id);
    setSavingId(null);
    if (error) return showToast(error.message, 'error');
    await logAdminActivity({ adminId: user?.id, action: 'seo.updated', entityType: 'product', entityId: p.id, entityLabel: p.title });
    showToast('SEO metadata saved.', 'success', 2000);
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>SEO Management</h1>
          <p>Edit product slugs, meta titles, meta descriptions, and canonical URLs. Global SEO defaults live in Website Settings.</p>
        </div>
      </div>

      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Slug</th>
                <th>Meta Title</th>
                <th>Meta Description</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td style={{ minWidth: 160 }}><strong>{p.title}</strong></td>
                  <td style={{ minWidth: 140 }}><input className="input" value={p.slug || ''} onChange={(e) => updateRow(p.id, 'slug', e.target.value)} /></td>
                  <td style={{ minWidth: 180 }}><input className="input" value={p.meta_title || ''} onChange={(e) => updateRow(p.id, 'meta_title', e.target.value)} /></td>
                  <td style={{ minWidth: 220 }}><input className="input" value={p.meta_description || ''} onChange={(e) => updateRow(p.id, 'meta_description', e.target.value)} /></td>
                  <td>
                    <button type="button" className="btn btn-primary btn-sm" disabled={savingId === p.id} onClick={() => saveRow(p)}>
                      <Save size={13} /> Save
                    </button>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No products to optimize yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
