import { useCallback, useEffect, useState } from 'react';
import { Check, X, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { formatDate } from '../../lib/utils';

export function AdminUsersPage() {
  const { isAdmin, user } = useAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [profRes, roleRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_roles').select('user_id, role'),
    ]);
    const roleMap = {};
    (roleRes.data || []).forEach((r) => { roleMap[r.user_id] = r.role; });
    setRows((profRes.data || []).map((p) => ({ ...p, role: roleMap[p.id] || 'user' })));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeRole = async (userId, nextRole) => {
    if (!isAdmin) return showToast('Only admins can change user roles.', 'error');
    const { error } = await supabase.from('user_roles').upsert({ user_id: userId, role: nextRole, assigned_by: user?.id }, { onConflict: 'user_id' });
    if (error) return showToast(error.message, 'error');
    await logAdminActivity({ adminId: user?.id, action: 'user.role_updated', entityType: 'user_role', entityId: userId, entityLabel: nextRole });
    showToast('Role updated.', 'success');
    load();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Users</h1>
          <p>View registered users and manage role assignments (admin-only writes enforced by RLS).</p>
        </div>
      </div>
      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>User</th><th>Email</th><th>Joined</th><th>Role</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No users yet.</td></tr>
              ) : (
                rows.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.full_name || '—'}</strong></td>
                    <td>{u.email || '—'}</td>
                    <td style={{ fontSize: '0.82rem' }}>{formatDate(u.created_at)}</td>
                    <td>
                      {isAdmin ? (
                        <select className="select" value={u.role} onChange={(e) => changeRole(u.id, e.target.value)} style={{ width: 'auto', padding: '5px 8px' }}>
                          <option value="user">user</option>
                          <option value="editor">editor</option>
                          <option value="admin">admin</option>
                        </select>
                      ) : (
                        <span className="badge badge-neutral">{u.role}</span>
                      )}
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

export function AdminWishlistAnalyticsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('wishlist')
      .select('product_id, products(title, slug, current_price)')
      .then(({ data }) => {
        const agg = {};
        (data || []).forEach((w) => {
          if (!w.product_id) return;
          if (!agg[w.product_id]) agg[w.product_id] = { id: w.product_id, title: w.products?.title || 'Deleted product', slug: w.products?.slug, count: 0 };
          agg[w.product_id].count += 1;
        });
        setRows(Object.values(agg).sort((a, b) => b.count - a.count));
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Wishlist Analytics</h1>
          <p>Products saved most frequently by authenticated users.</p>
        </div>
      </div>
      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Product</th><th>Wishlist Saves</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={2} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={2} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No wishlist data yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.title}</strong></td>
                    <td className="tabular">{r.count}</td>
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

export function AdminReviewsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('reviews')
      .select('*, products(title)')
      .order('created_at', { ascending: false });
    setRows(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const setStatus = async (r, status) => {
    const { error } = await supabase.from('reviews').update({ status }).eq('id', r.id);
    if (error) return showToast(error.message, 'error');
    await logAdminActivity({ adminId: user?.id, action: `review.${status}`, entityType: 'review', entityId: r.id, entityLabel: r.products?.title });
    showToast(`Review ${status}.`, 'success');
    load();
  };

  const remove = async (r) => {
    if (!window.confirm('Delete this review?')) return;
    await supabase.from('reviews').delete().eq('id', r.id);
    showToast('Review deleted.', 'success');
    load();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Reviews Moderation</h1>
          <p>Approve or reject user-submitted product reviews.</p>
        </div>
      </div>
      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Product</th><th>Reviewer</th><th>Rating</th><th>Comment</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No reviews submitted yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.products?.title || '—'}</strong></td>
                    <td>{r.reviewer_name}</td>
                    <td className="tabular">{r.rating} ★</td>
                    <td style={{ maxWidth: 280 }}>{r.comment}</td>
                    <td><span className={`badge ${r.status === 'approved' ? 'badge-success' : r.status === 'rejected' ? 'badge-danger' : 'badge-warning'}`}>{r.status}</span></td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn-icon" title="Approve" onClick={() => setStatus(r, 'approved')}><Check size={14} /></button>
                        <button type="button" className="btn-icon" title="Reject" onClick={() => setStatus(r, 'rejected')}><X size={14} /></button>
                        <button type="button" className="btn-icon" title="Delete" onClick={() => remove(r)}><Trash2 size={14} /></button>
                      </div>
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

export function AdminLogsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('admin_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        setRows(data || []);
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Admin Activity Logs</h1>
          <p>Audit trail of admin create, update, delete, and settings actions.</p>
        </div>
      </div>
      <div className="admin-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Timestamp</th><th>Action</th><th>Entity</th><th>Label</th><th>Admin ID</th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No admin activity logged yet.</td></tr>
              ) : (
                rows.map((l) => (
                  <tr key={l.id}>
                    <td style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{formatDate(l.created_at, true)}</td>
                    <td><span className="badge badge-neutral">{l.action}</span></td>
                    <td>{l.entity_type}</td>
                    <td>{l.entity_label || '—'}</td>
                    <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}><code>{l.admin_id?.slice(0, 8) || 'system'}</code></td>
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
