import { useCallback, useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';

export default function AdminHomepagePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('homepage_sections').select('*').order('display_order');
    setSections(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateLocal = (idx, key, val) => {
    setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, [key]: val } : s)));
  };

  const move = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSections(copy.map((s, i) => ({ ...s, display_order: i + 1 })));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const s of sections) {
        const { error } = await supabase
          .from('homepage_sections')
          .update({
            title: s.title,
            subtitle: s.subtitle || null,
            item_limit: Number(s.item_limit || 8),
            display_order: Number(s.display_order),
            is_visible: Boolean(s.is_visible),
          })
          .eq('id', s.id);
        if (error) throw error;
      }
      await logAdminActivity({ adminId: user?.id, action: 'homepage.updated', entityType: 'homepage_sections', entityLabel: 'Updated section layout' });
      showToast('Homepage layout saved.', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Homepage Sections</h1>
          <p>Control section titles, item counts, visibility, and order without editing code.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={saveAll} disabled={saving}>
          <Save size={14} /> {saving ? 'Saving...' : 'Save Layout'}
        </button>
      </div>

      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Type</th>
                <th>Title</th>
                <th>Subtitle</th>
                <th style={{ width: 90 }}>Limit</th>
                <th>Visible</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : (
                sections.map((s, idx) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="btn-icon" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={13} /></button>
                        <button type="button" className="btn-icon" disabled={idx === sections.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={13} /></button>
                      </div>
                    </td>
                    <td><span className="badge badge-neutral">{s.section_type}</span></td>
                    <td><input className="input" value={s.title} onChange={(e) => updateLocal(idx, 'title', e.target.value)} /></td>
                    <td><input className="input" value={s.subtitle || ''} onChange={(e) => updateLocal(idx, 'subtitle', e.target.value)} /></td>
                    <td><input className="input" type="number" min="1" max="40" value={s.item_limit} onChange={(e) => updateLocal(idx, 'item_limit', e.target.value)} /></td>
                    <td>
                      <input
                        type="checkbox"
                        checked={Boolean(s.is_visible)}
                        onChange={(e) => updateLocal(idx, 'is_visible', e.target.checked)}
                        style={{ width: 17, height: 17, accentColor: 'var(--brand-primary)' }}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
